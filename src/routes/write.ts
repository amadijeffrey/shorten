import { Router } from 'express';
import type { Pool } from 'pg';
import { encode } from '../base62';
import type { UrlCache } from '../cache';
import { insertUrl } from '../db';
import type { IdAllocator } from '../idAllocator';
import type { UrlScanner } from '../scanner';
import type { IdScrambler } from '../scrambler';
import { validateAlias, validateLongUrl } from '../validation';

// Scrambled codes are unique among themselves, but can land on a code issued
// before scrambling existed; skip to the next ID when that happens.
const MAX_GENERATE_ATTEMPTS = 5;

interface WriteDeps {
  pool: Pool;
  cache: UrlCache;
  ids: IdAllocator;
  scrambler: IdScrambler;
  scanner: UrlScanner;
  baseUrl: string;
}

export function writeRouter({ pool, cache, ids, scrambler, scanner, baseUrl }: WriteDeps): Router {
  const router = Router();

  router.post('/urls', async (req, res) => {
    const url = validateLongUrl(req.body?.url, baseUrl);
    if (!url.ok) return res.status(400).json({ error: url.error });
    const alias = validateAlias(req.body?.alias);
    if (!alias.ok) return res.status(400).json({ error: alias.error });

    let safe: boolean;
    try {
      safe = await scanner.isSafe(url.value);
    } catch (err) {
      console.error('url scan failed', (err as Error).message);
      return res.status(503).json({ error: 'URL safety check unavailable, try again' });
    }
    if (!safe) return res.status(422).json({ error: 'URL was flagged as unsafe' });

    let code: string;
    if (alias.value) {
      code = alias.value;
      if (!(await insertUrl(pool, code, url.value, true))) {
        return res.status(409).json({ error: `Alias "${code}" is already taken` });
      }
    } else {
      for (let attempt = 1; ; attempt++) {
        code = encode(scrambler.scramble(await ids.nextId()));
        if (await insertUrl(pool, code, url.value, false)) break;
        if (attempt === MAX_GENERATE_ATTEMPTS) {
          // Repeated collisions mean a bug, a bad sequence, or a changed ID_SCRAMBLE_KEY.
          throw new Error(`Generated code ${code} already exists`);
        }
      }
    }

    await cache.set(code, url.value);
    res.status(201).json({ code, short_url: `${baseUrl}/${code}` });
  });

  return router;
}
