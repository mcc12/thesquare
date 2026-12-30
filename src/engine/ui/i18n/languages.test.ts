import { describe, expect, it } from 'vitest';

import { detectLanguage } from './languages';
import { groupByLanguage } from './messageFiles';

describe('detectLanguage', () => {
  it('picks the first supported browser language by its primary subtag', () => {
    expect(detectLanguage(['de-AT', 'en'])).toBe('de');
    expect(detectLanguage(['fr-FR', 'CY-gb', 'de'])).toBe('cy');
  });

  it('falls back to English', () => {
    expect(detectLanguage(['fr', 'ja'])).toBe('en');
    expect(detectLanguage([])).toBe('en');
  });
});

describe('groupByLanguage', () => {
  it('groups files by their language folder', () => {
    expect(
      groupByLanguage({
        '../locales/en/b.ftl': 'en-b',
        '../locales/cy/a.ftl': 'cy-a',
        '../locales/en/a.ftl': 'en-a',
      }),
    ).toEqual({ en: ['en-a', 'en-b'], de: [], cy: ['cy-a'] });
  });

  it('rejects files outside a language folder', () => {
    expect(() => groupByLanguage({ '../locales/fr/a.ftl': '' })).toThrow(/not in a language folder/);
  });
});
