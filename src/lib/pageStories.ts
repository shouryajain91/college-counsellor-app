// The short story summaries at the top of college and exam pages in the new-look test app (lib/newUx.ts).
// Each card is one fact the page already has, said in a line, with the tab or section that has the detail.
import { data, EXAM_INPUTS, examByName } from './data';
import { feeAmount, FEE_CONF_LABEL, fmtYears } from './fees';
import { EVENT_KIND, fmtDate, todayISO } from './format';
import { examTimeline } from './notify';
import type { Prediction } from './predict';
import { stateSeatsOf } from './stateSeats';
import { daysTo, quotaLabel, stateMark, type Story } from './stories';
import type { College, Profile, Scholarship } from './types';
import { CHANCE_LABEL } from './why';
import type { WayIn } from './howIn';

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

export function collegeStories(a: {
  c: College; p: Profile; pred: Prediction | null; standsOut: string[]; ways: WayIn[]; schemes: Scholarship[]; short: string;
}): Story[] {
  const { c, p, pred, standsOut, ways, schemes, short } = a;
  const out: Story[] = [];
  if (standsOut.length) {
    out.push({
      id: `c${c.id}:usp`, label: 'Why it stands out', mark: '★', tone: 'purple', tag: 'From the app',
      title: `${cap(standsOut[0])}.`.replace(/\.\.$/, '.'),
      body: standsOut.slice(1, 3).map((x) => `${cap(x)}`.replace(/\.?$/, '.')).join(' ') || undefined,
      action: { label: 'See the full overview', do: { kind: 'tab-in-page', tab: 'overview' } },
    });
  }
  if (pred) {
    const tone = pred.chance === 'Safe' ? 'green' : pred.chance === 'Good' ? 'blue' : 'amber';
    out.push({
      id: `c${c.id}:chance:${pred.chance}`, label: 'Your chance', mark: pred.chance === 'Safe' ? 'A' : pred.chance === 'Good' ? 'B' : 'C', tone,
      tag: pred.estimated ? 'Estimated cutoff' : "Last year's closing",
      title: `${CHANCE_LABEL[pred.chance]} through ${pred.route}.`,
      body: `Worked out from last year's closing for your category${p.homeState === c.state ? ' and your home-state seats' : ''}. Cutoffs move a little each year.`,
      action: { label: 'See the cutoffs', do: { kind: 'tab-in-page', tab: 'cutoffs' } },
    });
  }
  if (ways.length) {
    // Every way in is listed (Shourya, 18 Dec: always show multiple exam routes when there are any).
    out.push({
      id: `c${c.id}:ways:${ways.length}`, label: ways.length === 1 ? '1 way in' : `${ways.length} ways in`, mark: String(ways.length), tone: 'blue', tag: 'Admission rules',
      title: ways.length === 1 ? `One way to get into ${short}: ${ways[0].label}.` : `${ways.length} ways to get into ${short}.`,
      body: ways.length > 1 ? `${ways.map((w) => w.label).join(', ')}.` : undefined,
      action: { label: 'See how to apply', do: { kind: 'tab-in-page', tab: 'admissions' } },
    });
  }
  const seats = stateSeatsOf(c.id, true);
  if (seats) {
    const mine = p.homeState === seats.state || (p.alsoHome ?? []).includes(seats.state);
    out.push({
      id: `c${c.id}:state:${mine}`, label: quotaLabel(seats.state), mark: stateMark(seats.state), tone: mine ? 'green' : 'blue', tag: 'Cutoff data',
      title: `${short} keeps seats for ${seats.state} students.`,
      body: `Through ${seats.routes.join(', ')}. ${mine ? `You said you are from ${seats.state}, so these seats can count for you.` : `You count for them only if you are a ${seats.state} student.`}`,
      action: { label: 'See the cutoffs', do: { kind: 'tab-in-page', tab: 'cutoffs' } },
    });
  }
  if (c.fee4yLakh != null) {
    const conf = c.feeConf ? FEE_CONF_LABEL[c.feeConf] : undefined;
    out.push({
      id: `c${c.id}:fee`, label: 'Fees', mark: '₹', tone: 'amber', tag: conf,
      title: `${c.feeConf === 'estimate' ? 'About ' : ''}${feeAmount(c.fee4yLakh)} in fees${c.feeYears ? ` for ${fmtYears(c.feeYears)} years` : ''}.`,
      body: c.feeConf === 'estimate' ? 'Estimated from similar colleges nearby. Check with the college.' : schemes.length ? `${schemes.length} scholarship${schemes.length === 1 ? '' : 's'} here can bring this down.` : undefined,
      action: { label: 'See fees and scholarships', do: { kind: 'tab-in-page', tab: 'fees' } },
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
      title: `Next: ${next.title}${d <= 0 ? ' today' : d === 1 ? ' tomorrow' : ` in ${d} days`}.`,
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
