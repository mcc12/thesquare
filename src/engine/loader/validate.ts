import { validateConversation } from '../dialogue/validate';
import {
  checkPattern,
  createValidator,
  expectClock,
  expectFields,
  expectList,
  expectNumber,
  expectObject,
  expectObjects,
  expectText,
  isFields,
  type Fields,
  type RuleContext,
  type RuleRegistry,
  type Validator,
} from '../events/rules';
import { validateTrigger } from '../events/triggers';
import { legendAreas, legendMarkers, validateMap } from '../nav/map';
import { validateNpc } from '../npc/validate';
import { detectiveId } from '../sim/detective';
import { isFactValue } from '../sim/facts';
import { chooseVariant, describeFlags, flagCombinations } from './resolve';
import type { FlagValues, LevelDefinition } from './types';

const levelFields = [
  'id',
  'seed',
  'time',
  'loop',
  'flags',
  'map',
  'places',
  'travel',
  'facts',
  'factVariants',
  'npcs',
  'triggers',
  'conversations',
  'items',
  'clues',
  'deductions',
];

/** Facts the engine keeps up to date for every NPC, which levels may not set. */
const engineFacts = (npc: string): string[] => [`${npc}.place`, `${npc}.task`];

/**
 * Checks the shape that choosing variants relies on: the lists that hold variant items, and each
 * `ifFlags`. Returns the flags the level uses.
 */
function validateVariantShape(level: Fields, check: Validator): string[] {
  const flags = expectObject(level, check, 'flags', { optional: true }) ?? {};
  const uses: string[] = [];
  expectList(flags, check.at('flags'), 'uses', { optional: true }).forEach((flag, index) => {
    if (typeof flag !== 'string' || flag === '') {
      check.at('flags').error(`uses[${index}]`, 'must be text');
    } else {
      uses.push(flag);
    }
  });

  const expectIfFlags = (item: Fields, nested: Validator, required = false): void => {
    if (item.ifFlags === undefined && !required) return;
    const ifFlags = expectObject(item, nested, 'ifFlags');
    for (const [flag, value] of Object.entries(ifFlags ?? {})) {
      if (!uses.includes(flag)) {
        nested.at('ifFlags').error(flag, 'is not in flags.uses');
      } else if (typeof value !== 'boolean') {
        nested.at('ifFlags').error(flag, 'must be true or false');
      }
    }
  };

  expectObjects(level, check, 'places', (place, nested) => expectIfFlags(place, nested));
  expectObjects(level, check, 'npcs', (npc, nested) => {
    expectIfFlags(npc, nested);
    expectObjects(npc, nested, 'schedule', (entry, inner) => expectIfFlags(entry, inner));
  });
  for (const list of ['triggers', 'conversations', 'items', 'clues', 'deductions']) {
    expectObjects(level, check, list, (item, nested) => expectIfFlags(item, nested), { optional: true });
  }
  expectObject(level, check, 'facts', { optional: true });
  expectObjects(
    level,
    check,
    'factVariants',
    (variant, nested) => {
      expectFields(variant, nested, ['ifFlags', 'facts']);
      expectIfFlags(variant, nested, true);
      expectObject(variant, nested, 'facts');
    },
    { optional: true },
  );
  return uses;
}

/** Reports IDs listed twice, returning the set of IDs. */
function uniqueIds(items: readonly unknown[], check: Validator, label: (index: number) => string): Set<string> {
  const ids = new Set<string>();
  items.forEach((item, index) => {
    const id = isFields(item) ? item.id : undefined;
    if (typeof id !== 'string') return;
    if (ids.has(id)) {
      check.at(label(index)).error('id', `"${id}" is listed twice`);
    }
    ids.add(id);
  });
  return ids;
}

const pathFor = (list: string, items: readonly unknown[]) => (index: number) => {
  const id = isFields(items[index]) ? items[index].id : undefined;
  return typeof id === 'string' && id !== '' ? `${list}.${id}` : `${list}[${index}]`;
};

