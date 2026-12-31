/**
 * The detective's appearance (technical spec section 10). Each part has a list of options; a
 * profile stores the chosen index per part, and parts it doesn't list use the first.
 */
export const appearanceParts = {
  build: ['average', 'slight', 'broad', 'tall', 'short', 'stout', 'lanky', 'hourglass', 'curvy', 'petite', 'willowy'],
  skin: ['fair', 'olive', 'brown', 'deep'],
  hair: ['short', 'bob', 'bun', 'none', 'long', 'curls', 'quiff', 'ponytail'],
  face: ['plain', 'glasses', 'moustache'],
  outfit: ['suit', 'overcoat', 'dress'],
  coat: ['charcoal', 'brown', 'navy', 'tan'],
  // Profiles store positions in these lists, so new options go at the end.
  hat: ['fedora', 'cap', 'none', 'bowler', 'cloche'],
  accent: ['red', 'amber', 'teal', 'white'],
} as const;

export type AppearancePart = keyof typeof appearanceParts;
export type Appearance = Readonly<Record<string, number>>;
export type Choice<P extends AppearancePart> = (typeof appearanceParts)[P][number];

export const partNames = Object.keys(appearanceParts) as AppearancePart[];

export function chosen<P extends AppearancePart>(appearance: Appearance, part: P): Choice<P> {
  const options: readonly Choice<P>[] = appearanceParts[part];
  return options[appearance[part] ?? 0] ?? options[0];
}

/** The appearance with a part moved on `step` options, wrapping round. */
export function cycleChoice(appearance: Appearance, part: AppearancePart, step: number): Appearance {
  const count = appearanceParts[part].length;
  const index = appearanceParts[part].indexOf(chosen(appearance, part) as never);
  return { ...appearance, [part]: (index + step + count) % count };
}

/** What a figure wears and its colours; anything left out is as the model has it, or not worn. */
export interface FigureLook {
  readonly coat?: number;
  readonly skin?: number;
  /** A tie or scarf in this colour. */
  readonly accent?: number;
  readonly hat?: 'fedora' | 'cap' | 'bowler' | 'cloche';
  readonly hair?: Exclude<Choice<'hair'>, 'none'>;
  readonly glasses?: boolean;
  readonly moustache?: boolean;
  readonly outfit?: 'overcoat' | 'dress';
  /** How much wider or narrower than usual. */
  readonly width?: number;
  /** How much taller or shorter than usual. */
  readonly height?: number;
  readonly belly?: boolean;
  /** The body with a waist and hips, in place of the straight one. */
  readonly curved?: boolean;
}

const skins: Record<Choice<'skin'>, number> = { fair: 0xc9a48a, olive: 0xa47a5a, brown: 0x7b5238, deep: 0x53382a };
const coats: Record<Choice<'coat'>, number> = { charcoal: 0x4a4a50, brown: 0x6b4a2b, navy: 0x2b3a5c, tan: 0x9a8262 };
const accents: Record<Choice<'accent'>, number> = { red: 0xa3232b, amber: 0xd08a1f, teal: 0x1f7a74, white: 0xdcd8cf };
const builds: Record<Choice<'build'>, Pick<FigureLook, 'width' | 'height' | 'belly' | 'curved'>> = {
  average: { width: 1, height: 1 },
  slight: { width: 0.86, height: 1 },
  broad: { width: 1.16, height: 1 },
  tall: { width: 1.02, height: 1.08 },
  short: { width: 0.98, height: 0.9 },
  stout: { width: 1.22, height: 0.96, belly: true },
  lanky: { width: 0.86, height: 1.08 },
  hourglass: { width: 1, height: 0.98, curved: true },
  curvy: { width: 1.14, height: 0.96, curved: true },
  petite: { width: 0.9, height: 0.9, curved: true },
  willowy: { width: 0.9, height: 1.06, curved: true },
};

export function figureLook(appearance: Appearance): FigureLook {
  const hat = chosen(appearance, 'hat');
  const hair = chosen(appearance, 'hair');
  const face = chosen(appearance, 'face');
  const outfit = chosen(appearance, 'outfit');
  return {
    coat: coats[chosen(appearance, 'coat')],
    skin: skins[chosen(appearance, 'skin')],
    accent: accents[chosen(appearance, 'accent')],
    hat: hat === 'none' ? undefined : hat,
    hair: hair === 'none' ? undefined : hair,
    glasses: face === 'glasses',
    moustache: face === 'moustache',
    outfit: outfit === 'suit' ? undefined : outfit,
    ...builds[chosen(appearance, 'build')],
  };
}
