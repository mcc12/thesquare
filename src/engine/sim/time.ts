/** Simulation ticks per real second (technical spec section 5). */
export const ticksPerSecond = 10;

/** A moment in the loop, counted in ticks from its start. Tick 0 is the loop's first moment. */
export type Tick = number;

/** How a level's ticks map onto the story's clock. */
export interface TimeScale {
  /** Clock time when the loop starts, in minutes after midnight. 23:00 is 1380. */
  readonly startMinute: number;
  /** Ticks in one game minute. Level 1 uses 100, so a game minute lasts 10 real seconds. */
  readonly ticksPerMinute: number;
}

const minutesPerDay = 24 * 60;
const clockPattern = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Whether `text` is a 24-hour clock time such as `23:05`. */
export function isClockTime(text: unknown): text is string {
  return typeof text === 'string' && clockPattern.test(text);
}

/** Minutes after midnight for a 24-hour clock time such as `23:05`. */
export function parseClock(text: string): number {
  const match = clockPattern.exec(text);
  if (!match) {
    throw new Error(`"${text}" is not a 24-hour clock time like "23:05"`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Formats minutes after midnight as a 24-hour clock time, wrapping past midnight. */
export function formatClock(minuteOfDay: number): string {
  const minute = ((Math.floor(minuteOfDay) % minutesPerDay) + minutesPerDay) % minutesPerDay;
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

export function createTimeScale(start: string, ticksPerMinute: number): TimeScale {
  if (!Number.isInteger(ticksPerMinute) || ticksPerMinute <= 0) {
    throw new Error(`Ticks per minute must be a positive whole number, not ${ticksPerMinute}`);
  }
  return { startMinute: parseClock(start), ticksPerMinute };
}

/** Converts game minutes to ticks, rounded to the nearest tick. */
export function minutesToTicks(scale: TimeScale, minutes: number): Tick {
  return Math.round(minutes * scale.ticksPerMinute);
}

export function ticksToMinutes(scale: TimeScale, ticks: Tick): number {
  return ticks / scale.ticksPerMinute;
}

/** Converts real seconds to ticks, for limits set in real time. */
export function secondsToTicks(seconds: number): Tick {
  return Math.round(seconds * ticksPerSecond);
}

/**
 * The tick at which the clock shows `clock`. Times before the start belong to the next day,
 * so a loop starting at 23:00 reaches 00:04 after 64 game minutes.
 */
export function clockToTick(scale: TimeScale, clock: string): Tick {
  const minutesAfterStart = (parseClock(clock) - scale.startMinute + minutesPerDay) % minutesPerDay;
  return minutesAfterStart * scale.ticksPerMinute;
}

/** The clock time shown at `tick`, to the minute. */
export function tickToClock(scale: TimeScale, tick: Tick): string {
  return formatClock(scale.startMinute + Math.floor(tick / scale.ticksPerMinute));
}
