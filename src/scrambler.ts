import { createHmac } from 'node:crypto';

const ROUNDS = 8;

/**
 * Keyed permutation of [0, domainSize): a balanced Feistel network over the
 * smallest even bit width covering the domain, with cycle-walking to stay in
 * range. Every input maps to a distinct output, so scrambling sequential IDs
 * keeps them unique while making the next one unguessable without the key.
 */
export class FeistelPermutation {
  private readonly halfBits: number;
  private readonly halfSize: number;

  constructor(
    private readonly key: string,
    private readonly domainSize: number,
  ) {
    if (!Number.isSafeInteger(domainSize) || domainSize < 2) {
      throw new RangeError(`Domain size must be a safe integer >= 2; got ${domainSize}`);
    }
    const bits = Math.ceil(Math.log2(domainSize));
    this.halfBits = Math.ceil(bits / 2);
    if (this.halfBits > 26) throw new RangeError('Domain size too large');
    this.halfSize = 2 ** this.halfBits;
  }

  permute(value: number): number {
    if (!Number.isSafeInteger(value) || value < 0 || value >= this.domainSize) {
      throw new RangeError(`Cannot permute ${value}: outside [0, ${this.domainSize})`);
    }
    // Cycle-walk: a permutation of the larger power-of-two space, re-applied
    // until the result lands back in the domain, is a permutation of the domain.
    let x = value;
    do {
      x = this.encryptBlock(x);
    } while (x >= this.domainSize);
    return x;
  }

  private encryptBlock(x: number): number {
    let left = Math.floor(x / this.halfSize);
    let right = x % this.halfSize;
    for (let round = 0; round < ROUNDS; round++) {
      [left, right] = [right, (left ^ this.roundFunction(round, right)) >>> 0];
    }
    return left * this.halfSize + right;
  }

  private roundFunction(round: number, half: number): number {
    const input = Buffer.alloc(5);
    input.writeUInt8(round, 0);
    input.writeUInt32BE(half, 1);
    const digest = createHmac('sha256', this.key).update(input).digest();
    return digest.readUInt32BE(0) % this.halfSize;
  }
}

const SIX_CHAR_MIN = 62 ** 5;
const SIX_CHAR_MAX = 62 ** 6;

/** Maps sequence IDs in the 6-character Base62 range to scrambled IDs in the same range. */
export class IdScrambler {
  private readonly permutation: FeistelPermutation;

  constructor(key: string) {
    this.permutation = new FeistelPermutation(key, SIX_CHAR_MAX - SIX_CHAR_MIN);
  }

  scramble(id: number): number {
    if (id < SIX_CHAR_MIN || id >= SIX_CHAR_MAX) {
      throw new RangeError(`ID ${id} is outside the 6-character code range`);
    }
    return SIX_CHAR_MIN + this.permutation.permute(id - SIX_CHAR_MIN);
  }
}
