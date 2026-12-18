import { describe, expect, it } from 'vitest';
import { IdAllocator } from '../src/idAllocator';

/** Mimics url_id_seq: START 916132832 INCREMENT BY blockSize, with async latency. */
function fakeSequence(blockSize: number) {
  let next = 916_132_832;
  let calls = 0;
  const fetch = async () => {
    calls++;
    await new Promise((r) => setTimeout(r, 5));
    const start = next;
    next += blockSize;
    return start;
  };
  return { fetch, calls: () => calls };
}

describe('IdAllocator', () => {
  it('hands out sequential IDs from a block', async () => {
    const seq = fakeSequence(10);
    const ids = new IdAllocator(seq.fetch, 10);
    expect(await ids.nextId()).toBe(916_132_832);
    expect(await ids.nextId()).toBe(916_132_833);
    expect(seq.calls()).toBe(1);
  });

  it('never returns duplicates under concurrency and shares refills', async () => {
    const seq = fakeSequence(10);
    const ids = new IdAllocator(seq.fetch, 10);
    const results = await Promise.all(Array.from({ length: 95 }, () => ids.nextId()));

    expect(new Set(results).size).toBe(95);
    expect(seq.calls()).toBe(10); // ceil(95 / 10): no wasted blocks
  });

  it('propagates refill errors and recovers on the next call', async () => {
    let fail = true;
    const ids = new IdAllocator(async () => {
      if (fail) throw new Error('db down');
      return 100;
    }, 5);
    await expect(ids.nextId()).rejects.toThrow('db down');
    fail = false;
    expect(await ids.nextId()).toBe(100);
  });
});
