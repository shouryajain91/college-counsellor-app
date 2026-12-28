// How many students get a scholarship (Shourya, 28 Dec 2026: "also show how many students got it"): the new awards planned each
// year and how many really got it, only as an official page or a named newspaper prints them.
import { ExternalLink, Users } from 'lucide-react';
import { hostOf, openExternal } from '../lib/sources';
import type { Awards, Scholarship, Tier } from '../lib/types';

const num = (n: number) => n.toLocaleString('en-IN');
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
/** The words a count comes in ("500 students are picked each year"): beside the box, such a sentence adds nothing. */
const COUNT_WORDS = 'new award scholarship planned each every year only students got picked selected chosen given seats';
/** What the box says, so the rest of the sheet can leave the same figure out. */
export const awardWords = (a?: Awards): string[] => (a?.seats || a?.got ? [COUNT_WORDS, a.seats ? `${num(a.seats)} ${a.seats}` : '', a.seatsNote ?? '', a.got ? `${num(a.got)} ${a.got} ${a.gotYear ?? ''}` : '', a.gotNote ?? ''] : []);

/** Where no count was looked up, the scheme's own rule may still say how many are picked ("about 60 students a year"). */
const PICKED = /\b\d[\d,]*\+? (?:new )?(?:students?|awards?|scholars|girls|boys)\b|\btop \d+ each\b/i;
export function countInRules(s: Scholarship, t: Tier): string | null {
  if (s.awards?.seats || s.awards?.got) return null;
  const c = t.conds.find((x) => x[0] === 'selection' && typeof x[4] === 'string' && PICKED.test(x[4]));
  return c ? String(c[4]) : null;
}

export function SchemeAwards({ s, said }: { s: Scholarship; said?: string | null }) {
  const a = s.awards;
  if (said) return <><h3 className="aid-sheet-h">How many students get it</h3><p className="sa-said">{cap(said)}.</p></>;
  // A college's own awards weren't looked up, so nothing is said about them.
  if (!a?.seats && !a?.got) return s.level === 'college' ? null : <><h3 className="aid-sheet-h">How many students get it</h3><p className="sa-none">No official count found.</p></>;
  return (
    <section className="sa">
      <h3 className="aid-sheet-h">How many students get it</h3>
      <div className="sa-row">
        {a.seats ? <div className="sa-box"><strong>{num(a.seats)}</strong><span>awards a year</span>{a.seatsNote && <small>{cap(a.seatsNote)}</small>}</div> : null}
        {a.got ? <div className="sa-box sa-got"><strong>{num(a.got)}</strong><span>students got it{a.gotYear ? ` in ${a.gotYear}` : ''}</span>{a.gotNote && <small>{cap(a.gotNote)}</small>}</div> : null}
      </div>
      <p className="sa-src"><Users size={13} /> {a.basis === 'news' ? 'From a news report' : 'Official figure'}{a.url && <button type="button" className="link small" onClick={() => openExternal(a.url!)}>{hostOf(a.url)} <ExternalLink size={11} /></button>}</p>
    </section>
  );
}
