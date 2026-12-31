// The scholarship to put in front of the student on a college page, with the money said first (Shourya, 31 Dec 2026: it
// "should come out and not hide behind the cost question", since it can "wow the student" and "nudge the student to add the
// college/scholarship in their preference/shortlist"). Every amount comes from lib/aid.ts, and is promised only as far as its
// odds allow: what the fee falls to when the rules are met, what they can apply for, or what one answer of theirs would settle.
import { costAfterAid, oddsOf, rupees, type AidLine } from './aid';
import { isTrust, roundOf } from './scholarships';
import { joinYear } from './season';
import type { College, Profile, Scholarship } from './types';

export interface AidLead {
  /** The one to save; none when no single one stands out yet. */ s: Scholarship | null;
  /** The money, said big, and the fee it came down from. */ big: string; was?: string;
  /** What the money is. */ what: string;
  /** Why it could be theirs, or what would settle it. */ why: string;
  /** Their answer is what is missing: ask for it. */ ask: boolean;
  /** The questions that would settle it, by their ids. */ asks: string[];
  /** Scholarships here they can go for or may get, this one among them. */ n: number;
}

export const plainName = (s: Scholarship) => s.name.replace(/ \(.*\)$/, '');
/** The answers worth asking for here, in words. A scheme waiting on anything else is counted, never put in front as money. */
const ASK: Record<string, string> = { income: 'your family income', marks: 'your class 12 marks', marks10: 'your class 10 marks', pcm: 'your PCM marks', first: 'whether you are the first graduate in your family' };
const WORTH = 5000;
/** The college's own award says most about this college, then a government one, then one that works anywhere. */
const near = (s: Scholarship) => (s.level === 'college' ? 3 : /company\/trust/.test(s.name) ? 1 : 1.6);
const ODDS = { Sure: 1, Likely: 0.9, Apply: 0.5, Check: 0.5 };
const pull = (l: AidLine) => (l.save ?? 0) * near(l.s) * ODDS[l.odds] * (l.upTo ? 0.7 : 1);
const andWords = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

export function aidLead(c: College, p: Profile, today = new Date()): AidLead | null {
  const v = costAfterAid(c, p), open = v.lines.filter((l) => l.counted || !roundOf(l.s, today, joinYear(p)).closed), n = open.length;
  if (!n) return null;
  const worth = (f: (l: AidLine) => boolean) => open.filter((l) => (l.save ?? 0) >= WORTH && !/\bTFW\b|tuition fee waiver/i.test(l.s.name) && f(l)).sort((a, b) => pull(b) - pull(a));
  const amount = (l: AidLine) => `${l.upTo ? 'Up to ' : ''}${rupees(l.save!)}`;
  const go = worth((l) => l.odds !== 'Check')[0], off = v.fee != null && v.afterLikely != null ? v.fee - v.afterLikely : 0;
  const counted = open.filter((l) => l.counted).sort((a, b) => (b.save ?? 0) - (a.save ?? 0));
  // The fee after scholarships, unless that is a small change beside something bigger they can apply for.
  if (counted.length && off >= WORTH && (off >= v.fee! * 0.1 || !go || go.counted)) {
    const l = counted[0], likely = counted.find((x) => x.odds !== 'Sure');
    return { s: l.s, n, ask: false, asks: [], was: rupees(v.fee!), big: v.afterLikely ? rupees(v.afterLikely) : 'Fully covered', what: v.afterLikely ? 'is what your course could cost after scholarships' : 'is what your course fee could be, after scholarships',
      why: likely ? `Likely for you${likely.why ? `, ${likely.why}` : ''}.` : 'You meet every rule we can check.' };
  }
  if (go) return { s: go.s, n, ask: false, asks: [], big: amount(go), what: go.odds === 'Apply' ? 'is a scholarship you can apply for here' : 'is a scholarship you are likely to get here',
    why: go.odds === 'Apply' ? (/^it /.test(go.why ?? '') ? `You meet its rules, and ${go.why}.` : 'You meet the rules we can check. The scheme chooses who gets it.') : go.why ? `Likely for you, ${go.why}.` : 'You meet every rule we can check.' };
  const waits = (l: AidLine): string[] | null => { const o = oddsOf(l.s, l.tier, p, c); return o && o.asks.length > 0 && !o.open.length && o.asks.every((q) => ASK[q]) ? o.asks : null; };
  const may = worth((l) => l.odds === 'Check' && !!waits(l))[0];
  if (may) return { s: may.s, n, ask: true, asks: waits(may)!, big: amount(may), what: 'is a scholarship you may get here', why: `Tell me ${andWords(waits(may)!.map((q) => ASK[q]))}, and I can check it for you.` };
  const asks = [...(p.incomeInr == null ? ['income'] : []), ...(p.class12Pct == null ? ['marks'] : [])], ask = asks.length > 0;
  return { s: null, n, ask, asks, big: n === 1 ? 'One scholarship' : `${n} scholarships`, what: 'may suit you here', why: ask ? 'Tell me your family income and class 12 marks, and I can narrow them down.' : 'Each one shows which of its rules you already meet.' };
}

/** Whose money it is, so a scholarship is never taken for the college's own when it isn't, or the other way round (Shourya, 31
 *  Dec 2026: it is "closely tied to college or its a generic one , in which case it should be communicated that ways"). */
export function tieOf(s: Scholarship | null, name: string): { kind: 'own' | 'group' | 'many' | 'none'; head: string; line: string } {
  const at = name === 'this college' ? 'This college' : name;
  if (!s) return { kind: 'none', head: `Scholarships at ${name}`, line: '' };
  // One rule for every IIT, and one for every NIT, though each college's page lists it as its own.
  const group = s.level === 'college' ? /^(IIT|NIT) tuition/.exec(s.name)?.[1] : undefined;
  if (group) return { kind: 'group', head: `Scholarship for ${group} students`, line: `It works at any ${group}, ${name} included.` };
  if (s.level === 'college') return { kind: 'own', head: `${at}'s own scholarship`, line: `${at} gives it to its own students.` };
  return { kind: 'many', head: 'A scholarship for many colleges', line: `${isTrust(s) ? 'A company or trust' : 'The government'} gives it, so you can also use it at other colleges it covers.` };
}
