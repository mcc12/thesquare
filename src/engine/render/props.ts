import type { Box } from './blockModel';

/** Noir greys lifted by muted colour; bright red is for danger and neon, amber for light. */
export type PropMaterial =
  | 'body'
  | 'dark'
  | 'wood'
  | 'metal'
  | 'red'
  | 'amber'
  | 'lamp'
  | 'glass'
  | 'fur'
  | 'fire'
  | 'flame'
  | 'white'
  | 'green'
  | 'teal'
  | 'paving'
  | 'rug'
  | 'neon-red'
  | 'neon-teal'
  | 'neon-amber';

export type PropKind = 'truck' | 'barrel' | 'barrels' | 'car' | 'crates' | 'lamp-post' | 'fire-box' | 'dog' | 'fire';

export interface PropPart {
  readonly material: PropMaterial;
  readonly box: Box;
}

/** A box centred on `x` and `z`, standing on `y`. */
export const part = (material: PropMaterial, x: number, y: number, z: number, w: number, h: number, d: number): PropPart => ({
  material,
  box: { min: { x: x - w / 2, y, z: z - d / 2 }, max: { x: x + w / 2, y: y + h, z: z + d / 2 } },
});

/** Two crossed boxes read as a round barrel, with two iron hoops. */
const barrel = (x: number, y: number, z: number): PropPart[] => [
  part('wood', x, y, z, 0.56, 0.78, 0.4),
  part('wood', x, y, z, 0.4, 0.78, 0.56),
  ...[0.12, 0.6].flatMap((up) => [part('metal', x, y + up, z, 0.58, 0.06, 0.42), part('metal', x, y + up, z, 0.42, 0.06, 0.58)]),
];

const wheels = (xs: readonly number[], half: number, size: number): PropPart[] =>
  xs.flatMap((x) => [-half, half].map((z) => part('dark', x, 0, z, size, size, 0.24)));

/** Parts of a prop around its own origin on the ground, lengthways along x. */
export const props: Record<PropKind, () => PropPart[]> = {
  truck: () => [
    ...wheels([-1.6, 1.5], 0.85, 0.7),
    part('dark', 0, 0.45, 0, 4.4, 0.18, 1.5),
    // Cab, at the west end.
    part('body', -1.45, 0.63, 0, 1.3, 0.75, 1.75),
    part('glass', -1.55, 1.38, 0, 1.05, 0.55, 1.7),
    part('body', -1.45, 1.93, 0, 1.35, 0.12, 1.8),
    part('body', -2.35, 0.63, 0, 0.55, 0.45, 1.2),
    part('amber', -2.64, 0.75, -0.42, 0.06, 0.14, 0.18),
    part('amber', -2.64, 0.75, 0.42, 0.06, 0.14, 0.18),
    // Flatbed with low sides.
    part('wood', 0.75, 0.63, 0, 2.85, 0.12, 1.8),
    part('wood', 0.75, 0.75, -0.86, 2.85, 0.28, 0.08),
    part('wood', 0.75, 0.75, 0.86, 2.85, 0.28, 0.08),
    part('wood', 2.14, 0.75, 0, 0.08, 0.28, 1.8),
  ],
  barrel: () => barrel(0, 0, 0),
  barrels: () => [...barrel(-0.62, 0, 0.1), ...barrel(0, 0, -0.05), ...barrel(0.62, 0, 0.08), ...barrel(-0.3, 0.8, 0)],
  car: () => [
    ...wheels([-1.25, 1.25], 0.78, 0.62),
    part('dark', 0, 0.35, 0, 4, 0.15, 1.4),
    part('body', 0, 0.5, 0, 3.8, 0.55, 1.5),
    part('glass', 0.3, 1.05, 0, 1.8, 0.45, 1.38),
    part('body', 0.3, 1.5, 0, 1.9, 0.12, 1.45),
    part('amber', -1.92, 0.7, -0.45, 0.06, 0.14, 0.16),
    part('amber', -1.92, 0.7, 0.45, 0.06, 0.14, 0.16),
  ],
  crates: () => [
    part('wood', -0.3, 0, 0, 0.7, 0.6, 0.7),
    part('wood', 0.45, 0, 0.1, 0.6, 0.5, 0.6),
    part('wood', -0.25, 0.6, 0.05, 0.5, 0.45, 0.5),
  ],
  'lamp-post': () => [
    part('metal', 0, 0, 0, 0.28, 0.3, 0.28),
    part('metal', 0, 0.3, 0, 0.12, 3, 0.12),
    part('lamp', 0, 3.3, 0, 0.3, 0.3, 0.3),
    part('dark', 0, 3.6, 0, 0.4, 0.08, 0.4),
  ],
  'fire-box': () => [part('metal', 0, 0, 0, 0.1, 1.1, 0.1), part('red', 0, 1.1, 0, 0.36, 0.46, 0.22)],
  dog: () => [
    part('fur', 0, 0.22, 0, 0.55, 0.26, 0.24),
    part('fur', 0.3, 0.38, 0, 0.24, 0.24, 0.22),
    part('dark', 0.46, 0.4, 0, 0.12, 0.1, 0.12),
    part('dark', 0.26, 0.62, -0.08, 0.08, 0.12, 0.05),
    part('dark', 0.26, 0.62, 0.08, 0.08, 0.12, 0.05),
    part('fur', -0.33, 0.45, 0, 0.14, 0.06, 0.06),
    ...[-0.2, 0.2].flatMap((x) => [-0.08, 0.08].map((z) => part('fur', x, 0, z, 0.08, 0.22, 0.08))),
    part('red', 0.2, 0.34, 0, 0.06, 0.28, 0.25),
  ],
  fire: () => [
    part('fire', -0.45, 0, 0.1, 0.5, 0.7, 0.5),
    part('fire', 0.25, 0, -0.15, 0.6, 1, 0.55),
    part('fire', 0.6, 0, 0.3, 0.35, 0.55, 0.35),
    part('flame', -0.4, 0.1, 0.12, 0.24, 0.9, 0.24),
    part('flame', 0.25, 0.1, -0.12, 0.3, 1.35, 0.3),
    part('flame', 0.62, 0.05, 0.3, 0.16, 0.75, 0.16),
  ],
};
