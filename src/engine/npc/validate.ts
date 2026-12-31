import {
  expectClock,
  expectFields,
  expectList,
  expectNumber,
  expectObject,
  expectObjects,
  expectOneOf,
  expectPattern,
  expectText,
  isFields,
  type Fields,
  type Validator,
} from '../events/rules';
import { detectiveId } from '../sim/detective';
import { hats, type StepKind } from './types';

const stepFields: Readonly<Record<StepKind, readonly string[]>> = {
  go: ['to'],
  approach: ['who', 'timeoutMinutes'],
  enter: ['at'],
  exit: [],
  wait: ['minutes'],
  'wait-until': ['condition', 'timeoutMinutes'],
  use: ['target', 'minutes', 'timeoutMinutes'],
  reserve: ['target', 'timeoutMinutes'],
  release: ['target'],
  say: ['line', 'to'],
  effects: ['effects'],
};
const stepKinds = Object.keys(stepFields) as StepKind[];

function expectTask(spec: Fields, check: Validator, param: string, npc: string): void {
  const task = spec[param];
  if (typeof task !== 'string' || task === '') {
    check.error(param, 'must be text');
  } else if (!check.knows('task', `${npc}/${task}`)) {
    check.error(param, `${npc} has no task "${task}"`);
  }
}

/** Checks where an NPC starts or goes: a place, or on a map a marker. */
function expectSpot(spec: Fields, check: Validator, param: string): void {
  const spot = spec[param];
  if (typeof spot !== 'string' || spot === '') {
    check.error(param, 'must be text');
  } else if (!check.knows('place', spot) && !check.knows('marker', spot)) {
    check.error(param, `no place "${spot}"`);
  }
}

function validateStep(step: Fields, check: Validator): void {
  expectOneOf(step, check, 'do', stepKinds);
  const kind = step.do as StepKind;
  if (!stepKinds.includes(kind)) {
    return;
  }
  expectFields(step, check, ['do', ...stepFields[kind]]);
  const minutes = { min: 0 };
  const timeout = { optional: true, min: 0 };
  switch (kind) {
    case 'go':
      expectSpot(step, check, 'to');
      break;
    case 'approach':
      if (step.who !== detectiveId) {
        expectText(step, check, 'who', { kind: 'npc' });
      }
      expectNumber(step, check, 'timeoutMinutes', timeout);
      break;
    case 'enter':
      expectSpot(step, check, 'at');
      break;
    case 'wait':
      expectNumber(step, check, 'minutes', minutes);
      break;
    case 'wait-until':
      check.condition(step.condition, 'condition');
      expectNumber(step, check, 'timeoutMinutes', timeout);
      break;
    case 'use':
      expectText(step, check, 'target');
      expectNumber(step, check, 'minutes', minutes);
      expectNumber(step, check, 'timeoutMinutes', timeout);
      break;
    case 'reserve':
      expectText(step, check, 'target');
      expectNumber(step, check, 'timeoutMinutes', timeout);
      break;
    case 'release':
      expectText(step, check, 'target');
      break;
    case 'say':
      expectText(step, check, 'line');
      expectText(step, check, 'to', { optional: true });
      break;
    case 'effects':
      expectList(step, check, 'effects').forEach((effect, index) => check.effect(effect, `effects[${index}]`));
      break;
  }
}

function validateTask(npc: string, name: string, task: Fields, check: Validator): void {
  expectFields(task, check, ['priority', 'steps', 'preconditions', 'onInterrupt', 'onFail', 'deadline']);
  expectNumber(task, check, 'priority');
  expectObjects(task, check, 'steps', validateStep);
  expectList(task, check, 'preconditions', { optional: true }).forEach((spec, index) =>
    check.condition(spec, `preconditions[${index}]`),
  );
  expectOneOf(task, check, 'onInterrupt', ['resume', 'restart', 'abandon'], { optional: true });
  if (task.onFail === name) {
    check.error('onFail', 'cannot fall back to the same task');
  } else if (task.onFail !== undefined) {
    expectTask(task, check, 'onFail', npc);
  }
  expectClock(task, check, 'deadline', { optional: true });
}

function validateScheduleEntry(npc: string, entry: Fields, check: Validator): void {
  expectFields(entry, check, ['task', 'at', 'after']);
  expectTask(entry, check, 'task', npc);
  if ((entry.at === undefined) === (entry.after === undefined)) {
    check.error('at', 'needs either "at" (a time) or "after" (an event), not both');
  } else if (entry.at !== undefined) {
    expectClock(entry, check, 'at');
  } else {
    const after = expectObject(entry, check, 'after');
    if (after) {
      const nested = check.at('after');
      expectFields(after, nested, ['event', 'minutes']);
      expectPattern(after, nested, 'event');
      expectNumber(after, nested, 'minutes', { optional: true, min: 0 });
    }
  }
}

/**
 * Checks an NPC from level data. The caller checks that IDs are unique and supplies a validator
 * that knows the level's places and `<npc>/<task>` IDs.
 */
export function validateNpc(npc: Fields, check: Validator): void {
  expectFields(npc, check, ['id', 'place', 'look', 'tasks', 'schedule']);
  expectText(npc, check, 'id');
  const look = expectObject(npc, check, 'look', { optional: true });
  if (look) {
    const nested = check.at('look');
    expectFields(look, nested, ['coat', 'hat']);
    expectNumber(look, nested, 'coat', { min: 0, max: 0xffffff, whole: true });
    expectOneOf(look, nested, 'hat', hats, { optional: true });
  }
  if (npc.place !== null) {
    expectSpot(npc, check, 'place');
  }
  const id = typeof npc.id === 'string' ? npc.id : '?';
  const tasks = expectObject(npc, check, 'tasks');
  for (const [name, task] of Object.entries(tasks ?? {})) {
    if (isFields(task)) {
      validateTask(id, name, task, check.at('tasks').at(name));
    } else {
      check.at('tasks').error(name, 'must be an object');
    }
  }
  expectObjects(npc, check, 'schedule', (entry, nested) => validateScheduleEntry(id, entry, nested));
}
