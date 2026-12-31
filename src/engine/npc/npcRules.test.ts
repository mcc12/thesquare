import { describe, expect, it } from 'vitest';

import { defineCoreRules } from '../events/coreRules';
import { RuleRegistry } from '../events/rules';
import { recordingValidator } from '../events/testSupport';
import { defineNpcRules } from './npcRules';
import type { NpcRuleContext } from './types';

describe('NPC rules', () => {
  it('checks that the NPC and its task exist', () => {
    const rules = defineNpcRules(defineCoreRules(new RuleRegistry<NpcRuleContext>()));
    const check = recordingValidator(rules, { npc: ['grocer'], task: ['grocer/chat'] });

    check.effect({ type: 'npc-add-task', npc: 'grocer', task: 'chat' });
    check.effect({ type: 'npc-add-task', npc: 'ghost', task: 'chat' });
    check.effect({ type: 'npc-cancel-task', npc: 'grocer', task: 'dance' });
    check.effect({ type: 'npc-cancel-task', npc: 'grocer' });

    expect(check.errors).toEqual(['npc: no npc "ghost"', 'task: grocer has no task "dance"', 'task: must be text']);
  });
});
