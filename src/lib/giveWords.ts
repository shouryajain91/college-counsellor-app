// What a level of a scholarship gives, as one plain sentence (Shourya, 28 Dec 2026: "What you get is not very clear for user..
// make it simple to understand"): how much, for what, how often. "Your full tuition fee is paid, every year."
import { levelName, unsaid } from './scholarships';
import { isCourse, withoutCourses } from './courseWords';
import type { Scholarship, Tier } from './types';

const rs = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const OTHER_FEES = ['development', 'admission', 'other_academic', 'establishment'];
const ROOM = ['hostel', 'hostel_room', 'hostel_room_and_mess', 'hostel_electricity'], FOOD = ['mess', 'hostel_room_and_mess'];
const and = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] ?? '');

/** The parts of the cost it goes to: "tuition fee", "tuition and exam fees", "college and hostel fees". */
export function paysFor(t: Tier): string {
  const a = new Set(t.applies ?? []), has = (xs: string[]) => xs.some((x) => a.has(x));
  if (!a.size || a.has('any')) return '';
  const xs: string[] = [];
  if (a.has('all_inclusive_academic') || (a.has('tuition') && has(OTHER_FEES) && a.has('exam'))) xs.push('college');
  else {
    if (a.has('tuition')) xs.push('tuition');
    if (a.has('admission')) xs.push('admission');
    if (a.has('exam')) xs.push('exam');
    if (has(['development', 'other_academic', 'establishment'])) xs.push('other college');
  }
  if (has(ROOM)) xs.push('hostel');
  if (has(FOOD)) xs.push('food');
  if (a.has('transport')) xs.push('bus');
  if (!xs.length) return a.has('living') ? 'living costs' : '';
  return `${and(xs)} ${xs.length > 1 ? 'fees' : xs[0] === 'food' ? 'bill' : 'fee'}`;
}

const WHEN: Record<string, string> = { year: ', every year', semester: ', every semester', first_year: ', for the first year', one_time: ', one time', course: ', for the whole course' };
const PART: Record<number, string> = { 50: 'Half', 25: 'A quarter', 75: 'Three quarters', 67: 'Two thirds', 33: 'A third' };
const part = (v: number) => PART[v] ?? (Math.abs(v - 66.66) < 0.1 ? PART[67] : Math.abs(v - 33.33) < 0.1 ? PART[33] : null);
/** Rs 1 lakh -> ₹1 lakh, "the course fee" -> "your course fee". */
const plain = (x: string) => cap(x.replace(/\bRs\.? ?(?=\d)/g, '₹').replace(/\bthe ((?:course |college |tuition )?fee)\b/gi, 'your $1').trim());
/** A level's name in two: who it is for, and what it gives ("Girls: Rs 2,250 a year"). Many names hold only one of them. */
const GIVES = /\b(fees?|tuition|paid|allowance|stipend|maintenance|expenses|books|laptop|scooter|loan|waive[dr]?|free|rent|lump sum|grant|help|money|pocket)\b|\bRs\b|₹|% (of|off)\b/i;
function split(t: Tier): { who: string; gives: string } {
  const all = levelName(t), i = all.lastIndexOf(': ');
  if (i < 0) return GIVES.test(all.replace(/(family )?income[^,;]*/i, '')) ? { who: '', gives: all } : { who: all, gives: '' };
  const a = all.slice(0, i), b = all.slice(i + 2);
  return GIVES.test(b) ? { who: a, gives: b } : { who: all, gives: '' };
}

/** The amount a level's own name gives where the data has no figure for it: "Engineering in Wardha: up to Rs 45,000 a year". */
function fromName(t: Tier): string | null {
  const x = split(t).gives.replace(/,? ?(with )?(family )?income (up to|below|above|under) (Rs\.?|₹) ?[\d.,]+( lakh)?/gi, '').trim();
  if (/\bloan\b/i.test(x)) return `${plain(x.replace(/;? ?it has to be paid back/i, '').replace(/^(?:education )?loan (?=up|of)/i, (m) => `${/education/i.test(m) ? 'An education' : 'A'} loan `))}`;
  if (/laptop|scooter/i.test(x)) return plain(x.replace(/ \([^)]*\)$/, '').replace(/^one scooter/i, 'A scooter'));
  if (/^(up to )?\d+% (of|off)/i.test(x) && x.length < 60) return plain(x);
  const sums = x.match(/(?:Rs\.?|₹) ?[\d.,]+/g) ?? [];
  if (!sums.length) return null;
  const m = /((?:up to |about )?)(?:Rs\.?|₹) ?([\d,.]+(?: lakh)?)(?: (to|or) (?:Rs\.?|₹) ?([\d,.]+(?: lakh)?))?(,? (?:a|per|each|every) (?:year|month|semester)| once)?/i.exec(x)!;
  // Two sums with a word between them: only the name itself says both.
  if (sums.length > (m[4] ? 2 : 1)) return `${plain(x)}${/ (year|month)\b/.test(x) ? '' : t.period === 'year' ? ', every year' : ''}`;
  const per = `${m[5] ?? ''}${/monthly/i.test(x) ? ' month' : ''}`;
  const often = /month/.test(per) ? ' every month' : /semester/.test(per) ? ' every semester' : /year/.test(per) || (!per && t.period === 'year') ? ' every year' : / once/.test(per) || t.period === 'one_time' ? ', paid once' : t.period === 'first_year' ? ' in the first year' : '';
  return `${cap(m[1])}₹${m[2].replace(/[.,]$/, '')}${m[4] ? ` ${m[3]} ₹${m[4].replace(/[.,]$/, '')}` : ''}${often}`;
}

