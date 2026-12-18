import { describe, expect, it } from 'vitest';
import { decode, encode } from '../src/base62';

describe('base62', () => {
  it('encodes the starting ID as the first 6-character code', () => {
    expect(encode(916_132_832)).toBe('100000');
    expect(encode(916_132_831)).toHaveLength(5);
  });

  it('stays 6 characters until 62^6', () => {
    expect(encode(56_800_235_583)).toBe('ZZZZZZ');
    expect(encode(56_800_235_584)).toBe('1000000');
  });

  it('round-trips', () => {
    for (const id of [0, 1, 61, 62, 916_132_832, 916_133_831, 123_456_789_012]) {
      expect(decode(encode(id))).toBe(id);
    }
  });

  it('rejects invalid input', () => {
    expect(() => encode(-1)).toThrow(RangeError);
    expect(() => encode(1.5)).toThrow(RangeError);
    expect(() => decode('ab-c')).toThrow(RangeError);
  });
});
