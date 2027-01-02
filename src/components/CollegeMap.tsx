// The opportunity map: the student in the middle, exams around them, colleges around those (lib/collegeMap.ts decides who is
// on it). Tapping a college lights the way to it; picking what matters lights up every college that has it.
import { WomenSign } from './WomenSign';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, Heart, List, Plus, RefreshCw, Search, X } from 'lucide-react';
import { collegeExamChips, doorExams } from '../lib/accepted';
import { abroadRoute } from '../lib/abroad';
import { AFTER, byEase, cutoffNA, dotName, doorsOf, dust, examPlaces, examsFor, firstNames, H, HOME, homeGroups, hook, lenses, litBy, mapPool, putOn, relight, routeLine, seat, SEATS, W, YOU, type MapPool, type Seated } from '../lib/collegeMap';
import { dataVersion } from '../lib/data';
import { fmtShort, placeOf, sureTag, todayISO } from '../lib/format';
import { shortlistQuiet } from '../lib/follow';
import { loadAcceptedExams, loadAdmissionRoutes, useLiveStatus } from '../lib/live';
import { routesFor, waysIn } from '../lib/howIn';
import { findColleges, shortName } from '../lib/names';
import { NOUN, streamPool } from '../lib/pool';
import { examsForCollege, examTimeline } from '../lib/notify';
import { closingLine, closingOf, ranges } from '../lib/percentile';
import { setLike } from '../lib/prefs';
import { setExamStage } from '../lib/progress';
import { streamOf } from '../lib/streams';
import { useStore } from '../lib/store';
import type { Chance, College, Profile } from '../lib/types';
import { useAffinity, type Affinity } from '../lib/useAffinity';
import { edgeGroups } from '../lib/edge';
import { doorsInto, easiestWay } from '../lib/easiestWay';
import { betterFits } from '../lib/betterFits';
import { useKept } from '../lib/visit';
import { CHANCE_LABEL } from '../lib/why';
import { ChanceBadge, useNav } from './ui';

const num = (n: number) => n.toLocaleString('en-IN');
const colleges = (n: number) => `${num(n)} college${n === 1 ? '' : 's'}`;
/** What decides who is on the map. Preferences only change what is lit, so they are not in it. */
const keyOf = (p: Profile) => JSON.stringify([dataVersion, p.stream, p.scores, p.category, p.homeState, p.alsoHome, p.notTaking, p.gender, p.classLevel]);
export function useMapPool(p: Profile, more: Record<number, string[]> = {}, found: number[] = []): MapPool {
  const live = useLiveStatus();
  return useMemo(() => poolFor(p, more, found), [keyOf(p), more, found, live.version]); // eslint-disable-line react-hooks/exhaustive-deps
}
// Home and the map show the same pool, and a student goes back and forth between them: the last few are kept.
let pools: { k: string; pool: MapPool }[] = [];
function poolFor(p: Profile, more: Record<number, string[]>, found: number[] = []): MapPool {
  const k = `${todayISO()}${keyOf(p)}${JSON.stringify([more, found])}`, had = pools.find((x) => x.k === k);
  if (had) return had.pool;
  const pool = mapPool(p, more, found);
  pools = [{ k, pool }, ...pools].slice(0, 3);
  return pool;
}
/** A gentle curve, so that lines fan out of an exam instead of lying on each other. */
const curve = (a: { x: number; y: number }, b: { x: number; y: number }, bend = 0.12) => { const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y, s = (a.x - W / 2) * dy - (a.y - H / 2) * dx > 0 ? 1 : -1; return `M${a.x} ${a.y}Q${(mx + dy * bend * s).toFixed(1)} ${(my - dx * bend * s).toFixed(1)} ${b.x} ${b.y}`; };

/** The colleges the counsellor would name first are on the map from the start. */
function advisedFor(p: Profile, lean: Affinity) { return [...betterFits(p, null, lean.matches).map((x) => x.c.id), ...edgeGroups(p).flat().map((x) => x.c.id).slice(0, 3), ...lean.picks.map((x) => x.c.id).slice(0, 3)]; }

type Tap = { c: number } | { e: string } | null;

