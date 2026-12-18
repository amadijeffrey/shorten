const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const BASE = ALPHABET.length;

export function encode(id: number): string {
  if (!Number.isSafeInteger(id) || id < 0) {
    throw new RangeError(`Cannot encode ${id}: must be a non-negative safe integer`);
  }
  if (id === 0) return ALPHABET[0];

  let out = '';
  while (id > 0) {
    out = ALPHABET[id % BASE] + out;
    id = Math.floor(id / BASE);
  }
  return out;
}

export function decode(code: string): number {
  let id = 0;
  for (const char of code) {
    const digit = ALPHABET.indexOf(char);
    if (digit === -1) throw new RangeError(`Invalid Base62 character "${char}"`);
    id = id * BASE + digit;
  }
  return id;
}
