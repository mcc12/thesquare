import type { ConversationDefinition, DialogueOption } from '../../engine/dialogue/types';
import type { ConditionSpec } from '../../engine/events/rules';

const factIs = (key: string, value: string | boolean): ConditionSpec => ({ type: 'fact', key, equals: value });
const hasDiary: ConditionSpec = { type: 'has-item', item: 'diary' };
const noDiary: ConditionSpec = { type: 'not', condition: hasDiary };
const hasReceipt: ConditionSpec = { type: 'has-item', item: 'receipt' };
const hasProof: ConditionSpec = { type: 'any', conditions: [hasDiary, hasReceipt] };
const noProof: ConditionSpec = { type: 'not', condition: hasProof };
const has = (item: string): ConditionSpec => ({ type: 'has-item', item });
const lacks = (item: string): ConditionSpec => ({ type: 'not', condition: has(item) });
/** There is a bomb to hang Lou with, or one he was stopped from planting. */
const bombKnown: ConditionSpec = { type: 'any', conditions: [factIs('bomb.planted', true), factIs('bomb.stopped', true)] };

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
// Vivian's account of his two envelopes does as well as paper.
const tellEnvelopes: DialogueOption = {
  ...showDoyle('say-two-envelopes', factIs('vivian.paid', true)),
  needs: ['doyle-paid', 'lou-bomb'],
};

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
            text: 'say-switch-back',
            needs: ['lou-swap', 'diary-swap'],
            when: [
              factIs('bomb.swapped', true),
              factIs('barrels.down', false),
              factIs('bomb.stopped', false),
              factIs('eddie.place', 'alley'),
            ],
            effects: [{ type: 'npc-add-task', npc: 'eddie', task: 'switch-back' }],
            next: 'switching',
          },
          {
            // No decoy: quick, but Lou will miss it.
            text: 'say-dump-barrel',
            needs: ['lou-swap'],
            when: [
              factIs('bomb.swapped', true),
              factIs('barrels.down', false),
              factIs('bomb.stopped', false),
              factIs('eddie.place', 'alley'),
            ],
            effects: [{ type: 'npc-add-task', npc: 'eddie', task: 'dump' }],
            next: 'dumping',
          },
          {
            text: 'say-carry-out',
            needs: ['lou-bomb'],
            when: [hasProof, factIs('bomb.cellar', true), factIs('bomb.stopped', false)],
            effects: [{ type: 'npc-add-task', npc: 'eddie', task: 'carry-out' }],
            next: 'carrying',
          },
          {
            text: 'say-coffee-eddie',
            when: [{ type: 'fact', key: 'eddie.place', equals: 'diner' }],
            minutes: 3,
            next: 'coffee',
          },
        ],
      },
      switching: { line: 'eddie-switching' },
      carrying: { line: 'eddie-carrying' },
      dumping: { line: 'eddie-dumping' },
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
          tellEnvelopes,
        ],
      },
      quiet: { line: 'doyle-quiet' },
      stock: { line: 'doyle-brush-off' },
      doubts: { line: 'doyle-doubts', options: [showDoyleDiary, showDoyleReceipt, tellEnvelopes] },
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
          {
            // The receipt, a witness to the swap and Ruth's dog going for him.
            text: 'say-accuse-lou',
            needs: ['lou-bomb'],
            when: [hasReceipt, has('treats'), factIs('lou.caught', false), bombKnown],
            effects: [{ type: 'npc-add-task', npc: 'sal', task: 'accuse' }],
            next: 'accused',
          },
        ],
      },
      accused: { line: 'sal-accused' },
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
          {
            text: 'say-ask-keys',
            needs: ['lou-bomb'],
            when: [lacks('keys')],
            minutes: 2,
            effects: [{ type: 'give-item', item: 'keys' }],
            next: 'keys',
          },
        ],
      },
      receipt: { line: 'otto-receipt' },
      keys: { line: 'otto-keys' },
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
          {
            text: 'say-give-fare',
            needs: ['vivian-train'],
            when: [has('fare'), factIs('vivian.paid', false)],
            effects: [
              { type: 'set-fact', key: 'vivian.paid', value: true },
              { type: 'learn', clue: 'doyle-paid' },
              ...['to-speakeasy', 'sing', 'till', 'leave'].map((task) => ({ type: 'npc-cancel-task', npc: 'vivian', task })),
              { type: 'npc-cancel-task', npc: 'sal', task: 'row' },
              { type: 'npc-add-task', npc: 'vivian', task: 'depart' },
            ],
            next: 'grateful',
          },
        ],
      },
      believes: { line: 'vivian-believes' },
      grateful: { line: 'vivian-grateful' },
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
          {
            text: 'say-keep-eddie',
            needs: ['lou-swap'],
            when: [factIs('eddie.lingering', false), factIs('barrels.down', false), factIs('bomb.stopped', false)],
            effects: [
              { type: 'set-fact', key: 'eddie.lingering', value: true },
              { type: 'npc-cancel-task', npc: 'eddie', task: 'back-to-truck' },
              { type: 'npc-cancel-task', npc: 'eddie', task: 'unload' },
              { type: 'npc-add-task', npc: 'eddie', task: 'linger' },
            ],
            next: 'keeping',
          },
          {
            text: 'say-ask-fare',
            needs: ['vivian-train'],
            when: [lacks('fare'), factIs('vivian.paid', false)],
            effects: [{ type: 'give-item', item: 'fare' }],
            next: 'fare',
          },
        ],
      },
      keeping: { line: 'rosie-keeping' },
      fare: { line: 'rosie-fare' },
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
          {
            text: 'say-distract-doyle',
            needs: ['lou-swap'],
            when: [factIs('doyle.turned', false)],
            effects: [
              { type: 'npc-cancel-task', npc: 'doyle', task: 'watch' },
              { type: 'npc-add-task', npc: 'doyle', task: 'distracted' },
            ],
            next: 'distract',
          },
        ],
      },
      distract: { line: 'mickey-distract' },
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
          {
            text: 'say-ask-cutters',
            needs: ['lou-bomb'],
            when: [lacks('cutters')],
            effects: [{ type: 'give-item', item: 'cutters' }],
            next: 'cutters',
          },
        ],
      },
      work: { line: 'joe-work' },
      repairman: { line: 'joe-repairman' },
      cutters: { line: 'joe-cutters' },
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
  {
    id: 'walt',
    with: 'walt',
    start: 'hello',
    nodes: {
      hello: {
        line: 'walt-hello',
        options: [
          {
            text: 'say-borrow-camera',
            needs: ['lou-swap'],
            when: [lacks('camera')],
            minutes: 1,
            effects: [{ type: 'give-item', item: 'camera' }],
            next: 'camera',
          },
        ],
      },
      camera: { line: 'walt-camera' },
    },
  },
  {
    id: 'nora',
    with: 'nora',
    start: 'hello',
    nodes: {
      hello: {
        line: 'nora-hello',
        options: [
          {
            text: 'say-call-photo',
            needs: ['lou-bomb'],
            when: [has('photo'), factIs('lou.caught', false)],
            effects: [{ type: 'npc-add-task', npc: 'sergeant', task: 'arrest' }],
            next: 'calling',
          },
          {
            // Jam him in the booth while he talks, with Mrs. Pruitt as the second witness.
            text: 'say-box-him-in',
            needs: ['lou-call'],
            when: [hasDiary, factIs('lou.task', 'call'), factIs('lou.caught', false)],
            effects: [
              { type: 'npc-add-task', npc: 'lou', task: 'boxed' },
              { type: 'npc-add-task', npc: 'sergeant', task: 'arrest' },
            ],
            next: 'calling',
          },
          {
            text: 'say-call-keller',
            needs: ['lou-call'],
            when: [has('keys'), hasReceipt, factIs('lou.caught', false), bombKnown],
            minutes: 2,
            effects: [{ type: 'npc-add-task', npc: 'lou', task: 'lured' }],
            next: 'keller',
          },
        ],
      },
      calling: { line: 'nora-calling' },
      keller: { line: 'nora-keller' },
    },
  },
  {
    id: 'amos',
    with: 'amos',
    start: 'hello',
    nodes: {
      hello: {
        line: 'amos-hello',
        options: [
          {
            text: 'say-amos-raid',
            needs: ['lou-bomb'],
            when: [factIs('speakeasy.open', true), factIs('crowd.safe', false)],
            effects: [{ type: 'npc-add-task', npc: 'amos', task: 'raid' }],
            next: 'deal',
          },
        ],
      },
      deal: { line: 'amos-deal' },
    },
  },
  {
    id: 'ruth',
    with: 'ruth',
    start: 'hello',
    nodes: {
      hello: {
        line: 'ruth-hello',
        options: [
          {
            text: 'say-ask-treats',
            needs: ['lou-bomb'],
            when: [lacks('treats')],
            effects: [{ type: 'give-item', item: 'treats' }],
            next: 'treats',
          },
        ],
      },
      treats: { line: 'ruth-treats' },
    },
  },
  {
    id: 'hattie',
    with: 'hattie',
    start: 'hello',
    nodes: {
      hello: {
        line: 'hattie-hello',
        options: [{ text: 'say-ask-vivian', effects: [{ type: 'learn', clue: 'vivian-train' }], next: 'vivian' }],
      },
      vivian: { line: 'hattie-vivian' },
    },
  },
];