/** The top end, where the name gives a range and the figure we keep is its low end: "from Rs 40,000 up to Rs 5.5 lakh". */
function range(t: Tier): string {
  const m = /(?:Rs\.?|₹) ?([\d,]+) (?:up )?to (?:Rs\.?|₹) ?([\d.,]+(?: lakh)?)/i.exec(t.label);
  return m && Number(m[1].replace(/,/g, '')) === t.value ? ` to ₹${m[2].replace(/[.,]$/, '')}` : '';
}

/** What the student gets, in one sentence. */
export function giveWords(t: Tier, s?: Pick<Scholarship, 'level'>): string {
  const v = t.value ?? 0, what = paysFor(t), when = WHEN[t.period] ?? ', every year';
  switch (t.type) {
    case 'pct_of_fee': {
      const fee = what || 'college fee', top = t.cap ? `, up to ${rs(t.cap)}${t.period === 'year' ? ' a year' : t.period === 'semester' ? ' a semester' : when}` : when;
      if (s?.level === 'college') return v === 100 ? `No ${fee} to pay${top}` : `${part(v) ?? `${v}%`} off your ${fee}${top}`;
      const many = /fees$/.test(fee) ? 'are' : 'is';
      return v === 100 ? `Your ${t.cap ? '' : 'full '}${fee} ${many} paid${top}` : `${part(v) ?? `${v}%`} of your ${fee} is paid${top}`;
    }
    case 'fixed_inr': {
      const off = what && what !== 'living costs' ? ` ${/bill$|^hostel/.test(what) ? 'for' : 'off'} your ${what}` : what ? ' for living costs' : '';
      const often = t.period === 'one_time' ? (off ? ', one time' : ', paid once') : t.period === 'first_year' ? (off ? ', for the first year' : ' in the first year') : t.period === 'semester' ? (off ? ', every semester' : ' every semester') : t.period === 'course' ? ' for the whole course' : off ? ', every year' : ' every year';
      return `${rs(v)}${range(t)}${off}${often}`;
    }
    case 'inr_per_month': return `${rs(v)}${range(t)} every month${what === 'living costs' ? ' for living costs' : what ? ` for your ${what}` : ''}`;
    case 'fee_becomes_inr': return v === 0 ? `No ${what || 'college fee'} to pay${when}` : `You pay only ${rs(v)} as ${what || 'college fee'}${when}`;
    case 'loan_interest_pct': {
      if (/^interest-free loan|^no interest on/i.test(t.label)) return plain(levelName(t).replace(/^interest-free/i, 'An interest-free').replace(/, income up to.*$/i, ''));
      return v === 100 ? 'The interest on your education loan is paid for you' : v < 10 ? `${v}% off the interest on your education loan` : `${part(v) ?? `${v}%`} of the interest on your education loan is paid for you`;
    }
    case 'in_kind': return /guarantee/i.test(t.label) ? 'An education loan without giving any security' : plain(split(t).gives || levelName(t));
    default: return fromName(t) ?? (what ? `Help with your ${what}` : 'Money for your studies');
  }
}
/** Has to be paid back, all or in part. */
export const isLoan = (t: Tier) => t.type === 'loan_interest_pct' || /\bloan\b/i.test(t.label);

