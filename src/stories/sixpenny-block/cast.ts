import type { LevelNpc } from '../../engine/loader/types';
import type { TaskDefinition } from '../../engine/npc/types';

/** Routine, errands, reactions and danger, as in technical spec section 6.2. */
const routine = 10;
const errand = 30;
const reaction = 60;
const danger = 90;

const task = (steps: TaskDefinition['steps'], extra: Partial<TaskDefinition> = {}): TaskDefinition => ({
  priority: errand,
  steps,
  ...extra,
});

const setFact = (key: string, value: boolean) => ({ type: 'set-fact', key, value }) as const;
const addTask = (npc: string, id: string) => ({ type: 'npc-add-task', npc, task: id }) as const;

const catchLou = [
  setFact('lou.caught', true),
  ...['swap', 'back-stair', 'loiter', 'call', 'lie-low', 'boxed', 'set-fire'].map((id) => ({ type: 'npc-cancel-task', npc: 'lou', task: id })),
];

/** Once the bomb is dealt with, there is still time to see to Lou before the night is over. */
const bombStopped = [setFact('bomb.stopped', true), { type: 'emit', event: 'bomb-stopped', afterMinutes: 10 }];

/** Taken away with no decoy left behind: Lou will miss it, so the night runs long enough for his answer. */
const bombRemoved = [
  setFact('bomb.stopped', true),
  setFact('bomb.removed', true),
  { type: 'emit', event: 'bomb-stopped', afterMinutes: 25 },
];

/** There must be something to hang Lou with: a bomb planted, or one he was stopped from planting. */
const evidence = {
  type: 'any',
  conditions: [
    { type: 'fact', key: 'bomb.planted', equals: true },
    { type: 'fact', key: 'bomb.stopped', equals: true },
  ],
} as const;

const arrest = (line: string): TaskDefinition['steps'] => [
  { do: 'approach', who: 'lou', timeoutMinutes: 30 },
  { do: 'say', line, to: 'lou' },
  { do: 'effects', effects: [...catchLou, addTask('lou', 'taken-in')] },
  { do: 'wait', minutes: 0.5 },
  { do: 'go', to: 'street-east' },
  { do: 'exit' },
];

const walk = (...stops: string[]): TaskDefinition['steps'] => stops.map((to) => ({ do: 'go', to }));

/** Ruth takes Biscuit round the block every quarter of an hour. */
const ruthRounds = ['23:03', '23:18', '23:33', '23:48'];

/** How long Eddie's truck takes to pull into the alley after it is heard: 60 ticks. */
export const truckPullUp = { minutes: 0.6, ticks: 60 };

/**
 * Level 1's story cast and background residents, following the undisturbed timeline in
 * docs/STORY_SIXPENNY_BLOCK_LEVEL_1.md. Times are when they set off, a little before they are
 * due. Lines are message IDs in this story's locales.
 */
