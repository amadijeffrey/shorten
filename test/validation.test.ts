import { describe, expect, it } from 'vitest';
import { isPlausibleCode, validateAlias, validateLongUrl } from '../src/validation';

const BASE = 'http://localhost:8080';

describe('validateLongUrl', () => {
  it('accepts http and https URLs', () => {
    expect(validateLongUrl('https://example.com/a?b=c', BASE)).toEqual({
      ok: true,
      value: 'https://example.com/a?b=c',
    });
  });

  it.each([
    [undefined],
    [''],
    [42],
    ['not a url'],
    ['ftp://example.com'],
    ['javascript:alert(1)'],
    [`https://example.com/${'a'.repeat(2048)}`],
    ['http://localhost:8080/100000'],
  ])('rejects %s', (input) => {
    expect(validateLongUrl(input, BASE).ok).toBe(false);
  });
});

describe('validateAlias', () => {
  it('treats a missing alias as none', () => {
    expect(validateAlias(undefined)).toEqual({ ok: true, value: undefined });
  });

  it('accepts 7-32 safe characters', () => {
    expect(validateAlias('my-link_1')).toEqual({ ok: true, value: 'my-link_1' });
  });

  it.each([['short'], ['has space'], ['a'.repeat(33)], ['healthz'], [123]])('rejects %s', (alias) => {
    expect(validateAlias(alias).ok).toBe(false);
  });
});

describe('isPlausibleCode', () => {
  it('filters obviously invalid codes before hitting storage', () => {
    expect(isPlausibleCode('100000')).toBe(true);
    expect(isPlausibleCode('favicon.ico')).toBe(false);
  });
});