export function CollegeMap({ onList, group }: { onList: () => void; /** The group tapped on Home. */ group?: string }) {
  const nav = useNav(), s = useStore((x) => x), p = s.profile!, stream = streamOf(p);
  const [more, setMore] = useState<Record<number, string[]>>({});
  const [own, setOwn] = useState<Record<number, number>>({});
  const [found, setFound] = useKept<number[]>('map-found', []), [q, setQ] = useState('');
  const all = useMapPool(p, more, found);
  const [exams, setExams] = useKept<string[]>('map-exams', all.exams);
  // The exams stay where they were put when one joins the plan.
  const shown = useMemo(() => { const has = exams.filter((e) => all.exams.includes(e) || e in p.scores || [...all.spots.values()].some((x) => x.exams.includes(e))); return [...has, ...all.exams.filter((e) => !has.includes(e))].slice(0, 6); }, [exams, all, p.scores]);
  const pool = useMemo(() => ({ ...all, exams: shown }), [all, shown]);
  // What they already told us comes first, where it can be seen; after that nothing moves while they pick.
  const [told] = useKept<string[]>('map-told', () => (group ? [group] : p.likes ?? []));
  // A group opened from Home is lit to look at; it becomes a preference only when they pick it here.
  const [look, setLook] = useKept<string | null>('map-look', group ?? null);
  const list = useMemo(() => lenses(p, pool).sort((a, b) => Number(told.includes(b.k)) - Number(told.includes(a.k))), [pool, p.homeState]); // eslint-disable-line react-hooks/exhaustive-deps
  // Last year's closing percentile, in ranges: a filter for this map, not a preference, so it is not saved with their likes.
  const steps = useMemo(() => ranges(p, [...pool.spots.values()].map((x) => x.c)), [pool, p]), [pct, setPct] = useKept<string[]>('map-pct', []);
  const likes = useMemo(() => list.filter((l) => (look ? l.k === look : p.likes?.includes(l.k))).map((l) => l.k), [list, p.likes, look]), inPct = steps.filter((r) => pct.includes(r.k)).map((r) => r.k);
  const on = useMemo(() => [...likes, ...inPct], [likes, inPct.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const lean = useAffinity(), advised = (x: MapPool) => [...new Set([...s.shortlist, ...advisedFor(p, lean)])].filter((id) => x.spots.get(id)?.exams.some((e) => x.exams.includes(e))).slice(0, 6);
  const [page, setPage] = useKept('map-page', 0);
  const [seats, setSeats] = useKept<Seated>('map-seats', () => seat(pool, firstNames(p, pool, on, 0, advised(pool))));
  const [tap, setTap] = useKept<Tap>('map-tap', null);
  useEffect(() => { if (shown.join() !== exams.join()) setExams(shown); }, [shown.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  // Places stay put unless a college left the list; a preference fills the quiet places with colleges that have it.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; if (Object.values(seats).every((id) => pool.spots.has(id))) return; }
    const here = Object.fromEntries(Object.entries(seats).filter(([, id]) => pool.spots.has(id))) as Seated;
    const base = Object.keys(here).length < 6 ? seat(pool, firstNames(p, pool, on)) : here;
    setSeats(relight(p, pool, base, on, [...s.shortlist, ...(tap && 'c' in tap ? [tap.c] : [])]));
  }, [pool, on.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  // Colleges with a route abroad whose exams only their own pages name (Plaksha takes JEE Main, SAT or ACT).
  useEffect(() => {
    let live = true;
    if (stream !== 'Engineering' && on.includes('abroad:yes')) void import('../data/abroad.json').then(({ default: raw }) => Promise.all(Object.keys(raw.routes).map(Number).filter((id) => !pool.spots.has(id)).slice(0, 8).map(async (id) => [id, await named(id).catch(() => [])] as const)))
      .then((got) => { const add = Object.fromEntries(got.filter(([, l]) => l.length)); if (live && Object.keys(add).length) setMore((m) => ({ ...m, ...add })); });
    return () => { live = false; };
  }, [on.includes('abroad:yes')]); // eslint-disable-line react-hooks/exhaustive-deps
  const named = async (id: number) => { const [took, routes] = await Promise.all([loadAcceptedExams(id), loadAdmissionRoutes(id).catch(() => [])]), x = collegeExamChips(examsForCollege(id), took, stream); setOwn((o) => ({ ...o, [id]: x.own.length })); return doorsOf(id, stream, doorExams(x.main, waysIn(routesFor(routes, stream)), stream, x.nri).filter((e) => !e.late).map((e) => e.e)); };
  // The whole path stays in view above the card.
  const sky = useRef<HTMLDivElement>(null), show = () => { setTimeout(() => sky.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 30); };
  const pick = (id: number) => {
    if (tap && 'c' in tap && tap.c === id) { setTap(null); return; }
    setTap({ c: id }); show();
    void named(id).then((l) => { if (l.length > doorsOf(id, stream, more[id]).length) setMore((m) => ({ ...m, [id]: l })); }).catch(() => {});
  };

  // A college looked up by name comes onto the map with its paths (Shourya, 2 Jan 2027: "why are colleges like LNIIT not showing").
  const hits = useMemo(() => { if (q.trim().length < 2) return []; const at = new Map(pool.order.map((id, i) => [id, i])); return findColleges(streamPool(stream), q).found.sort((a, b) => (at.get(a.id) ?? 1e6) - (at.get(b.id) ?? 1e6)).slice(0, 5); }, [q, pool, stream]);
  const bring = (c: College) => {
    setQ('');
    const now = pool.spots.has(c.id) ? pool : poolFor(p, more, [...found, c.id]);
    // None of the exams they can still take leads there, so its own page says how it picks.
    if (!now.spots.has(c.id)) { nav.push({ name: 'college', id: c.id }); return; }
    if (now !== pool) setFound([...found, c.id]);
    setSeats(putOn({ ...now, exams: shown }, seats, c.id, s.shortlist));
    setTap({ c: c.id }); show();
    void named(c.id).then((l) => { if (l.length > doorsOf(c.id, stream, more[c.id]).length) setMore((m) => ({ ...m, [c.id]: l })); }).catch(() => {});
  };

  const lit = useMemo(() => litBy(p, on), [on.join(), pool]); // eslint-disable-line react-hooks/exhaustive-deps
  // Each named college with every exam that leads there for this student, by the same rule as its own page.
  const near = useMemo(() => new Map([...new Set([...Object.values(seats), ...(tap && 'c' in tap ? [tap.c] : [])])].flatMap((id) => { const x = pool.spots.get(id); if (!x) return []; const ways = doorsInto(p, id, x.exams).filter((d) => !d.late).map((d) => d.exam); return [[id, ways.length ? { ...x, exams: ways } : x] as const]; })), [pool, seats, tap, p.scores, p.notTaking]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = Object.entries(seats).filter(([, id]) => pool.spots.has(id)).map(([k, id]) => ({ x: SEATS[+k][0], y: SEATS[+k][1], s: near.get(id)! }));
  const lights = useMemo(() => dust(pool, Object.values(seats)), [pool, seats]);
  const tc = tap && 'c' in tap ? near.get(tap.c) ?? null : null, te = tap && 'e' in tap ? tap.e : null;
  // Theirs: an exam they have taken, plan to take, or follow. Its paths are bright; any other way in is there too, but dim.
  const mine = (e: string) => e in p.scores || s.follows.exams.includes(e);
  const xs = useMemo(() => {
    if (tc) return examsFor(pool.exams, tc.exams, mine);
    if (te || !on.length) return pool.exams;
    // The exams that lead to the lit colleges, the ones that open most of them first.
    const n = new Map<string, number>(); for (const x of names) if (lit(x.s.c) === 1) for (const e of x.s.exams) n.set(e, (n.get(e) ?? 0) + 1);
    return examsFor(pool.exams, [...n].sort((a, b) => b[1] - a[1]).map(([e]) => e), mine);
  }, [tc, te, on.join(), pool, seats, p.scores, s.follows.exams]), at = examPlaces(xs); // eslint-disable-line react-hooks/exhaustive-deps
  const level = (x: (typeof names)[number]): 'tap' | 'on' | 'half' | 'off' | 'open' => (tc ? (x.s === tc ? 'tap' : 'off') : te ? (x.s.exams.includes(te) ? 'on' : 'off') : on.length ? (lit(x.s.c) === 1 ? 'on' : lit(x.s.c) > 0 ? 'half' : 'off') : x.s.open ? 'open' : 'half');
  const examOn = (e: string) => (tc ? tc.exams.includes(e) || tc.exams.some((v) => AFTER[v] === e && xs.includes(v)) : te ? te === e || AFTER[te] === e : on.length ? names.some((x) => level(x) === 'on' && x.s.exams.some((v) => v === e || AFTER[v] === e)) : mine(e));
  // Counted once: those that closed in the range they picked, and apart from them those with no cutoff.
  const [total, naN] = useMemo(() => { const fit = on.length ? [...pool.spots.values()].filter((x) => lit(x.c) === 1) : [], na = inPct.length ? fit.filter((x) => closingOf(p, x.c).pct == null).length : 0; return [fit.length - na, na]; }, [pool, lit]); // eslint-disable-line react-hooks/exhaustive-deps
  const means = on.includes('region:state') ? " Regional means seats through a state's own exam." : '';

  const edges = names.flatMap((x) => x.s.exams.filter((e) => at.has(e)).map((e) => ({ k: `${x.s.c.id}:${e}`, d: curve(at.get(e)!, x), on: tc ? x.s === tc : te ? te === e : on.length ? level(x) === 'on' : false, mine: te === e || mine(e), soft: !tc && !te && !on.length && x.s.open && mine(e), quiet: !!(tc || te) })));
  const roads = [...at].map(([e, xy]) => ({ k: e, d: curve(AFTER[e] && at.has(AFTER[e]) ? at.get(AFTER[e])! : YOU, xy, 0.08), on: examOn(e), mine: mine(e) || te === e }));

  return (
    <div className={`cm${tap ? ' has-tap' : ''}`}>
      <p className="cm-say" role="status">{!on.length ? `Each light is a college. ${colleges(pool.open)} ${pool.open === 1 ? 'is' : 'are'} open to you now${pool.more ? `, and one more exam can open ${num(pool.more)} more` : ''}.` : inPct.length ? `${!total ? `No college closed in ${inPct.length > 1 ? 'these ranges' : 'this range'}` : likes.length ? `${colleges(total)} ${total === 1 ? 'fits' : 'fit'} what you picked` : `${colleges(total)} closed in ${inPct.length > 1 ? 'these ranges' : 'this range'} last year`}.${naN ? ` ${num(naN)} more ${naN === 1 ? 'has' : 'have'} no cutoff for you, so ${naN === 1 ? 'it is' : 'they are'} marked NA.` : ''}${means}` : total ? `${look ? `${list.find((l) => l.k === look)!.label}: ${colleges(total)} to look at.` : `${colleges(total)} ${total === 1 ? 'fits' : 'fit'} what you picked.`}${on.length > 1 ? ' The brightest have all of it.' : ' They are lit on your map.'}${means}` : `No college has all of this together. The brighter ones come closest.${means}`}</p>
      <div className="cm-find">
        <div className="search-box"><Search size={17} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a college on the map" aria-label="Find a college on the map" /></div>
        {q.trim().length > 1 && <div className="cm-hits">{hits.map((c) => <button key={c.id} onClick={() => bring(c)}><strong>{shortName(c)}<WomenSign c={c} /></strong><small>{placeOf(c)}</small></button>)}
          {!hits.length && <p>No {NOUN[stream]} college goes by that name here.</p>}</div>}
      </div>
      <div className="cm-lens" role="group" aria-label="What matters to you">
        {list.map((l) => { const x = on.includes(l.k); return <button key={l.k} className={`cm-chip${x ? ' on' : ''}`} aria-pressed={x} onClick={() => { setTap(null); if (look) { setLook(null); if (l.k !== look) setLike(l.k, true); } else setLike(l.k, !x); }}>{x ? <Check size={14} strokeWidth={3} /> : null}{l.label} <small>{num(l.n)}</small></button>; })}
      </div>
      {steps.length > 0 && <div className="cm-lens cm-pct" role="group" aria-label="Last year's closing percentile">
        <span>Percentile</span>
        {steps.map((r) => { const x = pct.includes(r.k); return <button key={r.k} className={`cm-chip${x ? ' on' : ''}`} aria-pressed={x} onClick={() => { setTap(null); setPct(x ? pct.filter((k) => k !== r.k) : [...pct, r.k]); }}>{x ? <Check size={14} strokeWidth={3} /> : null}{r.label} <small>{num(r.n)}</small>{r.mine && <em>You</em>}</button>; })}
      </div>}
      <div ref={sky} className={`cm-sky${tap ? ' is-tapped' : ''}`}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden>
          <defs><radialGradient id="cm-glow"><stop offset="0" stopColor="#e9d3a0" stopOpacity=".34" /><stop offset=".55" stopColor="#d5b779" stopOpacity=".09" /><stop offset="1" stopColor="#d5b779" stopOpacity="0" /></radialGradient></defs>
          <circle cx={YOU.x} cy={YOU.y} r="120" fill="url(#cm-glow)" />
          {lights.map((d) => { const c = pool.spots.get(d.id)!.c, f = tap ? 0 : on.length ? lit(c) * (inPct.length && closingOf(p, c).pct == null ? 0.5 : 1) : 0; return <circle key={`${d.id}`} className={`cm-dust${f === 1 ? ' on' : f > 0 ? ' half' : ''}`} cx={d.x} cy={d.y} r={f === 1 ? d.r + 0.7 : d.r} />; })}
          {edges.map((e) => <path key={e.k} d={e.d} className={`cm-edge${e.quiet ? ' quiet' : e.soft ? ' soft' : ''}`} />)}
          {roads.map((e) => <path key={e.k} d={e.d} className={`cm-road${e.mine ? ' mine' : ''}`} />)}
          {[...edges, ...roads].filter((e) => e.on && !e.mine).map((e) => <path key={`can${e.k}`} d={e.d} className={`cm-can${tc || te ? ' strong' : ''}`} />)}
          {edges.filter((e) => e.on && e.mine).map((e) => <path key={`on${e.k}`} d={e.d} pathLength={1} className={`cm-lit${tc || te ? ' strong' : ''}`} />)}
          {roads.filter((e) => e.on && e.mine).map((e) => <path key={`on${e.k}`} d={e.d} pathLength={1} className={`cm-lit road${tc || te ? ' strong' : ''}`} />)}
        </svg>
        <span className="cm-you" style={{ left: `${(YOU.x / W) * 100}%`, top: `${(YOU.y / H) * 100}%` }}>{p.name.slice(0, 1).toUpperCase() || 'You'}</span>
        {[...at].map(([e, xy]) => <button key={e} className={`cm-exam${mine(e) ? ' mine' : ''}${examOn(e) ? ' on' : ''}${te === e ? ' tap' : ''}`} style={{ left: `${(xy.x / W) * 100}%`, top: `${(xy.y / H) * 100}%` }} aria-pressed={te === e} aria-label={`${e}${mine(e) ? ', on your plan' : ''}`} onClick={() => { setTap(te === e ? null : { e }); if (te !== e) show(); }}><i /><span>{e}</span></button>)}
        {names.map((x) => <button key={x.s.c.id} className={`cm-dot l-${level(x)}${x.s.open ? '' : ' far'}${s.shortlist.includes(x.s.c.id) ? ' kept' : ''}`} style={{ left: `${(x.x / W) * 100}%`, top: `${(x.y / H) * 100}%` }} aria-pressed={tc === x.s} aria-label={`${shortName(x.s.c)}${cutoffNA(p, inPct, x.s.c) ? ', cutoff not available' : ''}${x.s.chance ? `, ${CHANCE_LABEL[x.s.chance].toLowerCase()}` : ''}`} onClick={() => pick(x.s.c.id)}><i />{level(x) !== 'off' && cutoffNA(p, inPct, x.s.c) && <em>NA</em>}<span>{dotName(x.s.c)}<WomenSign c={x.s.c} /></span></button>)}
      </div>
      {tc ? collegeCard(tc.c, tc.exams, own[tc.c.id] ?? 0, tc.chance) : te ? examCard(te) : (
        <div className="cm-foot">
          <div className="cm-key"><span><b />Your exam's path</span><span><b className="dim" />Another way in</span><span><i className="k-open" />Open to you</span><span><i className="k-far" />{names.some((x) => x.s.unknown) ? 'Not in reach, or no cutoff' : 'Not in reach yet'}</span><span><i className="k-exam" />Exam</span>{naN > 0 && <span><em>NA</em>Cutoff not available</span>}</div>
          <div className="cm-acts"><button className="btn btn-soft btn-sm" onClick={() => { const n = page + 1; setPage(n); setSeats(seat(pool, firstNames(p, pool, on, n, s.shortlist.filter((id) => Object.values(seats).includes(id))))); }}><RefreshCw size={15} /> Show other colleges</button>
            <button className="btn btn-soft btn-sm" onClick={onList}><List size={16} /> See as a list</button></div>
        </div>
      )}
    </div>
  );

  function collegeCard(c: College, exams: string[], own: number, chance: Chance | null) {
    const saved = s.shortlist.includes(c.id), have = exams.some((e) => e in p.scores), away = abroadRoute(c.id);
    const next = byEase(exams, p).filter((e) => !(e in p.scores)).map((e) => (AFTER[e] && !(AFTER[e] in p.scores) ? AFTER[e] : e))[0];
    return (
      <section className="cm-card" key={c.id} aria-label={shortName(c)}>
        <div className="cm-head"><div><strong>{shortName(c)}<WomenSign c={c} /></strong><small>{placeOf(c)}</small></div>{chance && <ChanceBadge chance={chance} />}<button className="icon-btn" aria-label="Close" onClick={() => setTap(null)}><X size={18} /></button></div>
        <p>{hook(c, p, on)}{away && !hook(c, p, on).includes(away.t) ? ` ${away.t}.` : ''}</p>
        {exams.length > 1 ? ways(c, exams, own) : <p className="cm-way">{routeLine(exams, p)}{own ? ', or its own test' : ''}</p>}
        {inPct.length ? <p>{closingLine(c, closingOf(p, c))}</p> : pool.spots.get(c.id)?.unknown && <p>I don't have a closing rank for it, so I can't tell you your chance yet.</p>}
        <div className="cm-acts">{!have && next ? <button className="btn btn-primary btn-sm" onClick={() => add(next)}><Plus size={16} /> Add {next}</button> : <button className="btn btn-primary btn-sm" onClick={() => nav.push({ name: 'college', id: c.id })}>Open <ArrowRight size={15} /></button>}
          <button className={`btn btn-soft btn-sm${saved ? ' kept' : ''}`} onClick={() => { if (saved) { nav.push({ name: 'shortlist' }); return; } shortlistQuiet(c.id); nav.toast(`${shortName(c)} is on your list now`); }}><Heart size={15} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved' : 'Save'}</button>
          {!have && next && <button className="link small" onClick={() => nav.push({ name: 'college', id: c.id })}>Open</button>}</div>
      </section>
    );
  }
  /** Each exam that leads there, bright or dim as its path on the map, and the easiest one when that is plain. */
  function ways(c: College, exams: string[], own: number) {
    const way = easiestWay(p, c.id, exams), best = way?.easier && exams.includes(way.best.exam) ? way.best.exam : null, list = byEase(exams, p).sort((a, b) => Number(mine(b)) - Number(mine(a)));
    return (
      <div className="cm-ways"><p className="cm-way">{exams.length} exams can get you in{own ? ', and so can its own test' : ''}{best ? `. ${best} ${mine(best) ? 'is your easiest way' : 'looks like the easier way'}.` : ''}</p>
        <div>{list.map((e) => <span key={e} className={mine(e) ? 'mine' : ''}>{mine(e) && <Check size={12} strokeWidth={3} />}{AFTER[e] ? `${e}, after ${AFTER[e]}` : e}</span>)}</div></div>
    );
  }
  function add(e: string) { setExamStage(e, 'planning', undefined, true); nav.toast(`${e} is on your plan now`); }
  function examCard(e: string) {
    const n = [...pool.spots.values()].filter((x) => x.exams.includes(e)).length, next = examTimeline(e).find((i) => i.date >= todayISO() && /apply|exam/.test(i.kind));
    return (
      <section className="cm-card" key={e} aria-label={e}>
        <div className="cm-head"><div><strong>{e}</strong><small>{mine(e) ? 'On your plan' : AFTER[e] ? `After ${AFTER[e]}` : 'Not on your plan yet'}</small></div><button className="icon-btn" aria-label="Close" onClick={() => setTap(null)}><X size={18} /></button></div>
        <p>It can get you into {colleges(n)} on your map.{next ? ` ${next.title.startsWith(e) ? next.title : `${e}: ${next.title}`}, ${fmtShort(next.date)}${sureTag(next.conf, ', ')}.` : ''}</p>
        <div className="cm-acts">{!mine(e) && <button className="btn btn-primary btn-sm" onClick={() => add(AFTER[e] && !mine(AFTER[e]) ? AFTER[e] : e)}><Plus size={16} /> Add {AFTER[e] && !mine(AFTER[e]) ? AFTER[e] : e}</button>}<button className={`btn ${mine(e) ? 'btn-primary' : 'btn-soft'} btn-sm`} onClick={() => nav.push({ name: 'exam', exam: e })}>Open <ArrowRight size={15} /></button></div>
      </section>
    );
  }
}

/** The map on Home: groups of colleges around the student, each with its name and how many it holds. A tap opens it on the map. */
export function HomeMap({ p, pool, onGroup }: { p: Profile; pool: MapPool; onGroup: (k: string) => void }) {
  const groups = useMemo(() => homeGroups(p, pool), [pool, p.likes, p.homeState]); // eslint-disable-line react-hooks/exhaustive-deps
  const asked = groups.some((g) => g.told), pc = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    <div className="hm" role="group" aria-label="Groups of colleges on your map">
      <svg viewBox={`0 0 ${HOME.w} ${HOME.h}`} aria-hidden>
        <defs><radialGradient id="hm-glow"><stop offset="0" stopColor="#e9d3a0" stopOpacity=".32" /><stop offset=".55" stopColor="#d5b779" stopOpacity=".08" /><stop offset="1" stopColor="#d5b779" stopOpacity="0" /></radialGradient></defs>
        <circle cx={HOME.x} cy={HOME.y} r="104" fill="url(#hm-glow)" />
        {groups.map((g) => <path key={g.k} className={`hm-way${g.told || (!asked && g.open) ? ' on' : ''}`} d={curve(HOME, g.x === HOME.x && g.y < HOME.y ? { x: g.x, y: g.y + g.r + (g.label.length > 14 ? 36 : 21) } : g, 0.08)} />)}
        {/* Its colleges, as a few small lights gathered round it. */}
        {groups.flatMap((g) => Array.from({ length: Math.min(9, 3 + Math.round(Math.sqrt(g.n) / 3)) }, (_, i) => { const a = Math.PI + (i + 0.5) * (Math.PI / Math.min(9, 3 + Math.round(Math.sqrt(g.n) / 3))), d = g.r + 5 + ((i * 7) % 5); return <circle key={`${g.k}${i}`} className={`hm-bit${g.told || (!asked && g.open) ? ' on' : ''}`} cx={(g.x + Math.cos(a) * d).toFixed(1)} cy={(g.y + Math.sin(a) * d).toFixed(1)} r={1.1 + (i % 3) * 0.35} />; }))}
      </svg>
      <span className="cm-you" style={{ left: pc(HOME.x, HOME.w), top: pc(HOME.y, HOME.h) }}>{p.name.slice(0, 1).toUpperCase() || 'You'}</span>
      {groups.map((g) => <button key={g.k} className={`hm-g${g.told ? ' told' : g.open ? '' : ' far'}`} style={{ left: pc(g.x, HOME.w), top: pc(g.y, HOME.h), ['--r' as string]: `${g.r}px` }} aria-label={`${g.label}, ${colleges(g.n)}`} onClick={() => onGroup(g.k)}><i>{num(g.n)}</i><span>{g.label}</span></button>)}
    </div>
  );
}
