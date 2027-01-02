// Colleges that admit only women. Most say so in their name. The rest are listed here by id, each checked on 2 Jan 2027
// against official figures (NIRF student counts, Delhi University's seat lists) or the college's own or listing pages.
// Not listed on purpose: colleges that now take boys too (Mount Carmel Bengaluru, Morning Star Angamaly, J D Birla Kolkata).
// Shourya, 2 Jan: mark them with the gender sign, and never recommend or show them to a student who said boy.
import type { College, Gender, Profile } from './types';

const NAMED = /\b(women|womens|girls|mahila|kanya|stree|balika|vanitha)\b/i;
const KNOWN = /^(banasthali vidyapith|(school of business, )?mody university|miranda house|gargi college, delhi|kamala nehru college, (delhi|university of delhi)|lady (shri ?ram|irwin|brabourne|hardinge|doak)|meera bai institute of technology)/i;
// A name that has one of those words but is no women's college: the trust that runs it has the word in its name.
const NOT = /stree shikshan|for men\b|for boys\b/i;
const LISTED = new Set([
  2280, 3126, 6470, 2735, 3822, 6486, // Banasthali, Mody
  5002, 6031, 5008, 6793, 5029, 6034, 5031, 5032, 6153, 5033, 5034, 6038, 5080, 6771, 5081, 6772, 5084, 6152, 5085, 6035, 5086, 6036, 5088, 6154, 5101, 6806, 6768, // Delhi University
  5061, 6578, 5207, 6082, 5193, 7429, 5221, 6516, 5232, 6528, 5245, 6089, 5255, 6557, 5253, 6561, // Tamil Nadu
  5171, 6070, 6067, 5163, 6066, 5164, 6320, 5145, 6299, 5115, 6269, 6271, // Kerala
  5067, 7738, 7748, 7771, 5805, 6714, // Kolkata
  5369, 6245, 8375, 5023, 6487, 254, 7634, 2731, 5456, 7562, 1652, 1997, 5570, 5585, 7628,
]);
const seen = new Map<number, { name: string; only: boolean }>();
export function womenOnly(c: Pick<College, 'id' | 'name'>): boolean {
  const had = seen.get(c.id);
  if (had?.name === c.name) return had.only;
  const only = LISTED.has(c.id) || ((NAMED.test(c.name) || KNOWN.test(c.name)) && !NOT.test(c.name));
  seen.set(c.id, { name: c.name, only });
  return only;
}
/** Never suggested to a boy, however well it ranks. */
export const notForThem = (c: Pick<College, 'id' | 'name'>, p: Pick<Profile, 'gender'>) => p.gender === 'male' && womenOnly(c);

// The lists, counts and searches are made without them too, so the store says who is looking (as it does for their section).
let boy = false;
/** True when that changed, so what is shown has to be put together again. */
export function setViewer(gender: Gender | null | undefined): boolean {
  const was = boy; boy = gender === 'male';
  return was !== boy;
}
export const closedToViewer = (c: Pick<College, 'id' | 'name'>): boolean => boy && womenOnly(c);
