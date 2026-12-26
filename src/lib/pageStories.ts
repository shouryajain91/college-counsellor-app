// The short story summaries at the top of college and exam pages in the new-look test app (lib/newUx.ts).
// Each card is one fact the page already has, said in a line, with the tab or section that has the detail.
import { namesADate } from './productStories';
import { data, EXAM_INPUTS, examByName } from './data';
import { feeAmount, FEE_CONF_LABEL } from './fees';
import { EVENT_KIND, fmtDate, todayISO } from './format';
import { examTimeline } from './notify';
import type { Prediction } from './predict';
import { aState, daysTo, quotaLabel, quotaPairs, stateMark, type Story } from './stories';
import type { College, Profile, Scholarship } from './types';
import type { WayIn } from './howIn';

const fmtN = (n: number) => Math.round(n).toLocaleString('en-IN');

/** Insights at the top of a college page: what the student's numbers mean at this college. The college's own
 *  highlights (why it stands out, scholarships, cost after them) stay in their card above these. */
export function collegeStories(a: {
  c: College; p: Profile; pred: Prediction | null; standsOut: string[]; ways: WayIn[]; schemes: Scholarship[]; short: string;
}): Story[] {
  const { c, p, pred, ways, short } = a;
  const out: Story[] = [];
  if (pred && pred.unit === 'rank' && pred.mine > 0 && pred.closing > 0) {
    const inside = (pred.closing - pred.mine) / pred.closing;
    const pct = Math.round(Math.abs(inside) * 100);
    const tone = pred.chance === 'Safe' ? 'green' : pred.chance === 'Good' ? 'blue' : 'amber';
    out.push({
      id: `c${c.id}:margin:${pred.mine}`, label: inside >= 0 ? `${pct}% to spare` : `${pct}% short`, mark: `${inside >= 0 ? '+' : '-'}${pct}%`, tone,
      tag: pred.estimated ? 'Estimated cutoff' : `${pred.route} cutoffs`,
      title: inside >= 0
        ? `Your ${pred.expected ? 'expected ' : ''}rank is ${pct}% inside where a typical branch closed here last year.`
        : `Your ${pred.expected ? 'expected ' : ''}rank is ${pct}% short of where a typical branch closed here last year.`,
      compare: [{ label: pred.expected ? 'Your expected rank' : 'Your rank', value: fmtN(pred.mine) }, { label: 'Typical branch closed at', value: fmtN(pred.closing) }],
      why: pred.cseClosing ? `${pred.cseName ?? 'Computer Science'} closed at ${fmtN(pred.cseClosing)}. Cutoffs move a little each year.` : 'Cutoffs move a little each year, so a small margin can go either way.',
      action: { label: 'See every branch', do: { kind: 'tab-in-page', tab: 'cutoffs' } },
    });
  }
  const pair = quotaPairs(p, (id) => id === c.id).sort((x, y) => y.home.m / y.other.m - x.home.m / x.other.m)[0];
  if (pair) {
    const mine = p.homeState === c.state || (p.alsoHome ?? []).includes(c.state);
    out.push({
      id: `c${c.id}:edge:${mine}`, label: quotaLabel(c.state), mark: stateMark(c.state), tone: mine ? 'green' : 'blue', tag: `${pair.r} cutoffs`,
      title: mine ? `Your ${c.state} seats here close much later than the rest.` : `${c.state} students get in here at much easier ranks.`,
      body: `Last year a typical branch closed at ${fmtN(pair.home.m)} for ${c.state} students and at ${fmtN(pair.other.m)} for everyone else.`,
      compare: [{ label: `${c.state} students`, value: fmtN(pair.home.m) }, { label: 'Everyone else', value: fmtN(pair.other.m) }],
      why: mine ? `You said you are from ${c.state}, so these seats can count for you. Register for the state's counselling too.` : `These seats count for you only if you are ${aState(c.state)} student.`,
      action: { label: 'See the cutoffs', do: { kind: 'tab-in-page', tab: 'cutoffs' } },
    });
  }
  if (c.salaryLpa && c.fee4yLakh) {
    const months = Math.max(1, Math.round((c.fee4yLakh / c.salaryLpa) * 12));
    out.push({
      id: `c${c.id}:value`, label: `${months} months to pay back`, mark: '₹', tone: 'amber', tag: c.feeConf ? `Fees: ${FEE_CONF_LABEL[c.feeConf]}` : undefined,
      title: `The ${c.feeConf === 'estimate' ? 'estimated ' : ''}fees here equal about ${months} months of the median salary.`,
      compare: [{ label: 'Total fees', value: feeAmount(c.fee4yLakh) }, { label: 'Median package a year', value: `₹${c.salaryLpa.toLocaleString('en-IN', { maximumFractionDigits: 1 })}L` }],
      why: 'Packages differ a lot by branch, and scholarships can bring the fees down.',
      action: { label: 'See fees and scholarships', do: { kind: 'tab-in-page', tab: 'fees' } },
    });
  }
  if (ways.length > 1) {
    // Every way in is listed (rule of 18 Dec: always show multiple exam routes when there are any).
    out.push({
      id: `c${c.id}:ways:${ways.length}`, label: `${ways.length} ways in`, mark: String(ways.length), tone: 'purple', tag: 'Admission rules',
      title: `${ways.length} different ways to get into ${short}.`,
      body: `${ways.map((w) => w.label).join(', ')}.`,
      why: 'Many students only try the first one they hear about. Each way has its own form and dates.',
      action: { label: 'See how to apply', do: { kind: 'tab-in-page', tab: 'admissions' } },
    });
  }
  return out;
}

