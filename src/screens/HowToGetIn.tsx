// "How to get in" on the college page. Shourya, 18 Dec: who can apply comes first (class 12 subjects and marks), then
// every exam or other way in as a pill; the picked one shows its cutoff here, a timeline of its steps, then fees and the
// rest. Every route a college has is shown (Shourya's rule: always show multiple exam routes).
import { useEffect, useState, type ReactNode } from 'react';
import { EstimatedTag, Section, useNav } from '../components/ui';
import { collegeById, cutoffsByCollege, examByName, routeByName, ROUTE_EXAM } from '../lib/data';
import { loadAdmissionRoutes, loadApplyWindows, type ApplyWindow } from '../lib/live';
import { FEE_CONF_LABEL, feeWords, fmtYears } from '../lib/fees';
import { fmtNum } from '../lib/format';
import { rowView } from '../lib/cutoffs';
import { useStore } from '../lib/store';
import { followOn, shortlistToast } from '../lib/follow';
import { admissionYear, applyDate, examDate, rangeWords, stepsOnCycle, STATUS_WORDS, type CycleDate } from '../lib/cycleDates';
import { commonElig, coursesDiffer, coursesHere, docsShown, groupCourses, isGeneralRoute, leadsTo, leadsToWords, routeFees, routesFor, said, sourceLine, routeWords, stepsAfterExam, stepsShown, waysIn, type AdmissionRoute, type WayIn } from '../lib/howIn';
import type { Stream } from '../lib/streams';
import type { Category, Cutoff, Unit } from '../lib/types';

const QUOTA: Record<string, string> = { A: 'All India', H: 'Home state', O: 'Other state' };
const CLOSE: Record<Unit, string> = { rank: 'closing rank', pct: 'closing percentile', mark: 'closing mark', score390: 'closing score', score250: 'closing score', score400: 'closing score' };

export function HowToGetIn({ id, stream }: { id: number; stream: Stream }) {
  const [list, setList] = useState<AdmissionRoute[] | null>(null);
  const [apply, setApply] = useState<ApplyWindow[]>([]);
  const profile = useStore((x) => x.profile);
  const followed = useStore((x) => x.follows.exams);
  useEffect(() => {
    let live = true;
    setList(null);
    setApply([]);
    void loadAdmissionRoutes(id).then((l) => { if (live) setList(l); });
    void loadApplyWindows(id).then((l) => { if (live) setApply(l); });
    return () => { live = false; };
  }, [id]);
  if (!list?.length) return null;
  const routes = routesFor(list, stream);
  // Exams the student said they are taking or applying for (a score or an expected score), and exams they follow.
  const mine = [...new Set([...Object.keys(profile?.scores ?? {}), ...followed])];
  return <HowInBody cid={id} routes={routes} apply={apply} category={profile?.category ?? 'OPEN'} mine={mine} />;
}

/** The section itself. staticAll renders every way's details (only the picked one visible) for the preview page. */
export function HowInBody({ cid, routes, apply = [], category, mine = [], staticAll = false, today = new Date() }: { cid: number; routes: AdmissionRoute[]; apply?: ApplyWindow[]; category: Category; mine?: string[]; staticAll?: boolean; today?: Date }) {
  // The student's own exams first, and picked first.
  const isMine = (w: WayIn) => !!w.db && mine.includes(w.db);
  const all = waysIn(routes);
  const ways = [...all.filter(isMine), ...all.filter((w) => !isMine(w))];
  // Which exams were not the student's when the page opened: those keep the alert question even after a tap on it.
  const [askFor] = useState(() => new Set(all.filter((w) => w.kind === 'exam' && w.db && !isMine(w)).map((w) => w.key)));
  // Exams are tied to courses (Shourya, 18 Dec): where they differ, the student picks a course and sees only its exams.
  const courses = coursesHere(ways);
  const differ = coursesDiffer(ways);
  const [course, setCourse] = useState<string | null>(null);
  const shown = course ? ways.filter((w) => leadsTo(w, course)) : ways;
  const first = shown[0];
  const [sel, setSel] = useState(ways[0]?.key);
  const elig = commonElig(routes);
  const picked = shown.find((w) => w.key === sel) ?? first;
  const groups = groupCourses(courses);
  // The college's own application dates go with the ways that run through its own admission (or every way, when
  // none does).
  const ownWay = (w: WayIn) => w.uses.some((u) => u.route.own || isGeneralRoute(u.route) || u.route.kind === 'direct_merit');
  const anyOwn = ways.some(ownWay);
  const applyFor = (w: WayIn) => (apply.length && (!anyOwn || ownWay(w)) ? apply : []);
  const count = (w: WayIn) => (differ && !w.allCourses && w.ncourses < courses.length ? `${w.ncourses} course${w.ncourses === 1 ? '' : 's'}` : null);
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
          <p className="small how-lead">{shown.length > 1 ? `${shown.length} ways to get a seat${course ? ` in ${course}` : ' here'}. Pick one to see its cutoff, dates and fees.` : `One way to get a seat${course ? ` in ${course}` : ' here'}:`}{shown.some(isMine) ? ' Ticked ones are exams you told us you are taking.' : ''}</p>
          <div className="chips how-pills" role="tablist">
            {(staticAll ? ways : shown).map((w) => (
              <button key={w.key} role="tab" data-way={w.key} data-courses={w.allCourses ? '*' : w.courses.join('|')} aria-selected={w.key === picked?.key}
                className={`chip${w.key === picked?.key ? ' chip-on' : ''}${w.kind !== 'exam' ? ' chip-other' : ''}`} onClick={() => setSel(w.key)}>
                {isMine(w) ? `✓ ${w.label}` : w.label}
                {count(w) && <span className="chip-count"> · {count(w)}</span>}
              </button>
            ))}
          </div>
        </>
      )}
      {staticAll
        ? ways.map((w) => <div key={w.key} className="way-panel" data-way={w.key} hidden={w.key !== picked?.key}><WayDetail cid={cid} w={w} apply={applyFor(w)} total={courses.length} category={category} common={elig} today={today} ask={askFor.has(w.key)} /></div>)
        : picked && <WayDetail cid={cid} w={picked} apply={applyFor(picked)} total={courses.length} category={category} common={elig} today={today} ask={askFor.has(picked.key)} />}
    </Section>
  );
}

