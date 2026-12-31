import { readFileSync } from 'node:fs';

import { NodeIO } from '@gltf-transform/core';
import { expect, test } from 'vitest';

import { buildFigure } from '../scripts/models/figure';

test('the committed figure matches its generator (run `npm run models` after changing it)', async () => {
  const committed = readFileSync(new URL('../public/models/figure.glb', import.meta.url));
  const generated = await new NodeIO().writeBinary(buildFigure());
  expect(Buffer.from(generated).equals(committed)).toBe(true);
});
