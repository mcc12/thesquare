/** A world fact's value. `null` means "none", such as an NPC who is between places. */
export type FactValue = string | number | boolean | null;

export type Facts = Readonly<Record<string, FactValue>>;

export interface FactChange {
  readonly key: string;
  /** `undefined` when the fact did not exist before. */
  readonly previous: FactValue | undefined;
  readonly value: FactValue;
}

export function isFactValue(value: unknown): value is FactValue {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

/**
 * The world as a set of named facts, such as `barrel-3.place = cellar` or `doyle.suspicion = 2`
 * (technical spec section 7). Listeners hear every change, in the order they subscribed.
 */
export class FactStore {
  private readonly values = new Map<string, FactValue>();
  private readonly listeners = new Set<(change: FactChange) => void>();

  constructor(initial: Facts = {}) {
    for (const [key, value] of Object.entries(initial)) {
      this.check(key, value);
      this.values.set(key, value);
    }
  }

  get(key: string): FactValue | undefined {
    return this.values.get(key);
  }

  has(key: string): boolean {
    return this.values.has(key);
  }

  /** Sets a fact and tells listeners. Returns false, telling no one, when the value is unchanged. */
  set(key: string, value: FactValue): boolean {
    this.check(key, value);
    const previous = this.values.get(key);
    if (this.values.has(key) && previous === value) {
      return false;
    }
    this.values.set(key, value);
    const change: FactChange = { key, previous, value };
    for (const listener of [...this.listeners]) {
      listener(change);
    }
    return true;
  }

  /** Calls `listener` after every change. Returns a function that stops listening. */
  onChange(listener: (change: FactChange) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Every fact, sorted by key, for saves, debugging and comparing runs. */
  snapshot(): Facts {
    return Object.fromEntries([...this.values].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  }

  private check(key: string, value: unknown): void {
    if (typeof key !== 'string' || key === '') {
      throw new Error('A fact needs a name');
    }
    if (!isFactValue(value)) {
      throw new Error(`Fact "${key}" must be text, a finite number, true, false or null`);
    }
  }
}
