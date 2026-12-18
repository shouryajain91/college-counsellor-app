// "How to get in" on the college page: each admission route the college has, the exams it takes and the steps to follow.
import { useEffect, useState } from 'react';
import { Badge, Card, Section, useNav } from '../components/ui';
import { examByName } from '../lib/data';
import { loadAdmissionRoutes } from '../lib/live';
import { coursesWords, docsShown, isGeneralRoute, kindWords, routeExams, routesFor, sourceLine, stepsShown, type AdmissionRoute } from '../lib/howIn';
import type { Stream } from '../lib/streams';

/** "not stated" and "not confirmed in sources read" say nothing to a student, so those values stay out. */
const said = (v: string | null | undefined): v is string => !!v && !/^not (stated|confirmed)|not confirmed in sources read/i.test(v.trim());

export function HowToGetIn({ id, stream }: { id: number; stream: Stream }) {
  const [list, setList] = useState<AdmissionRoute[] | null>(null);
  useEffect(() => {
    let live = true;
    setList(null);
    void loadAdmissionRoutes(id).then((l) => { if (live) setList(l); });
    return () => { live = false; };
  }, [id]);
  if (!list?.length) return null;
  const routes = routesFor(list, stream);
  return (
    <Section title={routes.length > 1 ? `How to get in (${routes.length} ways)` : 'How to get in'}>
      {routes.length > 1 && <p className="small muted how-lead">This college fills seats in {routes.length} ways. You can try more than one.</p>}
      {routes.map((r, i) => <RouteCard key={r.id} r={r} open={i === 0 && routes.length === 1} />)}
    </Section>
  );
}

export function RouteCard({ r, open = false }: { r: AdmissionRoute; open?: boolean }) {
  const nav = useNav();
  const [more, setMore] = useState(open);
  const exams = routeExams(r);
  const steps = stepsShown(r);
  const docs = docsShown(r);
  const general = isGeneralRoute(r);
  const elig = [
    ['Class 12', r.elig.class12],
    ['Marks', r.elig.marks],
    ['Home state', r.elig.domicile],
  ].filter((x): x is [string, string] => said(x[1]) && !(general && /NMIMS|Symbiosis/.test(x[1])));
  return (
    <Card className="route-card">
      <div className="stats">
        <Badge tone={r.own ? 'blue' : undefined}>{kindWords(r)}</Badge>
        <small className="muted">{coursesWords(r)}</small>
      </div>
      <strong className="route-name">{r.name}</strong>
      {r.own && r.note && <p className="small">From the college's admission page: {r.note}</p>}
      {!r.own && said(r.covers) && !general && <p className="small muted">{r.covers}</p>}
      {exams.length > 0 && (
        <div className="route-exams">
          {exams.map((x) => {
            const page = x.db && examByName.has(x.db);
            return (
              <div key={x.exam} className="route-exam">
                {page
                  ? <button className="chip" onClick={() => nav.push({ name: 'exam', exam: x.db! })}>{x.db}</button>
                  : <span className="chip static-chip">{x.exam}</span>}
                {said(x.use) && <small className="muted">{x.use}</small>}
              </div>
            );
          })}
        </div>
      )}
      {steps.length > 0 && (
        <button className="btn btn-soft btn-block" onClick={() => setMore(!more)}>
          {more ? 'Hide the steps' : `See the ${steps.length} steps${docs.length ? ' and documents' : ''}`}
        </button>
      )}
      {more && (
        <div className="route-more">
          <ol className="route-steps">
            {steps.map((s, k) => (
              <li key={k}>
                <strong>{s.t}</strong>
                {said(s.w) && <small className="muted">When: {s.w}</small>}
                {said(s.at) && <small className="muted">Where: {s.at}</small>}
                {said(s.fee) && <small className="muted">Fee: {s.fee}</small>}
                {said(s.d) && <small>{s.d}</small>}
              </li>
            ))}
          </ol>
          {elig.length > 0 && (
            <div className="route-block">
              <strong className="small">Who can apply</strong>
              {elig.map(([k, v]) => <small key={k}><span className="muted">{k}:</span> {v}</small>)}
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
        </div>
      )}
    </Card>
  );
}