/** Checks one variant of a level, with every reference resolved against that variant. */
function validateChosen(level: Fields, uses: readonly string[], rules: RuleRegistry<RuleContext>, report: (error: string) => void): void {
  const places = Array.isArray(level.places) ? level.places : [];
  const npcs = Array.isArray(level.npcs) ? level.npcs : [];
  const triggers = Array.isArray(level.triggers) ? level.triggers : [];
  const conversations = Array.isArray(level.conversations) ? level.conversations : [];
  const clues = Array.isArray(level.clues) ? level.clues : [];
  const deductions = Array.isArray(level.deductions) ? level.deductions : [];
  const items = Array.isArray(level.items) ? level.items : [];
  const npcPath = pathFor('npcs', npcs);
  const triggerPath = pathFor('triggers', triggers);
  const conversationPath = pathFor('conversations', conversations);

  const silent = createValidator(rules, () => true, () => {});
  const known = new Map<string, Set<string>>([
    ['place', uniqueIds(places, silent, (index) => `places[${index}]`)],
    ['marker', isFields(level.map) ? legendMarkers(level.map) : new Set<string>()],
    ['npc', uniqueIds(npcs, silent, npcPath)],
    ['flag', new Set(uses)],
    ['item', uniqueIds(items, silent, pathFor('items', items))],
    ['clue', uniqueIds(clues, silent, pathFor('clues', clues))],
    ['note', uniqueIds([...clues, ...deductions], silent, (index) => `notes[${index}]`)],
    [
      'task',
      new Set(
        npcs.flatMap((npc) =>
          isFields(npc) && isFields(npc.tasks) ? Object.keys(npc.tasks).map((task) => `${String(npc.id)}/${task}`) : [],
        ),
      ),
    ],
  ]);
  const check = createValidator(rules, (kind, id) => known.get(kind)?.has(id) ?? false, report);

  expectFields(level, check, levelFields);
  expectText(level, check, 'id');
  if (!(typeof level.seed === 'string' && level.seed !== '') && !(typeof level.seed === 'number' && Number.isFinite(level.seed))) {
    check.error('seed', 'must be a number or text');
  }

  const time = expectObject(level, check, 'time');
  if (time) {
    expectFields(time, check.at('time'), ['start', 'ticksPerMinute']);
    expectClock(time, check.at('time'), 'start');
    expectNumber(time, check.at('time'), 'ticksPerMinute', { min: 1, whole: true });
  }

  const loop = expectObject(level, check, 'loop');
  if (loop) {
    const nested = check.at('loop');
    expectFields(loop, nested, ['endsAfter', 'aftermathMinutes', 'hardLimitMinutes', 'win']);
    const endsAfter = expectList(loop, nested, 'endsAfter');
    if (Array.isArray(loop.endsAfter) && endsAfter.length === 0) {
      nested.error('endsAfter', 'needs at least one event');
    }
    endsAfter.forEach((pattern, index) => checkPattern(pattern, nested, `endsAfter[${index}]`));
    expectNumber(loop, nested, 'aftermathMinutes', { min: 0 });
    expectNumber(loop, nested, 'hardLimitMinutes', { min: 1 });
    const win = expectList(loop, nested, 'win');
    if (Array.isArray(loop.win) && win.length === 0) {
      nested.error('win', 'needs at least one condition');
    }
    win.forEach((spec, index) => nested.condition(spec, `win[${index}]`));
  }

  const flags = expectObject(level, check, 'flags', { optional: true });
  if (flags) {
    expectFields(flags, check.at('flags'), ['uses', 'exports']);
    const exports = expectObject(flags, check.at('flags'), 'exports', { optional: true });
    for (const [flag, conditions] of Object.entries(exports ?? {})) {
      const nested = check.at('flags').at('exports');
      if (!Array.isArray(conditions) || conditions.length === 0) {
        nested.error(flag, 'must be a list of at least one condition');
      } else {
        conditions.forEach((spec, index) => nested.condition(spec, `${flag}[${index}]`));
      }
    }
  }

  const map = expectObject(level, check, 'map', { optional: true });
  if (map) {
    validateMap(map, check.at('map'));
  }
  const areas = map ? legendAreas(map) : undefined;

  uniqueIds(places, check, (index) => `places[${index}]`);
  expectObjects(level, check, 'places', (place, nested) => {
    expectFields(place, nested, ['id']);
    expectText(place, nested, 'id');
    if (areas && typeof place.id === 'string' && place.id !== '' && !areas.has(place.id)) {
      nested.error('id', `no area "${place.id}" on the map`);
    }
  });

  const travel = expectObject(level, check, 'travel');
  if (travel) {
    const nested = check.at('travel');
    expectFields(travel, nested, ['defaultMinutes', 'routes']);
    expectNumber(travel, nested, 'defaultMinutes', { min: 0 });
    const seen = new Set<string>();
    expectObjects(
      travel,
      nested,
      'routes',
      (route, inner) => {
        expectFields(route, inner, ['from', 'to', 'minutes']);
        expectText(route, inner, 'from', { kind: 'place' });
        expectText(route, inner, 'to', { kind: 'place' });
        expectNumber(route, inner, 'minutes', { min: 0 });
        const key = [String(route.from), String(route.to)].sort().join('\n');
        if (seen.has(key)) {
          inner.error('to', `the route between ${String(route.from)} and ${String(route.to)} is listed twice`);
        }
        seen.add(key);
      },
      { optional: true },
    );
  }

  const reserved = new Set([...(known.get('npc') ?? [])].flatMap(engineFacts).concat(`${detectiveId}.place`));
  for (const [key, value] of Object.entries(isFields(level.facts) ? level.facts : {})) {
    if (reserved.has(key)) {
      check.at('facts').error(key, 'is set by the engine');
    } else if (!isFactValue(value)) {
      check.at('facts').error(key, 'must be text, a finite number, true, false or null');
    }
  }

  uniqueIds(npcs, check, npcPath);
  npcs.forEach((npc, index) => {
    if (!isFields(npc)) return;
    const nested = check.at(npcPath(index));
    if (typeof npc.id === 'string' && known.get('place')?.has(npc.id)) {
      nested.error('id', `"${npc.id}" is also a place`);
    } else if (npc.id === detectiveId) {
      nested.error('id', `"${detectiveId}" is the player`);
    }
    validateNpc(npc, nested);
  });

  uniqueIds(triggers, check, triggerPath);
  triggers.forEach((trigger, index) => {
    if (isFields(trigger)) {
      validateTrigger(trigger, check.at(triggerPath(index)));
    }
  });

  uniqueIds(conversations, check, conversationPath);
  conversations.forEach((conversation, index) => {
    if (isFields(conversation)) {
      validateConversation(conversation, check.at(conversationPath(index)));
    }
  });

  uniqueIds(items, check, pathFor('items', items));
  items.forEach((item, index) => {
    if (!isFields(item)) return;
    const nested = check.at(pathFor('items', items)(index));
    expectFields(item, nested, ['id', 'name']);
    expectText(item, nested, 'id');
    expectText(item, nested, 'name');
  });

  validateNotes(clues, deductions, check);
}

