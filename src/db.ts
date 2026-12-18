import { Pool } from 'pg';

export function createPool(connectionString: string): Pool {
  // Without a connect timeout, requests hang forever when the host is unreachable.
  const pool = new Pool({ connectionString, max: 10, connectionTimeoutMillis: 3000 });
  pool.on('error', (err) => console.error('postgres pool error', err.message));
  return pool;
}

const UNAVAILABLE_NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ETIMEDOUT',
  'EPIPE',
]);

/**
 * True if the error means Postgres could not be reached (as opposed to a bad
 * query), so the caller should answer 503 and the client may retry.
 */
export function isDatabaseUnavailable(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const code = (err as { code?: unknown }).code;
  if (typeof code === 'string') {
    if (UNAVAILABLE_NETWORK_CODES.has(code)) return true;
    // SQLSTATE 08xxx = connection exception; 57P01-57P03 = server shutting down / starting up.
    if (/^08[0-9A-Z]{3}$/.test(code) || /^57P0[1-3]$/.test(code)) return true;
  }
  // pg raises these without a code.
  return /Connection terminated|timeout exceeded when trying to connect/i.test(err.message);
}

export async function fetchIdBlockStart(pool: Pool): Promise<number> {
  const { rows } = await pool.query<{ start: string }>(
    "SELECT nextval('url_id_seq') AS start",
  );
  return Number(rows[0].start);
}

/** Fails fast if the sequence step and ID_BLOCK_SIZE disagree, which would hand out duplicate IDs. */
export async function assertBlockSizeMatches(pool: Pool, blockSize: number): Promise<void> {
  const { rows } = await pool.query<{ increment_by: string }>(
    "SELECT increment_by FROM pg_sequences WHERE sequencename = 'url_id_seq'",
  );
  if (rows.length === 0) throw new Error('Sequence url_id_seq not found; run migrations first');
  const step = Number(rows[0].increment_by);
  if (step !== blockSize) {
    throw new Error(`ID_BLOCK_SIZE (${blockSize}) must equal url_id_seq INCREMENT BY (${step})`);
  }
}

/** Returns false if the code is already taken. */
export async function insertUrl(
  pool: Pool,
  code: string,
  longUrl: string,
  isCustom: boolean,
): Promise<boolean> {
  const result = await pool.query(
    `INSERT INTO urls (code, long_url, is_custom) VALUES ($1, $2, $3)
     ON CONFLICT (code) DO NOTHING`,
    [code, longUrl, isCustom],
  );
  return result.rowCount === 1;
}

export async function findUrl(pool: Pool, code: string): Promise<string | null> {
  const { rows } = await pool.query<{ long_url: string }>(
    'SELECT long_url FROM urls WHERE code = $1',
    [code],
  );
  return rows[0]?.long_url ?? null;
}
