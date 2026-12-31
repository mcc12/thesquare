import type { LevelNpc } from '../../engine/loader/types';
import type { TaskDefinition } from '../../engine/npc/types';

/** Routine, errands and reactions, as in technical spec section 6.2. */
const routine = 10;
const errand = 30;
const reaction = 60;

const task = (steps: TaskDefinition['steps'], extra: Partial<TaskDefinition> = {}): TaskDefinition => ({
  priority: errand,
  steps,
  ...extra,
});

/**
 * The part of Level 1's cast that drives the crime, following the undisturbed timeline in
 * docs/STORY_SIXPENNY_BLOCK_LEVEL_1.md. Times are when they set off, a little before they are
 * due. The rest of the cast and the residents arrive in later milestones. Lines are message IDs
 * in this story's locales.
 */
export const cast: readonly LevelNpc[] = [
  {
    id: 'eddie',
    place: null,
    look: { coat: 0x6b4a2b, hat: 'cap' },
    tasks: {
      deliver: task([
        { do: 'enter', at: 'street-west' },
        { do: 'go', to: 'truck' },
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
      ]),
      'wait-at-diner': task([{ do: 'go', to: 'diner-booth' }], { priority: routine }),
      // Once the detective has warned him someone is after the truck.
      'guard-truck': task(
        [
          { do: 'go', to: 'truck' },
          { do: 'say', line: 'eddie-guarding' },
          { do: 'wait', minutes: 10 },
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
          { do: 'effects', effects: [{ type: 'emit', event: 'bomb-planted' }] },
          { do: 'say', line: 'lou-stock' },
        ],
        { preconditions: [{ type: 'fact', key: 'eddie.place', notEquals: 'alley' }], onInterrupt: 'restart' },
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
        { do: 'say', line: 'lou-call' },
        { do: 'wait', minutes: 5 },
        { do: 'release', target: 'phone-booth' },
      ]),
    },
    schedule: [
      { task: 'buy-clock', at: '23:02' },
      { task: 'swap', after: { event: { type: 'clock-bought' }, minutes: 7 } },
      { task: 'loiter', after: { event: { type: 'bomb-planted' }, minutes: 1 } },
      { task: 'call', after: { event: { type: 'bomb-planted' }, minutes: 10 } },
    ],
  },
];
