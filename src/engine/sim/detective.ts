import type { EventSystem } from '../events/events';
import type { NavGrid, NavPoint } from '../nav/path';
import type { FactStore } from './facts';
import { ticksPerSecond } from './time';
import { facingDirections, Walker, type Direction, type WalkerPose } from './walker';

export type { Direction };

/** The player's ID in facts and events, which no NPC may take. */
export const detectiveId = 'detective';

/** Walking pace in metres per real second: brisk, so crossing the block takes about 20 seconds. */
export const walkSpeed = 2.5;

/**
 * What the player wants the detective to do (technical spec section 9). Every input device makes
 * these, so the simulation never knows which one was used.
 */
export type DetectiveIntent =
  /** Walk a route to a spot, which may be on another floor. Ignored when there is no way there. */
  | { readonly type: 'walk-to'; readonly target: NavPoint }
  /** Keep walking this way, sliding along walls, until told otherwise. No length means stop. */
  | { readonly type: 'walk'; readonly direction: Direction }
  | { readonly type: 'stop' };

/** Where the detective is and which way they face, for drawing. */
export type DetectivePose = WalkerPose;

export interface DetectiveOptions {
  readonly facts: FactStore;
  readonly events: EventSystem;
  /** Metres per real second. */
  readonly speed?: number;
}

/**
 * The player's body in the world (technical spec section 9). Intents queue up and are applied at
 * the start of the next tick, then the detective walks at a fixed pace. The engine keeps the fact
 * `detective.place` as the area they are in, and emits `detective-arrived` with `place` and `from`
 * whenever it changes.
 */
export class Detective {
  private readonly walker: Walker;
  private readonly queued: DetectiveIntent[] = [];
  private readonly stride: number;

  constructor(
    readonly grid: NavGrid,
    options: DetectiveOptions,
  ) {
    const { marker, facing } = grid.map.start;
    this.walker = new Walker({
      grid,
      at: grid.pointAt(marker),
      facing: facingDirections[facing],
      onEnter: (place, from) => {
        options.facts.set(`${detectiveId}.place`, place);
        options.events.emit('detective-arrived', { place, from });
      },
    });
    this.stride = (options.speed ?? walkSpeed) / ticksPerSecond;
    options.facts.set(`${detectiveId}.place`, this.walker.place);
  }

  get pose(): DetectivePose {
    return this.walker.pose;
  }

  /** The pose at the start of the last tick, for smoothing between ticks. */
  get previous(): DetectivePose {
    return this.walker.previous;
  }

  /** Whether they moved during the last tick. */
  get moving(): boolean {
    return this.walker.moving;
  }

  /** The area they are in, or were last in while in a doorway or on a link. */
  get place(): string {
    return this.walker.place;
  }

  /** The spot they stand on. On a link, the point they are leaving. */
  get position(): NavPoint {
    return this.walker.position;
  }

  /** The corners still to walk through on the current route, ending at its target. */
  get route(): readonly NavPoint[] {
    return this.walker.route;
  }

  /** Queues an intent for the start of the next tick. */
  queue(intent: DetectiveIntent): void {
    this.queued.push(intent);
  }

  /** Applies the queued intents, then walks for one tick. */
  update(): void {
    this.walker.begin();
    for (const intent of this.queued.splice(0)) {
      this.apply(intent);
    }
    this.walker.advance(this.stride);
  }

  private apply(intent: DetectiveIntent): void {
    switch (intent.type) {
      case 'walk-to':
        this.walker.routeTo(intent.target);
        return;
      case 'walk':
        this.walker.walkIn(intent.direction);
        return;
      case 'stop':
        this.walker.stop();
        return;
    }
  }
}