/** Names what the money is, not who gets it: "Hostel room rent", "Lump sum by course". */
const WHAT = /^(?!.*\b(students?|income)\b).*\b(allowance|maintenance|expenses|books|laptop|rent|food|bill|transport|instruments?|lump sum|stipend|fees|grant)\b/i;
const NO_SUM = /;?,? ?\(?(the )?amounts? (is |are )?(not (stated|given|published|on the page|there)|unclear on the page|isn't on the pages we read)\)?|\((no percent or limit|amount) (stated|not stated)[^)]*\)/gi;

const noSum = (t: Tier, main: string) => t.type === 'unknown' && !/\d|laptop|scooter/i.test(main);
/** What a level with no figure says of itself: "Private college: paid up to the highest state government college fee". */
export function giveDetail(t: Tier, s?: Pick<Scholarship, 'level'>): string {
  if (!noSum(t, giveWords(t, s))) return '';
  const { who, gives } = split(t), x = plain((who && gives ? `${who}: ${gives}` : gives || who).replace(NO_SUM, '').trim().replace(/[;,:]$/, ''));
  return x.length > 3 ? x : '';
}

/** The line under it: that a loan is still a loan, what a level with no figure says of itself, or whom this amount is for. */
export function giveSub(t: Tier, s?: Pick<Scholarship, 'level'> & Partial<Scholarship>): string {
  const { who: named, gives } = split(t), main = giveWords(t, s);
  // The courses stand on a line of their own.
  const alone = !!s?.about && s.tiers?.length === 1 && t.conds.some(isCourse), who = alone ? '' : withoutCourses(named, t);
  if (isLoan(t)) return 'You have to pay the loan back';
  const same = (x: string) => !unsaid(plain(x), [main, 'full fee fees free paid year years once']);
  if (noSum(t, main)) return "We don't have the exact amount";
  // A share said again in the name ("SC/ST, 25%") adds nothing.
  const w = plain(who.replace(/[:,] \d+(\.\d+)?%$/, '').replace(/^(\d+%( off)?( for|:)|(full )?tuition( Rs [\d,]+)?( \([^)]*\))?:|scholarship,) /i, ''));
  if (who && /^(per|every|each) (year|month)\b|^TFW$/i.test(who)) return '';
  if (who && s?.name && s.name.toLowerCase().includes(w.toLowerCase())) return '';
  if (who) return w.length < 2 ? '' : WHAT.test(w) || /^(₹|paid )/i.test(w) ? w : `For: ${w}`;
  // "Full tuition fee for a first degree, with housing, book and travel help": only the rest of it is new.
  const rest = /,? (with [^:]*(?:housing|hostel|food|books?|laptop|travel|stay)[^:]*)$/i.exec(gives)?.[1];
  if (rest && t.type !== 'unknown') return plain(rest);
  return gives && !same(gives) && !/^(full|100%|all|course|₹|Rs)\b/i.test(gives) && !(t.type === 'pct_of_fee' && /^(full|tuition|free|fees?)\b/i.test(gives)) ? plain(gives) : '';
}

/** The other things a student who gets this level gets with it: levels under the very same rules, each of its own kind. */
export function alongWith(mine: Tier, s: Scholarship): Tier[] {
  const rules = JSON.stringify(mine.conds), kind = (t: Tier) => [t.type === 'unknown' ? t.label : t.type, t.period, [...(t.applies ?? [])].sort()].join('|');
  const group = s.tiers.filter((t) => JSON.stringify(t.conds) === rules);
  const fee = (t: Tier) => ['pct_of_fee', 'fee_becomes_inr'].includes(t.type) && !!t.applies?.some((a) => a === 'tuition' || a === 'all_inclusive_academic');
  return group.filter((t) => t !== mine && !(fee(t) && fee(mine)) && kind(t) !== kind(mine) && group.filter((x) => kind(x) === kind(t)).length === 1);
}
/** What one of those is called: "Living expenses", or what it gives. */
export function alongName(t: Tier, s: Scholarship): string {
  const x = levelName(t).replace(/ \([^)]*\)/g, '').trim();
  return x.length <= 28 && !/\d/.test(x) && WHAT.test(x) && !/^full\b/i.test(x) ? x : giveWords(t, s);
}

/** Costs no level of the scheme pays, said only where its levels name what they pay. */
export function leftToPay(s: Scholarship, mine: Tier): string | null {
  if (!['pct_of_fee', 'fee_becomes_inr'].includes(mine.type)) return null;
  const a = new Set(s.tiers.flatMap((t) => (t.applies?.length ? t.applies : ['any'])));
  if (a.has('any') || a.has('living') || /hostel|mess|maintenance|stipend|allowance/i.test(`${s.cover?.note ?? ''} ${s.tiers.map((t) => t.label).join(' ')}`)) return null;
  const tuitionOnly = s.level === 'college' || /tuition/i.test(`${mine.label} ${s.cover?.note ?? ''} ${s.cover?.study ?? ''}`);
  const left = [tuitionOnly && !a.has('all_inclusive_academic') && !OTHER_FEES.some((x) => a.has(x)) ? 'other college fees' : null, ...([...ROOM, ...FOOD].some((x) => a.has(x)) ? [] : ['hostel', 'food'])].filter((x): x is string => !!x);
  return left.length ? cap(and(left)) : null;
}

/** The same for a card in the list, in fewer words: "Full tuition fee", "Half of college fee, up to ₹50,000 a year". */
export function giveShort(t: Tier, s?: Pick<Scholarship, 'level'>): string {
  if (t.type !== 'pct_of_fee' || !t.value) return giveWords(t, s);
  const fee = paysFor(t) || 'college fee';
  return `${t.value === 100 ? `Full ${fee}` : `${part(t.value) ?? `${t.value}%`} of ${fee}`}${t.cap ? `, up to ${rs(t.cap)}${t.period === 'year' ? ' a year' : ''}` : t.period === 'first_year' ? ', first year' : t.period === 'one_time' ? ', one time' : ''}`;
}
