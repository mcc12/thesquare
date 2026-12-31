/** How far a pointer may wander and still count as a tap, in CSS pixels. */
export const tapSlop = { mouse: 6, touch: 12 };
export const slopFor = (pointerType: string): number => (pointerType === 'mouse' ? tapSlop.mouse : tapSlop.touch);

interface Press {
  readonly x: number;
  readonly y: number;
  readonly slop: number;
  tap: boolean;
}

/**
 * Tells a click or tap apart from a drag by how far the pointer moved, even if it came back.
 * Any second finger means a pinch, so neither pointer counts as a tap.
 */
export class TapTracker {
  private readonly presses = new Map<number, Press>();

  down(id: number, x: number, y: number, pointerType: string): void {
    const alone = this.presses.size === 0;
    for (const press of this.presses.values()) press.tap = false;
    this.presses.set(id, { x, y, slop: slopFor(pointerType), tap: alone });
  }

  move(id: number, x: number, y: number): void {
    const press = this.presses.get(id);
    if (press && Math.hypot(x - press.x, y - press.y) > press.slop) press.tap = false;
  }

  /** Lifts a pointer, returning where it was pressed if that was a tap. */
  up(id: number, x: number, y: number): { x: number; y: number } | null {
    this.move(id, x, y);
    const press = this.presses.get(id);
    this.presses.delete(id);
    return press?.tap ? { x: press.x, y: press.y } : null;
  }

  cancel(id: number): void {
    this.presses.delete(id);
  }
}
