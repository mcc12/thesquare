import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { importSpecifiers, nondeterministicUses } from './support/sourceRules';

const srcDir = fileURLToPath(new URL('../src/', import.meta.url));

/** Engine systems that must run headless and deterministically (spec sections 4 and 5). */
const headlessSystems = ['sim', 'npc', 'events', 'loader', 'nav', 'notebook', 'dialogue'];

interface SourceFile {
  /** Path relative to `src/`, with forward slashes. */
  path: string;
  imports: string[];
  text: string;
}

const sourceFiles: SourceFile[] = readdirSync(srcDir, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.ts'))
  .map((file) => {
    const text = readFileSync(srcDir + file, 'utf8');
    return { path: file.replaceAll('\\', '/'), imports: importSpecifiers(text), text };
  });

/** Resolves a relative import to a path relative to `src/`; bare package imports return undefined. */
function resolveImport(from: string, specifier: string): string | undefined {
  return specifier.startsWith('.')
    ? posix.normalize(posix.join(posix.dirname(from), specifier))
    : undefined;
}

const isInside = (path: string, folder: string): boolean => path.startsWith(`${folder}/`);
const isHeadless = (path: string): boolean =>
  headlessSystems.some((system) => isInside(path, `engine/${system}`));
const isPixiPackage = (specifier: string): boolean =>
  specifier === 'pixi.js' || specifier.startsWith('pixi.js/') || specifier.startsWith('@pixi/');

describe('source rule helpers', () => {
  it('finds every kind of import', () => {
    const source = `
      import { a } from './a';
      import type { B } from "./b";
      import './side-effect';
      export { c } from './c';
      export * from './d';
      const e = await import('./e');
    `;

    expect(importSpecifiers(source)).toEqual(['./a', './b', './side-effect', './c', './d', './e']);
  });

  it('flags randomness, the wall clock and timers', () => {
    const source = `
      Math.random();
      Date.now();
      new Date();
      performance.now();
      crypto.randomUUID();
      setTimeout(() => {}, 1);
      setInterval(() => {}, 1);
      requestAnimationFrame(() => {});
    `;

    expect(nondeterministicUses(source)).toEqual([
      'Math.random',
      'Date',
      'Date',
      'performance',
      'crypto',
      'setTimeout',
      'setInterval',
      'requestAnimationFrame',
    ]);
  });

  it('ignores comments, strings and property names', () => {
    const source = `
      // Math.random() and Date.now() are banned
      const note = 'performance.now()';
      const rng = { random: () => 0.5, Date: 1 };
      rng.random();
      interface Clock { performance: number; setTimeout(): void }
    `;

    expect(nondeterministicUses(source)).toEqual([]);
  });
});

describe('architecture boundaries', () => {
  it('scans the real source tree', () => {
    expect(sourceFiles.map((file) => file.path)).toContain('engine/render/blockScene.ts');
  });

  it('never lets the engine import from stories', () => {
    const violations = sourceFiles
      .filter((file) => isInside(file.path, 'engine'))
      .flatMap((file) =>
        file.imports
          .filter((specifier) => {
            const target = resolveImport(file.path, specifier);
            return target !== undefined && (target === 'stories' || isInside(target, 'stories'));
          })
          .map((specifier) => `${file.path} imports ${specifier}`),
      );

    expect(violations).toEqual([]);
  });

  it('keeps headless systems free of PixiJS and rendering code', () => {
    const violations = sourceFiles
      .filter((file) => isHeadless(file.path))
      .flatMap((file) =>
        file.imports
          .filter((specifier) => {
            const target = resolveImport(file.path, specifier);
            return target === undefined ? isPixiPackage(specifier) : !isHeadless(target);
          })
          .map((specifier) => `${file.path} imports ${specifier}`),
      );

    expect(violations).toEqual([]);
  });

  it('keeps headless systems deterministic', () => {
    const violations = sourceFiles
      .filter((file) => isHeadless(file.path) && !file.path.endsWith('.test.ts'))
      .flatMap((file) =>
        nondeterministicUses(file.text).map((use) => `${file.path} uses ${use}`),
      );

    expect(violations).toEqual([]);
  });

  it('only imports @pixi/3d inside engine/render', () => {
    const violations = sourceFiles
      .filter((file) => !isInside(file.path, 'engine/render'))
      .flatMap((file) =>
        file.imports
          .filter((specifier) => specifier === '@pixi/3d' || specifier.startsWith('@pixi/3d/'))
          .map((specifier) => `${file.path} imports ${specifier}`),
      );

    expect(violations).toEqual([]);
  });
});
