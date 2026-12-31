import { expectText, type RuleRegistry, type RuleSpec, type Validator } from '../events/rules';
import type { NpcRuleContext } from './types';

function validateNpcTask(spec: RuleSpec, check: Validator): void {
  expectText(spec, check, 'npc', { kind: 'npc' });
  expectText(spec, check, 'task');
  const { npc, task } = spec;
  if (typeof npc === 'string' && typeof task === 'string' && task !== '' && check.knows('npc', npc) && !check.knows('task', `${npc}/${task}`)) {
    check.error('task', `${npc} has no task "${task}"`);
  }
}

/**
 * Adds the effects that steer NPCs:
 * - `npc-add-task {npc, task}` queues a task, such as a chat that makes the grocer late
 * - `npc-cancel-task {npc, task}` drops a task and its remaining schedule entries for this loop
 */
export function defineNpcRules<C extends NpcRuleContext>(rules: RuleRegistry<C>): RuleRegistry<C> {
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
