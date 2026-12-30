import '@fontsource/libre-baskerville/400.css';
import '@fontsource/libre-baskerville/700.css';

/** Libre Baskerville (SIL Open Font License) covers German and Welsh, including ẞ, ŵ, ŷ, ẁ and ỳ. */
export const uiFont = 'Libre Baskerville';

/** One character from each subset file (basic Latin, extended Latin, extra), so every file loads. */
const subsetSample = 'Aŵﬁ';

/** Loads the UI font before any text is measured, so the first frame isn't drawn in a fallback font. */
export async function loadUiFonts(): Promise<void> {
  await Promise.all(
    [400, 700].map((weight) => document.fonts.load(`${weight} 16px "${uiFont}"`, subsetSample)),
  );
}
