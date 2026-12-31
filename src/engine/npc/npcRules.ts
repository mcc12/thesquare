import { expectText, type RuleRegistry, type RuleSpec, type Validator } from '../events/rules';
import { detectiveId } from '../sim/detective';
import type { NpcRuleContext } from './types';

function validateNpcTask(spec: RuleSpec, check: Validator): void {
  expectText(spec, check, 'npc', { kind: 'npc' });
  expectText(spec, check, 'task');
  const { npc, task } = spec;
  if (typeof npc === 'string' && typeof task === 'string' && task !== '' && check.knows('npc', npc) && !check.knows('task', `${npc}/${task}`)) {
    check.error('task', `${npc} has no task "${task}"`);
  }
}

function validatePerson(spec: RuleSpec, check: Validator, param: string): void {
  const id = spec[param];
  if (id !== detectiveId) {
    expectText(spec, check, param, { kind: 'npc' });
  }
}

/**
 * Adds the rules about NPCs:
 * - condition `sees {by, who}`: one person can see another, either an NPC or the detective
 * - effect `npc-add-task {npc, task}` queues a task, such as a chat that makes the grocer late
 * - effect `npc-cancel-task {npc, task}` drops a task and its remaining schedule entries for this loop
 */
export function defineNpcRules<C extends NpcRuleContext>(rules: RuleRegistry<C>): RuleRegistry<C> {
  rules.defineCondition('sees', {
    params: ['by', 'who'],
    test: (spec, context) => context.senses.sees(spec.by as string, spec.who as string),
    validate(spec, check) {
      validatePerson(spec, check, 'by');
      validatePerson(spec, check, 'who');
    },
  });

  rules.defineEffect('npc-add-task', {
    params: ['npc', 'task'],
    apply: (spec, context) => void context.npcs.addTask(spec.npc as string, spec.task as string, context.cause),
    validate: validateNpcTask,
  });

  rules.defineEffect('npc-cancel-task', {
    params: ['npc', 'task'],
    apply: (spec, context) => void context.npcs.cancelTask(spec.npc as string, spec.task as string, context.cause),
    validate: validateNpcTask,
  });

  return rules;
}
