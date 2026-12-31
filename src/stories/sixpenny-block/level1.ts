import { defineLevel } from '../../engine/loader/load';
import { cast } from './cast';
import { dialogue } from './dialogue';
import { map } from './map';

/**
 * Level 1, "Last Call" (docs/STORY_SIXPENNY_BLOCK_LEVEL_1.md), in grey-box: the block, its places,
 * the loop, and Eddie, Doyle and Lou. The rest arrive later, with the bomb in milestone 5, so for
 * now every loop runs to the hard limit.
 */
export const level1 = defineLevel({
  id: 'sixpenny-block-1',
  seed: 'sixpenny-block-1',
  time: { start: '23:00', ticksPerMinute: 100 },
  loop: {
    endsAfter: [{ type: 'bomb-explodes' }, { type: 'bomb-stopped' }],
    aftermathMinutes: 4,
    hardLimitMinutes: 90,
    win: [
      { type: 'fact', key: 'bomb.stopped', equals: true },
      { type: 'fact', key: 'lou.caught', equals: true },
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
    'bomb.stopped': false,
    'lou.caught': false,
    'lou.suspicion': 0,
    'lou.questioned': false,
    'eddie.introduced': false,
    'eddie.warned': false,
    'doyle.doubts': false,
  },
  npcs: cast,
  conversations: dialogue,
  // How the crime pushes back (story notes, "When the criminals push back").
  triggers: [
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
  ],
  clues: [
    { id: 'lou-clock', text: 'clue-lou-clock' },
    { id: 'lou-swap', text: 'clue-lou-swap' },
    { id: 'doyle-stock', text: 'clue-doyle-stock' },
    { id: 'lou-call', text: 'clue-lou-call' },
  ],
  deductions: [
    { id: 'lou-bomb', text: 'deduction-lou-bomb', needs: ['lou-clock', 'lou-swap', 'lou-call'] },
    { id: 'doyle-unaware', text: 'deduction-doyle-unaware', needs: ['doyle-stock', 'lou-bomb'] },
  ],
});
