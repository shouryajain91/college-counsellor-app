import { describe, expect, it } from 'vitest';
import { noteDue, noteShown, squeezedByKeyboard } from '../lib/keyboardCheck';

// Heights from the emulator run of 28 Dec 2026 (Pixel 6, 1080x2400 at 2.625): old app file 193 CSS px with the keyboard
// open, new file 529, out of 866 with no keyboard.
describe('the keyboard squeeze check (28 Dec 2026)', () => {
  it('catches the double lift of the 22-28 Dec app files and leaves a normal keyboard alone', () => {
    expect(squeezedByKeyboard(866, 193, 411)).toBe(true);
    expect(squeezedByKeyboard(866, 529, 411)).toBe(false);
    expect(squeezedByKeyboard(866, 866, 411)).toBe(false);
  });
  it('ignores landscape and missing heights', () => {
    expect(squeezedByKeyboard(411, 120, 866)).toBe(false);
    expect(squeezedByKeyboard(0, 100, 411)).toBe(false);
  });
  it('shows the note at most once a day', () => {
    const m = new Map<string, string>();
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
    expect(noteDue(1000, store)).toBe(true);
    noteShown(1000, store);
    expect(noteDue(1000 + 3600e3, store)).toBe(false);
    expect(noteDue(1000 + 25 * 3600e3, store)).toBe(true);
  });
});
