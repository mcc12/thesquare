/** How the player is pointing, so prompts can say "Click" or "Tap". Pens count as touch. */
export type InputKind = 'mouse' | 'touch';

/** The parts of `window` the tracker needs, so tests can pass a fake. */
export interface PointerSource {
  matchMedia(query: string): { matches: boolean };
  addEventListener(
    type: 'pointerdown',
    listener: (event: { pointerType: string }) => void,
    options: AddEventListenerOptions,
  ): void;
}

/** Starts from the device's primary pointer, then follows whichever pointer was used last (for touch laptops). */
export class InputKindTracker {
  private readonly listeners = new Set<(kind: InputKind) => void>();
  private current: InputKind;

  constructor(source: PointerSource = window) {
    this.current = source.matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse';
    source.addEventListener('pointerdown', (event) => this.set(event.pointerType === 'mouse' ? 'mouse' : 'touch'), {
      capture: true,
      passive: true,
    });
  }

  get kind(): InputKind {
    return this.current;
  }

  /** Calls `listener` after every change. Returns a function that stops listening. */
  onChange(listener: (kind: InputKind) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private set(kind: InputKind): void {
    if (kind === this.current) {
      return;
    }
    this.current = kind;
    for (const listener of this.listeners) {
      listener(kind);
    }
  }
}
