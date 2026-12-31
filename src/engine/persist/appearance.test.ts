import { describe, expect, it } from 'vitest';

import { engineMessages } from '../ui/i18n/engineMessages';
import { languages } from '../ui/i18n/languages';
import { Localizer } from '../ui/i18n/localizer';
import { appearanceParts, chosen, cycleChoice, figureLook, partNames } from './appearance';

describe('detective appearance', () => {
  it('cycles round each part both ways, starting from the first', () => {
    expect(chosen({}, 'hat')).toBe('fedora');
    expect(chosen(cycleChoice({}, 'hat', -1), 'hat')).toBe('cloche');
    expect(chosen(cycleChoice(cycleChoice({}, 'hat', -1), 'hat', 1), 'hat')).toBe('fedora');
    // Saves from a version with more options fall back to the first.
    expect(chosen({ hat: 99 }, 'hat')).toBe('fedora');
  });

  it('wears nothing for plain options', () => {
    const bare = figureLook({ hat: 2, hair: 3 });

    expect(bare).toMatchObject({ hat: undefined, hair: undefined, glasses: false, moustache: false, outfit: undefined });
    expect(figureLook({ face: 1, outfit: 2 })).toMatchObject({ glasses: true, outfit: 'dress' });
  });

  it('names every part and option in every language', () => {
    const missing: string[] = [];
    const localizer = new Localizer(engineMessages, { onError: (error) => missing.push(error.message) });
    for (const language of languages) {
      for (const part of partNames) {
        for (const id of [`part-${part}`, ...appearanceParts[part].map((option) => `part-${part}-${option}`)]) {
          localizer.formatIn(language, id);
        }
      }
    }

    expect(missing).toEqual([]);
  });
});
