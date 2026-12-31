import {
  awning,
  barberChair,
  barberPole,
  bed,
  bin,
  booth,
  chequers,
  counter,
  hydrant,
  shelves,
  sign,
  slab,
  stools,
  table,
} from '../../engine/render/furniture';
import type { Tints } from '../../engine/render/pieceMeshes';
import type { PropPart } from '../../engine/render/props';
import type { SceneryDefinition } from '../../engine/render/scenery';
import type { World } from '../../engine/sim/world';
import { truckPullUp } from './cast';

const fact = (world: World, key: string): boolean => world.facts.get(key) === true;
const burning = (world: World): boolean =>
  fact(world, 'bomb.exploded') || fact(world, 'fire.burned') || (fact(world, 'fire.lit') && !fact(world, 'fire.out'));

/** The tick Eddie's truck was heard coming, if it has been this loop. */
const truckHeard = (world: World): number | undefined =>
  world.events.log.find((event) => event.type === 'sound' && event.payload.sound === 'truck')?.tick;
/** How far west the truck starts, beyond the edge of the map. */
const truckRun = 28;
/** It comes in from the dark, braking all the way. */
const pullingUp = (world: World, alpha: number): number => {
  const done = Math.min(1, Math.max(0, (world.elapsed + alpha - truckHeard(world)!) / truckPullUp.ticks));
  return -truckRun * (1 - done) ** 2;
};
/** Parked beside where Eddie stands, off the line people walk down the alley, cab leading. */
const truck = { marker: 'truck', turn: 2, slide: pullingUp } as const;

/** A muted colour for each building, so they can be told apart at night. */
export const tints: Tints = {
  diner: { wall: 0x9a6258, floor: 0xa8a294 },
  barbershop: { wall: 0x548088, floor: 0x6e503c },
  'pawn-shop': { wall: 0x86804e, floor: 0x665640 },
  tenement: { wall: 0x92584a, floor: 0x6c503c },
  laundry: { wall: 0x66769a, floor: 0x555a66 },
  'boarding-house': { wall: 0x785a7c, floor: 0x555a66 },
  'shuttered-store': { wall: 0x6e685c, floor: 0x555a66 },
  kiosk: { wall: 0x4a7a5a, floor: 0x555a66 },
};

/** Something that stands where it is all night. */
const at = (
  parts: readonly PropPart[],
  x: number,
  z: number,
  extra: Partial<Pick<SceneryDefinition, 'turn' | 'building' | 'offset'>> & { level?: number } = {},
): SceneryDefinition => {
  const { level = 0, ...rest } = extra;
  return { parts, at: { level, x, z }, ...rest };
};
const cellar = { level: -1 } as const;
/** Up on a roof, over the street front. */
const rooftop = (building: string, height: number) => ({ building, offset: { x: 0, y: height, z: 0 } });
const front = (building: string) => ({ building });

const street: readonly SceneryDefinition[] = [
  at(slab('paving', 42, 1.6), 27, 5.2),
  at(slab('paving', 1.8, 28), 5.1, 20),
  ...Array.from({ length: 16 }, (_, i) => at(slab('white', 1.4, 0.12), 2 + i * 3, 1.35)),
  at(hydrant(), 17.4, 5),
  at(bin(), 27.5, 5.4),
  at(bin(), 12.6, 16.3),
  at(bin(), 13.2, 16.3),
  at(bin(), 28.4, 16.3),
  at(bin(), 33.6, 20.6),
  // Late traffic, one each way, off the map for a while between passes.
  { kind: 'car', at: { level: 0, x: 34, z: 0.45 }, cruise: { from: 80, to: -35, speed: 7 } },
  { kind: 'car', at: { level: 0, x: 6, z: 2.15 }, turn: 2, cruise: { from: -55, to: 75, speed: 6 } },
  { kind: 'lamp-post', at: { level: 0, x: 18, z: 4.6 } },
  { kind: 'lamp-post', at: { level: 0, x: 37.5, z: 4.6 } },
  // Shop fronts.
  at(awning(9, 'red', 'white'), 12, 6, front('diner')),
  at(awning(8, 'teal', 'white'), 22.5, 6, front('barbershop')),
  at(awning(8, 'green', 'white'), 32.5, 6, front('pawn-shop')),
  at(barberPole(), 23.4, 5.7, front('barbershop')),
  at(sign('DINER', 'neon-red'), 12, 6.5, rooftop('diner', 4.6)),
  at(sign('BARBER', 'neon-teal'), 22.5, 6.5, rooftop('barbershop', 8.1)),
  at(sign('PAWN', 'neon-amber'), 32.5, 6.5, rooftop('pawn-shop', 8.1)),
  at(sign('NEWS', 'neon-amber', 0.16), 22.5, 4.9, rooftop('kiosk', 4.5)),
];

