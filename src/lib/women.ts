// Colleges that admit only women. Most say so in their name; the rest are listed here by name.
import type { College, Profile } from './types';

const NAMED = /\b(women|womens|girls|mahila|kanya|stree)\b/i;
const KNOWN = /^(banasthali vidyapith|(school of business, )?mody university|miranda house|gargi college, delhi|kamala nehru college, (delhi|university of delhi)|lady (shri ?ram|irwin|brabourne|hardinge)|meera bai institute of technology)/i;
export const womenOnly = (c: College) => NAMED.test(c.name) || KNOWN.test(c.name);
/** Never suggested to a boy, however well it ranks. */
export const notForThem = (c: College, p: Profile) => p.gender === 'male' && womenOnly(c);
