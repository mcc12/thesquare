import type { ConversationDefinition, DialogueOption } from '../../engine/dialogue/types';
import type { ConditionSpec } from '../../engine/events/rules';

const factIs = (key: string, value: string | boolean): ConditionSpec => ({ type: 'fact', key, equals: value });
const hasDiary: ConditionSpec = { type: 'has-item', item: 'diary' };
const noDiary: ConditionSpec = { type: 'not', condition: hasDiary };
const hasReceipt: ConditionSpec = { type: 'has-item', item: 'receipt' };
const hasProof: ConditionSpec = { type: 'any', conditions: [hasDiary, hasReceipt] };
const noProof: ConditionSpec = { type: 'not', condition: hasProof };

// Showing Doyle proof turns him: he drops his envelope and waits to take Lou.
const showDoyle = (text: string, proof: ConditionSpec): DialogueOption => ({
  text,
  needs: ['lou-bomb'],
  when: [proof, factIs('doyle.turned', false)],
  effects: [
    { type: 'set-fact', key: 'doyle.turned', value: true },
    { type: 'npc-cancel-task', npc: 'doyle', task: 'envelope' },
    { type: 'npc-cancel-task', npc: 'doyle', task: 'leave' },
    { type: 'npc-cancel-task', npc: 'sal', task: 'envelope' },
    { type: 'npc-add-task', npc: 'doyle', task: 'arrest' },
  ],
  next: 'turned',
});
const showDoyleDiary = showDoyle('say-show-diary-doyle', hasDiary);
const showDoyleReceipt = showDoyle('say-show-receipt-doyle', hasReceipt);

// With proof, Sal clears the room himself.
const showSal = (text: string, proof: ConditionSpec): DialogueOption => ({
  text,
  needs: ['lou-bomb'],
  when: [proof, factIs('sal.convinced', false)],
  effects: [
    { type: 'set-fact', key: 'sal.convinced', value: true },
    { type: 'npc-add-task', npc: 'sal', task: 'clear-room' },
  ],
  next: 'convinced',
});

