import type { SceneryDefinition } from '../../engine/render/scenery';
import type { World } from '../../engine/sim/world';

const fact = (world: World, key: string): boolean => world.facts.get(key) === true;
const burning = (world: World): boolean =>
  fact(world, 'bomb.exploded') || fact(world, 'fire.burned') || (fact(world, 'fire.lit') && !fact(world, 'fire.out'));

/** The truck, barrels, lamps and fire on the Sixpenny Block, and Biscuit at Ruth's heels. */
export const scenery: readonly SceneryDefinition[] = [
  // Parked beside where Eddie stands, off the line people walk down the alley.
  { kind: 'truck', marker: 'truck', offset: { x: 0, z: 1.6 } },
  { kind: 'barrels', marker: 'truck', offset: { x: 0.75, y: 0.75, z: 1.6 }, show: (world) => !fact(world, 'barrels.down') },
  { kind: 'barrels', marker: 'barrels', offset: { x: 0, z: -0.6 }, show: (world) => fact(world, 'barrels.down') },
  { kind: 'barrel', marker: 'barrels', offset: { x: 1.2, z: -0.4 } },
  { kind: 'car', marker: 'street-east', offset: { x: -2.5, z: -0.4 } },
  { kind: 'crates', marker: 'alley-hatch', offset: { x: 1.4, z: -0.2 } },
  { kind: 'crates', marker: 'diner-ladder', offset: { x: -1.4, z: -0.2 } },
  { kind: 'lamp-post', marker: 'alley-mouth', offset: { x: -0.8, z: -1.6 } },
  { kind: 'lamp-post', marker: 'street-west', offset: { x: -0.2, z: -6 } },
  { kind: 'lamp-post', marker: 'street-east', offset: { x: 1.2, z: 1.5 } },
  { kind: 'fire-box', marker: 'fire-box' },
  { kind: 'fire', marker: 'barrels', offset: { x: 0.3, z: -0.2 }, show: burning },
  { kind: 'dog', follow: 'ruth' },
];
