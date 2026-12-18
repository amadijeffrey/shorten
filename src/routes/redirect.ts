import { Router } from 'express';
import type { Pool } from 'pg';
import type { UrlCache } from '../cache';
import { findUrl } from '../db';
import { isPlausibleCode } from '../validation';

const REDIRECT_CACHE_CONTROL = 'public, max-age=86400';

interface RedirectDeps {
  pool: Pool;
  cache: UrlCache;
}

export function redirectRouter({ pool, cache }: RedirectDeps): Router {
  const router = Router();

  router.get('/:code', async (req, res) => {
    const { code } = req.params;
    if (!isPlausibleCode(code)) return notFound(res);

    const cached = await cache.get(code);
    if (cached.kind === 'hit') return redirect(res, cached.url);
    if (cached.kind === 'not-found') return notFound(res);

    const url = await findUrl(pool, code);
    if (url === null) {
      await cache.setNotFound(code);
      return notFound(res);
    }
    await cache.set(code, url);
    redirect(res, url);
  });

  return router;
}

function redirect(res: import('express').Response, url: string): void {
  res.set('Cache-Control', REDIRECT_CACHE_CONTROL).redirect(301, url);
}

// no-store so a CDN never keeps serving 404 after the code is created.
function notFound(res: import('express').Response): void {
  res.set('Cache-Control', 'no-store').status(404).json({ error: 'Not found' });
}