const giveDiary = (option: Omit<DialogueOption, 'effects' | 'next'>): DialogueOption => ({
  ...option,
  effects: [
    { type: 'give-item', item: 'diary' },
    { type: 'learn', clue: 'diary-swap' },
    { type: 'learn', clue: 'lou-swap' },
  ],
  next: 'diary',
});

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
          showDoyleDiary,
          showDoyleReceipt,
        ],
      },
      quiet: { line: 'doyle-quiet' },
      stock: { line: 'doyle-brush-off' },
      doubts: { line: 'doyle-doubts', options: [showDoyleDiary, showDoyleReceipt] },
      turned: { line: 'doyle-turned' },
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
  {
    id: 'sal',
    with: 'sal',
    when: [factIs('sal.barred', false)],
    start: 'hello',
    nodes: {
      hello: {
        line: 'sal-hello',
        options: [
          { text: 'say-ask-cellar', next: 'cellar' },
          {
            // Without proof, he takes it for a shakedown and has the detective thrown out.
            text: 'say-warn-sal',
            needs: ['lou-bomb'],
            when: [noProof, factIs('sal.convinced', false)],
            effects: [{ type: 'set-fact', key: 'sal.barred', value: true }],
            next: 'thrown-out',
          },
          showSal('say-show-diary-sal', hasDiary),
          showSal('say-show-receipt-sal', hasReceipt),
        ],
      },
      cellar: { line: 'sal-cellar' },
      'thrown-out': { line: 'sal-thrown-out' },
      convinced: { line: 'sal-convinced' },
    },
  },
  {
    id: 'sal-barred',
    with: 'sal',
    when: [factIs('sal.barred', true)],
    start: 'out',
    nodes: { out: { line: 'sal-barred' } },
  },
  {
    id: 'pruitt',
    with: 'pruitt',
    start: 'hello',
    nodes: {
      hello: {
        line: 'pruitt-hello',
        options: [
          {
            // Being the first to listen is what earns her trust, and it takes a while.
            text: 'say-listen',
            when: [factIs('pruitt.listened', false)],
            minutes: 5,
            effects: [{ type: 'set-fact', key: 'pruitt.listened', value: true }],
            next: 'listened',
          },
          giveDiary({
            text: 'say-read-diary',
            when: [factIs('pruitt.listened', true), factIs('bomb.swapped', true), noDiary],
            minutes: 2,
          }),
          {
            text: 'say-diary-early',
            when: [factIs('pruitt.listened', true), factIs('bomb.swapped', false)],
            next: 'early',
          },
          // Knowing what is in it, from an earlier loop, saves the listening.
          giveDiary({
            text: 'say-know-diary',
            needs: ['diary-swap'],
            when: [factIs('pruitt.listened', false), factIs('bomb.swapped', true), noDiary],
            minutes: 1,
          }),
        ],
      },
      listened: {
        line: 'pruitt-listened',
        options: [
          giveDiary({ text: 'say-read-diary', when: [factIs('bomb.swapped', true), noDiary], minutes: 2 }),
          { text: 'say-diary-early', when: [factIs('bomb.swapped', false)], next: 'early' },
        ],
      },
      early: { line: 'pruitt-early' },
      diary: { line: 'pruitt-diary' },
    },
  },
  {
    id: 'otto',
    with: 'otto',
    start: 'hello',
    nodes: {
      hello: {
        line: 'otto-hello',
        options: [
          {
            // Copying out the stub takes him a while.
            text: 'say-ask-receipt',
            needs: ['lou-clock'],
            when: [factIs('clock.sold', true), { type: 'not', condition: hasReceipt }],
            minutes: 3,
            effects: [{ type: 'give-item', item: 'receipt' }],
            next: 'receipt',
          },
        ],
      },
      receipt: { line: 'otto-receipt' },
    },
  },
  {
    id: 'vivian',
    with: 'vivian',
    start: 'hello',
    nodes: {
      hello: {
        line: 'vivian-hello',
        options: [
          {
            text: 'say-show-proof-vivian',
            needs: ['lou-bomb'],
            when: [hasProof, factIs('crowd.safe', false), factIs('vivian.place', 'speakeasy')],
            effects: [{ type: 'npc-add-task', npc: 'vivian', task: 'warn-room' }],
            next: 'believes',
          },
        ],
      },
      believes: { line: 'vivian-believes' },
    },
  },
  {
    id: 'rosie',
    with: 'rosie',
    start: 'hello',
    nodes: {
      hello: {
        line: 'rosie-hello',
        options: [
          { text: 'say-ask-alley', next: 'alley' },
          { text: 'say-ask-sal', next: 'sal' },
          { text: 'say-ask-eddie', next: 'eddie' },
        ],
      },
      alley: { line: 'rosie-alley' },
      sal: { line: 'rosie-sal' },
      eddie: { line: 'rosie-eddie' },
    },
  },
  {
    id: 'mickey',
    with: 'mickey',
    start: 'hello',
    nodes: {
      hello: {
        line: 'mickey-hello',
        options: [
          { text: 'say-buy-paper', minutes: 1, next: 'paper' },
          { text: 'say-ask-window', next: 'window' },
        ],
      },
      paper: { line: 'mickey-paper' },
      window: { line: 'mickey-window' },
    },
  },
  {
    id: 'joe',
    with: 'joe',
    start: 'hello',
    nodes: {
      hello: {
        line: 'joe-hello',
        options: [
          { text: 'say-ask-work', next: 'work' },
          { text: 'say-ask-repairman', next: 'repairman' },
        ],
      },
      work: { line: 'joe-work' },
      repairman: { line: 'joe-repairman' },
    },
  },
  {
    id: 'emil',
    with: 'emil',
    start: 'hello',
    nodes: {
      hello: {
        line: 'emil-hello',
        options: [
          { text: 'say-ask-parcel', next: 'parcel' },
          { text: 'say-ask-cheap-clock', needs: ['lou-clock'], next: 'alarm' },
        ],
      },
      parcel: { line: 'emil-parcel' },
      alarm: { line: 'emil-alarm' },
    },
  },
];
