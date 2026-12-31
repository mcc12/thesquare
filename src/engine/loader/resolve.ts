import { parseMap } from '../nav/map';
import type { TravelTime } from '../npc/types';
import { createTimeScale } from '../sim/time';
import type { FlagValues, LevelDefinition, ResolvedLevel, TravelSettings, Variant } from './types';

/** Every combination of values for `flags`, starting with all true. */
export function flagCombinations(flags: readonly string[]): FlagValues[] {
  const combinations: FlagValues[] = [];
  for (let index = 0; index < 2 ** flags.length; index++) {
    combinations.push(Object.fromEntries(flags.map((flag, bit) => [flag, ((index >> (flags.length - 1 - bit)) & 1) === 0])));
  }
  return combinations;
}

export function describeFlags(flags: FlagValues): string {
  return Object.entries(flags)
    .map(([flag, value]) => `${flag}=${value}`)
    .join(', ');
}

const applies = (item: Variant, flags: FlagValues): boolean =>
  Object.entries(item.ifFlags ?? {}).every(([flag, value]) => flags[flag] === value);

/** The items that apply with these flags, without their `ifFlags`. */
function choose<T extends Variant>(items: readonly T[], flags: FlagValues): T[] {
  return items
    .filter((item) => applies(item, flags))
    .map((item) => {
      const { ifFlags: _ifFlags, ...rest } = item;
      return rest as T;
    });
}

/**
 * The level as it is with these flags: variant items chosen, `ifFlags` removed, and matching
 * `factVariants` merged into `facts`. Still level data, so it can be validated.
 */
export function chooseVariant(level: LevelDefinition, flags: FlagValues): Omit<LevelDefinition, 'factVariants'> {
  const { factVariants, ...rest } = level;
  const facts = Object.assign(
    {},
    level.facts,
    ...(factVariants ?? []).filter((variant) => applies(variant, flags)).map((variant) => variant.facts),
  );
  return {
    ...rest,
    places: choose(level.places, flags),
    facts,
    npcs: choose(level.npcs, flags).map((npc) => ({ ...npc, schedule: choose(npc.schedule, flags) })),
    triggers: choose(level.triggers ?? [], flags),
    conversations: choose(level.conversations ?? [], flags),
    items: choose(level.items ?? [], flags),
    clues: choose(level.clues ?? [], flags),
    deductions: choose(level.deductions ?? [], flags),
  };
}

/** Resolves a valid level for a set of flags. Use `loadLevel` to validate first. */
export function resolveLevel(level: LevelDefinition, flags: FlagValues): ResolvedLevel {
  const chosen = chooseVariant(level, flags);
  return {
    id: chosen.id,
    seed: chosen.seed,
    time: createTimeScale(chosen.time.start, chosen.time.ticksPerMinute),
    loop: chosen.loop,
    flags,
    exports: chosen.flags?.exports ?? {},
    map: chosen.map && parseMap(chosen.map),
    places: chosen.places.map((place) => place.id),
    travel: chosen.travel,
    facts: chosen.facts ?? {},
    npcs: chosen.npcs,
    triggers: chosen.triggers ?? [],
    conversations: chosen.conversations ?? [],
    items: chosen.items ?? [],
    clues: chosen.clues ?? [],
    deductions: chosen.deductions ?? [],
  };
}

/** Looks up travel times. Staying put takes no time. */
export function travelTime(travel: TravelSettings): TravelTime {
  const routes = new Map<string, number>();
  for (const route of travel.routes ?? []) {
    routes.set(`${route.from}\n${route.to}`, route.minutes);
    routes.set(`${route.to}\n${route.from}`, route.minutes);
  }
  return (from, to) => (from === to ? 0 : (routes.get(`${from}\n${to}`) ?? travel.defaultMinutes));
}
