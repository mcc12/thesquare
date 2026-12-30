import { describe, expect, it } from 'vitest';

import { InputKindTracker, type PointerSource } from './inputKind';

function fakeWindow(coarse: boolean) {
  let onPointerDown: (event: { pointerType: string }) => void = () => {};
  const source: PointerSource = {
    matchMedia: (query) => ({ matches: coarse && query === '(pointer: coarse)' }),
    addEventListener: (_type, listener) => {
      onPointerDown = listener;
    },
  };
  return { source, press: (pointerType: string) => onPointerDown({ pointerType }) };
}

describe('InputKindTracker', () => {
  it('starts from the primary pointer', () => {
    expect(new InputKindTracker(fakeWindow(true).source).kind).toBe('touch');
    expect(new InputKindTracker(fakeWindow(false).source).kind).toBe('mouse');
  });

  it('follows the last pointer used, treating pens as touch, and reports only changes', () => {
    const window = fakeWindow(false);
    const tracker = new InputKindTracker(window.source);
    const heard: string[] = [];
    tracker.onChange((kind) => heard.push(kind));

    window.press('mouse');
    window.press('touch');
    window.press('pen');
    window.press('mouse');

    expect(heard).toEqual(['touch', 'mouse']);
  });
});
