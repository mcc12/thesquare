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
  facts: { 'bomb.stopped': false, 'lou.caught': false },
  npcs: cast,
});
