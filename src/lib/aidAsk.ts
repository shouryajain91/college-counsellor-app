// "Check if I qualify", answered on the card itself: the questions it takes, and what the answers came to.
import { askHere } from './askHere';
import { rupees } from './aid';
import { plainName, type AidLead } from './aidLead';
import { checkScheme, ownColleges, reachColleges, runCheck, whyNot } from './check';
import { getState } from './store';
import type { College, Profile, Scholarship } from './types';

const total = (p: Profile) => { const n = runCheck(p, ownColleges(getState(), p), reachColleges(p)).openCount; return n ? `You can go for ${n === 1 ? 'one scholarship' : `${n} scholarships`} with what you have told me so far.` : 'I have not found one that is open to you yet. I will keep checking as you tell me more.'; };
/** What their answers mean for the scholarship they asked about, then for all of them. */
export function aidResult(p: Profile, s: Scholarship | null, c?: College): string {
  const r = s && checkScheme(s, p, c); if (!r) return total(p);
  const name = plainName(r.s), worth = r.save ? ` It is worth ${r.upTo ? 'up to ' : ''}${rupees(r.save)}.` : '';
  if (r.group === 'sure') return `Yes, you meet every rule I can check for ${name}.${worth}`;
  if (r.group === 'likely') return `You are likely to get ${name}.${worth}`;
  if (r.group === 'apply') return `Yes, you can apply for ${name}.${worth} The scheme chooses among those who apply.`;
  if (r.group === 'later') return `You fit ${name}, but this year's round has closed.`;
  if (r.group === 'no') return `You do not qualify for ${name}. ${whyNot((r.no ?? []).slice(0, 1))}. ${total(p)}`;
  return `You may still get ${name}. ${r.why ? `What is left to check: ${r.why}.` : 'One of its rules has to be checked with the college.'}`;
}
export const checkAid = (a: Pick<AidLead, 's' | 'asks'>, c?: College) => askHere({ ids: a.asks, result: (p) => aidResult(p, a.s, c) });
/** The two answers that decide most scholarships, where they are still missing. */
export const mainAsks = (p: Profile) => [...(p.incomeInr == null ? ['income'] : []), ...(p.class12Pct == null ? ['marks'] : [])];
