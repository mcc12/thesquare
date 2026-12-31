import type { EventSystem, GameEvent } from '../events/events';
import { adjacentAreas } from '../nav/adjacency';
import type { NavGrid, NavPoint } from '../nav/path';

/** How far people can make each other out at night, in metres. */
export const sightRange = 15;
/** How far talk carries, in metres. */
export const speechRange = 8;

/** Where someone is: the spot they stand on and the area it is in. */
export interface Body {
  readonly position: NavPoint;
  readonly place: string;
}

export interface PerceptionOptions {
  readonly grid: NavGrid;
  readonly events: EventSystem;
  /** Everyone who sees and hears, in a fixed order. */
  readonly people: readonly string[];
  /** Where someone is, or undefined while they are off the block. */
  readonly body: (id: string) => Body | undefined;
}

/**
 * What people see and hear (technical spec section 7). Emits `saw` and `lost-sight`, with `by` and
 * `who`, as people come into and drop out of each other's view. Each listener within earshot of a
 * line gets `heard` with `by`, `from` and `line`; a `noise` event, with `area` and `sound`, is
 * heard with `by` and `sound` by everyone in the area or one next to it.
 */
export class Perception {
  private readonly adjacent: ReadonlyMap<string, ReadonlySet<string>>;
  private readonly seen = new Map<string, Set<string>>();

  constructor(private readonly options: PerceptionOptions) {
    this.adjacent = adjacentAreas(options.grid.map);
    for (const id of options.people) this.seen.set(id, new Set());
    options.events.on('npc-said', (event) => this.hearSpeech(event));
    options.events.on('noise', (event) => this.hearNoise(event));
  }

  /** Whether `by` could see `who` at the last update. */
  sees(by: string, who: string): boolean {
    return this.seen.get(by)?.has(who) ?? false;
  }

  /** Looks around once everyone has moved. */
  update(): void {
    const { people, events } = this.options;
    for (const by of people) {
      const seen = this.seen.get(by)!;
      for (const who of people) {
        if (who === by) continue;
        const visible = this.inView(by, who);
        if (visible !== seen.has(who)) {
          if (visible) seen.add(who);
          else seen.delete(who);
          events.emit(visible ? 'saw' : 'lost-sight', { by, who });
        }
      }
    }
  }

  private inView(by: string, who: string): boolean {
    const viewer = this.options.body(by);
    const target = this.options.body(who);
    if (!viewer || !target) return false;
    const a = viewer.position;
    const b = target.position;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    return dx * dx + dz * dz <= sightRange ** 2 && this.options.grid.canSee(a, b);
  }

  private hearSpeech({ payload }: GameEvent): void {
    const from = String(payload.npc);
    const speaker = this.options.body(from);
    if (!speaker) return;
    const { storeyHeight } = this.options.grid.map;
    const a = speaker.position;
    for (const by of this.options.people) {
      const listener = by === from ? undefined : this.options.body(by);
      if (!listener || !this.near(listener.place, speaker.place)) continue;
      const b = listener.position;
      const dx = b.x - a.x;
      const dy = (b.level - a.level) * storeyHeight;
      const dz = b.z - a.z;
      if (dx * dx + dy * dy + dz * dz <= speechRange ** 2) {
        this.options.events.emit('heard', { by, from, line: payload.line, ...(payload.to === undefined ? {} : { to: payload.to }) });
      }
    }
  }

  private hearNoise({ payload }: GameEvent): void {
    const area = String(payload.area);
    for (const by of this.options.people) {
      const listener = this.options.body(by);
      if (listener && this.near(listener.place, area)) {
        this.options.events.emit('heard', { by, sound: payload.sound });
      }
    }
  }

  private near(a: string, b: string): boolean {
    return a === b || (this.adjacent.get(a)?.has(b) ?? false);
  }
}
