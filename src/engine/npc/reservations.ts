import type { FactStore } from '../sim/facts';

/**
 * Chairs, phones, doors and props, each claimed by one agent at a time (technical spec section
 * 6.4). The holder is mirrored in the fact `<target>.reservedBy` so rules can see it.
 */
export class Reservations {
  private readonly holders = new Map<string, string>();

  constructor(private readonly facts: FactStore) {}

  holder(target: string): string | null {
    return this.holders.get(target) ?? null;
  }

  /** Claims `target` for `by`. Returns false if someone else holds it. */
  claim(target: string, by: string): boolean {
    const holder = this.holders.get(target);
    if (holder !== undefined) {
      return holder === by;
    }
    this.holders.set(target, by);
    this.facts.set(`${target}.reservedBy`, by);
    return true;
  }

  /** Lets go of `target` if `by` holds it. */
  release(target: string, by: string): void {
    if (this.holders.get(target) === by) {
      this.holders.delete(target);
      this.facts.set(`${target}.reservedBy`, null);
    }
  }

  /** Lets go of everything `by` holds, in the order it was claimed. */
  releaseAll(by: string): void {
    for (const [target, holder] of [...this.holders]) {
      if (holder === by) {
        this.release(target, by);
      }
    }
  }
}
