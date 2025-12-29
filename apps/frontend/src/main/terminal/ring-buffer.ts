/**
 * Ring Buffer for Terminal Output
 *
 * Efficiently stores terminal output using an array of chunks instead of
 * string concatenation. This eliminates GC pressure from frequent data events.
 *
 * The buffer maintains a maximum size and chunk count, automatically
 * removing oldest chunks when limits are exceeded.
 */

const DEFAULT_MAX_SIZE = 100_000; // 100KB
const DEFAULT_MAX_CHUNKS = 1000;

export class RingBuffer {
  private chunks: string[] = [];
  private totalSize: number = 0;
  private readonly maxSize: number;
  private readonly maxChunks: number;
  private cachedString: string | null = null;

  constructor(maxSize: number = DEFAULT_MAX_SIZE, maxChunks: number = DEFAULT_MAX_CHUNKS) {
    this.maxSize = maxSize;
    this.maxChunks = maxChunks;
  }

  /**
   * Push new data into the buffer
   */
  push(data: string): void {
    if (!data) return;

    // Invalidate cached string
    this.cachedString = null;

    // Add new chunk
    this.chunks.push(data);
    this.totalSize += data.length;

    // Enforce size limit - remove oldest chunks until under limit
    while (this.totalSize > this.maxSize && this.chunks.length > 1) {
      const removed = this.chunks.shift();
      if (removed) {
        this.totalSize -= removed.length;
      }
    }

    // Enforce chunk count limit - prevent memory from tiny chunks
    while (this.chunks.length > this.maxChunks) {
      const removed = this.chunks.shift();
      if (removed) {
        this.totalSize -= removed.length;
      }
    }
  }

  /**
   * Get the buffer contents as a string
   * Result is cached until next push()
   */
  toString(): string {
    if (this.cachedString === null) {
      this.cachedString = this.chunks.join('');
    }
    return this.cachedString;
  }

  /**
   * Get the current size of the buffer in bytes
   */
  get size(): number {
    return this.totalSize;
  }

  /**
   * Get the number of chunks
   */
  get chunkCount(): number {
    return this.chunks.length;
  }

  /**
   * Clear the buffer
   */
  clear(): void {
    this.chunks = [];
    this.totalSize = 0;
    this.cachedString = null;
  }

  /**
   * Initialize from an existing string (e.g., when restoring from session)
   */
  static fromString(content: string, maxSize: number = DEFAULT_MAX_SIZE): RingBuffer {
    const buffer = new RingBuffer(maxSize);
    if (content) {
      // Truncate if needed and add as single chunk
      const truncated = content.slice(-maxSize);
      buffer.chunks.push(truncated);
      buffer.totalSize = truncated.length;
    }
    return buffer;
  }
}
