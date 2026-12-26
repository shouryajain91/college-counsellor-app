// A mobile number is ten digits and nothing else, however it arrives: typed, pasted or filled in by the phone with a
// country code or a 0 in front (Shourya, 26 Dec). Indian mobile numbers start with 6, 7, 8 or 9.

/** The ten digits of whatever came in: "+91 98765 43210", "0091…" and "098765 43210" all give 9876543210. */
export function phoneDigits(raw: string | undefined): string {
  const text = String(raw ?? '');
  let d = text.replace(/\D/g, '').replace(/^0+/, '');
  if (d.startsWith('91') && (d.length >= 12 || /^\s*\+/.test(text))) d = d.slice(2).replace(/^0+/, '');
  return d.slice(0, 10);
}

/** The next value of the box, and digits typed past the tenth. A number that starts with 91 can be a real one, so
 *  someone typing 91 and then all ten digits is only recognised by the two extra digits: then the 91 goes. */
export function typePhone(was: string, extra: string, raw: string): { value: string; extra: string } {
  const d = raw.replace(/\D/g, '');
  if (was.length === 10 && was.startsWith('91') && d.length === 11 && d.startsWith(was)) {
    const more = extra + d[10];
    return more.length === 2 && /[6-9]/.test(was[2]) ? { value: was.slice(2) + more, extra: '' } : { value: was, extra: more.slice(0, 2) };
  }
  return { value: phoneDigits(raw), extra: '' };
}

const starts = (d: string) => !d || /^[6-9]/.test(d);
export const badStart = (x: string | undefined) => !starts(phoneDigits(x));
export const validPhone = (x: string | undefined) => /^[6-9]\d{9}$/.test(phoneDigits(x));

/** What the number still needs, said on the button; null when it is complete. */
export function phoneNeed(x: string | undefined): string | null {
  const d = phoneDigits(x);
  if (validPhone(d)) return null;
  if (!d) return 'Enter your number';
  if (!starts(d)) return 'Check the number';
  const n = 10 - d.length;
  return `${n} more digit${n === 1 ? '' : 's'}`;
}
