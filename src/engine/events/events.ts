import { isFactValue, type FactValue } from '../sim/facts';
import type { Tick } from '../sim/time';

export type EventPayload = Readonly<Record<string, FactValue>>;

/** Something that happened in the world, such as `task-done` with `{ npc: 'lou', task: 'swap' }`. */
export interface GameEvent {
  readonly type: string;
  readonly payload: EventPayload;
  readonly tick: Tick;
  /** Order of emission, unique within one event system. Breaks ties within a tick. */
  readonly seq: number;
}

/** Matches events of one type whose payload holds every listed value. */
export interface EventPattern {
  readonly type: string;
  readonly where?: EventPayload;
}

export function matchesPattern(pattern: EventPattern, event: GameEvent): boolean {
  return (
    pattern.type === event.type &&
    Object.entries(pattern.where ?? {}).every(([key, value]) => event.payload[key] === value)
  );
}

const comesFirst = (a: GameEvent, b: GameEvent): boolean => a.tick < b.tick || (a.tick === b.tick && a.seq < b.seq);

/** A binary heap of events, earliest tick first, then earliest emitted. */
class EventQueue {
  private readonly heap: GameEvent[] = [];

  get size(): number {
    return this.heap.length;
  }

  peek(): GameEvent | undefined {
    return this.heap[0];
  }

  push(event: GameEvent): void {
    const heap = this.heap;
    heap.push(event);
    let index = heap.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (!comesFirst(heap[index], heap[parent])) break;
      [heap[index], heap[parent]] = [heap[parent], heap[index]];
      index = parent;
    }
  }

  pop(): GameEvent | undefined {
    const heap = this.heap;
    const first = heap[0];
    const last = heap.pop();
    if (heap.length > 0 && last) {
      heap[0] = last;
      let index = 0;
      for (;;) {
        const left = index * 2 + 1;
        const right = left + 1;
        let smallest = index;
        if (left < heap.length && comesFirst(heap[left], heap[smallest])) smallest = left;
        if (right < heap.length && comesFirst(heap[right], heap[smallest])) smallest = right;
        if (smallest === index) break;
        [heap[index], heap[smallest]] = [heap[smallest], heap[index]];
        index = smallest;
      }
    }
    return first;
  }

  sorted(): GameEvent[] {
    return [...this.heap].sort((a, b) => (comesFirst(a, b) ? -1 : 1));
  }
}

type Handler = (event: GameEvent) => void;

/**
 * One deterministic queue for everything that happens (technical spec section 4.1). Events run
 * in tick order, then in the order they were emitted, and every handled event is logged.
 */
export class EventSystem {
  /** Every handled event, in order. Two identical runs produce identical logs. */
  readonly log: GameEvent[] = [];

  private readonly queue = new EventQueue();
  private readonly handlers: { readonly pattern: EventPattern | null; readonly handler: Handler }[] = [];
  private nextSeq = 0;
  private current: Tick = 0;

  constructor(private readonly maxEventsPerTick = 10_000) {}

  /** The tick being handled, or the last one handled or advanced to. */
  get now(): Tick {
    return this.current;
  }

  /**
   * Queues an event `delay` ticks from now. With no delay, an event emitted while a tick is being
   * handled runs later in the same tick.
   */
  emit(type: string, payload: EventPayload = {}, delay: Tick = 0): GameEvent {
    if (type === '') {
      throw new Error('An event needs a type');
    }
    if (!Number.isInteger(delay) || delay < 0) {
      throw new Error(`Event "${type}" has a delay of ${delay}; it must be a whole number of ticks, 0 or more`);
    }
    for (const [key, value] of Object.entries(payload)) {
      if (!isFactValue(value)) {
        throw new Error(`Event "${type}" has an invalid value for "${key}"`);
      }
    }
    const event: GameEvent = Object.freeze({
      type,
      payload: Object.freeze({ ...payload }),
      tick: this.current + delay,
      seq: this.nextSeq++,
    });
    this.queue.push(event);
    return event;
  }

  /** Calls `handler` for each event matching `pattern`. Returns a function that stops it. */
  on(pattern: EventPattern | string, handler: Handler): () => void {
    return this.subscribe(typeof pattern === 'string' ? { type: pattern } : pattern, handler);
  }

  /** Calls `handler` for every event. Returns a function that stops it. */
  onAny(handler: Handler): () => void {
    return this.subscribe(null, handler);
  }

  /**
   * Handles every event due by `tick`, including any they cause. While an event is handled,
   * `now` is that event's tick, so delays count from when it happened. Returns how many were handled.
   */
  process(tick: Tick): number {
    if (tick < this.current) {
      throw new Error(`Cannot handle tick ${tick} after tick ${this.current}`);
    }
    let handled = 0;
    let handledThisTick = 0;
    for (let next = this.queue.peek(); next && next.tick <= tick; next = this.queue.peek()) {
      handledThisTick = next.tick === this.current ? handledThisTick + 1 : 1;
      if (handledThisTick > this.maxEventsPerTick) {
        throw new Error(`More than ${this.maxEventsPerTick} events in tick ${next.tick}. Is a trigger causing itself?`);
      }
      handled++;
      const event = this.queue.pop() as GameEvent;
      this.current = event.tick;
      this.log.push(event);
      for (const { pattern, handler } of [...this.handlers]) {
        if (pattern === null || matchesPattern(pattern, event)) {
          handler(event);
        }
      }
    }
    this.current = tick;
    return handled;
  }

  /**
   * Moves `now` forward to `tick` without handling anything, so events emitted between ticks,
   * such as by the detective, belong to the tick about to run. Every earlier event must be handled.
   */
  advance(tick: Tick): void {
    if (tick < this.current) {
      throw new Error(`Cannot go back from tick ${this.current} to tick ${tick}`);
    }
    const next = this.queue.peek();
    if (next && next.tick < tick) {
      throw new Error(`Cannot move to tick ${tick} while events at tick ${next.tick} are waiting`);
    }
    this.current = tick;
  }

  /** Events waiting to happen, in the order they will run. */
  pending(): GameEvent[] {
    return this.queue.sorted();
  }

  private subscribe(pattern: EventPattern | null, handler: Handler): () => void {
    const entry = { pattern, handler };
    this.handlers.push(entry);
    return () => {
      const index = this.handlers.indexOf(entry);
      if (index >= 0) this.handlers.splice(index, 1);
    };
  }
}
