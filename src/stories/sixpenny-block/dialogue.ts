import type { ConversationDefinition } from '../../engine/dialogue/types';

/**
 * What the detective can talk about in Level 1. Line IDs are in this story's `dialogue.ftl`.
 * Options that need notebook entries are how knowledge from earlier loops becomes power.
 */
export const dialogue: readonly ConversationDefinition[] = [
  {
    id: 'eddie',
    with: 'eddie',
    start: 'hello',
    nodes: {
      hello: {
        line: 'eddie-hello',
        options: [
          { text: 'say-ask-barrels', next: 'barrels' },
          {
            text: 'say-introduce',
            when: [{ type: 'fact', key: 'eddie.introduced', equals: false }],
            effects: [{ type: 'set-fact', key: 'eddie.introduced', value: true }],
            next: 'introduce',
          },
          {
            text: 'say-warn-eddie',
            needs: ['lou-swap'],
            when: [{ type: 'fact', key: 'eddie.warned', equals: false }],
            effects: [
              { type: 'set-fact', key: 'eddie.warned', value: true },
              { type: 'npc-add-task', npc: 'eddie', task: 'guard-truck' },
            ],
            next: 'warned',
          },
          {
            text: 'say-coffee-eddie',
            when: [{ type: 'fact', key: 'eddie.place', equals: 'diner' }],
            minutes: 3,
            next: 'coffee',
          },
        ],
      },
      barrels: { line: 'eddie-barrels' },
      introduce: { line: 'eddie-introduce' },
      warned: { line: 'eddie-warned' },
      coffee: { line: 'eddie-coffee-chat' },
    },
  },
  {
    id: 'doyle',
    with: 'doyle',
    start: 'hello',
    nodes: {
      hello: {
        line: 'doyle-hello',
        options: [
          { text: 'say-quiet-night', next: 'quiet' },
          { text: 'say-just-the-stock', needs: ['doyle-stock'], next: 'stock' },
          {
            text: 'say-warn-doyle',
            needs: ['lou-bomb'],
            when: [{ type: 'fact', key: 'doyle.doubts', equals: false }],
            effects: [{ type: 'set-fact', key: 'doyle.doubts', value: true }],
            next: 'doubts',
          },
        ],
      },
      quiet: { line: 'doyle-quiet' },
      stock: { line: 'doyle-brush-off' },
      doubts: { line: 'doyle-doubts' },
    },
  },
  {
    id: 'lou',
    with: 'lou',
    start: 'hello',
    nodes: {
      hello: {
        line: 'lou-hello',
        options: [
          { text: 'say-working-late', next: 'hours' },
          {
            text: 'say-alarm-clock',
            needs: ['lou-clock'],
            when: [{ type: 'fact', key: 'lou.questioned', equals: false }],
            // Asking puts him on his guard: he makes himself scarce for a while.
            effects: [
              { type: 'set-fact', key: 'lou.questioned', value: true },
              { type: 'add-to-fact', key: 'lou.suspicion', amount: 1 },
              { type: 'npc-add-task', npc: 'lou', task: 'lie-low' },
            ],
            next: 'clock',
          },
        ],
      },
      hours: { line: 'lou-hours' },
      clock: { line: 'lou-clock-answer' },
    },
  },
];
