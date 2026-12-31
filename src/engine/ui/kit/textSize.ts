/** The player's text size, applied to everything drawn as text. */

let scale = 1;
const listeners: (() => void)[] = [];

export const fontSize = (base: number): number => Math.round(base * scale);

export function setTextScale(next: number): void {
  if (next === scale) return;
  scale = next;
  for (const listener of listeners) listener();
}

export function onTextScale(listener: () => void): void {
  listeners.push(listener);
}
