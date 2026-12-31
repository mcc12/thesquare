import { defineLevel } from '../../engine/loader/load';
import { cast } from './cast';
import { dialogue } from './dialogue';
import { map } from './map';

const factIs = (key: string, value: string | boolean) => ({ type: 'fact', key, equals: value }) as const;

const detectiveNearBarrels = {
  type: 'any',
  conditions: ['speakeasy', 'speakeasy-store', 'barbershop-back'].map((area) => factIs('detective.place', area)),
} as const;

/** Otto's keys, Vivian's help or Sal's trust open the barrel cage. */
const cageOpen = {
  type: 'any',
  conditions: [factIs('item.keys', true), factIs('vivian.paid', true), factIs('sal.convinced', true)],
} as const;

const inCellar = (who: string) => ({
  type: 'any',
  conditions: ['speakeasy', 'speakeasy-store'].map((area) => factIs(`${who}.place`, area)),
});

/**
 * Level 1, "Last Call" (docs/STORY_SIXPENNY_BLOCK_LEVEL_1.md), in grey-box: the block, its places,
 * the loop, the cast and residents, the bomb, and the ways of stopping it and of catching Lou.
 */
export const level1 = defineLevel({
  id: 'sixpenny-block-1',
  seed: 'sixpenny-block-1',
  time: { start: '23:00', ticksPerMinute: 100 },
  loop: {
    endsAfter: [{ type: 'bomb-explodes' }, { type: 'bomb-stopped' }, { type: 'fire-burns' }],
    aftermathMinutes: 4,
    hardLimitMinutes: 90,
    win: [
      { type: 'any', conditions: [factIs('crowd.safe', true), factIs('bomb.stopped', true)] },
      { type: 'any', conditions: [factIs('crowd.safe', true), factIs('fire.burned', false)] },
      factIs('lou.caught', true),
    ],
  },
  map,
  places: [
    { id: 'street' },
    { id: 'newsstand' },
    { id: 'phone-booth' },
    { id: 'diner' },
    { id: 'diner-kitchen' },
    { id: 'diner-roof' },
    { id: 'barbershop' },
    { id: 'barbershop-back' },
    { id: 'speakeasy' },
    { id: 'speakeasy-store' },
    { id: 'pawn-shop' },
    { id: 'pawn-back' },
    { id: 'alley' },
    { id: 'empty-lot' },
    { id: 'tenement-hall' },
    { id: 'tenement-flat' },
    { id: 'tenement-landing' },
    { id: 'pruitt-room' },
    { id: 'vivian-room' },
  ],
  travel: { defaultMinutes: 2 },
  facts: {
    'bomb.planted': false,
    'bomb.swapped': false,
    'bomb.exploded': false,
    'bomb.stopped': false,
    'bomb.cellar': false,
    'bomb.removed': false,
    'fire.lit': false,
    'fire.out': false,
    'fire.burned': false,
    'vivian.paid': false,
    'eddie.lingering': false,
    'barrels.down': false,
    'speakeasy.open': false,
    'clock.sold': false,
    'crowd.safe': false,
    'lou.caught': false,
    'lou.suspicion': 0,
    'lou.questioned': false,
    'eddie.introduced': false,
    'eddie.warned': false,
    'doyle.doubts': false,
    'doyle.turned': false,
    'sal.barred': false,
    'sal.convinced': false,
    'pruitt.listened': false,
  },
  items: [
    { id: 'diary', name: 'item-diary' },
    { id: 'receipt', name: 'item-receipt' },
    { id: 'keys', name: 'item-keys' },
    { id: 'cutters', name: 'item-cutters' },
    { id: 'camera', name: 'item-camera' },
    { id: 'photo', name: 'item-photo' },
    { id: 'treats', name: 'item-treats' },
    { id: 'fare', name: 'item-fare' },
  ],
  npcs: cast,
  conversations: dialogue,
  triggers: [
    // The bomb (story notes, "Undisturbed timeline"): its timer runs from the moment Lou plants it.
    {
      id: 'bomb-armed',
      when: { type: 'bomb-planted' },
      then: [
        { type: 'set-fact', key: 'bomb.planted', value: true },
        { type: 'emit', event: 'bomb-timer', afterMinutes: 42 },
      ],
    },
    {
      id: 'clock-sold',
      when: { type: 'clock-bought' },
      then: [{ type: 'set-fact', key: 'clock.sold', value: true }],
    },
    {
      id: 'barrels-are-down',
      when: { type: 'barrels-down' },
      then: [{ type: 'set-fact', key: 'barrels.down', value: true }],
    },
    {
      id: 'bomb-in-cellar',
      when: { type: 'barrels-down' },
      if: [factIs('bomb.swapped', true), factIs('bomb.stopped', false)],
      then: [{ type: 'set-fact', key: 'bomb.cellar', value: true }],
    },
    // With wire cutters, a way into the padlocked barrel cage and a quiet minute, the detective can defuse it.
    {
      id: 'defuse',
      while: [
        factIs('detective.place', 'speakeasy-store'),
        factIs('item.cutters', true),
        factIs('bomb.cellar', true),
        factIs('bomb.stopped', false),
        cageOpen,
      ],
      forMinutes: 1,
      then: [
        { type: 'set-fact', key: 'bomb.stopped', value: true },
        { type: 'learn', clue: 'defused' },
        { type: 'emit', event: 'bomb-stopped', afterMinutes: 10 },
      ],
    },
    {
      id: 'cage-locked',
      while: [
        factIs('detective.place', 'speakeasy-store'),
        factIs('bomb.cellar', true),
        factIs('bomb.stopped', false),
        { type: 'not', condition: cageOpen },
      ],
      then: [{ type: 'learn', clue: 'cage-locked' }],
    },
    // Lou misses a barrel taken with no decoy, and burns the place instead.
    {
      id: 'lou-notices',
      while: [factIs('bomb.removed', true), factIs('lou.caught', false)],
      forMinutes: 3,
      once: true,
      then: [{ type: 'npc-add-task', npc: 'lou', task: 'set-fire' }],
    },
    {
      id: 'smother-fire',
      while: [factIs('detective.place', 'speakeasy-store'), factIs('fire.lit', true), factIs('fire.out', false)],
      forMinutes: 0.5,
      then: [
        { type: 'set-fact', key: 'fire.out', value: true },
        { type: 'learn', clue: 'fire-out' },
      ],
    },
    {
      id: 'fire-takes-hold',
      when: { type: 'fire-spreads' },
      if: [factIs('fire.out', false)],
      then: [
        { type: 'set-fact', key: 'fire.burned', value: true },
        { type: 'learn', clue: 'fire' },
        { type: 'emit', event: 'fire-burns' },
        { type: 'emit', event: 'sound', payload: { sound: 'fire' } },
      ],
    },
    // Doyle breaks up anyone minding the truck under his nose, unless he has been drawn off or turned.
    {
      id: 'doyle-moves-eddie',
      while: [
        factIs('doyle.task', 'watch'),
        factIs('doyle.place', 'alley'),
        factIs('doyle.turned', false),
        factIs('eddie.task', 'guard-truck'),
        factIs('eddie.place', 'alley'),
      ],
      forMinutes: 0.3,
      then: [
        { type: 'npc-cancel-task', npc: 'eddie', task: 'guard-truck' },
        { type: 'npc-add-task', npc: 'eddie', task: 'moved-along' },
      ],
    },
    {
      id: 'biscuit-barks',
      while: [{ type: 'sees', by: 'ruth', who: 'lou' }],
      once: true,
      then: [{ type: 'npc-add-task', npc: 'ruth', task: 'bark' }],
    },
    // Walt's camera, used on the swap.
    {
      id: 'photograph-swap',
      while: [
        factIs('item.camera', true),
        { type: 'fact', key: 'lou.task', equals: 'swap' },
        { type: 'fact', key: 'lou.place', equals: 'alley' },
        { type: 'sees', by: 'detective', who: 'lou' },
      ],
      then: [
        { type: 'give-item', item: 'photo' },
        { type: 'learn', clue: 'photo' },
      ],
    },
    // With Eddie guarding it, the barrels go in as they left the brewery, and Lou gives up.
    {
      id: 'swap-stopped',
      when: { type: 'barrels-in' },
      if: [factIs('bomb.planted', false)],
      then: [
        { type: 'set-fact', key: 'bomb.stopped', value: true },
        { type: 'npc-cancel-task', npc: 'lou', task: 'swap' },
        { type: 'npc-cancel-task', npc: 'lou', task: 'back-stair' },
        // Time enough to see to Lou before the night is over.
        { type: 'emit', event: 'bomb-stopped', afterMinutes: 10 },
      ],
    },
    {
      id: 'bomb-goes-off',
      when: { type: 'bomb-timer' },
      if: [factIs('bomb.stopped', false)],
      then: [
        { type: 'set-fact', key: 'bomb.exploded', value: true },
        { type: 'emit', event: 'bomb-explodes' },
        { type: 'emit', event: 'sound', payload: { sound: 'explosion' } },
      ],
    },
    {
      id: 'blast-catches-sal',
      when: { type: 'bomb-explodes' },
      if: [inCellar('sal')],
      then: [{ type: 'npc-add-task', npc: 'sal', task: 'caught-in-blast' }],
    },
    {
      id: 'blast-catches-vivian',
      when: { type: 'bomb-explodes' },
      if: [inCellar('vivian')],
      then: [{ type: 'npc-add-task', npc: 'vivian', task: 'caught-in-blast' }],
    },
    {
      id: 'blast-startles-rosie',
      when: { type: 'bomb-explodes' },
      then: [{ type: 'npc-add-task', npc: 'rosie', task: 'startled' }],
    },
    // How the crime pushes back (story notes, "When the criminals push back").
    {
      id: 'doyle-moves-loiterer',
      while: [
        { type: 'fact', key: 'doyle.task', equals: 'watch' },
        { type: 'fact', key: 'detective.place', equals: 'alley' },
        { type: 'sees', by: 'doyle', who: 'detective' },
      ],
      forMinutes: 0.5,
      then: [{ type: 'npc-add-task', npc: 'doyle', task: 'move-along' }],
    },
    {
      id: 'lou-spots-watcher',
      while: [
        { type: 'fact', key: 'lou.task', equals: 'swap' },
        { type: 'fact', key: 'lou.place', equals: 'alley' },
        { type: 'sees', by: 'lou', who: 'detective' },
      ],
      forMinutes: 0.2,
      then: [
        { type: 'add-to-fact', key: 'lou.suspicion', amount: 1 },
        { type: 'npc-add-task', npc: 'lou', task: 'lie-low' },
      ],
    },
    // What the detective can learn (story notes, "Clues").
    {
      id: 'note-lou-clock',
      while: [
        { type: 'fact', key: 'lou.task', equals: 'buy-clock' },
        { type: 'fact', key: 'lou.place', equals: 'pawn-shop' },
        { type: 'sees', by: 'detective', who: 'lou' },
      ],
      then: [{ type: 'learn', clue: 'lou-clock' }],
    },
    {
      id: 'note-lou-swap',
      while: [
        { type: 'fact', key: 'lou.task', equals: 'swap' },
        { type: 'fact', key: 'lou.place', equals: 'alley' },
        { type: 'sees', by: 'detective', who: 'lou' },
      ],
      then: [{ type: 'learn', clue: 'lou-swap' }],
    },
    {
      id: 'note-doyle-stock',
      when: { type: 'heard', where: { by: 'detective', line: 'doyle-stock' } },
      then: [{ type: 'learn', clue: 'doyle-stock' }],
    },
    {
      id: 'note-lou-call',
      when: { type: 'heard', where: { by: 'detective', line: 'lou-call' } },
      then: [{ type: 'learn', clue: 'lou-call' }],
    },
    // The note that hired the detective is in their pocket when they arrive.
    {
      id: 'read-the-note',
      while: [factIs('detective.place', 'diner')],
      once: true,
      then: [{ type: 'learn', clue: 'note' }],
    },
    {
      id: 'note-blast',
      when: { type: 'bomb-explodes' },
      then: [{ type: 'learn', clue: 'blast' }],
    },
    {
      id: 'note-blast-barrels',
      when: { type: 'bomb-explodes' },
      if: [detectiveNearBarrels],
      then: [{ type: 'learn', clue: 'blast-barrels' }],
    },
  ],
  clues: [
    { id: 'note', text: 'clue-note' },
    { id: 'blast', text: 'clue-blast' },
    { id: 'blast-barrels', text: 'clue-blast-barrels' },
    { id: 'diary-swap', text: 'clue-diary-swap' },
    { id: 'lou-clock', text: 'clue-lou-clock' },
    { id: 'lou-swap', text: 'clue-lou-swap' },
    { id: 'doyle-stock', text: 'clue-doyle-stock' },
    { id: 'lou-call', text: 'clue-lou-call' },
    { id: 'defused', text: 'clue-defused' },
    { id: 'photo', text: 'clue-photo' },
    { id: 'fire', text: 'clue-fire' },
    { id: 'fire-out', text: 'clue-fire-out' },
    { id: 'cage-locked', text: 'clue-cage-locked' },
    { id: 'vivian-train', text: 'clue-vivian-train' },
    { id: 'doyle-paid', text: 'clue-doyle-paid' },
  ],
  deductions: [
    { id: 'lou-bomb', text: 'deduction-lou-bomb', needs: ['lou-clock', 'lou-swap', 'lou-call'] },
    { id: 'doyle-unaware', text: 'deduction-doyle-unaware', needs: ['doyle-stock', 'lou-bomb'] },
  ],
});