export function examStories(exam: string, today = todayISO()): Story[] {
  const e = examByName.get(exam);
  const out: Story[] = [];
  const next = examTimeline(exam).find((i) => i.date >= today);
  if (next) {
    const d = daysTo(next.date, today);
    out.push({
      id: `e:${exam}:next:${next.key}`, label: d <= 0 ? 'Today' : `In ${d} days`, mark: `${Math.max(d, 0)}d`, tone: d <= 14 ? 'red' : 'amber',
      tag: next.conf === 'exact' ? 'Official date' : 'Expected date',
      title: `Next: ${next.title}${namesADate(next.title) ? '' : d <= 0 ? ' today' : d === 1 ? ' tomorrow' : ` in ${d} days`}.`,
      body: `${EVENT_KIND[next.kind] ?? 'Date'} on ${fmtDate(next.date)}.${next.conf === 'exact' ? '' : ' Worked out from last year, so it may move.'}`,
      action: { label: 'Remind me before each date', do: { kind: 'follow', exam } },
    });
  }
  const routes = new Set(EXAM_INPUTS.find((x) => x.exam === exam)?.routes ?? []);
  const colleges = routes.size ? new Set(data.cutoffs.filter((r) => routes.has(r.r)).map((r) => r.c)).size : 0;
  if (colleges) {
    out.push({
      id: `e:${exam}:colleges:${colleges}`, label: `${colleges} colleges`, mark: String(colleges), tone: 'blue', tag: 'Cutoff data',
      title: `${colleges} colleges in the app admit students through ${exam}.`,
      body: 'Each has last year\'s closing ranks, so you can see where your score gets you in.',
      action: { label: `See colleges for ${exam}`, do: { kind: 'tab', screen: { name: 'colleges', mode: 'explore', exam } } },
    });
  }
  if (e?.pool) {
    out.push({
      id: `e:${exam}:pool`, label: 'Who takes it', mark: `${(e.pool / 100000).toFixed(1)}L`, tone: 'purple', tag: 'Last cycle',
      title: `About ${(e.pool / 100000).toFixed(1)} lakh students took ${exam} last time.`,
      body: 'Your rank depends on how you do against all of them.',
    });
  }
  if (e?.note) {
    out.push({ id: `e:${exam}:note`, label: 'Good to know', mark: 'i', tone: 'green', title: e.note });
  }
  return out;
}
