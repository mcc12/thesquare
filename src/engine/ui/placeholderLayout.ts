const clamp = (min: number, value: number, max: number): number => Math.min(max, Math.max(min, value));

export interface PlaceholderHudLayout {
  /** Gap from the top-left corner of the screen to the hint, in CSS pixels. */
  margin: number;
  hintSize: number;
}

/** Sizes for the controls hint. Short landscape phones use the height, so it doesn't crowd the scene. */
export function placeholderHudLayout(width: number, height: number): PlaceholderHudLayout {
  return {
    margin: clamp(12, Math.min(width, height * 1.5) * 0.025, 32),
    hintSize: clamp(13, width * 0.015, 16),
  };
}
