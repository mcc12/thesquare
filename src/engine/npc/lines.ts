import type { GameEvent } from '../events/events';
import type { Tick } from '../sim/time';

export interface SaidLine {
  readonly npc: string;
  /** A message ID. */
  readonly line: string;
}

/** What each NPC said last, among those said in the last `ticks`, from an event log in tick order. */
export function recentLines(log: readonly GameEvent[], now: Tick, ticks: Tick): SaidLine[] {
  const lines = new Map<string, string>();
  for (let index = log.length - 1; index >= 0 && log[index].tick > now - ticks; index--) {
    const { type, payload } = log[index];
    if (type === 'npc-said' && !lines.has(String(payload.npc))) {
      lines.set(String(payload.npc), String(payload.line));
    }
  }
  return [...lines].map(([npc, line]) => ({ npc, line }));
}
