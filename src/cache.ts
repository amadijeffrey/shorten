import Redis from 'ioredis';

const FOUND_TTL_SECONDS = 24 * 60 * 60;
const NOT_FOUND_TTL_SECONDS = 60;
// Valid long URLs always start with http(s)://, so this can never collide with one.
const NOT_FOUND = '!';

export type CacheResult = { kind: 'hit'; url: string } | { kind: 'not-found' } | { kind: 'miss' };

/**
 * Redis-backed code → URL cache. Every method fails open: if Redis is down the
 * error is logged and callers fall through to Postgres.
 */
export class UrlCache {
  constructor(private readonly redis: Redis) {}

  static connect(url: string): UrlCache {
    const redis = new Redis(url, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 2000,
    });
    redis.on('error', (err) => console.error('redis error', err.message));
    return new UrlCache(redis);
  }

  async get(code: string): Promise<CacheResult> {
    try {
      const value = await this.redis.get(key(code));
      if (value === null) return { kind: 'miss' };
      if (value === NOT_FOUND) return { kind: 'not-found' };
      return { kind: 'hit', url: value };
    } catch (err) {
      console.error('cache get failed', (err as Error).message);
      return { kind: 'miss' };
    }
  }

  /** Plain SET, so it also overwrites a cached "not found" for a newly created alias. */
  async set(code: string, url: string): Promise<void> {
    await this.safely('set', () => this.redis.set(key(code), url, 'EX', FOUND_TTL_SECONDS));
  }

  async setNotFound(code: string): Promise<void> {
    await this.safely('setNotFound', () =>
      this.redis.set(key(code), NOT_FOUND, 'EX', NOT_FOUND_TTL_SECONDS),
    );
  }

  async close(): Promise<void> {
    this.redis.disconnect();
  }

  private async safely(op: string, fn: () => Promise<unknown>): Promise<void> {
    try {
      await fn();
    } catch (err) {
      console.error(`cache ${op} failed`, (err as Error).message);
    }
  }
}

function key(code: string): string {
  return `u:${code}`;
}
