/** Token bucket đơn giản theo socket. */
export class RateLimiter {
  private tokens: number;
  private last = Date.now();
  constructor(private capacity = 20, private refillPerSec = 10) {
    this.tokens = capacity;
  }
  take(): boolean {
    const now = Date.now();
    this.tokens = Math.min(this.capacity, this.tokens + ((now - this.last) / 1000) * this.refillPerSec);
    this.last = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}
