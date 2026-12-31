import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { FluentBundle, FluentResource } from '@fluent/bundle';
import { Junk, Message, Term, parse } from '@fluent/syntax';
import { describe, expect, it } from 'vitest';

import { fallbackLanguage, languages } from '../src/engine/ui/i18n/languages';

const srcDir = fileURLToPath(new URL('../src/', import.meta.url));

interface MessageFile {
  /** Path relative to `src/`, with forward slashes. */
  path: string;
  /** The folder holding the language folders, such as `engine/ui/locales`. */
  root: string;
  language: string;
  name: string;
  source: string;
}

const ftlPaths = readdirSync(srcDir, { recursive: true, encoding: 'utf8' })
  .map((path) => path.replaceAll('\\', '/'))
  .filter((path) => path.endsWith('.ftl'))
  .sort();

const files: MessageFile[] = ftlPaths.flatMap((path) => {
  const match = /^(.+\/locales)\/([^/]+)\/([^/]+)$/.exec(path);
  return match
    ? [{ path, root: match[1], language: match[2], name: match[3], source: readFileSync(srcDir + path, 'utf8') }]
    : [];
});

const roots = [...new Set(files.map((file) => file.root))];

/** Arguments every message must format with. Add new arguments here as messages gain them. */
const pronounPresets = ['feminine', 'masculine', 'neutral', 'custom'];
const counts = [0, 1, 2, 3, 6, 7];
const inputs = ['mouse', 'touch'];
const textArgs = {
  name: 'Ŵyn Ffŷrd-Müßig',
  start: '23:00',
  loops: '1, 3',
  loop: 2,
  slot: 1,
  level: 'Last Call',
  person: 'Lou',
  place: 'Alley',
  line: 'Evening.',
  label: 'Buy you a coffee.',
  text: 'Lou bought a clock.',
  item: "Page from Mrs. Pruitt's diary",
  minutes: 3,
  part: 'Hat',
  value: 'Cap',
  state: 'on',
  size: 'large',
  volume: 50,
  form: 'they',
  detectiveName: 'Ŵyn',
  verbs: 'plural',
  they: 'they',
  them: 'them',
  themDative: 'them',
  their: 'their',
  theirs: 'theirs',
  themself: 'themself',
  They: 'They',
};
const sampleArgs = pronounPresets.flatMap((pronouns) =>
  counts.flatMap((count) => inputs.map((input) => ({ pronouns, count, input, ...textArgs }))),
);

/** Message, term and attribute IDs in a file, such as `title`, `title.aria-label` and `-brand`. */
function messageKeys(source: string): string[] {
  return parse(source, {}).body.flatMap((entry) => {
    if (!(entry instanceof Message || entry instanceof Term)) {
      return [];
    }
    const id = entry instanceof Term ? `-${entry.id.name}` : entry.id.name;
    return [id, ...entry.attributes.map((attribute) => `${id}.${attribute.id.name}`)];
  });
}

describe('translations', () => {
  it('finds the engine messages', () => {
    expect(roots).toContain('engine/ui/locales');
  });

  it('keeps every message file in a language folder', () => {
    const misplaced = ftlPaths.filter(
      (path) => !files.some((file) => file.path === path && (languages as readonly string[]).includes(file.language)),
    );

    expect(misplaced).toEqual([]);
  });

  it('has no syntax errors', () => {
    const errors = files.flatMap((file) =>
      parse(file.source, { withSpans: true })
        .body.filter((entry): entry is Junk => entry instanceof Junk)
        .flatMap((junk) => {
          const line = file.source.slice(0, junk.span?.start ?? 0).split('\n').length;
          return junk.annotations.map((annotation) => `${file.path}:${line}: ${annotation.message}`);
        }),
    );

    expect(errors).toEqual([]);
  });

  describe.each(roots)('%s', (root) => {
    const rootFiles = files.filter((file) => file.root === root);
    const keysIn = (language: string) =>
      new Set(
        rootFiles
          .filter((file) => file.language === language)
          .flatMap((file) => messageKeys(file.source).map((key) => `${file.name}: ${key}`)),
      );

    it.each(languages.filter((language) => language !== fallbackLanguage))(
      'has the same messages in %s as in English',
      (language) => {
        const english = keysIn(fallbackLanguage);
        const translated = keysIn(language);

        expect({
          missing: [...english].filter((key) => !translated.has(key)),
          extra: [...translated].filter((key) => !english.has(key)),
        }).toEqual({ missing: [], extra: [] });
      },
    );

    it.each(languages)('formats every %s message with each pronoun preset and plural form', (language) => {
      const bundle = new FluentBundle(language, { useIsolating: false });
      const errors = new Map<string, string>();
      const languageFiles = rootFiles.filter((file) => file.language === language);
      for (const file of languageFiles) {
        for (const error of bundle.addResource(new FluentResource(file.source))) {
          errors.set(`${file.name}: ${error.message}`, '');
        }
      }

      for (const key of languageFiles.flatMap((file) => messageKeys(file.source))) {
        if (key.startsWith('-')) {
          continue;
        }
        const [id, attribute] = key.split('.');
        const message = bundle.getMessage(id);
        const pattern = attribute ? message?.attributes[attribute] : message?.value;
        if (!pattern) {
          continue;
        }
        for (const args of sampleArgs) {
          const formatErrors: Error[] = [];
          bundle.formatPattern(pattern, args, formatErrors);
          for (const error of formatErrors) {
            const problem = `${key}: ${error.message}`;
            if (!errors.has(problem)) {
              errors.set(problem, ` (first seen with ${args.pronouns}, count ${args.count})`);
            }
          }
        }
      }

      expect([...errors].map(([problem, context]) => problem + context)).toEqual([]);
    });
  });
});
