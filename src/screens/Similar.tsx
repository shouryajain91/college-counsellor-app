import { WomenSign } from '../components/WomenSign';
import { nirfOf } from '../lib/nirf';
import { useEffect, useMemo, useState } from 'react';
import { Badge, ChanceBadge, TopBar, useNav } from '../components/ui';
import { collegeById } from '../lib/data';
import { fmtNum } from '../lib/format';
import { loadRouteCourses } from '../lib/live';
import { shortName } from '../lib/names';
import { canUse } from '../lib/plan';
import { chanceFor, scoreForRoute } from '../lib/predict';
import { branchCut, branchName, collegeRows, cutsFromCourses, cutsFromRows, mainRows, pickedBranches, similarColleges, unitOfRoute } from '../lib/similar';
import { useStore } from '../lib/store';
import { routeStream } from '../lib/streams';
import { rowView } from '../lib/cutoffs';
import type { Course } from '../lib/types';
import { useKept } from '../lib/visit';

const QUOTA: Record<string, string> = { A: 'All India', H: 'Home state', O: 'Other state' };

/** Other colleges whose cutoff for the same route, seats and branch was close to this college's last year. */
export function Similar({ id, route, branch }: { id: number; route?: string; branch?: string }) {
  const nav = useNav();
  const s = useStore((x) => x);
  const p = s.profile!;
  const c = collegeById.get(id);
  const rows = useMemo(() => (c ? mainRows(collegeRows(id, p), p.category) : []), [c, id, p]);
  const picked = pickedBranches(p);
  const [rowAt, setRowAt] = useKept('row', () => Math.max(0, rows.findIndex((r) => r.r === route)));
  const [key, setKey] = useKept<string | null>('branch', branch && picked.includes(branch) ? branch : picked[0] ?? null);
  const row = rows[rowAt];
  const [courses, setCourses] = useState<Course[] | null>(null);
  useEffect(() => {
    if (!row) return;
    let live = true;
    setCourses(null);
    loadRouteCourses(row.r, row.k).then((list) => { if (live) setCourses(list); });
    return () => { live = false; };
  }, [row?.r, row?.k]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!c || !row) {
    return <><TopBar title="Similar cutoffs" back /><div className="page"><p className="empty">This college has no cutoffs to compare.</p></div></>;
  }
  const unit = unitOfRoute(row.r);
  const stream = routeStream(row.r);
  const listed = courses?.filter((x) => x.q === row.q) ?? [];
  const cuts = listed.length ? cutsFromCourses(listed, unit, stream, key) : cutsFromRows(row.r, row.k, row.q, key);
  // This college's own number: from the route's lists when they arrived, else from its own page.
  const own = cuts.get(id) ?? (key ? (() => { const b = branchCut(row, key); return b.v != null ? { v: b.v, course: b.course ?? '' } : null; })() : { v: rowView(row).a, course: rowView(row).an ?? 'easiest course' });
  const hits = own ? similarColleges(cuts, unit, own.v, { exclude: id, q: row.q, profile: p }) : [];
  const predictorOn = canUse(s, 'predictor');
  const mine = scoreForRoute(p, row.r, row.k !== 'OPEN');
  const loading = courses === null;
  const what = key ? branchName(stream, key) : 'the easiest course';

  return (
    <>
      <TopBar title="Similar cutoffs" sub={shortName(c)} back />
      <div className="page">
        {rows.length > 1 && (
          <div className="chips scroll">
            {rows.map((r, i) => <button key={i} className={`chip${i === rowAt ? ' chip-on' : ''}`} onClick={() => setRowAt(i)}>{r.r}{r.q !== 'A' ? ` · ${QUOTA[r.q]}` : ''}</button>)}
          </div>
        )}
        {picked.length > 0 && (
          <div className="chips scroll">
            {picked.map((k) => <button key={k} className={`chip${k === key ? ' chip-on' : ''}`} onClick={() => setKey(k)}>{branchName(stream, k)}</button>)}
            <button className={`chip${key === null ? ' chip-on' : ''}`} onClick={() => setKey(null)}>Any course</button>
          </div>
        )}
        {own ? (
          <p className="muted similar-lead">
            {shortName(c)} closed at <strong>{fmtNum(own.v)}</strong> for {own.course} through {row.r}, {row.k === 'OPEN' ? 'General' : row.k} {QUOTA[row.q].toLowerCase()} seats. These colleges closed near that for {what}.
          </p>
        ) : (
          <p className="empty">{loading ? 'Reading last year’s cutoffs…' : `${shortName(c)} has no ${what} through ${row.r}. Pick another branch above.`}</p>
        )}
        {own && loading && <p className="muted small">Reading every college’s cutoffs for this route…</p>}
        {own && !loading && hits.length === 0 && <p className="empty">No other college closed near {fmtNum(own.v)} for {what} through {row.r}.</p>}
        <div className="similar-list">
          {hits.map((h) => {
            const ch = predictorOn && mine ? chanceFor(unit, mine, h.v) : null;
            return (
              <button key={h.college.id} className="card card-btn row-card" onClick={() => nav.push({ name: 'college', id: h.college.id })}>
                <div className="college-top">
                  <strong>{shortName(h.college)}<WomenSign c={h.college} /></strong>
                  {ch && <ChanceBadge chance={ch} />}
                </div>
                <small className="muted">{h.college.city}, {h.college.state}</small>
                <div className="match-stats">
                  <span className="stat"><strong>{fmtNum(h.v)}</strong> {h.course}</span>
                  {nirfOf(h.college.id, stream) && <Badge tone="blue">{nirfOf(h.college.id, stream)!.badge}</Badge>}
                </div>
              </button>
            );
          })}
        </div>
        {hits.length > 0 && <p className="fine">Close means a closing {unit === 'rank' ? 'rank within half again either way' : unit === 'pct' ? 'percentile within 2.5 points' : 'score within 6%'} of {fmtNum(own!.v)}, last year’s numbers. Closest first.</p>}
      </div>
    </>
  );
}