/** Checks clues and deductions: unique IDs, and every deduction reachable from the clues. */
function validateNotes(clues: readonly unknown[], deductions: readonly unknown[], check: Validator): void {
  const clueIds = uniqueIds(clues, check, pathFor('clues', clues));
  const deductionPath = pathFor('deductions', deductions);
  const deductionIds = uniqueIds(deductions, check, deductionPath);
  clues.forEach((clue, index) => {
    if (!isFields(clue)) return;
    const nested = check.at(pathFor('clues', clues)(index));
    expectFields(clue, nested, ['id', 'text']);
    expectText(clue, nested, 'id');
    expectText(clue, nested, 'text');
  });

  const needs = new Map<string, string[]>();
  deductions.forEach((deduction, index) => {
    if (!isFields(deduction)) return;
    const nested = check.at(deductionPath(index));
    expectFields(deduction, nested, ['id', 'text', 'needs']);
    expectText(deduction, nested, 'id');
    expectText(deduction, nested, 'text');
    if (typeof deduction.id === 'string' && clueIds.has(deduction.id)) {
      nested.error('id', `"${deduction.id}" is also a clue`);
    }
    const list = expectList(deduction, nested, 'needs');
    if (Array.isArray(deduction.needs) && list.length === 0) {
      nested.error('needs', 'needs at least one clue');
    }
    list.forEach((key, at) => {
      if (typeof key !== 'string' || (!clueIds.has(key) && !deductionIds.has(key))) {
        nested.error(`needs[${at}]`, `no clue or deduction "${String(key)}"`);
      }
    });
    if (typeof deduction.id === 'string') {
      needs.set(deduction.id, list.filter((key): key is string => typeof key === 'string'));
    }
  });

  const held = new Set(clueIds);
  for (let found = true; found; ) {
    found = false;
    for (const [id, list] of needs) {
      if (!held.has(id) && list.every((key) => held.has(key))) {
        held.add(id);
        found = true;
      }
    }
  }
  deductions.forEach((deduction, index) => {
    const id = isFields(deduction) ? deduction.id : undefined;
    const list = typeof id === 'string' ? needs.get(id) : undefined;
    // Missing clues are reported above; what is left is deductions that depend on each other.
    if (list?.every((key) => clueIds.has(key) || deductionIds.has(key)) && !held.has(id as string)) {
      check.at(deductionPath(index)).error('needs', 'can never be reached');
    }
  });
}

