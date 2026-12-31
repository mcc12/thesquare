import { part, type PropMaterial, type PropPart } from './props';

/** Street dressing and furniture, built to size. Each sits around its own origin, lengthways along x. */

/** Letters five tall, top row first, for neon signs. N and W need five dots across to read. */
const letters: Readonly<Record<string, string>> = {
  A: '010101111101101',
  B: '110101110101110',
  D: '110101101101110',
  E: '111100110100111',
  I: '111010010010111',
  N: '1000111001101011001110001',
  P: '110101110100100',
  R: '110101110110101',
  S: '011100010001110',
  W: '1000110001101011010101010',
};

/** Neon lettering on a dark board, read from the south. `pixel` is the size of one dot in metres. */
export function sign(text: string, neon: PropMaterial, pixel = 0.22): PropPart[] {
  const glyphs = [...text].map((letter) => {
    const dots = letters[letter];
    if (!dots) throw new Error(`No sign letter for ${letter}`);
    return { dots, columns: dots.length / 5 };
  });
  const width = glyphs.reduce((sum, glyph) => sum + (glyph.columns + 1) * pixel, -pixel);
  const parts = [part('dark', 0, -pixel, -0.08, width + pixel * 2, pixel * 7, 0.08)];
  let left = -width / 2;
  for (const { dots, columns } of glyphs) {
    [...dots].forEach((dot, at) => {
      if (dot !== '1') return;
      const x = left + (at % columns) * pixel + pixel / 2;
      parts.push(part(neon, x, (4 - Math.floor(at / columns)) * pixel, 0, pixel, pixel, 0.08));
    });
    left += (columns + 1) * pixel;
  }
  return parts;
}

/** A striped shop awning sticking out northwards from a wall at z = 0. */
export function awning(width: number, a: PropMaterial, b: PropMaterial): PropPart[] {
  const stripes = Math.round(width / 0.5);
  const each = width / stripes;
  return Array.from({ length: stripes }, (_, i) => {
    const x = -width / 2 + each * (i + 0.5);
    const material = i % 2 ? b : a;
    return [part(material, x, 2.7, -0.3, each, 0.08, 0.6), part(material, x, 2.5, -0.62, each, 0.24, 0.05)];
  }).flat();
}

export const slab = (material: PropMaterial, width: number, depth: number, height = 0.012): PropPart[] => [
  part(material, 0, 0, 0, width, height, depth),
];

/** Every other metre square of a floor, so it reads as chequered tiles. */
export function chequers(columns: number, rows: number): PropPart[] {
  const parts: PropPart[] = [];
  for (let column = 0; column < columns; column++) {
    for (let row = column % 2; row < rows; row += 2) {
      parts.push(part('dark', column - columns / 2 + 0.5, 0, row - rows / 2 + 0.5, 1, 0.012, 1));
    }
  }
  return parts;
}

export const counter = (length: number): PropPart[] => [
  part('wood', 0, 0, 0, length, 0.95, 0.45),
  part('metal', 0, 0.95, 0, length + 0.1, 0.07, 0.55),
];

export const stools = (count: number, spacing = 0.8): PropPart[] =>
  Array.from({ length: count }, (_, i) => (i - (count - 1) / 2) * spacing).flatMap((x) => [
    part('metal', x, 0, 0, 0.07, 0.55, 0.07),
    part('red', x, 0.55, 0, 0.32, 0.1, 0.32),
  ]);

export const table = (): PropPart[] => [
  part('metal', 0, 0, 0, 0.1, 0.72, 0.1),
  part('wood', 0, 0.72, 0, 0.8, 0.06, 0.8),
  part('amber', 0.12, 0.78, 0, 0.08, 0.14, 0.08),
];

export const booth = (): PropPart[] => [
  ...table(),
  ...[-1, 1].flatMap((side) => [
    part('red', side * 0.68, 0, 0, 0.36, 0.46, 0.85),
    part('red', side * 0.86, 0, 0, 0.14, 1.15, 0.85),
  ]),
];

export const barberChair = (): PropPart[] => [
  part('metal', 0, 0, 0, 0.5, 0.12, 0.5),
  part('metal', 0, 0.12, 0, 0.16, 0.36, 0.16),
  part('red', 0, 0.48, 0, 0.6, 0.16, 0.6),
  part('red', 0, 0.64, 0.26, 0.55, 0.75, 0.14),
  part('metal', -0.34, 0.66, 0, 0.08, 0.1, 0.55),
  part('metal', 0.34, 0.66, 0, 0.08, 0.1, 0.55),
];

/** Shelving stocked with bottles or pledged odds and ends. */
export function shelves(length: number): PropPart[] {
  const goods: readonly PropMaterial[] = ['green', 'amber', 'metal', 'red', 'white', 'teal'];
  const parts = [part('wood', 0, 0, -0.15, length, 1.9, 0.06)];
  for (const [shelf, y] of [0.45, 0.95, 1.45].entries()) {
    parts.push(part('wood', 0, y, 0, length, 0.05, 0.3));
    for (let i = 0; i * 0.3 + 0.2 < length; i++) {
      const height = 0.14 + ((i * 7 + shelf * 3) % 4) * 0.06;
      parts.push(part(goods[(i + shelf * 2) % goods.length]!, -length / 2 + 0.2 + i * 0.3, y + 0.05, 0, 0.13, height, 0.13));
    }
  }
  return parts;
}

export const bed = (): PropPart[] => [
  part('wood', 0, 0, 0, 2, 0.3, 1),
  part('white', 0, 0.3, 0, 1.9, 0.16, 0.94),
  part('teal', 0.3, 0.46, 0, 1.3, 0.05, 0.98),
  part('white', -0.68, 0.46, 0, 0.35, 0.12, 0.6),
  part('wood', -1, 0, 0, 0.08, 0.9, 1),
];

export const bin = (): PropPart[] => [
  part('metal', 0, 0, 0, 0.5, 0.75, 0.38),
  part('metal', 0, 0, 0, 0.38, 0.75, 0.5),
  part('dark', 0, 0.75, 0, 0.56, 0.07, 0.56),
];

export const hydrant = (): PropPart[] => [
  part('red', 0, 0, 0, 0.26, 0.6, 0.26),
  part('red', 0, 0.34, 0, 0.46, 0.14, 0.14),
  part('metal', 0, 0.6, 0, 0.18, 0.12, 0.18),
];

export const barberPole = (): PropPart[] => [
  part('metal', 0, 0.9, 0, 0.3, 0.1, 0.3),
  ...Array.from({ length: 7 }, (_, i) => part((['red', 'white', 'teal'] as const)[i % 3]!, 0, 1 + i * 0.14, 0, 0.2, 0.14, 0.2)),
  part('amber', 0, 1.98, 0, 0.26, 0.18, 0.26),
];
