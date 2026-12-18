import express, { type ErrorRequestHandler } from 'express';
import { UrlCache } from './cache';
import { loadConfig } from './config';
import { assertBlockSizeMatches, createPool, fetchIdBlockStart, isDatabaseUnavailable } from './db';
import { IdAllocator } from './idAllocator';
import { redirectRouter } from './routes/redirect';
import { writeRouter } from './routes/write';
import { NoopScanner, WebRiskScanner } from './scanner';
import { IdScrambler } from './scrambler';

async function main(): Promise<void> {
  const config = loadConfig();
  const pool = createPool(config.databaseUrl);
  const cache = UrlCache.connect(config.redisUrl);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '10kb' }));
  app.get('/healthz', (_req, res) => {
    res.sendStatus(200);
  });

  // MODE picks which routes this process serves: the same image runs as the
  // write service, the redirect service, or both (for local development).
  if (config.mode === 'write' || config.mode === 'all') {
    await assertBlockSizeMatches(pool, config.idBlockSize);
    const ids = new IdAllocator(() => fetchIdBlockStart(pool), config.idBlockSize);
    const scrambler = new IdScrambler(config.idScrambleKey);
    const scanner =
      config.scanner === 'webrisk' ? new WebRiskScanner(config.webRiskApiKey!) : new NoopScanner();
    app.use('/api/v1', writeRouter({ pool, cache, ids, scrambler, scanner, baseUrl: config.baseUrl }));
  }
  if (config.mode === 'redirect' || config.mode === 'all') {
    app.use('/', redirectRouter({ pool, cache }));
  }

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err?.type === 'entity.parse.failed') {
      res.status(400).json({ error: 'Invalid JSON body' });
      return;
    }
    if (isDatabaseUnavailable(err)) {
      console.error('database unavailable', err.message);
      res.status(503).set('Retry-After', '5').json({ error: 'Service temporarily unavailable' });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  };
  app.use(onError);

  const server = app.listen(config.port, () => {
    console.log(`shorten listening on :${config.port} (MODE=${config.mode})`);
  });

  // Cloud Run sends SIGTERM before stopping an instance.
  const shutdown = () => {
    server.close(async () => {
      await Promise.allSettled([pool.end(), cache.close()]);
      process.exit(0);
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error('failed to start', err);
  process.exit(1);
});
