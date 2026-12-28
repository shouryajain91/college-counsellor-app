// Android app files installed between 22 and 28 Dec 2026 (builds 86-96) make room for the keyboard twice, so the page
// shrinks to a thin strip and students can't see what they type (Shourya, 28 Dec). Only a fresh install fixes it,
// so the app notices the squeeze and asks them to install the new app (Shourya: "Add the note").

/** Whether the page shrank far more than a keyboard alone would shrink it. full: the page height with no keyboard;
 *  now: the height with the keyboard open; width: the page width (portrait only, where the keyboard is a part of it). */
export function squeezedByKeyboard(full: number, now: number, width: number): boolean {
  if (!(full > 0) || !(now > 0) || full <= width) return false;
  // a keyboard takes about 35-45% of a portrait screen; the double lift leaves about a fifth of it
  return now < full * 0.36;
}

const KEY = 'college-counsellor:keyboard-note-at';
const DAY = 24 * 3600 * 1000;

/** Shown at most once a day, so a student who chooses Not now can still finish what they were typing. */
export function noteDue(now = Date.now(), store: Pick<Storage, 'getItem'> = localStorage): boolean {
  const at = Number(store.getItem(KEY) ?? 0);
  return !(at > 0 && now - at < DAY);
}
export function noteShown(now = Date.now(), store: Pick<Storage, 'setItem'> = localStorage): void {
  store.setItem(KEY, String(now));
}
