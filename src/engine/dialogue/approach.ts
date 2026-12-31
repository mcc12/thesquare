import type { ResolvedLevel } from '../loader/types';
import type { NavPoint } from '../nav/path';
import { approachRange } from '../npc/controller';
import type { Tick } from '../sim/time';
import type { World } from '../sim/world';
import { canTalk } from './conversation';

/** Walks the detective up to someone they tapped, following if they move, so they can talk. */
export class Approach {
  private target: { readonly npc: string; aim: NavPoint | null; sentAt: Tick } | null = null;

  get active(): boolean {
    return this.target !== null;
  }

  start(npc: string): void {
    this.target = { npc, aim: null, sentAt: 0 };
  }

  cancel(): void {
    this.target = null;
  }

  /**
   * Call every frame. Returns the NPC once the detective is close enough to talk to them; gives up
   * if they leave or can't be reached.
   */
  update(level: ResolvedLevel, world: World): string | null {
    const target = this.target;
    const { detective } = world;
    const body = target && world.npcs.body(target.npc);
    if (!target || !detective || !body) {
      this.cancel();
      return null;
    }
    const spot = body.position;
    const moved = !target.aim || target.aim.level !== spot.level || (target.aim.x - spot.x) ** 2 + (target.aim.z - spot.z) ** 2 > 0.25;
    // Once a walk has had a tick to start, standing still means it has finished.
    const arrived = target.aim !== null && world.elapsed > target.sentAt && !detective.moving;
    const close = canTalk(level, world, target.npc) && (arrived || distance(detective.position, spot) <= approachRange);
    if (close) {
      this.cancel();
      world.input({ type: 'stop' });
      return target.npc;
    }
    if (moved) {
      target.aim = spot;
      target.sentAt = world.elapsed;
      world.input({ type: 'walk-to', target: spot });
    } else if (arrived) {
      this.cancel();
    }
    return null;
  }
}

const distance = (a: NavPoint, b: NavPoint): number => (a.level === b.level ? Math.hypot(a.x - b.x, a.z - b.z) : Infinity);
