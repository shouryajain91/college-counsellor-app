// The Admissions tab of the college page ("How to get in"). Shourya, 18 Dec: who can apply comes first (class 12
// subjects and marks), then every exam or other way in; the picked one shows its next date, its cutoff here, a timeline
// of its steps, then fees and the rest. Every route a college has is shown (Shourya's rule: always show multiple exam
// routes). Exams are tied to courses: where they differ, the student picks a course and sees only its exams.
// Redesign, 18 Dec (Shourya's prototype): the next date sits on top with a reminder, past dates fold away, the steps
// sit behind one tap, documents can be ticked off, and "Watch out for" collects the rules and tips.
import { useState, type ReactNode } from 'react';
import { BellRing, CalendarClock, Check, ChevronRight, ClipboardList, Info } from 'lucide-react';
import { EstimatedTag, Section, Sheet, useNav } from '../components/ui';
import { collegeById, cutoffsByCollege, examByName, routeByName, ROUTE_EXAM } from '../lib/data';
import type { ApplyWindow } from '../lib/live';
import { FEE_CONF_LABEL, feeWords, fmtYears } from '../lib/fees';
import { examDateConf, fmtNum } from '../lib/format';
import { rowView } from '../lib/cutoffs';
import { getState, useStore } from '../lib/store';
import { followOn, shortlistToast } from '../lib/follow';
import { getUi, setUi } from '../lib/ui';
import { admissionYear, applyDate, examDate, rangeWords, stepsOnCycle, STATUS_WORDS, type CycleDate } from '../lib/cycleDates';
import { commonElig, coursesDiffer, coursesHere, docsShown, groupCourses, isGeneralRoute, leadsTo, leadsToWords, routeFees, said, sourceLine, routeWords, stepsAfterExam, stepsShown, STEP_ONLY, waysIn, type AdmissionRoute, type WayIn } from '../lib/howIn';
import type { Category, Cutoff, Unit } from '../lib/types';
import { useKept } from '../lib/visit';

const QUOTA: Record<string, string> = { A: 'All India', H: 'Home state', O: 'Other state' };
const CLOSE: Record<Unit, string> = { rank: 'closing rank', pct: 'closing percentile', mark: 'closing mark', score390: 'closing score', score250: 'closing score', score400: 'closing score' };

// ---- dates -------------------------------------------------------------------------------------

/** One date for a way in: the college's own application window, or the exam's own dates from the exam list. */
export interface DateEntry { title: string; cd: CycleDate | null; when: string | null; notes: string[]; exam: string | null; kind: 'apply' | 'exam' | 'result' }

const hasDates = (name: string) => { const e = examByName.get(name); return !!e && (e.apply.length > 0 || !!e.examDate); };

/** The college's application dates go with the ways that run through its own admission (or every way, when none does). */
export function applyForWay(ways: WayIn[], apply: ApplyWindow[]) {
  const own = (w: WayIn) => w.uses.some((u) => u.route.own || isGeneralRoute(u.route) || u.route.kind === 'direct_merit');
  const anyOwn = ways.some(own);
  return (w: WayIn) => (apply.length && (!anyOwn || own(w)) ? apply : []);
}

export function wayDates(w: WayIn, apply: ApplyWindow[], today: Date): DateEntry[] {
  const out: DateEntry[] = [];
  const now = admissionYear(today);
  for (const a of apply) {
    if (a.exam && w.db && a.exam === w.db && hasDates(w.db)) continue;
    const cd = applyDate(a.from, a.to, a.cycle, today);
    const when = !cd && a.w ? (a.cycle < now ? `${a.w} last cycle. This cycle's dates are not out yet.` : a.w) : null;
    const notes = [a.exam ? `The application is the ${a.exam} registration.` : null, said(a.note) ? a.note : null, a.conf === 'aggregator' ? "Dates from education sites, not the college's own page." : null].filter((x): x is string => !!x);
    out.push({ title: `Apply to the college${a.round ? `: ${a.round}` : ''}${a.courses ? ` (${a.courses})` : ''}`, cd, when, notes, exam: null, kind: 'apply' });
  }
  const e = w.db ? examByName.get(w.db) : undefined;
  if (e && w.db) {
    const at = (c: string) => [c !== 'exact', c === 'tentative'] as const;
    e.apply.forEach(([a, b], i) => { const [est, rep] = at(examDateConf(e, ['close', i])); out.push({ title: `Apply for ${w.db}${e.apply.length > 1 ? ` (window ${i + 1})` : ''}`, cd: examDate(a, b, est, today, rep), when: null, notes: [], exam: w.db, kind: 'apply' }); });
    if (e.examDate) { const [est, rep] = at(examDateConf(e, 'exam')); out.push({ title: `${w.db} exam`, cd: examDate(e.examDate, null, est, today, rep), when: null, notes: [], exam: w.db, kind: 'exam' }); }
    if (e.resultDate) { const [est, rep] = at(examDateConf(e, 'result')); out.push({ title: `${w.db} result`, cd: examDate(e.resultDate, null, est, today, rep), when: null, notes: [], exam: w.db, kind: 'result' }); }
  }
  return out;
}

