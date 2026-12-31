import { cleanText } from '../persist/names';

export interface TextEntryHandlers {
  onInput(value: string): void;
  /** The player finished, by pressing Enter or Escape or tapping elsewhere. */
  onClose(): void;
}

/**
 * Typing into the canvas (technical spec section 3): a hidden input gathers the text, so touch
 * screens show their keyboard and input methods work, while the canvas draws what was typed.
 */
export interface TextEntry {
  /** Call straight from a tap or key press, or touch screens won't show the keyboard. */
  open(value: string, maxLength: number, handlers: TextEntryHandlers): void;
  /** Stops typing without calling `onClose`. */
  close(): void;
}

export function createTextEntry(canvas: HTMLCanvasElement): TextEntry {
  const field = document.createElement('input');
  field.type = 'text';
  field.autocomplete = 'off';
  field.autocapitalize = 'words';
  field.spellcheck = false;
  field.tabIndex = -1;
  field.setAttribute('data-text-entry', '');
  // Kept on screen but invisible, so focusing it doesn't pan the page. 16px stops iOS zooming in.
  field.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;font-size:16px';
  document.body.appendChild(field);

  let current: TextEntryHandlers | null = null;
  let limit = 0;

  const read = (composing: boolean): void => {
    const value = cleanText(field.value, limit);
    // Rewriting mid-composition would upset Android keyboards.
    if (!composing && value !== field.value) field.value = value;
    current?.onInput(value);
  };
  field.addEventListener('input', (event) => read((event as InputEvent).isComposing));
  field.addEventListener('compositionend', () => read(false));
  field.addEventListener('keydown', (event) => {
    // Tab still moves between buttons; everything else stays in the text.
    if (event.key !== 'Tab') event.stopPropagation();
    if (event.key === 'Enter' || event.key === 'Escape' || event.key === 'Tab') {
      if (event.key !== 'Tab') event.preventDefault();
      field.blur();
    }
  });
  field.addEventListener('keyup', (event) => event.stopPropagation());
  field.addEventListener('blur', () => {
    const handlers = current;
    current = null;
    handlers?.onClose();
  });
  // Tapping anywhere ends typing; a tap on a field opens it again.
  canvas.addEventListener('pointerdown', () => field.blur(), true);
  // The mouse events browsers add after a tap would otherwise take focus straight back.
  canvas.addEventListener('mousedown', (event) => event.preventDefault());

  return {
    open(value, maxLength, handlers) {
      current = null;
      limit = maxLength;
      field.maxLength = maxLength;
      field.value = value;
      current = handlers;
      field.focus({ preventScroll: true });
      field.setSelectionRange(value.length, value.length);
    },
    close() {
      current = null;
      field.blur();
    },
  };
}
