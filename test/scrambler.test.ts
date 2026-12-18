import { describe, expect, it } from 'vitest';
import { encode } from '../src/base62';
import { FeistelPermutation, IdScrambler } from '../src/scrambler';

describe('FeistelPermutation', () => {
  it('is a bijection on a non-power-of-two domain', () => {
    const perm = new FeistelPermutation('test-key', 1000);
    const outputs = Array.from({ length: 1000 }, (_, i) => perm.permute(i));
    expect(new Set(outputs).size).toBe(1000);
    expect(outputs.every((x) => x >= 0 && x < 1000)).toBe(true);
  });

  it('depends on the key', () => {
    const a = new FeistelPermutation('key-a', 1000);
    const b = new FeistelPermutation('key-b', 1000);
    const same = Array.from({ length: 1000 }, (_, i) => a.permute(i) === b.permute(i));
    expect(same.filter(Boolean).length).toBeLessThan(20);
  });

  it('rejects values outside the domain', () => {
    const perm = new FeistelPermutation('test-key', 1000);
    expect(() => perm.permute(1000)).toThrow(RangeError);
    expect(() => perm.permute(-1)).toThrow(RangeError);
  });
});

describe('IdScrambler', () => {
  const scrambler = new IdScrambler('test-key');

  it('keeps codes 6 characters and deterministic', () => {
    for (const id of [916_132_832, 916_132_833, 56_800_235_583]) {
      const code = encode(scrambler.scramble(id));
      expect(code).toHaveLength(6);
      expect(scrambler.scramble(id)).toBe(scrambler.scramble(id));
    }
  });

  it('makes consecutive IDs produce unrelated, unique codes', () => {
    const codes = Array.from({ length: 5000 }, (_, i) => encode(scrambler.scramble(916_132_832 + i)));
    expect(new Set(codes).size).toBe(5000);
    const sharedPrefix = codes.slice(1).filter((c, i) => c.slice(0, 4) === codes[i].slice(0, 4));
    expect(sharedPrefix.length).toBeLessThan(5);
  });

  it('rejects IDs outside the 6-character range', () => {
    expect(() => scrambler.scramble(916_132_831)).toThrow(RangeError);
    expect(() => scrambler.scramble(56_800_235_584)).toThrow(RangeError);
  });
});