/** The date that matters next: one open now (the one that closes first), else the next one to open. */
export function nextOf(entries: DateEntry[]): DateEntry | null {
  const live = entries.filter((x) => x.cd && x.cd.status !== 'past' && x.kind !== 'result');
  const open = live.filter((x) => x.cd!.status === 'now').sort((a, b) => a.cd!.end.getTime() - b.cd!.end.getTime());
  if (open.length) return open[0];
  return live.sort((a, b) => a.cd!.start.getTime() - b.cd!.start.getTime())[0] ?? null;
}

/** For the top of the page: the next date on the student's own exams here, else on any way in. */
export function nextForCollege(routes: AdmissionRoute[], apply: ApplyWindow[], mine: string[], today: Date): DateEntry | null {
  const ways = waysIn(routes);
  const forWay = applyForWay(ways, apply);
  const pick = (list: WayIn[]) => nextOf(list.flatMap((w) => wayDates(w, forWay(w), today)));
  const own = ways.filter((w) => w.db && mine.includes(w.db));
  return (own.length ? pick(own) : null) ?? pick(ways);
}

/** The next few dates for the page's "What do I do next?": open forms first, then what comes, results last to matter. */
export function comingDates(routes: AdmissionRoute[], apply: ApplyWindow[], mine: string[], today: Date, max = 3): DateEntry[] {
  const ways = waysIn(routes), forWay = applyForWay(ways, apply);
  const of = (list: WayIn[]) => {
    const seen = new Set<string>();
    return list.flatMap((w) => wayDates(w, forWay(w), today)).filter((x) => {
      if (!x.cd || x.cd.status === 'past' || x.kind === 'result') return false;
      const k = `${x.title}|${x.cd.start.getTime()}`;
      return seen.has(k) ? false : (seen.add(k), true);
    }).sort((a, b) => Number(b.cd!.status === 'now') - Number(a.cd!.status === 'now') || (a.cd!.status === 'now' ? a.cd!.end.getTime() - b.cd!.end.getTime() : a.cd!.start.getTime() - b.cd!.start.getTime()));
  };
  const own = of(ways.filter((w) => w.db && mine.includes(w.db)));
  return (own.length ? own : of(ways)).slice(0, max);
}

const day0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export const daysUntil = (d: Date, today: Date) => Math.max(0, Math.round((day0(d) - day0(today)) / 86400000));
const dayMonth = (d: Date) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** "JEE Main exam: on 21 Jan" and "In 34 days", or "Apply to the college: open till 15 Mar" and "87 days left, no rush today". */
export function nextWords(x: DateEntry, today: Date): { head: string; sub: string; open: boolean } {
  const cd = x.cd!;
  if (cd.status === 'now') {
    const n = daysUntil(cd.end, today);
    const pace = n <= 3 ? 'closing soon' : n > 14 ? 'no rush today' : null;
    return { head: `${x.title}: open till ${dayMonth(cd.end)}`, sub: n === 0 ? 'Closes today' : `${n} day${n === 1 ? '' : 's'} left${pace ? `, ${pace}` : ''}`, open: true };
  }
  const n = daysUntil(cd.start, today);
  const what = x.kind === 'exam' ? 'on' : 'opens';
  return { head: `${x.title}: ${what} ${dayMonth(cd.start)}`, sub: n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`, open: false };
}

/** Alerts for the exam a date belongs to, or for the college when the date is its own form. */
export function RemindButton({ cid, exam, small }: { cid: number; exam: string | null; small?: boolean }) {
  const nav = useNav();
  const on = useStore((s) => (exam ? s.follows.exams.includes(exam) : s.follows.colleges.includes(cid)));
  if (on) return <span className={`cp-remind is-on${small ? ' sm' : ''}`}><BellRing size={15} /> Alerts on</span>;
  const tap = () => {
    const r = exam ? followOn('exams', exam) : followOn('colleges', cid);
    if (r === 'limit') { nav.toast('Your free alerts are used up. Premium shows how to get more.'); nav.push({ name: 'paywall', reason: 'alerts' }); return; }
    nav.toast(exam ? `You'll get alerts for ${exam} dates, this one included.` : "You'll get alerts for this college's dates and news.");
  };
  return <button className={`cp-remind${small ? ' sm' : ''}`} onClick={tap}><CalendarClock size={15} /> Remind me</button>;
}

