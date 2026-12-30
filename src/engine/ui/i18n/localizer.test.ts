import { describe, expect, it } from 'vitest';

import { Localizer, type MessageSources } from './localizer';

const sources: MessageSources = {
  en: ['greeting = Hello, { $name }!\nonly-english = Only in English'],
  de: ['greeting = Hallo, { $name }!'],
  cy: [
    `greeting = Helo, { $name }!
clues = { $count ->
    [zero] Dim cliwiau
    [one] Un cliw
    [two] Dau gliw
    [few] { $count } chliw
    [many] { $count } chliw
   *[other] { $count } cliw
}`,
  ],
};

function createLocalizer(language: 'en' | 'de' | 'cy' = 'en') {
  const errors: string[] = [];
  const localizer = new Localizer(sources, { language, onError: (error) => errors.push(error.message) });
  return { localizer, errors };
}

describe('Localizer', () => {
  it('formats arguments without bidi isolation marks', () => {
    const { localizer, errors } = createLocalizer('de');

    expect(localizer.format('greeting', { name: 'Ŵyn' })).toBe('Hallo, Ŵyn!');
    expect(errors).toEqual([]);
  });

  it('chooses all six Welsh plural forms', () => {
    const { localizer } = createLocalizer('cy');

    expect([0, 1, 2, 3, 6, 7].map((count) => localizer.format('clues', { count }))).toEqual([
      'Dim cliwiau',
      'Un cliw',
      'Dau gliw',
      '3 chliw',
      '6 chliw',
      '7 cliw',
    ]);
  });

  it('falls back to English, then to the message ID, and reports both', () => {
    const { localizer, errors } = createLocalizer('cy');

    expect(localizer.format('only-english')).toBe('Only in English');
    expect(localizer.format('nowhere')).toBe('nowhere');
    expect(errors).toEqual(['Missing message "only-english" in cy', 'Missing message "nowhere"']);
  });

  it('notifies listeners only when the language changes', () => {
    const { localizer } = createLocalizer('en');
    const heard: string[] = [];
    const stop = localizer.onChange((language) => heard.push(language));

    localizer.setLanguage('en');
    localizer.setLanguage('cy');
    stop();
    localizer.setLanguage('de');

    expect(heard).toEqual(['cy']);
    expect(localizer.format('greeting', { name: 'Sal' })).toBe('Hallo, Sal!');
  });

  it('rejects a message ID that is defined twice', () => {
    const { localizer } = createLocalizer();

    expect(() => localizer.addResource('en', 'greeting = Again')).toThrow(/Invalid en messages/);
  });
});
