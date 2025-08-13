export class RateLimiter {
  private queue: (() => void)[] = [];
  private running = 0;
  private lastReset: number = Date.now();

  constructor(
    private maxRequests: number,
    private windowMs: number
  ) {}

  async acquire(): Promise<void> {
    return new Promise<void>((resolve) => {
      this.queue.push(resolve);
      this.process();
    });
  }

  private process(): void {
    const now = Date.now();
    
    // Reset the counter if the window has passed
    if (now - this.lastReset >= this.windowMs) {
      this.running = 0;
      this.lastReset = now;
    }

    // Process queued requests if we haven't hit the limit
    while (this.queue.length > 0 && this.running < this.maxRequests) {
      const resolve = this.queue.shift();
      if (resolve) {
        this.running++;
        resolve();
        
        // Schedule counter decrement after the window period
        setTimeout(() => {
          this.running--;
          this.process();
        }, this.windowMs);
      }
    }
  }
}