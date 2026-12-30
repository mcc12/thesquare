import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const packageJson = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { dependencies: Record<string, string> };

describe('dependencies', () => {
  it('pins @pixi/3d to an exact version because it is pre-1.0', () => {
    expect(packageJson.dependencies['@pixi/3d']).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
