export type Mode = 'all' | 'write' | 'redirect';
export type ScannerKind = 'noop' | 'webrisk';

export interface Config {
  mode: Mode;
  port: number;
  baseUrl: string;
  databaseUrl: string;
  redisUrl: string;
  idBlockSize: number;
  idScrambleKey: string;
  scanner: ScannerKind;
  webRiskApiKey?: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required env var ${name}`);
  return value;
}

function oneOf<T extends string>(name: string, allowed: readonly T[], fallback: T): T {
  const value = (process.env[name] ?? fallback) as T;
  if (!allowed.includes(value)) {
    throw new Error(`${name} must be one of ${allowed.join(', ')}; got "${value}"`);
  }
  return value;
}

export function loadConfig(): Config {
  const mode = oneOf('MODE', ['all', 'write', 'redirect'] as const, 'all');
  const scanner = oneOf('URL_SCANNER', ['noop', 'webrisk'] as const, 'noop');
  const writes = mode !== 'redirect';

  const config: Config = {
    mode,
    port: Number(process.env.PORT ?? 8080),
    baseUrl: writes ? required('BASE_URL').replace(/\/+$/, '') : process.env.BASE_URL ?? '',
    databaseUrl: required('DATABASE_URL'),
    redisUrl: required('REDIS_URL'),
    idBlockSize: Number(process.env.ID_BLOCK_SIZE ?? 1000),
    idScrambleKey: writes ? required('ID_SCRAMBLE_KEY') : '',
    scanner,
    webRiskApiKey: process.env.WEB_RISK_API_KEY,
  };

  if (writes && scanner === 'webrisk' && !config.webRiskApiKey) {
    throw new Error('URL_SCANNER=webrisk requires WEB_RISK_API_KEY');
  }
  if (!Number.isInteger(config.idBlockSize) || config.idBlockSize < 1) {
    throw new Error('ID_BLOCK_SIZE must be a positive integer');
  }
  return config;
}