/**
 * The flags that decide whether an error appears: those with the same value in every combination
 * showing it, if they pick out exactly those combinations. Otherwise the first such combination.
 */
function describeWhere(seenIn: readonly FlagValues[], combinations: readonly FlagValues[]): string {
  const fixed = Object.fromEntries(
    Object.entries(seenIn[0]).filter(([flag, value]) => seenIn.every((flags) => flags[flag] === value)),
  );
  const matching = combinations.filter((flags) => Object.entries(fixed).every(([flag, value]) => flags[flag] === value));
  return describeFlags(matching.length === seenIn.length ? fixed : seenIn[0]);
}

/**
 * Checks a level for authoring errors before play, returning them as `path: message`. Every
 * combination of the flags it uses is checked; an error found only in some is prefixed with the
 * flags that cause it, such as `with salAlive=false: `.
 */
export function validateLevel<C extends RuleContext>(level: unknown, rules: RuleRegistry<C>): string[] {
  if (!isFields(level)) {
    return ['level: must be an object'];
  }
  const errors: string[] = [];
  const registry = rules as unknown as RuleRegistry<RuleContext>;
  const uses = validateVariantShape(level, createValidator(registry, () => true, (error) => void errors.push(error)));
  if (errors.length > 0) {
    return errors;
  }

  const combinations = flagCombinations(uses);
  const found = new Map<string, FlagValues[]>();
  for (const flags of combinations) {
    const chosen = chooseVariant(level as unknown as LevelDefinition, flags) as unknown as Fields;
    validateChosen(chosen, uses, registry, (error) => {
      const seenIn = found.get(error) ?? [];
      if (seenIn.at(-1) !== flags) {
        seenIn.push(flags);
      }
      found.set(error, seenIn);
    });
  }
  return [...found].map(([error, seenIn]) =>
    seenIn.length === combinations.length ? error : `with ${describeWhere(seenIn, combinations)}: ${error}`,
  );
}
