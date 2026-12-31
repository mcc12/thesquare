import type { DetectiveIntent, Direction } from '../sim/detective';

/** Keys by physical position, so German QWERTZ and other layouts work the same. */
const walkKeys: Record<string, readonly [forward: number, right: number]> = {
  KeyW: [1, 0],
  ArrowUp: [1, 0],
  KeyS: [-1, 0],
  ArrowDown: [-1, 0],
  KeyA: [0, -1],
  ArrowLeft: [0, -1],
  KeyD: [0, 1],
  ArrowRight: [0, 1],
};
const still: Direction = { x: 0, z: 0 };

export const isWalkKey = (code: string): boolean => Object.hasOwn(walkKeys, code);

/**
 * Turns held WASD and arrow keys into walking intents, relative to where the camera looks. It
 * only speaks when the direction changes, so a clicked route isn't cancelled by idle keys.
 */
export class WalkKeys {
  private readonly held = new Set<string>();
  private sent = still;
  private world: object | null = null;

  press(code: string): void {
    if (isWalkKey(code)) this.held.add(code);
  }

  release(code: string): void {
    this.held.delete(code);
  }

  /** Lets go of every key, such as when the window loses focus and misses the releases. */
  clear(): void {
    this.held.clear();
  }

  /**
   * The intent to send this frame, or null when nothing changed. `forward` is the way the camera
   * looks across the ground, and `world` lets a new loop hear keys that are still held.
   */
  intent(forward: Direction, world: object): DetectiveIntent | null {
    if (world !== this.world) {
      this.world = world;
      this.sent = still;
    }
    const direction = this.direction(forward);
    if (Math.abs(direction.x - this.sent.x) < 1e-3 && Math.abs(direction.z - this.sent.z) < 1e-3) return null;
    this.sent = direction;
    return { type: 'walk', direction };
  }

  private direction(forward: Direction): Direction {
    let ahead = 0;
    let right = 0;
    for (const code of this.held) {
      ahead += walkKeys[code][0];
      right += walkKeys[code][1];
    }
    // Two keys for the same way count once.
    ahead = Math.sign(ahead);
    right = Math.sign(right);
    const x = forward.x * ahead - forward.z * right;
    const z = forward.z * ahead + forward.x * right;
    const length = Math.hypot(x, z);
    return length > 1e-6 ? { x: x / length, z: z / length } : still;
  }
}
