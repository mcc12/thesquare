const clamp = (min: number, value: number, max: number): number => Math.min(max, Math.max(min, value));

export interface PlaceholderHudLayout {
  /** Gap from the top-left corner of the screen to the title, in CSS pixels. */
  margin: number;
  titleSize: number;
  hintSize: number;
}

/** Sizes for the placeholder title and hint. Short landscape phones use the height so the heading doesn't crowd the scene. */
export function placeholderHudLayout(width: number, height: number): PlaceholderHudLayout {
  return {
    margin: clamp(24, Math.min(width, height * 1.5) * 0.05, 64),
    titleSize: clamp(40, Math.min(width * 0.07, height * 0.11), 96),
    hintSize: clamp(13, width * 0.015, 16),
  };
}
