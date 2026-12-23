/** Shares of the full pixel ratio to fall back to, one by one. */
const STEPS = [1, 0.8, 0.65];
/** Milliseconds between frames that are plainly too many. */
const SLOW = 24;
/** Frames to wait before judging, so that starting up or one hiccup doesn't count. */
const SETTLE = 60;

/**
 * Draws fewer pixels on a computer that can't keep up. If that doesn't help,
 * something else holds the frames back, such as a browser saving power, and
 * the picture stays sharp.
 */
export class Pace {
  private step = 0;
  private gap = 16;
  private seen = 0;
  /** The gap that made it step down, while that's still being judged. */
  private before = 0;
  private over = false;
  private rest = 20_000;
  private since = 0;

  get share(): number {
    return STEPS[this.step];
  }

  /** Takes the time since the last frame. True when `share` has changed. */
  frame(ms: number): boolean {
    this.gap += (Math.min(ms, 50) - this.gap) * 0.04;
    this.since += ms;
    if (this.over || ++this.seen < SETTLE) return false;
    if (this.before) {
      if (this.gap < this.before * 0.85) {
        this.before = 0;
        return false;
      }
      // A screen shows whole frames, so it can take two steps to see any gain.
      this.over = this.step === STEPS.length - 1;
      return this.to(this.over ? 0 : this.step + 1);
    }
    if (this.gap > SLOW && this.step < STEPS.length - 1) {
      this.before = this.gap;
      return this.to(this.step + 1);
    }
    // Whatever kept it busy may be gone. Tried less and less often.
    if (this.step && this.gap < 18 && this.since > this.rest) {
      this.rest *= 3;
      return this.to(this.step - 1);
    }
    return false;
  }

  private to(step: number): boolean {
    this.step = step;
    this.seen = this.since = 0;
    return true;
  }
}
