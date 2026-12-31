import { describe, expect, it } from 'vitest';

import type { DetectiveProfile } from '../../persist/profile';
import { detectiveArgs } from './detectiveArgs';
import { engineMessages } from './engineMessages';
import { Localizer } from './localizer';

const profile = (changes: Partial<DetectiveProfile>): DetectiveProfile => ({
  name: 'Sam',
  pronouns: 'neutral',
  appearance: {},
  ...changes,
});

const custom = {
  language: 'en' as const,
  forms: { they: 'xe', them: 'xem', their: 'xyr', theirs: 'xyrs', themself: 'xemself' },
  plural: false,
};

describe('detective message arguments', () => {
  const localizer = new Localizer(engineMessages);

  it('gives each language its own preset forms', () => {
    const she = profile({ pronouns: 'feminine' });

    expect(detectiveArgs(localizer, she, 'en')).toMatchObject({ they: 'she', them: 'her', verbs: 'singular', They: 'She' });
    expect(detectiveArgs(localizer, she, 'de')).toMatchObject({ they: 'sie', themDative: 'ihr' });
    expect(detectiveArgs(localizer, she, 'cy')).toMatchObject({ they: 'hi' });
    expect(detectiveArgs(localizer, profile({}), 'en')).toMatchObject({ they: 'they', verbs: 'plural' });
  });

  it('uses custom forms in the language they were typed for, and neutral ones elsewhere', () => {
    const xe = profile({ pronouns: 'custom', custom });

    expect(detectiveArgs(localizer, xe, 'en')).toMatchObject({ pronouns: 'custom', they: 'xe', They: 'Xe', verbs: 'singular' });
    expect(detectiveArgs(localizer, xe, 'cy')).toMatchObject({ pronouns: 'neutral', they: 'nhw' });
  });

  it('falls back to neutral forms while any custom form is blank', () => {
    const partial = profile({ pronouns: 'custom', custom: { ...custom, forms: { ...custom.forms, them: ' ' } } });

    expect(detectiveArgs(localizer, partial, 'en')).toMatchObject({ pronouns: 'neutral', they: 'they' });
  });

  it('is available to every message the localizer formats, with a default name', () => {
    const own = new Localizer(engineMessages);
    own.addResource('en', 'greet = Evening, { $detectiveName }. { $They } again.');
    own.setVariables((language) => detectiveArgs(own, profile({ name: '  ', pronouns: 'masculine' }), language));

    expect(own.format('greet')).toBe('Evening, Detective. He again.');
  });
});
