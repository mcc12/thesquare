import type { GameEvent } from '../events/events';
import type { Tick } from '../sim/time';

export interface HeardLine {
  readonly from: string;
  /** A message ID. */
  readonly line: string;
}

/**
 * The line `listener` last heard from each speaker, among those in the last `ticks`, from an
 * event log in tick order.
 */
export function recentLines(log: readonly GameEvent[], listener: string, now: Tick, ticks: Tick): HeardLine[] {
  const lines = new Map<string, string>();
  for (let index = log.length - 1; index >= 0 && log[index].tick > now - ticks; index--) {
    const { type, payload } = log[index];
    const from = String(payload.from);
    if (type === 'heard' && payload.by === listener && payload.line !== undefined && !lines.has(from)) {
      lines.set(from, String(payload.line));
    }
  }
  return [...lines].map(([from, line]) => ({ from, line }));
}