// ---- the tab -----------------------------------------------------------------------------------

/** The Admissions tab. staticAll renders every way's details (only the picked one visible) for a page without scripts. */
export function HowInBody({ cid, routes, apply = [], category, mine = [], staticAll = false, today = new Date(), intent = false, onCutoffs }: {
  cid: number; routes: AdmissionRoute[]; apply?: ApplyWindow[]; category: Category; mine?: string[]; staticAll?: boolean; today?: Date;
  /** The student looks serious about this college (shortlisted, or a good chance): offer what applying involves. */
  intent?: boolean; onCutoffs?: (exam: string | null) => void;
}) {
  // The student's own exams first, and picked first.
  const isMine = (w: WayIn) => !!w.db && mine.includes(w.db);
  const all = waysIn(routes);
  const ways = [...all.filter(isMine), ...all.filter((w) => !isMine(w))];
  // Which exams were not the student's when the page opened: those keep the alert question even after a tap on it.
  const [askFor] = useState(() => new Set(all.filter((w) => w.kind === 'exam' && w.db && !isMine(w)).map((w) => w.key)));
  const courses = coursesHere(ways);
  const differ = coursesDiffer(ways);
  const [course, setCourse] = useKept<string | null>('how-course', null);
  const shown = course ? ways.filter((w) => leadsTo(w, course)) : ways;
  const [sel, setSel] = useKept('how-way', ways[0]?.key);
  const elig = commonElig(routes);
  const picked = shown.find((w) => w.key === sel) ?? shown[0];
  const groups = groupCourses(courses);
  const applyFor = applyForWay(ways, apply);
  const count = (w: WayIn) => (differ && !w.allCourses && w.ncourses < courses.length ? `${w.ncourses} course${w.ncourses === 1 ? '' : 's'}` : null);
  if (!ways.length && !elig.class12 && !elig.marks) return null;
  const detail = (w: WayIn) => <WayDetail cid={cid} w={w} apply={applyFor(w)} total={courses.length} category={category} common={elig} today={today} ask={askFor.has(w.key)} intent={intent} onCutoffs={onCutoffs} />;
  return (
    <Section title="How to get in">
      {(elig.class12 || elig.marks) && (
        <div className="how-elig">
          <strong className="small">Who can apply</strong>
          {elig.class12 && <small><span className="muted">Class 12 subjects:</span> {elig.class12}</small>}
          {elig.marks && <small><span className="muted">Marks:</span> {elig.marks}</small>}
        </div>
      )}
      {differ && (
        <div className="how-course">
          <label className="small" htmlFor={`how-course-${cid}`}><strong>Which course?</strong></label>
          <select id={`how-course-${cid}`} className="how-course-select" value={course ?? ''} onChange={(e) => setCourse(e.target.value || null)}>
            <option value="">All {courses.length} courses</option>
            {groups.length > 1
              ? groups.map((g) => <optgroup key={g.degree} label={g.degree}>{g.courses.map((c) => <option key={c} value={c}>{c}</option>)}</optgroup>)
              : courses.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <small className="muted">Each exam here leads to some courses only. Pick a course to see just the exams for it.</small>
        </div>
      )}
      {shown.length > 0 && (
        <>
          <p className="small how-lead">{shown.length > 1 ? `${shown.length} ways to get a seat${course ? ` in ${course}` : ' here'}. Pick one to see its dates, cutoff and fees.` : `One way to get a seat${course ? ` in ${course}` : ' here'}:`}{shown.some(isMine) ? ' Ticked ones are exams you told us you are taking.' : ''}</p>
          <div className="cp-seg how-pills" role="tablist">
            {(staticAll ? ways : shown).map((w) => (
              <button key={w.key} role="tab" data-way={w.key} data-courses={w.allCourses ? '*' : w.courses.join('|')} aria-selected={w.key === picked?.key}
                className={`cp-seg-btn${w.key === picked?.key ? ' on' : ''}${w.kind !== 'exam' ? ' other' : ''}`} onClick={() => setSel(w.key)}>
                {isMine(w) && <Check size={13} strokeWidth={3} />}{w.label}
                {count(w) && <span className="chip-count"> · {count(w)}</span>}
              </button>
            ))}
          </div>
        </>
      )}
      {staticAll
        ? ways.map((w) => <div key={w.key} className="way-panel" data-way={w.key} hidden={w.key !== picked?.key}>{detail(w)}</div>)
        : picked && detail(picked)}
    </Section>
  );
}

function WayDetail({ cid, w, apply, total, category, common, today, ask, intent, onCutoffs }: {
  cid: number; w: WayIn; apply: ApplyWindow[]; total: number; category: Category; common: { class12: string | null; marks: string | null }; today: Date; ask: boolean; intent: boolean; onCutoffs?: (exam: string | null) => void;
}) {
  const nav = useNav();
  const [involves, setInvolves] = useState(false);
  const routes = w.uses.map((u) => u.route);
  const use = w.uses.map((u) => u.use).find(said);
  const page = w.db && examByName.has(w.db);
  const leads = leadsToWords(w, total);
  const dates = wayDates(w, apply, today);
  const next = nextOf(dates);
  const past = dates.filter((x) => x.cd?.status === 'past');
  const ahead = dates.filter((x) => x.cd?.status !== 'past');
  const docs = [...new Set(routes.flatMap(docsShown))];
  const [ticked, setTicked] = useState<string[]>(() => getUi().docsReady?.[cid] ?? []);
  const tick = (d: string) => {
    const list = ticked.includes(d) ? ticked.filter((x) => x !== d) : [...ticked, d];
    setTicked(list);
    setUi({ docsReady: { ...(getUi().docsReady ?? {}), [cid]: list } });
  };
  const ready = docs.filter((d) => ticked.includes(d)).length;
  const serious = intent || ready >= 2 || getState().shortlist.includes(cid);
  const steps = routes.map((r) => ({ r, list: w.db && hasDates(w.db) && !isGeneralRoute(r) ? stepsAfterExam(r, w.db) : stepsShown(r) })).filter((x) => x.list.length);
  const nSteps = steps.reduce((n, x) => n + x.list.length, 0);
  const tentative = steps.some(({ r, list }) => !isGeneralRoute(r) && stepsOnCycle(list.map((s) => s.w), today).some((d) => d?.tentative));
  const nw = next?.cd ? nextWords(next, today) : null;
  return (
    <div className="way-detail">
      <div className="way-head">
        <strong>{w.label}</strong>
        <small className="muted">Through {routes.map(routeWords).join(' or ')}</small>
        {leads && <small className="way-leads"><span className="muted">Leads to:</span> {leads}</small>}
        {use && !(w.first && STEP_ONLY.test(use)) && <small>{use}</small>}
        {w.first && (
          <small className="way-first">
            First step: <button className="link" onClick={() => nav.push({ name: 'exam', exam: w.first! })}>{w.first}</button>. Only its top 2.5 lakh may sit {w.label}, and the seat here goes by your {w.label} rank.
          </small>
        )}
        {routes.filter((r) => r.own && r.note).map((r) => <small key={r.id}>From the college's admission page: {r.note}</small>)}
      </div>

      {next && nw && (
        <div className={`cp-open${nw.open ? ' is-open' : ''}`}>
          <span className="cp-open-tag">{nw.open && <i className="cp-pulse" />}{nw.open ? 'Open now' : next.cd!.status === 'soon' ? 'In the next 7 days' : 'Next date'}{next.cd!.tentative ? (next.cd!.reported ? ' · Tentative' : ' · Expected') : ''}</span>
          <strong>{nw.head}</strong>
          <small>{nw.sub}.{next.cd!.tentative ? (next.cd!.reported ? ' Reported, not yet on the official site.' : " Based on last cycle's dates, as this cycle's are not out yet.") : next.cd!.start.getTime() !== next.cd!.end.getTime() ? ` ${rangeWords(next.cd!)}.` : ''}</small>
          <RemindButton cid={cid} exam={next.exam} />
        </div>
      )}

      {serious && (
        <button className="cp-intent" onClick={() => setInvolves(true)}>
          <ClipboardList size={18} />
          <span><strong>Looks like a serious option. Ready to apply?</strong><small>See what applying through {w.label} involves: the steps, documents and fees, on one page.</small></span>
          <ChevronRight size={18} />
        </button>
      )}

      <WayBlock title="Cutoff here">
        <CutoffPart cid={cid} w={w} category={category} />
        {onCutoffs && cutoffRows(cid, w.db, category).length > 0 && <button className="link small cp-link" onClick={() => onCutoffs(w.db)}>See every course's cutoff on the Cutoffs tab <ChevronRight size={14} /></button>}
      </WayBlock>

      <WayBlock title="Dates">
        {ahead.length > 0 ? <ol className="timeline tl-next">{ahead.map((x, i) => <DateItem key={i} x={x} />)}</ol>
          : !past.length && <small className="muted">No dates for this way are listed yet. Turn on alerts for the college to hear when they are out.</small>}
        {past.length > 0 && (
          <details className="cp-fold">
            <summary>{past.length} date{past.length === 1 ? '' : 's'} already over</summary>
            <ol className="timeline">{past.map((x, i) => <DateItem key={i} x={x} />)}</ol>
          </details>
        )}
        {nSteps > 0 && (
          <details className="cp-fold cp-steps">
            <summary>{w.db && hasDates(w.db) ? 'After the exam: ' : ''}{nSteps} admission step{nSteps === 1 ? '' : 's'}{tentative ? ', some dates expected' : ''}</summary>
            {steps.map(({ r, list }) => {
              const cds = isGeneralRoute(r) ? [] : stepsOnCycle(list.map((s) => s.w), today);
              return (
                <div key={r.id} className="tl-route">
                  {steps.length > 1 && <small className="tl-route-name">{routeWords(r)}</small>}
                  <ol className="timeline">
                    {list.map((s, k) => (
                      <TimelineItem key={k} cd={cds[k] ?? null} when={said(s.w) ? s.w : null} title={s.t}>
                        {said(s.at) && <small className="muted">Where: {s.at}</small>}
                        {said(s.d) && <small>{s.d}</small>}
                      </TimelineItem>
                    ))}
                  </ol>
                </div>
              );
            })}
          </details>
        )}
      </WayBlock>

      {docs.length > 0 && (
        <WayBlock title="Documents to keep ready" right={<span className={`cp-count${ready === docs.length ? ' done' : ''}`}>{ready} / {docs.length} ready</span>}>
          <ul className="cp-docs">
            {docs.map((d) => (
              <li key={d}><label><input type="checkbox" checked={ticked.includes(d)} onChange={() => tick(d)} /><span>{d}</span></label></li>
            ))}
          </ul>
          <small className="muted">Your ticks stay on this phone, to help you keep track.</small>
        </WayBlock>
      )}

      <WatchOut routes={routes} common={common} />

      <WayBlock title="Fees for this way">
        <FeesPart cid={cid} routes={routes} />
      </WayBlock>

      {ask && w.db && <AskCard cid={cid} exam={w.db} />}
      {page && <button className="btn btn-soft btn-block" onClick={() => nav.push({ name: 'exam', exam: w.db! })}>Open the {w.db} page for all its dates <ChevronRight size={16} /></button>}
      {routes.map((r) => <p key={r.id} className="fine route-src">{routes.length > 1 ? `${routeWords(r)}: ` : ''}{sourceLine(r)}</p>)}

      <Sheet open={involves} onClose={() => setInvolves(false)} title={`Applying through ${w.label}`}
        footer={<button className="btn btn-primary btn-block" onClick={() => setInvolves(false)}>Done</button>}>
        <p className="small muted">What the college and the counselling body ask for, in one place, so nothing surprises you on the day.</p>
        {next && nw && <div className="cp-sheet-block"><strong className="small">Next date</strong><small>{nw.head}. {nw.sub}.</small></div>}
        {steps.map(({ r, list }) => (
          <div key={r.id} className="cp-sheet-block">
            <strong className="small">Steps{steps.length > 1 ? `: ${routeWords(r)}` : ''}</strong>
            <ol className="cp-steps-list">{list.map((s, k) => <li key={k}><small>{s.t}{said(s.w) ? ` (${s.w})` : ''}</small></li>)}</ol>
          </div>
        ))}
        {docs.length > 0 && <div className="cp-sheet-block"><strong className="small">Documents ({ready} of {docs.length} ready)</strong><ul className="route-docs">{docs.map((d) => <li key={d}><small>{ticked.includes(d) ? '✓ ' : ''}{d}</small></li>)}</ul></div>}
        <div className="cp-sheet-block"><strong className="small">Fees</strong><FeesPart cid={cid} routes={routes} /></div>
      </Sheet>
    </div>
  );
}

function WayBlock({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return <div className="way-block"><div className="way-block-head"><h3>{title}</h3>{right}</div>{children}</div>;
}

function DateItem({ x }: { x: DateEntry }) {
  return <TimelineItem cd={x.cd} when={x.when} title={x.title}>{x.notes.map((n) => <small key={n} className="muted">{n}</small>)}</TimelineItem>;
}

/** Last year's closing for this exam's seats at this college: the student's category first, home-state seats first. */
export function cutoffRows(cid: number, db: string | null, category: Category): Cutoff[] {
  if (!db) return [];
  const rows = (cutoffsByCollege.get(cid) ?? []).filter((r) => (ROUTE_EXAM.get(r.r) ?? r.r.replace(/ \(.*\)$/, '')) === db);
  const mine = rows.filter((r) => r.k === category);
  const use = mine.length ? mine : rows.filter((r) => r.k === 'OPEN');
  const q = { H: 0, A: 1, O: 2 } as const;
  return use.sort((a, b) => q[a.q] - q[b.q]).slice(0, 3);
}

function CutoffPart({ cid, w, category }: { cid: number; w: WayIn; category: Category }) {
  const rows = cutoffRows(cid, w.db, category);
  if (!rows.length) {
    const text = w.kind === 'marks' ? 'Seats go on class 12 marks, so there is no exam cutoff. The college publishes its merit list.'
      : w.kind === 'nri' ? 'NRI seats go on class 12 marks. No cutoff is published.'
      : `No ${w.label} cutoff is published for this college yet.`;
    return <small className="muted">{text}</small>;
  }
  return (
    <div className="way-cuts">
      {rows.map((r, i) => {
        const route = routeByName.get(r.r);
        const unit: Unit = route?.unit ?? 'rank';
        const v = rowView(r);
        const est = r.e ? (r.e === 'model' ? r.m : r.a) : null;
        return (
          <div key={i} className="way-cut">
            <small className="muted">{r.k === 'OPEN' ? 'General' : r.k} · {QUOTA[r.q]} seats · {r.y ?? route?.year}</small>
            {est != null
              ? <span><strong>about {fmtNum(est)}</strong> <small>{CLOSE[unit]}</small> <EstimatedTag /></span>
              : <>
                  {v.s != null && v.sn && <span><strong>{fmtNum(v.s)}</strong> <small>{CLOSE[unit]}, {v.sn}</small></span>}
                  <span><strong>{fmtNum(v.a)}</strong> <small>{CLOSE[unit]}, easiest{v.an ? `: ${v.an}` : ' course'}</small></span>
                </>}
          </div>
        );
      })}
      <small className="fine">The last {unit0(rows[0])} that got a seat last year.{unit0(rows[0]) === 'rank' ? ' A lower rank is harder.' : ' A higher number is harder.'}</small>
    </div>
  );
}
const unit0 = (r: Cutoff) => ((routeByName.get(r.r)?.unit ?? 'rank') === 'rank' ? 'rank' : 'score');

/** One date on the timeline: over dates fade, dates open now or in the next 7 days stand out, later dates are plain.
 *  A date that is last cycle's (this cycle's is not out yet) says so. */
function TimelineItem({ cd, when = null, title, children }: { cd: CycleDate | null; when?: string | null; title: string; children?: ReactNode }) {
  const tag = cd ? STATUS_WORDS[cd.status] : null;
  return (
    <li className={cd ? `tl-${cd.status}` : undefined}>
      <span className="tl-date">
        {cd ? <small className="tl-when">{cd.tentative ? 'Around ' : ''}{rangeWords(cd)}</small> : when && <small className="tl-when">{when}</small>}
        {tag && <span className={`tl-tag tl-tag-${cd!.status}`}>{tag}</span>}
        {cd?.tentative && <span className="tl-tag tl-tag-tent">{cd.reported ? 'Tentative' : 'Expected'}</span>}
      </span>
      <strong>{title}</strong>
      {cd?.tentative && <small className="muted tl-last">{cd.reported ? 'Reported, not yet on the official site.' : <>{cd.lastYear ? `Last cycle: ${cd.lastYear}. ` : "Based on last cycle's dates. "}This cycle's dates are not out yet.</>}</small>}
      {children}
    </li>
  );
}

/** For an exam the student has not told us about: alerts for it, and this college on the shortlist. */
function AskCard({ cid, exam }: { cid: number; exam: string }) {
  const following = useStore((x) => x.follows.exams.includes(exam));
  const listed = useStore((x) => x.shortlist.includes(cid));
  const [note, setNote] = useState<string | null>(null);
  if (following && listed && !note) return null;
  return (
    <div className="how-ask">
      <strong className="small">You haven't told us you're taking {exam}.</strong>
      <small>Should we alert you about its dates{listed ? '' : ' and add this college to your shortlist'}?</small>
      <div className="how-ask-btns">
        {!following && <button className="btn btn-soft" onClick={() => setNote(followOn('exams', exam) === 'limit' ? 'Your free alerts are used up, so alerts for it are off.' : `You'll get alerts for ${exam}.`)}>Alert me about {exam}</button>}
        {!listed && <button className="btn btn-soft" onClick={() => setNote(shortlistToast(cid))}>Add to my shortlist</button>}
      </div>
      {note && <small className="muted">{note}</small>}
    </div>
  );
}

function FeesPart({ cid, routes }: { cid: number; routes: AdmissionRoute[] }) {
  const c = collegeById.get(cid);
  const fees = routes.flatMap((r) => routeFees(r).map((f) => ({ ...f, r: r.name })));
  if (c?.fee4yLakh == null && !fees.length) return <small className="muted">No fees are listed for this way yet.</small>;
  return (
    <div className="route-block">
      {c?.fee4yLakh != null && (
        <small><span className="muted">Course fee here:</span> {c.feeConf === 'estimate' ? 'about ' : ''}{feeWords(c.fee4yLakh)}{c.feeYears ? ` for ${fmtYears(c.feeYears)} years` : ''}{c.feeConf && c.feeConf !== 'listed' ? ` (${FEE_CONF_LABEL[c.feeConf].toLowerCase()})` : ''}</small>
      )}
      {fees.map((f, i) => <small key={i}><span className="muted">{f.t}:</span> {f.fee}</small>)}
    </div>
  );
}

/** The route's own rules (where they differ from "Who can apply") and its tips, in one card. */
function WatchOut({ routes, common }: { routes: AdmissionRoute[]; common: { class12: string | null; marks: string | null } }) {
  const items = routes.flatMap((r) => {
    const general = isGeneralRoute(r);
    const rules = [
      ['Class 12', r.elig.class12 !== common.class12 ? r.elig.class12 : null],
      ['Marks', r.elig.marks !== common.marks ? r.elig.marks : null],
      ['Home state', r.elig.domicile],
    ].filter((x): x is [string, string] => said(x[1]) && !(general && /NMIMS|Symbiosis/.test(x[1]))).map(([k, v]) => `${k}: ${v}`);
    return [...rules, ...(general ? [] : r.tips)].map((t) => ({ t, r: routes.length > 1 ? routeWords(r) : null }));
  });
  if (!items.length) return null;
  return (
    <div className="cp-watch">
      <strong className="small"><Info size={15} /> Watch out for</strong>
      <ul>{items.map((x, i) => <li key={i}><small>{x.r ? <span className="muted">{x.r}: </span> : null}{x.t}</small></li>)}</ul>
    </div>
  );
}