export const cast: readonly LevelNpc[] = [
  {
    id: 'eddie',
    place: null,
    look: { coat: 0x6b4a2b, hat: 'cap' },
    tasks: {
      deliver: task([
        { do: 'effects', effects: [{ type: 'emit', event: 'sound', payload: { sound: 'truck' } }] },
        { do: 'wait', minutes: truckPullUp.minutes },
        { do: 'enter', at: 'truck' },
      ]),
      coffee: task([
        { do: 'go', to: 'diner-booth' },
        { do: 'say', line: 'eddie-coffee' },
      ]),
      'back-to-truck': task([{ do: 'go', to: 'truck' }]),
      unload: task([
        { do: 'go', to: 'alley-hatch' },
        { do: 'say', line: 'eddie-unload' },
        { do: 'wait', minutes: 4 },
        { do: 'effects', effects: [{ type: 'emit', event: 'barrels-down' }] },
      ]),
      'wait-at-diner': task([{ do: 'go', to: 'diner-booth' }], { priority: routine }),
      // Told which barrel is chalked, he puts it back on the truck and marks another to fool Lou.
      'switch-back': task(
        [
          { do: 'go', to: 'truck' },
          { do: 'say', line: 'eddie-switch' },
          { do: 'wait', minutes: 2 },
          { do: 'effects', effects: bombStopped },
        ],
        { priority: reaction },
      ),
      'carry-out': task(
        [
          { do: 'go', to: 'speakeasy-store' },
          { do: 'say', line: 'eddie-careful' },
          { do: 'wait', minutes: 1 },
          { do: 'go', to: 'empty-lot' },
          { do: 'effects', effects: bombRemoved },
        ],
        { priority: reaction },
      ),
      dump: task(
        [
          { do: 'go', to: 'truck' },
          { do: 'say', line: 'eddie-dump' },
          { do: 'wait', minutes: 1 },
          { do: 'go', to: 'empty-lot' },
          { do: 'effects', effects: bombRemoved },
        ],
        { priority: reaction },
      ),
      // Doyle won't have a truck minded under his nose.
      'moved-along': task(
        [
          { do: 'say', line: 'eddie-moved' },
          { do: 'go', to: 'diner-booth' },
        ],
        { priority: reaction },
      ),
      // Rosie keeps him talking, so the barrels stay on the truck until late.
      linger: task([
        { do: 'go', to: 'diner-booth' },
        { do: 'say', line: 'eddie-linger' },
        { do: 'wait', minutes: 20 },
        { do: 'go', to: 'truck' },
        { do: 'wait', minutes: 2 },
        { do: 'go', to: 'alley-hatch' },
        { do: 'say', line: 'eddie-unload' },
        { do: 'wait', minutes: 4 },
        { do: 'effects', effects: [{ type: 'emit', event: 'barrels-down' }] },
      ]),
      // Once the detective has warned him someone is after the truck, he sees the barrels in himself.
      'guard-truck': task(
        [
          { do: 'go', to: 'truck' },
          { do: 'say', line: 'eddie-guarding' },
          { do: 'wait', minutes: 8 },
          { do: 'go', to: 'alley-hatch' },
          { do: 'say', line: 'eddie-unload' },
          { do: 'wait', minutes: 4 },
          { do: 'effects', effects: [{ type: 'emit', event: 'barrels-in' }] },
        ],
        { priority: reaction },
      ),
    },
    schedule: [
      { task: 'deliver', at: '23:09' },
      { task: 'coffee', at: '23:12' },
      { task: 'back-to-truck', at: '23:17' },
      { task: 'unload', at: '23:20' },
      { task: 'wait-at-diner', at: '23:25' },
    ],
  },
  {
    id: 'doyle',
    place: null,
    look: { coat: 0x24406e, hat: 'cap' },
    tasks: {
      beat: task([
        { do: 'enter', at: 'street-east' },
        { do: 'go', to: 'fire-box' },
      ]),
      // He watches from the mouth of the alley, and steps up to the truck when Lou arrives. The
      // deadline stops a long interruption keeping him there past the swap.
      watch: task(
        [
          { do: 'go', to: 'alley-mouth' },
          { do: 'wait-until', condition: { type: 'fact', key: 'lou.place', equals: 'alley' }, timeoutMinutes: 5 },
          { do: 'go', to: 'truck-side' },
          { do: 'say', line: 'doyle-stock', to: 'lou' },
          // Long enough to get Lou's answer.
          { do: 'wait', minutes: 1 },
          { do: 'go', to: 'alley-mouth' },
        ],
        { deadline: '23:20' },
      ),
      'move-along': task(
        [
          { do: 'approach', who: 'detective', timeoutMinutes: 1 },
          { do: 'say', line: 'doyle-move-along', to: 'detective' },
          { do: 'wait', minutes: 0.5 },
        ],
        { priority: reaction, onInterrupt: 'abandon' },
      ),
      envelope: task([
        { do: 'go', to: 'barbershop-stair' },
        { do: 'wait', minutes: 1 },
        { do: 'say', line: 'doyle-envelope' },
      ]),
      leave: task([{ do: 'go', to: 'street-east' }, { do: 'exit' }]),
      distracted: task(
        [
          { do: 'go', to: 'newsstand' },
          { do: 'say', line: 'doyle-distracted' },
          { do: 'wait', minutes: 12 },
        ],
        { priority: reaction },
      ),
      // Once shown proof, he waits for the barrel to be in, so there is something to hang Lou with.
      arrest: task(arrest('doyle-arrest'), { priority: reaction, preconditions: [evidence] }),
    },
    schedule: [
      { task: 'beat', at: '23:00' },
      { task: 'watch', at: '23:11' },
      { task: 'envelope', at: '23:36' },
      { task: 'leave', at: '23:45' },
    ],
  },
  {
    id: 'lou',
    place: 'phone',
    look: { coat: 0x46603f, hat: 'fedora' },
    tasks: {
      'buy-clock': task([
        { do: 'go', to: 'pawn-counter' },
        { do: 'wait', minutes: 2 },
        { do: 'effects', effects: [{ type: 'emit', event: 'clock-bought' }] },
      ]),
      // He waits for Eddie to leave the truck. Interrupted, he walks back and starts again.
      swap: task(
        [
          { do: 'go', to: 'truck' },
          { do: 'wait', minutes: 1 },
          {
            do: 'effects',
            effects: [
              { type: 'set-fact', key: 'bomb.swapped', value: true },
              { type: 'emit', event: 'bomb-planted' },
            ],
          },
          { do: 'say', line: 'lou-stock' },
        ],
        { preconditions: [{ type: 'fact', key: 'eddie.place', notEquals: 'alley' }], onInterrupt: 'restart' },
      ),
      // His fallback once he knows he has been seen: carry it down the back stair himself.
      'back-stair': task(
        [
          { do: 'go', to: 'speakeasy-store' },
          { do: 'wait', minutes: 1 },
          { do: 'effects', effects: [{ type: 'npc-cancel-task', npc: 'lou', task: 'swap' }, { type: 'emit', event: 'bomb-planted' }, setFact('bomb.cellar', true)] },
          { do: 'say', line: 'lou-stair' },
          { do: 'go', to: 'newsstand' },
        ],
        {
          priority: reaction,
          preconditions: [
            { type: 'fact', key: 'bomb.planted', equals: false },
            { type: 'fact', key: 'lou.suspicion', atLeast: 1 },
          ],
          onInterrupt: 'restart',
        },
      ),
      // He makes himself scarce when he thinks he is being watched.
      'lie-low': task(
        [
          { do: 'go', to: 'newsstand-post' },
          { do: 'wait', minutes: 2 },
        ],
        { priority: reaction, onInterrupt: 'abandon' },
      ),
      loiter: task([{ do: 'go', to: 'newsstand' }], { priority: routine }),
      call: task([
        { do: 'go', to: 'phone' },
        { do: 'reserve', target: 'phone-booth' },
        { do: 'effects', effects: [{ type: 'emit', event: 'sound', payload: { sound: 'phone' } }] },
        { do: 'say', line: 'lou-call' },
        { do: 'wait', minutes: 5 },
        { do: 'release', target: 'phone-booth' },
      ]),
      // His backup once he finds the barrel gone.
      'set-fire': task(
        [
          { do: 'say', line: 'lou-noticed' },
          { do: 'go', to: 'speakeasy-store' },
          { do: 'wait', minutes: 1 },
          {
            do: 'effects',
            effects: [
              setFact('fire.lit', true),
              { type: 'emit', event: 'fire-spreads', afterMinutes: 6 },
              { type: 'emit', event: 'sound', payload: { sound: 'fire' } },
            ],
          },
          { do: 'go', to: 'newsstand' },
        ],
        { priority: reaction + 10, onInterrupt: 'restart' },
      ),
      'taken-in': task([{ do: 'go', to: 'street-east' }, { do: 'exit' }], { priority: danger }),
      // A call he takes to be from Keller sends him to the cellar, where the door is locked on him.
      lured: task(
        [
          { do: 'go', to: 'speakeasy-store' },
          { do: 'say', line: 'lou-locked' },
          { do: 'effects', effects: catchLou },
          { do: 'wait', minutes: 90 },
        ],
        { priority: danger, preconditions: [evidence] },
      ),
      // The booth door jammed on him until a sergeant arrives.
      boxed: task(
        [
          { do: 'go', to: 'phone' },
          { do: 'say', line: 'lou-boxed' },
          { do: 'wait', minutes: 30 },
        ],
        { priority: danger },
      ),
    },
    schedule: [
      { task: 'buy-clock', at: '23:02' },
      { task: 'swap', after: { event: { type: 'clock-bought' }, minutes: 7 } },
      { task: 'back-stair', at: '23:34' },
      { task: 'loiter', after: { event: { type: 'bomb-planted' }, minutes: 1 } },
      { task: 'call', after: { event: { type: 'bomb-planted' }, minutes: 10 } },
    ],
  },
  {
    id: 'sal',
    place: 'barber-chair',
    look: { coat: 0x7a2f2a, hat: 'bowler' },
    tasks: {
      close: task([
        { do: 'say', line: 'sal-closing' },
        { do: 'wait', minutes: 2 },
        { do: 'go', to: 'barbershop-back' },
      ]),
      cellar: task([{ do: 'go', to: 'speakeasy-bar' }]),
      open: task([
        { do: 'say', line: 'sal-open' },
        { do: 'effects', effects: [setFact('speakeasy.open', true)] },
      ]),
      accuse: task(
        [
          { do: 'approach', who: 'lou', timeoutMinutes: 10 },
          { do: 'say', line: 'sal-accuse', to: 'lou' },
          { do: 'effects', effects: [...catchLou, addTask('lou', 'taken-in')] },
        ],
        { priority: reaction, preconditions: [evidence] },
      ),
      // If Doyle doesn't show, he goes back downstairs.
      envelope: task(
        [
          { do: 'go', to: 'barbershop-stair' },
          { do: 'wait-until', condition: { type: 'fact', key: 'doyle.place', equals: 'barbershop-back' }, timeoutMinutes: 3 },
          { do: 'say', line: 'sal-envelope', to: 'doyle' },
          { do: 'go', to: 'speakeasy-bar' },
        ],
        { onFail: 'cellar' },
      ),
      row: task([{ do: 'say', line: 'sal-row', to: 'vivian' }]),
      // Once he believes there is a bomb.
      'clear-room': task(
        [
          { do: 'go', to: 'speakeasy-bar' },
          { do: 'say', line: 'sal-clear' },
          {
            do: 'effects',
            effects: [
              { type: 'set-fact', key: 'crowd.safe', value: true },
              { type: 'npc-cancel-task', npc: 'vivian', task: 'to-speakeasy' },
              { type: 'npc-cancel-task', npc: 'vivian', task: 'sing' },
              { type: 'npc-cancel-task', npc: 'vivian', task: 'till' },
              { type: 'npc-cancel-task', npc: 'vivian', task: 'leave' },
              { type: 'npc-add-task', npc: 'vivian', task: 'flee' },
              { type: 'npc-cancel-task', npc: 'sal', task: 'open' },
              { type: 'npc-cancel-task', npc: 'sal', task: 'envelope' },
              { type: 'npc-cancel-task', npc: 'sal', task: 'row' },
              { type: 'npc-cancel-task', npc: 'sal', task: 'cellar' },
            ],
          },
          { do: 'go', to: 'fire-box' },
        ],
        { priority: reaction },
      ),
      'caught-in-blast': task([{ do: 'exit' }], { priority: danger }),
    },
    schedule: [
      { task: 'close', at: '23:00' },
      { task: 'cellar', at: '23:20' },
      { task: 'open', at: '23:30' },
      { task: 'envelope', at: '23:37' },
      { task: 'row', at: '23:47' },
    ],
  },
  {
    id: 'vivian',
    place: 'vivian-room',
    look: { coat: 0x6a2d5c, hat: 'cloche' },
    tasks: {
      'to-speakeasy': task([{ do: 'go', to: 'speakeasy-stage' }]),
      sing: task([
        { do: 'say', line: 'vivian-song' },
        { do: 'wait', minutes: 7 },
        { do: 'say', line: 'vivian-song' },
        { do: 'wait', minutes: 7 },
      ]),
      till: task([
        { do: 'go', to: 'speakeasy-bar' },
        { do: 'say', line: 'vivian-till', to: 'sal' },
        { do: 'wait', minutes: 2 },
      ]),
      leave: task([{ do: 'go', to: 'alley-mouth' }, { do: 'go', to: 'street-west' }, { do: 'exit' }]),
      flee: task(
        [{ do: 'say', line: 'vivian-flee' }, { do: 'go', to: 'street-west' }, { do: 'exit' }],
        { priority: reaction },
      ),
      depart: task(
        [{ do: 'say', line: 'vivian-goodbye' }, { do: 'go', to: 'street-west' }, { do: 'exit' }],
        { priority: reaction },
      ),
      // Once she believes the detective, she clears the room from the stage.
      'warn-room': task(
        [
          { do: 'go', to: 'speakeasy-stage' },
          { do: 'say', line: 'vivian-warn' },
          {
            do: 'effects',
            effects: [
              { type: 'set-fact', key: 'crowd.safe', value: true },
              { type: 'npc-cancel-task', npc: 'vivian', task: 'sing' },
              { type: 'npc-cancel-task', npc: 'vivian', task: 'till' },
              { type: 'npc-cancel-task', npc: 'vivian', task: 'leave' },
              { type: 'npc-add-task', npc: 'vivian', task: 'flee' },
              { type: 'npc-add-task', npc: 'sal', task: 'clear-room' },
            ],
          },
        ],
        { priority: reaction },
      ),
      'caught-in-blast': task([{ do: 'exit' }], { priority: danger }),
    },
    schedule: [
      { task: 'to-speakeasy', at: '23:08' },
      { task: 'sing', at: '23:30' },
      { task: 'till', at: '23:46' },
      { task: 'leave', at: '23:50' },
    ],
  },
  {
    id: 'rosie',
    place: 'diner',
    look: { coat: 0x9a7b52 },
    tasks: {
      serve: task([
        { do: 'approach', who: 'eddie', timeoutMinutes: 2 },
        { do: 'say', line: 'rosie-coffee', to: 'eddie' },
      ]),
      startled: task([{ do: 'say', line: 'rosie-blast' }], { priority: reaction }),
    },
    schedule: [{ task: 'serve', after: { event: { type: 'npc-arrived', where: { npc: 'eddie', place: 'diner' } } } }],
  },
  {
    id: 'pruitt',
    place: 'pruitt-window',
    look: { coat: 0x4a4a55, hat: 'cloche' },
    tasks: {
      write: task([{ do: 'say', line: 'pruitt-writes' }]),
      complain: task([
        { do: 'go', to: 'barbershop-stair' },
        { do: 'say', line: 'pruitt-noise' },
        { do: 'wait', minutes: 2 },
        { do: 'go', to: 'pruitt-window' },
      ]),
    },
    schedule: [
      { task: 'write', after: { event: { type: 'bomb-planted' } } },
      { task: 'complain', at: '23:50' },
    ],
  },
  {
    id: 'mickey',
    place: 'newsstand-post',
    look: { coat: 0x5b5b3a, hat: 'cap' },
    tasks: {
      cry: task([{ do: 'say', line: 'mickey-extra' }]),
      'cry-again': task([{ do: 'say', line: 'mickey-extra' }]),
      'cry-late': task([{ do: 'say', line: 'mickey-extra' }]),
    },
    schedule: [
      { task: 'cry', at: '23:00' },
      { task: 'cry-again', at: '23:20' },
      { task: 'cry-late', at: '23:40' },
    ],
  },
  {
    id: 'otto',
    place: 'pawn-counter',
    look: { coat: 0x5a5046, hat: 'bowler' },
    tasks: {
      rounds: task(walk('tenement-hall')),
      paper: task(walk('newsstand')),
    },
    schedule: [
      { task: 'rounds', at: '23:15' },
      { task: 'paper', at: '23:40' },
    ],
  },
  // Sent for, when someone gets word to the precinct.
  {
    id: 'sergeant',
    place: null,
    look: { coat: 0x1c2c4c, hat: 'cap' },
    tasks: {
      arrest: task([{ do: 'enter', at: 'street-east' }, ...arrest('sergeant-arrest')], {
        priority: reaction,
        preconditions: [evidence],
      }),
    },
    schedule: [],
  },
  // Background residents, with business of their own (story notes, "Background residents").
  {
    id: 'walt',
    place: null,
    look: { coat: 0x70684a, hat: 'fedora' },
    tasks: {
      shoot: task([
        { do: 'enter', at: 'street-west' },
        { do: 'go', to: 'newsstand' },
        { do: 'say', line: 'walt-lurking' },
        { do: 'wait', minutes: 4 },
        { do: 'go', to: 'alley-mouth' },
        { do: 'wait', minutes: 8 },
        { do: 'go', to: 'fire-box' },
      ]),
      home: task([{ do: 'go', to: 'street-east' }, { do: 'exit' }]),
    },
    schedule: [
      { task: 'shoot', at: '23:05' },
      { task: 'home', at: '23:40' },
    ],
  },
  {
    id: 'nora',
    place: null,
    look: { coat: 0x7b4f63, hat: 'cloche' },
    tasks: {
      supper: task([
        { do: 'enter', at: 'street-east' },
        { do: 'say', line: 'nora-boss' },
        { do: 'go', to: 'diner' },
      ]),
      home: task([{ do: 'go', to: 'street-west' }, { do: 'exit' }]),
    },
    schedule: [
      { task: 'supper', at: '23:20' },
      { task: 'home', at: '23:50' },
    ],
  },
  {
    id: 'amos',
    place: null,
    look: { coat: 0x4d4034, hat: 'fedora' },
    tasks: {
      wander: task([
        { do: 'enter', at: 'street-east' },
        { do: 'go', to: 'newsstand' },
        { do: 'say', line: 'amos-story' },
        { do: 'wait', minutes: 8 },
        { do: 'go', to: 'fire-box' },
      ]),
      sniff: task([
        { do: 'go', to: 'alley-mouth' },
        { do: 'say', line: 'amos-story' },
      ]),
      raid: task(
        [
          { do: 'go', to: 'speakeasy-stage' },
          { do: 'say', line: 'amos-raid' },
          { do: 'effects', effects: [addTask('sal', 'clear-room')] },
        ],
        { priority: reaction },
      ),
    },
    schedule: [
      { task: 'wander', at: '23:02' },
      { task: 'sniff', at: '23:35' },
    ],
  },
  {
    id: 'ruth',
    place: null,
    look: { coat: 0x35604f },
    tasks: {
      // Biscuit can't abide Lou.
      bark: task(
        [
          { do: 'effects', effects: [{ type: 'emit', event: 'sound', payload: { sound: 'bark' } }] },
          { do: 'say', line: 'ruth-bark' },
        ],
        { priority: reaction },
      ),
      // Each round ends back at the newsstand, so she doesn't stand waiting in the road.
      arrive: task([{ do: 'enter', at: 'street-west' }, ...walk('newsstand', 'street-east', 'newsstand')]),
      ...Object.fromEntries(
        ruthRounds
          .slice(1)
          .map((_, index) => [`round-${index + 1}`, task(walk('fire-box', 'street-west', 'newsstand', 'street-east', 'newsstand'))]),
      ),
    },
    schedule: ruthRounds.map((at, index) => ({ task: index ? `round-${index}` : 'arrive', at })),
  },
  {
    id: 'hattie',
    place: 'tenement-hall',
    look: { coat: 0x8a6a7a },
    tasks: {
      wait: task([{ do: 'say', line: 'hattie-waiting' }]),
      leave: task([{ do: 'go', to: 'street-west' }, { do: 'exit' }]),
    },
    schedule: [
      { task: 'wait', at: '23:30' },
      { task: 'leave', at: '23:45' },
    ],
  },
  {
    id: 'joe',
    place: 'diner-roof-ladder',
    look: { coat: 0x39495a, hat: 'cap' },
    tasks: {
      coffee: task([
        { do: 'go', to: 'diner' },
        { do: 'say', line: 'joe-coffee' },
        { do: 'wait', minutes: 12 },
      ]),
      home: task([{ do: 'go', to: 'street-east' }, { do: 'exit' }]),
    },
    schedule: [
      { task: 'coffee', at: '23:30' },
      { task: 'home', at: '23:45' },
    ],
  },
  {
    id: 'emil',
    place: null,
    look: { coat: 0x58463a, hat: 'fedora' },
    tasks: {
      deliver: task([
        { do: 'enter', at: 'street-east' },
        { do: 'go', to: 'newsstand' },
        { do: 'say', line: 'emil-waiting' },
      ]),
      'give-up': task([{ do: 'go', to: 'street-east' }, { do: 'exit' }]),
    },
    schedule: [
      { task: 'deliver', at: '23:10' },
      { task: 'give-up', at: '23:50' },
    ],
  },
];
