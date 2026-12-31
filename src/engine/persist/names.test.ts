import { describe, expect, it } from 'vitest';

import { cleanText } from './names';

describe('cleaning typed names', () => {
  it('keeps German and Welsh letters, spaces and name punctuation', () => {
    expect(cleanText("Ŵyn O'Brien-Müßig Jr.", 30)).toBe("Ŵyn O'Brien-Müßig Jr.");
    // A letter typed as letter plus accent becomes the single letter.
    expect(cleanText('Siâ\u0302n', 30)).toBe('Siân');
  });

  it('drops what the fonts cannot draw, leading spaces and anything too long', () => {
    expect(cleanText('  Sam 🕵 42_<b>', 30)).toBe('Sam  b');
    expect(cleanText('Abcdefghij', 4)).toBe('Abcd');
  });
});
