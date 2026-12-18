const MAX_URL_LENGTH = 2048;
const ALIAS_PATTERN = /^[A-Za-z0-9_-]{7,32}$/;
const CODE_PATTERN = /^[A-Za-z0-9_-]{1,32}$/;
const RESERVED_ALIASES = new Set(['healthz']);

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export function validateLongUrl(input: unknown, baseUrl: string): Result<string> {
  if (typeof input !== 'string' || input.length === 0) {
    return { ok: false, error: '"url" must be a non-empty string' };
  }
  if (input.length > MAX_URL_LENGTH) {
    return { ok: false, error: `"url" must be at most ${MAX_URL_LENGTH} characters` };
  }

  let parsed: URL;
  try {
    parsed = new URL(input);
  } catch {
    return { ok: false, error: '"url" is not a valid URL' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: '"url" must use http or https' };
  }
  if (baseUrl && parsed.host === new URL(baseUrl).host) {
    return { ok: false, error: '"url" cannot point at this shortener' };
  }
  return { ok: true, value: parsed.href };
}

/** Aliases are 7+ chars so they never collide with generated 6-char codes. */
export function validateAlias(input: unknown): Result<string | undefined> {
  if (input === undefined || input === null) return { ok: true, value: undefined };
  if (typeof input !== 'string' || !ALIAS_PATTERN.test(input)) {
    return { ok: false, error: '"alias" must be 7-32 characters of A-Z, a-z, 0-9, _ or -' };
  }
  if (RESERVED_ALIASES.has(input.toLowerCase())) {
    return { ok: false, error: `"alias" "${input}" is reserved` };
  }
  return { ok: true, value: input };
}

export function isPlausibleCode(code: string): boolean {
  return CODE_PATTERN.test(code);
}
