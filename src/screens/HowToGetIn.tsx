// "How to get in" on the college page. Shourya, 18 Dec: who can apply comes first (class 12 subjects and marks), then
// every exam or other way in as a pill; the picked one shows its cutoff here, a timeline of its steps, then fees and the
// rest. Every route a college has is shown (Shourya's rule: always show multiple exam routes).
import { useEffect, useState, type ReactNode } from 'react';
import { EstimatedTag, Section, useNav } from '../components/ui';
import { collegeById, cutoffsByCollege, examByName, routeByName, ROUTE_EXAM } from '../lib/data';
import { loadAdmissionRoutes } from '../lib/live';
import { FEE_CONF_LABEL, feeWords, fmtYears } from '../lib/fees';
import { fmtNum } from '../lib/format';
import { rowView } from '../lib/cutoffs';
import { useStore } from '../lib/store';
import { commonElig, docsShown, isGeneralRoute, routeFees, routesFor, said, sourceLine, routeWords, stepsAfterExam, stepsShown, waysIn, type AdmissionRoute, type WayIn } from '../lib/howIn';
import type { Stream } from '../lib/streams';
import type { Category, Cutoff, Unit } from '../lib/types';

const QUOTA: Record<string, string> = { A: 'All India', H: 'Home state', O: 'Other state' };
const CLOSE: Record<Unit, string> = { rank: 'closing rank', pct: 'closing percentile', mark: 'closing mark', score390: 'closing score', score250: 'closing score', score400: 'closing score' };

export function HowToGetIn({ id, stream }: { id: number; stream: Stream }) {
  const [list, setList] = useState<AdmissionRoute[] | null>(null);
  const profile = useStore((x) => x.profile);
  useEffect(() => {
    let live = true;
    setList(null);
    void loadAdmissionRoutes(id).then((l) => { if (live) setList(l); });
    return () => { live = false; };
  }, [id]);
  if (!list?.length) return null;
  const routes = routesFor(list, stream);
  const scored = Object.keys(profile?.scores ?? {});
  return <HowInBody cid={id} routes={routes} category={profile?.category ?? 'OPEN'} scored={scored} />;
}

/** The section itself. staticAll renders every way's details (only the picked one visible) for the preview page. */
export function HowInBody({ cid, routes, category, scored = [], staticAll = false }: { cid: number; routes: AdmissionRoute[]; category: Category; scored?: string[]; staticAll?: boolean }) {
  const ways = waysIn(routes);
  const first = ways.find((w) => w.db && scored.includes(w.db)) ?? ways[0];
  const [sel, setSel] = useState(first?.key);
  const elig = commonElig(routes);
  const picked = ways.find((w) => w.key === sel) ?? first;
  return (
    <Section title="How to get in">
      {(elig.class12 || elig.marks) && (
        <div className="how-elig">
          <strong className="small">Who can apply</strong>
          {elig.class12 && <small><span className="muted">Class 12 subjects:</span> {elig.class12}</small>}
          {elig.marks && <small><span className="muted">Marks:</span> {elig.marks}</small>}
        </div>
      )}
      {ways.length > 0 && (
        <>
          <p className="small how-lead">{ways.length > 1 ? `${ways.length} ways to get a seat here. Pick one to see its cutoff, dates and fees.` : 'One way to get a seat here:'}</p>
          <div className="chips how-pills" role="tablist">
            {ways.map((w) => (
              <button key={w.key} role="tab" data-way={w.key} aria-selected={w.key === picked?.key}
                className={`chip${w.key === picked?.key ? ' chip-on' : ''}${w.kind !== 'exam' ? ' chip-other' : ''}`} onClick={() => setSel(w.key)}>
                {w.label}
              </button>
            ))}
          </div>
        </>
      )}
      {staticAll
        ? ways.map((w) => <div key={w.key} className="way-panel" data-way={w.key} hidden={w.key !== picked?.key}><WayDetail cid={cid} w={w} category={category} common={elig} /></div>)
        : picked && <WayDetail cid={cid} w={picked} category={category} common={elig} />}
    </Section>
  );
}

function WayDetail({ cid, w, category, common }: { cid: number; w: WayIn; category: Category; common: { class12: string | null; marks: string | null } }) {
  const nav = useNav();
  const routes = w.uses.map((u) => u.route);
  const use = w.uses.map((u) => u.use).find(said);
  const page = w.db && examByName.has(w.db);
  return (
    <div className="way-detail">
      <div className="way-head">
        <strong>{w.label}</strong>
        <small className="muted">Through {routes.map(routeWords).join(' or ')}</small>
        {use && <small>{use}</small>}
        {routes.filter((r) => r.own && r.note).map((r) => <small key={r.id}>From the college's admission page: {r.note}</small>)}
      </div>

      <WayBlock title="Cutoff here"><CutoffPart cid={cid} w={w} category={category} /></WayBlock>

      <WayBlock title="Timeline">
        {w.db && <ExamDates name={w.db} />}
        {routes.map((r) => {
          const steps = w.db && hasDates(w.db) && !isGeneralRoute(r) ? stepsAfterExam(r, w.db) : stepsShown(r);
          if (!steps.length) return null;
          return (
            <div key={r.id} className="tl-route">
              {routes.length > 1 && <small className="tl-route-name">{routeWords(r)}</small>}
              <ol className="timeline">
                {steps.map((s, k) => (
                  <li key={k}>
                    {said(s.w) && <small className="tl-when">{s.w}</small>}
                    <strong>{s.t}</strong>
                    {said(s.at) && <small className="muted">Where: {s.at}</small>}
                    {said(s.d) && <small>{s.d}</small>}
                  </li>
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

const day = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const hasDates = (name: string) => { const e = examByName.get(name); return !!e && (e.apply.length > 0 || !!e.examDate); };

/** The exam's own next dates from the exam list, ahead of the counselling steps. */
function ExamDates({ name }: { name: string }) {
  const e = examByName.get(name);
  if (!e || (!e.apply.length && !e.examDate)) return null;
  const est = e.conf !== 'exact';
  return (
    <ol className="timeline tl-next">
      {e.apply.map(([a, b], i) => (
        <li key={`a${i}`}><small className="tl-when">{day(a)} to {day(b)}{est ? ' (expected)' : ''}</small><strong>Apply for {name}{e.apply.length > 1 ? ` (window ${i + 1})` : ''}</strong></li>
      ))}
      {e.examDate && <li><small className="tl-when">{day(e.examDate)}{est ? ' (expected)' : ''}</small><strong>{name} exam</strong></li>}
      {e.resultDate && <li><small className="tl-when">{day(e.resultDate)}{est ? ' (expected)' : ''}</small><strong>{name} result</strong></li>}
      <li className="tl-gap"><small className="muted">Then counselling and admission, as in the last cycle:</small></li>
    </ol>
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
