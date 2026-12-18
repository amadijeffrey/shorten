/**
 * Hands out unique IDs from a block reserved in the database.
 *
 * Each refill calls fetchBlockStart() once (one nextval) and owns
 * [start, start + blockSize). Concurrent callers waiting on an empty block
 * share a single in-flight refill, so a burst never reserves extra blocks.
 */
export class IdAllocator {
  private next = 0;
  private end = 0;
  private refill: Promise<void> | null = null;

  constructor(
    private readonly fetchBlockStart: () => Promise<number>,
    private readonly blockSize: number,
  ) {}

  async nextId(): Promise<number> {
    while (this.next >= this.end) {
      this.refill ??= this.fetchBlockStart()
        .then((start) => {
          this.next = start;
          this.end = start + this.blockSize;
        })
        .finally(() => {
          this.refill = null;
        });
      await this.refill;
    }
    return this.next++;
  }
}
