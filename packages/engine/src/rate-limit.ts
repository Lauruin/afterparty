/** Token bucket. Starts full; `allow(now)` consumes one token if available. */
export class TokenBucket {
  private tokens: number
  private last: number | null = null

  constructor(
    private readonly capacity: number,
    private readonly refillPerSecond: number,
  ) {
    this.tokens = capacity
  }

  private refill(now: number): void {
    if (this.last !== null && now > this.last) {
      const refill = ((now - this.last) / 1000) * this.refillPerSecond
      this.tokens = Math.min(this.capacity, this.tokens + refill)
    }
    if (this.last === null || now > this.last) this.last = now
  }

  allow(now: number, cost = 1): boolean {
    this.refill(now)
    if (this.tokens >= cost) {
      this.tokens -= cost
      return true
    }
    return false
  }

  /** Gives back tokens taken for a request that turned out fine (never above capacity). */
  refund(cost = 1): void {
    this.tokens = Math.min(this.capacity, this.tokens + cost)
  }

  /** Tokens left at `now`; at capacity, forgetting this bucket would change nothing. */
  available(now: number): number {
    this.refill(now)
    return this.tokens
  }
}