function WayDetail({ cid, w, apply, total, category, common, today, ask }: { cid: number; w: WayIn; apply: ApplyWindow[]; total: number; category: Category; common: { class12: string | null; marks: string | null }; today: Date; ask: boolean }) {
  const nav = useNav();
  const routes = w.uses.map((u) => u.route);
  const use = w.uses.map((u) => u.use).find(said);
  const page = w.db && examByName.has(w.db);
  const leads = leadsToWords(w, total);
  return (
    <div className="way-detail">
      <div className="way-head">
        <strong>{w.label}</strong>
        <small className="muted">Through {routes.map(routeWords).join(' or ')}</small>
        {leads && <small className="way-leads"><span className="muted">Leads to:</span> {leads}</small>}
        {use && <small>{use}</small>}
        {routes.filter((r) => r.own && r.note).map((r) => <small key={r.id}>From the college's admission page: {r.note}</small>)}
      </div>

      <WayBlock title="Cutoff here"><CutoffPart cid={cid} w={w} category={category} /></WayBlock>

      <WayBlock title="Timeline">
        <ApplyDates rows={apply.filter((a) => !(a.exam && w.db && a.exam === w.db && hasDates(w.db)))} today={today} />
        {w.db && <ExamDates name={w.db} today={today} />}
        {routes.map((r) => {
          const steps = w.db && hasDates(w.db) && !isGeneralRoute(r) ? stepsAfterExam(r, w.db) : stepsShown(r);
          if (!steps.length) return null;
          const dates = general(r) ? [] : stepsOnCycle(steps.map((s) => s.w), today);
          return (
            <div key={r.id} className="tl-route">
              {routes.length > 1 && <small className="tl-route-name">{routeWords(r)}</small>}
              <ol className="timeline">
                {steps.map((s, k) => (
                  <TimelineItem key={k} cd={dates[k] ?? null} when={said(s.w) ? s.w : null} title={s.t}>
                    {said(s.at) && <small className="muted">Where: {s.at}</small>}
                    {said(s.d) && <small>{s.d}</small>}
                  </TimelineItem>
                ))}
              </ol>
            </div>
          );
        })}
      </WayBlock>

      <WayBlock title="Fees and other details">
        <FeesPart cid={cid} routes={routes} />
        {routes.map((r) => <RouteExtras key={r.id} r={r} common={common} many={routes.length > 1} />)}
        {page && <button className="btn btn-soft btn-block" onClick={() => nav.push({ name: 'exam', exam: w.db! })}>Open the {w.db} page</button>}
      </WayBlock>
      {ask && w.db && <AskCard cid={cid} exam={w.db} />}
    </div>
  );
}

function WayBlock({ title, children }: { title: string; children: ReactNode }) {
  return <div className="way-block"><h3>{title}</h3>{children}</div>;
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

const hasDates = (name: string) => { const e = examByName.get(name); return !!e && (e.apply.length > 0 || !!e.examDate); };

/** The exam's own next dates from the exam list, ahead of the counselling steps. */
function ExamDates({ name, today }: { name: string; today: Date }) {
  const e = examByName.get(name);
  if (!e || (!e.apply.length && !e.examDate)) return null;
  const est = e.conf !== 'exact';
  return (
    <ol className="timeline tl-next">
      {e.apply.map(([a, b], i) => (
        <TimelineItem key={`a${i}`} cd={examDate(a, b, est, today)} title={`Apply for ${name}${e.apply.length > 1 ? ` (window ${i + 1})` : ''}`} />
      ))}
      {e.examDate && <TimelineItem cd={examDate(e.examDate, null, est, today)} title={`${name} exam`} />}
      {e.resultDate && <TimelineItem cd={examDate(e.resultDate, null, est, today)} title={`${name} result`} />}
      <li className="tl-gap"><small className="muted">Then counselling and admission:</small></li>
    </ol>
  );
}

const general = (r: AdmissionRoute) => isGeneralRoute(r);

/** The college's own application form windows, this cycle's or last cycle's moved forward and marked tentative. */
function ApplyDates({ rows, today }: { rows: ApplyWindow[]; today: Date }) {
  if (!rows.length) return null;
  const now = admissionYear(today);
  return (
    <ol className="timeline tl-next">
      {rows.map((a, i) => {
        const cd = applyDate(a.from, a.to, a.cycle, today);
        const when = !cd && a.w ? (a.cycle < now ? `${a.w} last cycle. This cycle's dates are not out yet.` : a.w) : null;
        const title = `Apply to the college${a.round ? `: ${a.round}` : ''}${a.courses ? ` (${a.courses})` : ''}`;
        return (
          <TimelineItem key={i} cd={cd} when={when} title={title}>
            {a.exam && <small className="muted">The application is the {a.exam} registration.</small>}
            {said(a.note) && <small>{a.note}</small>}
            {a.conf === 'aggregator' && <small className="muted">Dates from education sites, not the college's own page.</small>}
          </TimelineItem>
        );
      })}
    </ol>
  );
}

/** One date on the timeline: over dates fade, dates open now or in the next 7 days stand out, later dates are plain.
 *  A date that is last cycle's (this cycle's is not out yet) says so. */
function TimelineItem({ cd, when = null, title, children }: { cd: CycleDate | null; when?: string | null; title: string; children?: ReactNode }) {
  const tag = cd ? STATUS_WORDS[cd.status] : null;
  return (
    <li className={cd ? `tl-${cd.status}` : undefined}>
      <span className="tl-date">
        {cd ? <small className="tl-when">{cd.tentative ? 'Around ' : ''}{rangeWords(cd)}</small> : when && <small className="tl-when">{when}</small>}
        {tag && <span className={`tl-tag tl-tag-${cd!.status}`}>{tag}</span>}
        {cd?.tentative && <span className="tl-tag tl-tag-tent">Tentative</span>}
      </span>
      <strong>{title}</strong>
      {cd?.tentative && <small className="muted tl-last">{cd.lastYear ? `Last cycle: ${cd.lastYear}. ` : "Based on last cycle's dates. "}This cycle's dates are not out yet.</small>}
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
  return (
    <div className="route-block">
      {c?.fee4yLakh != null && (
        <small><span className="muted">Course fee here:</span> {c.feeConf === 'estimate' ? 'about ' : ''}{feeWords(c.fee4yLakh)}{c.feeYears ? ` for ${fmtYears(c.feeYears)} years` : ''}{c.feeConf ? ` (${FEE_CONF_LABEL[c.feeConf].toLowerCase()})` : ''}</small>
      )}
      {fees.map((f, i) => <small key={i}><span className="muted">{f.t}:</span> {f.fee}</small>)}
    </div>
  );
}

function RouteExtras({ r, common, many }: { r: AdmissionRoute; common: { class12: string | null; marks: string | null }; many: boolean }) {
  const general = isGeneralRoute(r);
  const docs = docsShown(r);
  const own = [
    ['Class 12', r.elig.class12 !== common.class12 ? r.elig.class12 : null],
    ['Marks', r.elig.marks !== common.marks ? r.elig.marks : null],
    ['Home state', r.elig.domicile],
  ].filter((x): x is [string, string] => said(x[1]) && !(general && /NMIMS|Symbiosis/.test(x[1])));
  return (
    <>
      {many && <small className="tl-route-name">{routeWords(r)}</small>}
      {own.length > 0 && (
        <div className="route-block">
          <strong className="small">{own.some(([k]) => k !== 'Home state') ? 'Rules for this route' : 'Home state rule'}</strong>
          {own.map(([k, v]) => <small key={k}><span className="muted">{k}:</span> {v}</small>)}
        </div>
      )}
      {docs.length > 0 && (
        <div className="route-block">
          <strong className="small">Documents to keep ready</strong>
          <ul className="route-docs">{docs.map((d) => <li key={d}><small>{d}</small></li>)}</ul>
        </div>
      )}
      {!general && r.tips.length > 0 && (
        <div className="route-block">
          <strong className="small">Worth knowing</strong>
          <ul className="route-docs">{r.tips.map((t) => <li key={t}><small>{t}</small></li>)}</ul>
        </div>
      )}
      <p className="fine route-src">{sourceLine(r)}</p>
    </>
  );
}
