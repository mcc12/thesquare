import { defineLevel } from '../../engine/loader/load';
import { cast } from './cast';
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
  facts: { 'bomb.stopped': false, 'lou.caught': false, 'lou.suspicion': 0 },
  npcs: cast,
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
  ],
});