const rooms: readonly SceneryDefinition[] = [
  // Flynn's Diner.
  at(chequers(10, 4), 12, 9),
  at(counter(4), 10.4, 10.55),
  at(stools(5), 10.4, 10),
  at(booth(), 9.9, 7.5),
  at(booth(), 13.6, 7.5),
  at(booth(), 15.7, 7.5),
  at(counter(3), 9, 14.6),
  at(shelves(3), 15, 12.35),
  // Sal's barbershop.
  at(barberChair(), 19.4, 7.7),
  at(barberChair(), 21.1, 7.7),
  at(barberChair(), 24.6, 7.7),
  at(shelves(3), 26.65, 9, { turn: 3 }),
  at(shelves(2), 24, 14.65, { turn: 2 }),
  // The speakeasy under it.
  at(slab('rug', 6, 3.4), 22.6, 10, cellar),
  at(slab('wood', 2.6, 2.2, 0.14), 19.4, 8.2, cellar),
  at(shelves(2.6), 25.4, 7.3, cellar),
  at(counter(2.6), 25.4, 8, cellar),
  at(stools(3), 25.4, 9.4, cellar),
  at(table(), 21.4, 10.6, cellar),
  at(table(), 23.6, 9.7, cellar),
  at(table(), 25.2, 11, cellar),
  at(table(), 19.3, 10.9, cellar),
  at(shelves(2.4), 20, 14.65, { ...cellar, turn: 2 }),
  { kind: 'crates', at: { level: -1, x: 22.6, z: 14.4 } },
  // Pawn shop.
  at(counter(3.4), 32.4, 9.6),
  at(shelves(4), 36.65, 9, { turn: 3 }),
  at(shelves(4), 28.35, 9, { turn: 1 }),
  { kind: 'crates', at: { level: 0, x: 35.5, z: 14.3 } },
  // Tenement flat.
  at(bed(), 19.7, 23),
  at(bed(), 19.7, 31.6),
  at(table(), 16.5, 27.5),
  at(slab('rug', 4, 3), 16.5, 27.5),
  at(shelves(2.5), 20.65, 27, { turn: 3 }),
];

/** The truck, barrels, lamps and fire on the Sixpenny Block, Biscuit at Ruth's heels, and the furnishings. */
export const scenery: readonly SceneryDefinition[] = [
  ...street,
  ...rooms,
  // Parked beside where Eddie stands, off the line people walk down the alley.
  { ...truck, kind: 'truck', offset: { x: 0, z: 1.6 }, show: (world) => truckHeard(world) !== undefined },
  {
    ...truck,
    kind: 'barrels',
    offset: { x: -0.75, y: 0.75, z: 1.6 },
    show: (world) => truckHeard(world) !== undefined && !fact(world, 'barrels.down'),
  },
  { kind: 'barrels', marker: 'barrels', offset: { x: 0, z: -0.6 }, show: (world) => fact(world, 'barrels.down') },
  { kind: 'barrel', marker: 'barrels', offset: { x: 1.2, z: -0.4 } },
  { kind: 'crates', marker: 'alley-hatch', offset: { x: 1.4, z: -0.2 } },
  { kind: 'crates', marker: 'diner-ladder', offset: { x: -1.4, z: -0.2 } },
  { kind: 'lamp-post', marker: 'alley-mouth', offset: { x: -0.8, z: -1.6 } },
  { kind: 'lamp-post', marker: 'street-west', offset: { x: -0.2, z: -6 } },
  { kind: 'lamp-post', marker: 'street-east', offset: { x: 1.2, z: 1.5 } },
  { kind: 'fire-box', marker: 'fire-box' },
  { kind: 'fire', marker: 'barrels', offset: { x: 0.3, z: -0.2 }, show: burning },
  { kind: 'dog', follow: 'ruth' },
];
