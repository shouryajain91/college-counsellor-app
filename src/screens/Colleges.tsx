import { useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { MatchCard } from '../components/MatchCard';
import { Badge, ChanceBadge, Chip, Empty, LockCard, Sheet, TopBar, useNav } from '../components/ui';
import { cutoffsByCollege, data, EXAM_INPUTS, STATES } from '../lib/data';
import { fmtDate, fmtNum } from '../lib/format';
import { canUse, consume, planStatus } from '../lib/plan';
import { CHANCE_ORDER, hasAnyScore, predictCollege, type Prediction } from '../lib/predict';
import { anyExpected, awaitingScore, describeScore, hasNumber, nextResult } from '../lib/scores';
import { setState, useStore } from '../lib/store';
import type { Chance, College, Profile } from '../lib/types';
import { examsOf, routeInStream, streamOf } from '../lib/streams';
import { CHANCE_LABEL, matches } from '../lib/why';

export function Colleges({ mode = 'foryou', exam, fresh }: { mode?: 'foryou' | 'explore'; exam?: string; fresh?: boolean }) {
  const [tab, setTab] = useState(exam ? 'explore' : mode);
  return (
    <>
      <TopBar title="Colleges" />
      <div className="page">
        <div className="seg">
          <button className={tab === 'foryou' ? 'on' : ''} onClick={() => setTab('foryou')}><Sparkles size={15} /> For you</button>
          <button className={tab === 'explore' ? 'on' : ''} onClick={() => setTab('explore')}><Search size={15} /> Explore all</button>
        </div>
        {tab === 'foryou' ? <ForYou fresh={fresh} onExplore={() => setTab('explore')} /> : <Explore exam={exam} />}
      </div>
    </>
  );
}

function whoLine(p: Profile) {
  const exams = Object.entries(p.scores).filter(([, s]) => hasNumber(s)).map(([e, s]) => `${e} ${describeScore(e, s)}`);
  return [exams.join(' · '), p.category !== 'OPEN' ? p.category : 'General', p.homeState].filter(Boolean).join(' · ');
}

/** Colleges that admit through this stream's counselling routes. */
export function streamPool(stream: string): College[] {
  return data.colleges.filter((c) => (cutoffsByCollege.get(c.id) ?? []).some((k) => routeInStream(k.r, stream as never)));
}

function CollegeRow({ c, p, showChance }: { c: College; p: Prediction | null; showChance: boolean }) {
  const nav = useNav();
  return (
    <button className="card card-btn row-card" onClick={() => nav.push({ name: 'college', id: c.id })}>
      <div className="college-top">
        <strong>{c.name}</strong>
        {showChance && p && <ChanceBadge chance={p.chance} />}
      </div>
      <small className="muted">{c.city}, {c.state}</small>
      <div className="match-stats">
        {c.nirf && <Badge tone="blue">NIRF {c.nirfBand ?? `#${c.nirf}`}</Badge>}
        {c.kind !== 'Other' && <Badge>{c.kind}</Badge>}
        {c.fee4yLakh != null && <span className="stat">₹{fmtNum(c.fee4yLakh)}L fees</span>}
        {c.salaryLpa != null && <span className="stat">{fmtNum(c.salaryLpa)} LPA</span>}
      </div>
    </button>
  );
}

/** The stream's best-known colleges, for when there are no matches to show yet. */
function StreamTop({ stream, onExplore }: { stream: string; onExplore: () => void }) {
  const pool = streamPool(stream).sort((a, b) => (a.nirf ?? 999) - (b.nirf ?? 999));
  return (
    <>
      <div className="list-meta"><span className="muted small">Top {Math.min(12, pool.length)} of {pool.length} {NOUN[stream] ?? ''} colleges</span></div>
      {pool.length === 0 && <Empty>No {NOUN[stream] ?? ''} colleges in our data yet.</Empty>}
      {pool.slice(0, 12).map((c) => <CollegeRow key={c.id} c={c} p={null} showChance={false} />)}
      {pool.length > 12 && <button className="btn btn-soft btn-block" onClick={onExplore}>Explore all {pool.length} colleges</button>}
    </>
  );
}

/** Why a score found no college: how far last year's seats went for each exam the student scored. */
const list3 = (xs: string[]) => xs.join(', ').replace(/, ([^,]*)$/, ' and $1');

export function noMatchReason(p: Profile): string {
  const stream = streamOf(p);
  const parts: string[] = [];
  const missing: string[] = [];
  for (const x of EXAM_INPUTS) {
    if (!examsOf(stream).includes(x.exam)) continue;
    const sc = p.scores[x.exam];
    if (!sc) continue;
    if (!hasNumber(sc)) { missing.push(x.exam); continue; }
    const rows = data.cutoffs.filter((k) => x.routes.includes(k.r) && routeInStream(k.r, stream) && k.q === 'A' && (k.k === p.category || k.k === 'OPEN'));
    if (!rows.length) continue;
    if (x.kind === 'rank') parts.push(`${x.exam} seats closed by rank ${fmtNum(Math.max(...rows.map((k) => k.a)))} last year`);
    else parts.push(`${x.exam} seats needed at least ${fmtNum(Math.min(...rows.map((k) => k.a)))} last year`);
  }
  const first = parts.length ? `${parts.join('; ')}.` : 'No college in our data fits this score yet.';
  const more = missing.length ? ` Add your ${missing.join(' or ')} ${missing.length > 1 ? 'ranks' : 'rank'} to see more options.` : '';
  return first + more;
}

function ForYou({ fresh, onExplore }: { fresh?: boolean; onExplore: () => void }) {
  const nav = useNav();
  const s = useStore((x) => x);
  const p = s.profile!;
  const unlocked = canUse(s, 'predictor');
  const all = useMemo(() => matches(p), [p]);
  const [f, setF] = useState<'all' | Chance>('all');
  const [shown, setShown] = useState(12);
  const count = (c: Chance) => all.filter((x) => x.chance === c).length;
  const list = f === 'all' ? all : all.filter((x) => x.chance === f);

  if (!hasAnyScore(p)) {
    // No rank or score yet: show this stream's colleges, best known first. Ask for a score only once a result is out.
    const stream = streamOf(p);
    const out = awaitingScore(p).slice(0, 3);
    const next = nextResult(p);
    return (
      <>
        {out.length > 0 ? (
          <div className="note">
            {list3(out)} {out.length > 1 ? 'results are' : 'result is'} out. Add your rank or score to see your chances and the reasons each college fits.
            <br /><button className="btn btn-primary mt" onClick={() => nav.push({ name: 'profile' })}>Add my score</button>
          </div>
        ) : (
          <div className="note">
            No score needed yet. {next ? `${next.exam} results come out around ${fmtDate(next.date)}, and we'll ask for your rank then.` : "We'll ask for your rank once results are out."} Until then, here are the top {NOUN[stream] ?? ''} colleges.
            <br /><button className="link mt" onClick={() => nav.push({ name: 'profile' })}>Have an expected score? Add it</button>
          </div>
        )}
        <StreamTop stream={stream} onExplore={onExplore} />
      </>
    );
  }
  const freeLimit = 3;
  const visible = unlocked ? list.slice(0, shown) : list.slice(0, freeLimit);

  return (
    <>
      {fresh && all.length > 0 && (
        <div className="celebrate">
          <Sparkles size={22} />
          <div><strong>We found {all.length} colleges for you</strong><small>Sorted by your chances and how well each one fits you.</small></div>
        </div>
      )}
      <button className="based-on" onClick={() => nav.push({ name: 'profile' })}>
        <span><small>Based on</small>{whoLine(p)}</span><Pencil size={16} />
      </button>
      {anyExpected(p) && <p className="note">These use your expected score. Update it on result day for exact chances.</p>}
      <div className="chips scroll">
        <Chip label={`All ${all.length}`} active={f === 'all'} onClick={() => setF('all')} />
        {(['Safe', 'Good', 'Reach'] as Chance[]).map((c) => <Chip key={c} label={`${CHANCE_LABEL[c]} ${count(c)}`} active={f === c} onClick={() => setF(c)} />)}
      </div>
      {all.length === 0 && (
        <>
          <div className="note">
            None of these colleges is within reach of this score. {noMatchReason(p)}
            <br /><button className="btn btn-primary mt" onClick={() => nav.push({ name: 'profile' })}>Update my scores</button>
          </div>
          <StreamTop stream={streamOf(p)} onExplore={onExplore} />
        </>
      )}
      {visible.map((m) => <MatchCard key={m.college.id} pred={m} />)}
      {unlocked && list.length > shown && <button className="btn btn-soft btn-block" onClick={() => setShown(shown + 12)}>Show more ({list.length - shown} left)</button>}
      {!unlocked && list.length > freeLimit && (
        <LockCard title={`${list.length - freeLimit} more colleges match you`} body="Premium shows every match with the reasons it fits, plus your chances on each college page." reason="predictor" />
      )}
    </>
  );
}

export const NOUN: Record<string, string> = { Engineering: 'engineering', Design: 'design', Law: 'law', Sciences: 'science', Commerce: 'commerce' };
const KIND_ORDER = ['NID', 'NIFT', 'NLU', 'IISER', 'IISc', 'IIT', 'NIT', 'IIIT', 'Government', 'Private'];
type Sort = 'nirf' | 'fee' | 'salary' | 'chance';
const SORTS: { v: Sort; label: string }[] = [{ v: 'chance', label: 'My chances' }, { v: 'nirf', label: 'NIRF rank' }, { v: 'fee', label: 'Lowest fees' }, { v: 'salary', label: 'Highest salary' }];

function kindMatch(c: College, kind: string) {
  if (kind === 'Government') return c.kind === 'Government' || c.ownership === 'Public/Government';
  if (kind === 'Private') return c.kind === 'Private' || c.ownership === 'Private';
  return c.kind === kind;
}

function Explore({ exam: examFilter }: { exam?: string }) {
  const s = useStore((x) => x);
  const st = planStatus(s);
  const profile = s.profile!;
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('All');
  const [state, setStateF] = useState('');
  const [sort, setSort] = useState<Sort>(hasAnyScore(profile) ? 'chance' : 'nirf');
  const [withinBudget, setWithinBudget] = useState(
    () => !!profile.budgetLakh && streamPool(streamOf(profile)).some((c) => c.fee4yLakh == null || c.fee4yLakh <= profile.budgetLakh!),
  );
  const [exam, setExam] = useState(examFilter ?? '');
  const [sheet, setSheet] = useState(false);
  const lastKey = useRef<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const predictorOn = canUse(s, 'predictor');
  const stream = streamOf(profile);
  // Only colleges that admit through this stream's counselling routes.
  const pool = useMemo(() => streamPool(stream), [stream, profile]); // eslint-disable-line react-hooks/exhaustive-deps
  const KINDS = useMemo(() => ['All', ...KIND_ORDER.filter((k) => pool.some((c) => kindMatch(c, k)))], [pool]);
  const examChips = EXAM_INPUTS.filter((x) => examsOf(stream).includes(x.exam));
  const states = useMemo(() => STATES.filter((st) => pool.some((c) => c.state === st)), [pool]);

  // A "search" counts once per new set of filters, after the student stops typing.
  const key = JSON.stringify([q.trim().toLowerCase(), kind, state, sort, withinBudget, exam]);
  useEffect(() => {
    if (lastKey.current === null) { lastKey.current = key; return; }
    const t = setTimeout(() => {
      if (key === lastKey.current) return;
      if (!canUse(s, 'search')) { setBlocked(true); return; }
      lastKey.current = key;
      setBlocked(false);
      setState((x) => consume(x, 'searches'));
    }, 900);
    return () => clearTimeout(t);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const rows = useMemo(() => {
    const routes = exam ? EXAM_INPUTS.find((e) => e.exam === exam)?.routes ?? [] : null;
    const needle = q.trim().toLowerCase();
    let list: { c: College; p: Prediction | null }[] = pool
      .filter((c) => !needle || `${c.name} ${c.city} ${c.state}`.toLowerCase().includes(needle))
      .filter((c) => kind === 'All' || kindMatch(c, kind))
      .filter((c) => !state || c.state === state)
      .filter((c) => !withinBudget || !profile.budgetLakh || c.fee4yLakh == null || c.fee4yLakh <= profile.budgetLakh)
      .map((c) => ({ c, p: predictCollege(profile, c.id) }));
    if (routes) list = list.filter((x) => (cutoffsByCollege.get(x.c.id) ?? []).some((k) => routes.includes(k.r)));
    const nirf = (c: College) => c.nirf ?? 999;
    list.sort((a, b) => {
      if (sort === 'fee') return (a.c.fee4yLakh ?? 999) - (b.c.fee4yLakh ?? 999);
      if (sort === 'salary') return (b.c.salaryLpa ?? 0) - (a.c.salaryLpa ?? 0);
      if (sort === 'chance' && predictorOn) {
        // A college with no chance yet (no score for its exam) goes before an unlikely one.
        const unknown = CHANCE_ORDER.indexOf('Unlikely') - 0.5;
        const ca = a.p ? CHANCE_ORDER.indexOf(a.p.chance) : unknown;
        const cb = b.p ? CHANCE_ORDER.indexOf(b.p.chance) : unknown;
        return ca - cb || nirf(a.c) - nirf(b.c);
      }
      return nirf(a.c) - nirf(b.c);
    });
    return list;
  }, [q, kind, state, sort, withinBudget, exam, profile, predictorOn, pool]);

  const activeFilters = [state, exam, withinBudget && profile.budgetLakh ? 'budget' : ''].filter(Boolean).length;

  return (
    <>
      <div className="search-row">
        <div className="search-box"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, city or state" /></div>
        <button className="icon-btn filter-btn" aria-label="Filters" onClick={() => setSheet(true)}>
          <SlidersHorizontal size={20} />{activeFilters > 0 && <span className="dot">{activeFilters}</span>}
        </button>
      </div>
      <div className="chips scroll">{KINDS.map((k) => <Chip key={k} label={k} active={kind === k} onClick={() => setKind(k)} />)}</div>
      <div className="list-meta">
        <span className="muted small">{rows.length} {NOUN[stream]} colleges · {SORTS.find((x) => x.v === sort)?.label}</span>
        {st.tier === 'free' && <span className="muted small">{st.searchesLeft} free searches left today</span>}
      </div>

      {blocked ? (
        <LockCard title="That's today's free searches" body={`The free plan includes ${s.settings.freeSearchesPerDay} searches a day. Premium gives unlimited searches.`} reason="search" />
      ) : (
        <>
          {rows.length === 0 && withinBudget && profile.budgetLakh ? (
            <Empty>
              None of these colleges is within your ₹{profile.budgetLakh} lakh budget.
              <br /><button className="btn btn-soft mt" onClick={() => setWithinBudget(false)}>Show colleges above my budget</button>
            </Empty>
          ) : rows.length === 0 && <Empty>No colleges match these filters.</Empty>}
          {rows.slice(0, 60).map(({ c, p }) => <CollegeRow key={c.id} c={c} p={p} showChance={predictorOn} />)}
        </>
      )}

      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filter and sort">
        <h3 className="group-label">Sort by</h3>
        <div className="chips">{SORTS.map((x) => <Chip key={x.v} label={x.label} active={sort === x.v} onClick={() => setSort(x.v)} />)}</div>
        <h3 className="group-label">State</h3>
        <select className="select" value={state} onChange={(e) => setStateF(e.target.value)} aria-label="State">
          <option value="">All states</option>
          {states.map((x) => <option key={x}>{x}</option>)}
        </select>
        <h3 className="group-label">Admits through</h3>
        <div className="chips">
          <Chip label="Any exam" active={!exam} onClick={() => setExam('')} />
          {examChips.map((x) => <Chip key={x.exam} label={x.exam} active={exam === x.exam} onClick={() => setExam(x.exam)} />)}
        </div>
        {profile.budgetLakh ? (
          <label className="toggle"><span>Only within my ₹{profile.budgetLakh} lakh budget</span><input type="checkbox" checked={withinBudget} onChange={(e) => setWithinBudget(e.target.checked)} /></label>
        ) : null}
        <button className="btn btn-primary btn-block" onClick={() => setSheet(false)}>Show {rows.length} colleges</button>
      </Sheet>
    </>
  );
}
