import { WomenSign } from '../components/WomenSign';
import { closedToViewer } from '../lib/women';
import { nirfOf, nirfSortKey } from '../lib/nirf';
import { feeChip } from '../lib/fees';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Columns3, Crown, Pencil, Search, SlidersHorizontal, Sparkles, Waypoints } from 'lucide-react';
import { CollegeMap } from '../components/CollegeMap';
import { BLACK } from '../lib/look';
import { MatchCard } from '../components/MatchCard';
import { CardRow, RowSlide } from '../components/CardRow';
import { SharpenCard } from '../components/SharpenCard';
import { OtherBranchNote } from '../components/OtherBranch';
import { HomeStateAsk } from '../components/HomeStateAsk';
import { examHomeState, shouldAskState } from '../lib/homeStates';
import { firstBranch, otherBranchOnly } from '../lib/otherBranch';
import { Badge, ChanceBadge, Chip, Empty, LockCard, Sheet, TopBar, useNav } from '../components/ui';
import { cutoffsByCollege, data, EXAM_INPUTS, STATES } from '../lib/data';
import { fmtDate, fmtNum, placeOf, sureTag, todayISO } from '../lib/format';
import { canUse, consume, planStatus } from '../lib/plan';
import { CHANCE_ORDER, hasAnyScore, predictCollege, type Prediction } from '../lib/predict';
import { anyExpected, awaitingScore, describeScore, hasNumber, nextResult, rangeOf } from '../lib/scores';
import { setState, useStore } from '../lib/store';
import { getListShown, getUi, setListShown, setUi } from '../lib/ui';
import { ScoreSheet } from './ScoreSheet';
import type { Chance, College, Profile } from '../lib/types';
import { examsOf, streamOf, type Stream } from '../lib/streams';
import { CHANCE_LABEL, CHANCE_MEANS } from '../lib/why';
import { NOUN, noCutoffYet, noMatchReason, streamPool } from '../lib/pool';
import { admissionGuide, directColleges, modeShort, type DirectCollege } from '../lib/admission';
import { findColleges, fullName, matchesCollege, shortName } from '../lib/names';
import { entryLine, placementsMatter } from '../lib/clusters';
import { firstName } from '../lib/start';
import { joinWords, kindName, leanClusters, shortTitle, type LeanAsk } from '../lib/affinity';
import { useAffinity, type Affinity } from '../lib/useAffinity';
import { restQuestion, useSignals } from '../lib/signals';
import { starterFor } from '../lib/starter';
import { PrefsHere } from '../components/Prefs';
import { CounsellorCard, ExamPath, Face } from '../components/Counsellor';
import { kindKeyOf, rememberFilter } from '../lib/know';
import { setExamStage } from '../lib/progress';
import { readMessage } from '../lib/said';
import { examTimeline } from '../lib/notify';
import { isPlace, kmFrom, NEAR_KM, placePoints } from '../lib/geo';
import { runByGovt, runPrivately } from '../lib/owner';
import { useKept, useTabJumps, useVisit } from '../lib/visit';
export { NOUN, noMatchReason, streamPool };

type CollegesProps = { mode?: 'map' | 'foryou' | 'explore'; exam?: string; fresh?: boolean; from?: 'chat'; bucket?: Chance; cluster?: string; group?: string };

export function Colleges(props: CollegesProps) {
  // "See all" on a group of matches opens that group as its own screen, so Back returns to the groups.
  if (props.cluster) return <ClusterPage clusterKey={props.cluster} />;
  return props.bucket ? <BucketPage chance={props.bucket} /> : <CollegeTabs {...props} />;
}

type Tab = 'map' | 'foryou' | 'explore';
function CollegeTabs({ mode, exam, fresh, from, group }: CollegesProps) {
  // Coming back from a college page (or reopening the app) keeps the tab the student was on.
  const [tab, setTabState] = useKept<Tab>('tab', exam ? 'explore' : mode ?? getUi().collegesTab ?? (BLACK ? 'map' : 'foryou'));
  const setTab = (t: Tab) => { setTabState(t); setUi({ collegesTab: t }); };
  // "Explore all" at the foot of For you opens the other tab at its top, and Back returns to that spot.
  const jumps = useTabJumps(tab, setTab, () => window.scrollTo(0, 0));
  const { back } = useVisit();
  useEffect(() => { if ((mode || exam) && !back) setUi({ collegesTab: exam ? 'explore' : mode }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const nav = useNav();
  const picked = useStore((x) => (x.compare ?? []).length);
  return (
    <>
      <TopBar title="Colleges" back={from === 'chat'} right={
        <button className="btn btn-soft btn-sm" aria-label="Compare colleges" onClick={() => nav.push({ name: 'compare' })}><Columns3 size={16} /> Compare{picked ? ` (${picked})` : ''}</button>
      } />
      <div className="page">
        <div className="seg">
          {BLACK && <button className={tab === 'map' ? 'on' : ''} onClick={() => jumps.pick('map')}><Waypoints size={15} /> Map</button>}
          <button className={tab === 'foryou' ? 'on' : ''} onClick={() => jumps.pick('foryou')}><Sparkles size={15} /> For you</button>
          <button className={tab === 'explore' ? 'on' : ''} onClick={() => jumps.pick('explore')}><Search size={15} /> {BLACK ? 'Search' : 'Explore all'}</button>
        </div>
        {BLACK && tab === 'map' ? <CollegeMap group={group} onList={() => jumps.jump('foryou')} /> : tab === 'foryou' ? <ForYou fresh={fresh} onExplore={() => jumps.jump('explore')} /> : <Explore exam={exam} />}
      </div>
    </>
  );
}

function whoLine(p: Profile) {
  const exams = Object.entries(p.scores).filter(([, s]) => hasNumber(s)).map(([e, s]) => `${e} ${describeScore(e, s)}`);
  return [exams.join(' · '), p.category !== 'OPEN' ? p.category : 'General', p.homeState].filter(Boolean).join(' · ');
}

/** One college in a list: short name, where it is, the numbers that matter for the student's stream, and how it admits. */
function CollegeRow({ c, p, showChance, km, from, compact }: { c: College; p: Prediction | null; showChance: boolean; km?: number; from?: string; compact?: boolean }) {
  const nav = useNav();
  const profile = useStore((x) => x.profile)!;
  const stream = streamOf(profile);
  const entry = entryLine(c, profile);
  const place = km != null && from ? `${c.city || c.state} · ${km} km from ${from}` : placeOf(c);
  return (
    <button className={`card card-btn row-card${compact ? ' row-compact' : ''}`} onClick={() => nav.push({ name: 'college', id: c.id })}>
      <div className="college-top">
        <strong>{shortName(c)}<WomenSign c={c} /></strong>
        {showChance && p && <ChanceBadge chance={p.chance} estimated={!!p.estimated} />}
      </div>
      {shortName(c) !== fullName(c) && <small className="full-name">{fullName(c)}</small>}
      <small className="muted">{place}</small>
      <div className="match-stats">
        {nirfOf(c.id, stream) && <Badge tone="blue">{nirfOf(c.id, stream)!.badge}</Badge>}
        {c.kind !== 'Other' && <Badge>{c.kind}</Badge>}
        {c.fee4yLakh != null && <span className="stat">{feeChip(c)}</span>}
        {placementsMatter(stream) && c.salaryLpa != null && <span className="stat">{fmtNum(c.salaryLpa)} LPA</span>}
      </div>
      {entry && <small className="entry-line">{entry}</small>}
      {!entry && noCutoffLine(c.id) && <small className="entry-line muted">{noCutoffLine(c.id)}</small>}
    </button>
  );
}

/** Ready-made groups for a student with no score yet: Top in their state, Around it, Best placements, Under their budget... */
function Clusters({ onExplore }: { onExplore: () => void }) {
  const p = useStore((x) => x.profile)!;
  const { leanings } = useAffinity();
  const list = useMemo(() => leanClusters(p, leanings), [p, leanings]);
  const nav = useNav();
  const stream = streamOf(p);
  if (!list.length) return <StreamTop stream={stream} onExplore={onExplore} />;
  return (
    <>
      {list.map((g) => {
        const cards = g.colleges.slice(0, ROW_MAX);
        const rest = g.colleges.length - cards.length;
        const seeAll = () => nav.push({ name: 'colleges', mode: 'foryou', cluster: g.key });
        return (
          <section key={g.key} className="cluster bucket">
            <div className="bucket-head">
              <div className="bucket-title">
                <h2>{g.title} <span className="bucket-count">{g.colleges.length}</span></h2>
                {g.note && <small>{g.note}</small>}
              </div>
              {g.colleges.length > 1 && <button className="link small" onClick={seeAll} aria-label={`See all ${g.colleges.length} colleges: ${g.title}`}>See all</button>}
            </div>
            <CardRow id={`foryou:cluster:${g.key}`} label={g.title}>
              {cards.map((c) => <RowSlide key={c.id}><CollegeRow compact c={c} p={null} showChance={false} km={g.km?.get(c.id)} from={g.km ? p.homeState : undefined} /></RowSlide>)}
              {rest > 0 && (
                <RowSlide>
                  <button className="card card-btn more-slide see-all-slide" onClick={seeAll}><strong>See all {g.colleges.length}</strong><small>{rest} more in this group</small></button>
                </RowSlide>
              )}
            </CardRow>
          </section>
        );
      })}
      <button className="btn btn-soft btn-block" onClick={onExplore}>Explore all {NOUN[stream] ?? ''} colleges</button>
    </>
  );
}

/** The preference a ready-made group stands for. */
const CLUSTER_PREF: Record<string, string> = { govt: 'run:govt', private: 'run:private', placements: 'jobs:high' };
/** Every college in one no-score group, as full cards: what "See all" on that group opens. */
function ClusterPage({ clusterKey }: { clusterKey: string }) {
  const p = useStore((x) => x.profile)!;
  const nav = useNav();
  const { leanings } = useAffinity();
  const g = useMemo(() => leanClusters(p, leanings).find((x) => x.key === clusterKey), [p, leanings, clusterKey]);
  const key = `cluster:${clusterKey}`;
  const [shown, setShownState] = useState(() => getListShown(key, 12));
  const setShown = (n: number) => { setShownState(n); setListShown(key, n); };
  const items = g?.colleges ?? [];
  return (
    <>
      <TopBar title={g?.title ?? 'Colleges'} back sub={`${items.length} ${items.length === 1 ? 'college' : 'colleges'}`} />
      <div className="page">
        {g?.note && <p className="bucket-means">{g.note}</p>}
        {CLUSTER_PREF[clusterKey] && <PrefsHere keys={[CLUSTER_PREF[clusterKey]]} title="Can I put these first for you?" />}
        {items.length === 0 && (
          <Empty>
            No colleges are in this group now.
            <br /><button className="btn btn-soft mt" onClick={nav.back}>Back to all groups</button>
          </Empty>
        )}
        {items.slice(0, shown).map((c) => <CollegeRow key={c.id} c={c} p={null} showChance={false} km={g?.km?.get(c.id)} from={g?.km ? p.homeState : undefined} />)}
        {items.length > shown && <button className="btn btn-soft btn-block" onClick={() => setShown(shown + 12)}>Show more ({items.length - shown} left)</button>}
      </div>
    </>
  );
}

/** The stream's best-known colleges, for when there are no matches to show yet. */
function StreamTop({ stream, onExplore }: { stream: string; onExplore: () => void }) {
  const pool = streamPool(stream).sort((a, b) => nirfSortKey(a.id, stream as Stream) - nirfSortKey(b.id, stream as Stream));
  return (
    <>
      <div className="list-meta"><span className="muted small">Top {Math.min(12, pool.length)} of {pool.length} {NOUN[stream] ?? ''} colleges</span></div>
      {pool.length === 0 && <Empty>No {NOUN[stream] ?? ''} colleges in our data yet.</Empty>}
      {pool.slice(0, 12).map((c) => <CollegeRow key={c.id} c={c} p={null} showChance={false} />)}
      {pool.length > 12 && <button className="btn btn-soft btn-block" onClick={onExplore}>Explore all {pool.length} colleges</button>}
    </>
  );
}

/** Colleges that match what the student has been saving, comparing and asking about, each with the reason, and one from
 *  outside it. Empty until there is enough to go on (lib/affinity.ts), so a new student sees the page as it was. */
export function LeanRow({ lean, calm }: { lean: Affinity; /** On Home: the colleges alone, without the exams under them. */ calm?: boolean }) {
  const nav = useNav();
  const p = useStore((x) => x.profile)!;
  if (!lean.picks.length) return null;
  const only = lean.picks.every((x) => x.needs);
  const top = lean.leanings.filter((l) => !l.key.startsWith('branch:')).slice(0, 2), likes = top.map((l) => shortTitle(l.key, p)), sure = top.every((l) => l.liked || l.told), lead = sure ? 'I picked these because you like' : 'I picked these because you seem to like';
  return (
    <section className="bucket lean-row">
      <div className="bucket-head">
        <div className="bucket-title">
          <h2><Sparkles size={16} className="lean-ic" />My picks for you</h2>
          <small>{only ? 'I think these suit you, even though they need another exam.' : `${lead} ${joinWords(likes)}.`}</small>
        </div>
        <button className="link small" onClick={() => nav.push({ name: 'noticed' })}>{sure || only ? 'Change' : 'Not right?'}</button>
      </div>
      <CardRow id="foryou:lean" label="My picks for you">
        {lean.picks.map((x) => (
          <RowSlide key={x.c.id}>
            <div className={`lean-card${x.other ? ' lean-other' : x.needs ? ' start-worth' : ''}`}>
              <span className="lean-why">{x.why}</span>
              {x.pred ? <MatchCard compact pred={x.pred} /> : <CollegeRow compact c={x.c} p={null} showChance={false} />}
            </div>
          </RowSlide>
        ))}
      </CardRow>
      {!calm && <ExamPath p={p} list={lean.picks.map((x) => x.c)} />}
    </section>
  );
}

/** For a student with no score: good places to start, each with the reason, from their sign-up answers (lib/starter.ts). */
export function StarterRow({ skip, calm }: { skip?: Set<number>; calm?: boolean }) {
  const p = useStore((x) => x.profile)!, off = useSignals().off;
  // Under "Your edge" on Home, that reason has been given once, so no card here repeats it.
  const list = useMemo(() => (off ? [] : starterFor(p, skip).filter((x) => !(calm && skip && x.kind === 'edge'))), [p, skip, off, calm]);
  if (!list.length) return null;
  const name = firstName(p);
  return (
    <section className="bucket lean-row start-row">
      <div className="bucket-head"><div className="bucket-title"><h2><Sparkles size={16} className="lean-ic" />Good places to start{name ? `, ${name}` : ''}</h2><small>I picked these from your state, category and exams.</small></div></div>
      <CardRow id="foryou:start" label="Good places to start">
        {list.map((x) => <RowSlide key={x.c.id}><div className={`lean-card start-${x.kind}`}><span className="lean-why">{x.why}</span><CollegeRow compact c={x.c} p={null} showChance={false} /></div></RowSlide>)}
      </CardRow>
      {!calm && <ExamPath p={p} list={list.map((x) => x.c)} />}
    </section>
  );
}

/** One question their saves and chats raise: a college they like needs an exam that isn't on their list, or a branch they keep
 *  naming. Answered here, so the student stays on this page. */
function LeanAskCard({ ask }: { ask: LeanAsk }) {
  const nav = useNav();
  const later = (days: number) => restQuestion(ask.id, days);
  if (ask.kind === 'branch') {
    const set = () => { setState((x) => ({ ...x, profile: { ...x.profile!, branches: [ask.branch] } })); nav.toast(`Saved. Your lists now go by ${ask.label}`); };
    return <LeanAskView title={`Should I focus on ${ask.label}?`} sub="It keeps coming up. I can show your chances for it, not just for any seat." yes="Yes, focus on it" onYes={set} onLater={() => later(30)} />;
  }
  const names = joinWords(ask.colleges.slice(0, 2).map(shortName)), one = ask.colleges.length === 1;
  const next = examTimeline(ask.exam).find((i) => i.kind === 'apply_close' && i.date >= todayISO());
  const add = () => nav.toast(setExamStage(ask.exam, 'planning') === 'limit' ? `Added ${ask.exam}. Your free alerts are used up, so alerts for it are off.` : `Added ${ask.exam}. You will get its alerts.`);
  return (
    <LeanAskView title={`Should I add ${ask.exam} to your plan?`} sub={`You like ${names}, and ${one ? 'it takes' : 'they take'} ${ask.exam}.${next ? ` Forms close ${fmtDate(next.date)}${sureTag(next.conf, ', ')}.` : ''}`}
      yes={`Add ${ask.exam}`} onYes={add} no="I'm not taking it" onNo={() => { setExamStage(ask.exam, 'not'); nav.toast(`Okay. I won't bring up ${ask.exam} again.`); }} onLater={() => later(14)} />
  );
}
function LeanAskView({ title, sub, yes, onYes, no, onNo, onLater }: { title: string; sub: string; yes: string; onYes: () => void; no?: string; onNo?: () => void; onLater: () => void }) {
  return (
    <div className="cn-card lean-ask" role="group" aria-label={title}>
      <Face />
      <div className="cn-body">
        <small className="cn-who">Your counsellor</small>
        <p className="cn-lead">{sub}</p>
        <strong>{title}</strong>
        <span className="cn-end cn-left">
          <button className="btn btn-primary btn-sm" onClick={onYes}>{yes}</button>
          {no && <button className="btn btn-soft btn-sm" onClick={onNo}>{no}</button>}
          <button className="link small" onClick={onLater}>Not now</button>
        </span>
      </div>
    </div>
  );
}

/** Why a score found no college: how far last year's seats went for each exam the student scored. */
const list3 = (xs: string[]) => xs.join(', ').replace(/, ([^,]*)$/, ' and $1');

/** The groups of matches on the For you tab, best chance first. */
const BUCKETS: Chance[] = ['Safe', 'Good', 'Reach'];
/** Cards in a group's sideways row before its "See all" card. */
const ROW_MAX = 10;
/** Matches shown on the free plan, across all groups. */
const FREE_LIMIT = 3;

/** The student's matches, and the colleges where only a branch they didn't pick is within reach: marked, or left out
 *  when the student says so. */
function useMatches(p: Profile) {
  const { matches: every } = useAffinity();
  const other = useMemo(() => new Map(every.map((m) => [m.college.id, otherBranchOnly(p, m)] as const).filter(([, v]) => v)), [every, p]);
  const all = p.otherBranches === 'hide' ? every.filter((m) => !other.has(m.college.id)) : every;
  const free = useMemo(() => new Set(all.slice(0, FREE_LIMIT).map((m) => m.college.id)), [all]);
  return { all, other, free };
}

const otherLegend = <p className="muted small legend-other"><span className="dot-other" /> {BLACK ? 'Blue' : 'Purple'} cards: your branch is out of reach there, but another branch is within reach.</p>;

/** One group of matches: a heading with what it means, a sideways row of short cards, and "See all" for the full list. */
function Bucket({ chance, items, other, unlocked, free, above }: { chance: Chance; items: Prediction[]; other: Map<number, string | null>; unlocked: boolean; free: Set<number>; /** Already shown in "More you may like" just above: still counted, and under See all. */ above?: Set<number> }) {
  const nav = useNav();
  if (!items.length) return null;
  const fresh = above?.size ? items.filter((m) => !above.has(m.college.id)) : items;
  const cards = unlocked ? (fresh.length ? fresh : items).slice(0, ROW_MAX) : items.filter((m) => free.has(m.college.id));
  const rest = items.length - cards.length;
  const seeAll = () => nav.push({ name: 'colleges', mode: 'foryou', bucket: chance });
  return (
    <section className={`bucket bucket-${chance.toLowerCase()}`}>
      <div className="bucket-head">
        <div className="bucket-title">
          <h2><i className="bucket-dot" />{CHANCE_LABEL[chance]} <span className="bucket-count">{items.length}</span></h2>
          <small>{CHANCE_MEANS[chance]}</small>
        </div>
        <button className="link small" onClick={seeAll} aria-label={`See all ${items.length} colleges with ${CHANCE_LABEL[chance].toLowerCase()}`}>See all</button>
      </div>
      <CardRow id={`foryou:${chance}`} label={CHANCE_LABEL[chance]}>
        {cards.map((m) => <RowSlide key={m.college.id}><MatchCard compact pred={m} other={other.get(m.college.id)} /></RowSlide>)}
        {rest > 0 && (
          <RowSlide>
            {unlocked ? (
              <button className="card card-btn more-slide see-all-slide" onClick={seeAll}><strong>See all {items.length}</strong><small>{rest} more in this group</small></button>
            ) : (
              <button className="card card-btn more-slide" onClick={() => nav.push({ name: 'paywall', reason: 'predictor' })}><Crown size={22} /><strong>{rest} more</strong><small>Unlock with Premium</small></button>
            )}
          </RowSlide>
        )}
      </CardRow>
      {cards.some((m) => other.has(m.college.id)) && otherLegend}
    </section>
  );
}

/** Every college in one group, as full cards: what "See all" opens. */
function BucketPage({ chance }: { chance: Chance }) {
  const s = useStore((x) => x);
  const p = s.profile!;
  const nav = useNav();
  const unlocked = canUse(s, 'predictor');
  const { all, other, free } = useMatches(p);
  const items = all.filter((m) => m.chance === chance);
  // How far the list was opened stays put when the student comes back from a college page.
  const key = `bucket:${chance}`;
  const [shown, setShownState] = useState(() => getListShown(key, 12));
  const setShown = (n: number) => { setShownState(n); setListShown(key, n); };
  const visible = unlocked ? items.slice(0, shown) : items.filter((m) => free.has(m.college.id));
  const locked = items.length - (unlocked ? items.length : visible.length);
  return (
    <>
      <TopBar title={CHANCE_LABEL[chance]} back sub={`${items.length} ${items.length === 1 ? 'college' : 'colleges'}`} />
      <div className="page">
        <p className="bucket-means">{CHANCE_MEANS[chance]} Tap a college to see why it fits and how to apply.</p>
        {items.length === 0 && (
          <Empty>
            No colleges are in this group now.
            <br /><button className="btn btn-soft mt" onClick={nav.back}>Back to all groups</button>
          </Empty>
        )}
        {visible.some((m) => other.has(m.college.id)) && otherLegend}
        {visible.map((m) => <MatchCard key={m.college.id} pred={m} other={other.get(m.college.id)} />)}
        {unlocked && items.length > shown && <button className="btn btn-soft btn-block" onClick={() => setShown(shown + 12)}>Show more ({items.length - shown} left)</button>}
        {locked > 0 && <LockCard title={`${locked} more ${locked === 1 ? 'college' : 'colleges'} in this group`} body="Premium shows every match with the reasons it fits, plus your chances on each college page." reason="predictor" />}
      </div>
    </>
  );
}

function ForYou({ fresh, onExplore }: { fresh?: boolean; onExplore: () => void }) {
  const s = useStore((x) => x);
  const p = s.profile!;
  const unlocked = canUse(s, 'predictor');
  const { all, other, free } = useMatches(p);
  const lean = useAffinity(), above = useMemo(() => new Set(lean.picks.map((x) => x.c.id)), [lean]);
  const learning = !useSignals().off, rough = Object.entries(p.scores).find(([, x]) => x.band);
  // A state's own exam picked outside the student's home state: ask whether they also count as a student there.
  const askState = Object.keys(p.scores).map((exam) => ({ exam, state: examHomeState(exam) })).find((x): x is { exam: string; state: string } => shouldAskState(p, x.state));
  const setOthers = (v: 'keep' | 'hide') => setState((x) => ({ ...x, profile: x.profile ? { ...x.profile, otherBranches: v } : x.profile }));
  // Scores are added and changed in a sheet over this list, so the student stays where they are.
  const [scoreFor, setScoreFor] = useState<string[] | null>(null);
  const sheet = <ScoreSheet open={scoreFor != null} only={scoreFor ?? undefined} onClose={() => setScoreFor(null)} />;

  if (!hasAnyScore(p)) {
    // No rank or score yet: a first list from the sign-up answers, then this stream's groups. Ask for a score only once a result is out.
    const out = awaitingScore(p).slice(0, 3);
    const next = nextResult(p);
    return (
      <>
        {out.length > 0 ? (
          <div className="note">
            {list3(out)} {out.length > 1 ? 'results are' : 'result is'} out. Add your rank or score to see your chances and the reasons each college fits.
            <br /><button className="btn btn-primary mt" onClick={() => setScoreFor(out)}>Add my score</button>
          </div>
        ) : (
          <div className="note">
            No score needed yet. {next ? `${next.exam} results come out around ${fmtDate(next.date)}, and we'll ask for your rank then.` : "We'll ask for your rank once results are out."} Until then, here is where to start.
            <br /><button className="link mt" onClick={() => setScoreFor([])}>Have an expected score? Add it</button>
          </div>
        )}
        {/* One question at a time from the counsellor, between the first list and the rest, so a list always comes first. */}
        {lean.picks.length > 0 ? <LeanRow lean={lean} /> : <StarterRow />}
        {lean.ask ? <LeanAskCard ask={lean.ask} /> : learning ? <CounsellorCard /> : out.length === 0 && <SharpenCard place="colleges" />}
        {lean.picks.length > 0 && <StarterRow skip={above} />}
        <Clusters onExplore={onExplore} />
        {sheet}
      </>
    );
  }

  return (
    <>
      {fresh && all.length > 0 && (
        <div className="celebrate">
          <Sparkles size={22} />
          <div><strong>We found {all.length} colleges for you</strong><small>Sorted by your chances and how well each one fits you.</small></div>
        </div>
      )}
      <button className="based-on" onClick={() => setScoreFor([])}>
        <span><small>Based on</small>{whoLine(p)}</span><Pencil size={16} />
      </button>
      {anyExpected(p) && <p className="note">{rough ? `I worked these out from the middle of the range you gave: ${rangeOf(rough[0], rough[1].band)?.words ?? 'a rough one'}. It is a rough guide until your ${rough[0]} result, so change it any time.` : 'These use your expected score. Update it on result day for exact chances.'}</p>}
      {askState && <HomeStateAsk state={askState.state} via={askState.exam} exam />}
      {!askState && (lean.ask ? <LeanAskCard ask={lean.ask} /> : learning ? <CounsellorCard /> : <SharpenCard place="colleges" />)}
      {other.size > 0 && <OtherBranchNote count={other.size} branch={firstBranch(p)} setting={p.otherBranches} what="college" onSet={setOthers} />}
      {all.length === 0 && (
        <>
          <div className="note">
            None of these colleges is within reach of this score. {noMatchReason(p)}
            <br /><button className="btn btn-primary mt" onClick={() => setScoreFor([])}>Update my scores</button>
          </div>
          <Clusters onExplore={onExplore} />
        </>
      )}
      {unlocked && <LeanRow lean={lean} />}
      {BUCKETS.map((b) => <Bucket key={b} chance={b} items={all.filter((m) => m.chance === b)} other={other} unlocked={unlocked} free={free} above={above} />)}
      {!unlocked && all.length > FREE_LIMIT && (
        <LockCard title={`${all.length - FREE_LIMIT} more colleges match you`} body="Premium shows every match with the reasons it fits, plus your chances on each college page." reason="predictor" />
      )}
      <DirectList p={p} unlocked={unlocked} />
      {sheet}
    </>
  );
}

/** Colleges that pick by their own test, an application or class 12 marks: they publish no cutoff, so they never come up
 *  in the matches above or in a choice list. Shown here so the student knows to apply to them separately. */
function DirectList({ p, unlocked }: { p: Profile; unlocked: boolean }) {
  const list = useMemo(() => directColleges(p), [p]);
  const [shown, setShown] = useKept('direct-shown', 8);
  if (!list.length) return null;
  return (
    <section className="section direct-list">
      <div className="section-head"><h2>Colleges you apply to directly</h2></div>
      <p className="note">These colleges aren't part of counselling, so they don't appear in your matches or choice list. Each has its own application, and most have no published cutoff.</p>
      {list.slice(0, shown).map((d) => <DirectRow key={d.c.id} d={d} showChance={unlocked} />)}
      {list.length > shown && <button className="btn btn-soft btn-block" onClick={() => setShown(shown + 8)}>Show more ({list.length - shown} left)</button>}
    </section>
  );
}

function DirectRow({ d, showChance }: { d: DirectCollege; showChance: boolean }) {
  const nav = useNav();
  const { c, g } = d;
  return (
    <button className="card card-btn row-card" onClick={() => nav.push({ name: 'college', id: c.id })}>
      <div className="college-top">
        <strong>{shortName(c)}<WomenSign c={c} /></strong>
        {showChance && d.chance && <ChanceBadge chance={d.chance} estimated />}
      </div>
      {shortName(c) !== fullName(c) && <small className="full-name">{fullName(c)}</small>}
      <small className="muted">{placeOf(c)}</small>
      <small className="entry-line">{modeShort(g)}</small>
      {d.minPct != null && <small className="muted">Class 12: at least about {d.minPct}%{d.below ? ', above the mark you entered' : ''}</small>}
      {d.deadline && <small className="muted">Applications close {fmtDate(d.deadline.date)}</small>}
      {showChance && d.chance && d.ref && <small className="muted adm-rough">Rough chance: the easiest JEE Main closing rank reported was about {fmtNum(d.ref.value)} ({d.ref.src}). Not a cutoff the college publishes.</small>}
    </button>
  );
}

const KIND_ORDER = ['AIIMS', 'NID', 'NIFT', 'NLU', 'IISER', 'IISc', 'IIT', 'NIT', 'IIIT', 'Government', 'Private'];
type Sort = 'nirf' | 'fee' | 'salary' | 'chance';
const SORTS: { v: Sort; label: string }[] = [{ v: 'chance', label: 'My chances' }, { v: 'nirf', label: 'NIRF rank' }, { v: 'fee', label: 'Lowest fees' }, { v: 'salary', label: 'Highest salary' }];

function kindMatch(c: College, kind: string) {
  if (kind === 'Government') return c.kind === 'Government' || runByGovt(c);
  if (kind === 'Private') return runPrivately(c);
  return c.kind === kind;
}

function Explore({ exam: examFilter }: { exam?: string }) {
  const s = useStore((x) => x);
  const st = planStatus(s);
  const profile = s.profile!;
  // Filters stay as the student left them when they come back from a college page or reopen the app.
  const saved = examFilter ? undefined : getUi().explore;
  const defaultBudget = () => !!profile.budgetLakh && streamPool(streamOf(profile)).some((c) => c.fee4yLakh == null || c.fee4yLakh <= profile.budgetLakh!);
  const defaultSort: Sort = hasAnyScore(profile) ? 'chance' : 'nirf';
  const [q, setQ] = useState(saved?.q ?? '');
  const [kind, setKind] = useState(saved?.kind ?? 'All');
  const [state, setStateF] = useState(saved?.state ?? '');
  const [sort, setSort] = useState<Sort>((SORTS.some((x) => x.v === saved?.sort) ? saved!.sort : defaultSort) as Sort);
  const [withinBudget, setWithinBudget] = useState(() => saved?.withinBudget ?? defaultBudget());
  const [exam, setExam] = useState(examFilter ?? saved?.exam ?? '');
  // A place (Delhi) also brings colleges within 50 km of it (Noida, Ghaziabad, Gurugram), unless the student turns that off.
  const [near, setNear] = useState(saved?.near ?? true);
  useEffect(() => { setUi({ explore: { q, kind, state, sort, withinBudget, exam, near } }); }, [q, kind, state, sort, withinBudget, exam, near]);
  // The latest filter of each kind counts a little towards what they like. The words they type in the search box don't.
  const filtered = useRef({ kind, state, sort });
  useEffect(() => {
    const was = filtered.current;
    filtered.current = { kind, state, sort };
    rememberFilter({ ...(state && state !== was.state ? { state } : {}), ...(kind !== was.kind ? { kind: kindKeyOf(kind) } : {}), ...(sort !== was.sort && (sort === 'fee' || sort === 'salary') ? { sort } : {}) });
  }, [kind, state, sort]);
  const clearFilters = () => { setQ(''); setKind('All'); setStateF(''); setSort(defaultSort); setWithinBudget(defaultBudget()); setExam(''); };
  const anyFilter = !!(q.trim() || kind !== 'All' || state || exam);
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
  const key = JSON.stringify([q.trim().toLowerCase(), kind, state, sort, withinBudget, exam, near]);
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
    // How far each nearby college is from the place searched for or the state picked, when it's only in the list for being close.
    const km = new Map<number, number>();
    const nearTo = (place: string, inside: (c: College) => boolean) => {
      const pts = placePoints(place, pool);
      return (c: College) => {
        if (inside(c)) return true;
        if (!near) return false;
        const d = kmFrom(c, pts);
        if (d == null || d > NEAR_KM) return false;
        km.set(c.id, Math.round(d));
        return true;
      };
    };
    // A spelling slip (LNIIT for LNMIIT) still finds the college.
    const close = needle ? findColleges(pool, needle) : null, closest = close?.near ? new Set(close.found) : null;
    const textOk = !needle ? () => true : closest ? (c: College) => closest.has(c) : near && isPlace(needle, pool) ? nearTo(needle, (c) => matchesCollege(c, needle)) : (c: College) => matchesCollege(c, needle);
    const stateOk = !state ? () => true : nearTo(state, (c) => c.state === state);
    let list: { c: College; p: Prediction | null; km?: number }[] = pool
      .filter(textOk)
      .filter((c) => kind === 'All' || kindMatch(c, kind))
      .filter(stateOk)
      .filter((c) => !withinBudget || !profile.budgetLakh || c.fee4yLakh == null || c.fee4yLakh <= profile.budgetLakh)
      .map((c) => ({ c, p: predictCollege(profile, c.id), km: km.get(c.id) }));
    if (routes) list = list.filter((x) => (cutoffsByCollege.get(x.c.id) ?? []).some((k) => routes.includes(k.r)));
    const nirf = (c: College) => nirfSortKey(c.id, stream);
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
      // Colleges with a cutoff come before those with none yet, among equals.
      return nirf(a.c) - nirf(b.c) || Number(noCutoffYet(a.c, stream)) - Number(noCutoffYet(b.c, stream));
    });
    return list;
  }, [q, kind, state, sort, withinBudget, exam, near, profile, predictorOn, pool]);
  const nearFrom = state || q.trim();
  // A boy who searches a women's college by its name is told why nothing comes up.
  const womenHere = rows.length === 0 && q.trim().length > 2 ? data.colleges.find((c) => closedToViewer(c) && matchesCollege(c, q.trim().toLowerCase())) : undefined;
  // What they searched or filtered by, offered as a preference. It is read from the page as it stands and not recorded.
  const here = useMemo(() => [...new Set([...(state ? [`state:${state}`] : []), ...(q.trim().length > 2 ? readMessage(q, stream).want.filter((k) => !k.startsWith('branch:')) : []),
    ...(kind === 'Government' ? ['run:govt'] : kind === 'Private' ? ['run:private'] : kindName(kind) ? [`kind:${kind}`] : []), ...(sort === 'fee' ? ['fee:low'] : []), ...(sort === 'salary' ? ['jobs:high'] : [])])], [state, q, kind, sort, stream]); // eslint-disable-line react-hooks/exhaustive-deps
  const nearCount = rows.filter((x) => x.km != null).length;

  const activeFilters = [state, exam, withinBudget && profile.budgetLakh ? 'budget' : ''].filter(Boolean).length;
  const title = (s: string) => s.replace(/\b\w/g, (m) => m.toUpperCase());

  return (
    <>
      <div className="search-row">
        <div className="search-box"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a college (like DTU), city or state" /></div>
        <button className="icon-btn filter-btn" aria-label="Filters" onClick={() => setSheet(true)}>
          <SlidersHorizontal size={20} />{activeFilters > 0 && <span className="dot">{activeFilters}</span>}
        </button>
      </div>
      <div className="chips scroll">{KINDS.map((k) => <Chip key={k} label={k} active={kind === k} onClick={() => setKind(k)} />)}</div>
      <div className="list-meta">
        <span className="muted small">{rows.length} {NOUN[stream]} colleges · {SORTS.find((x) => x.v === sort)?.label}</span>
        {anyFilter && <button className="link small" onClick={clearFilters}>Clear filters</button>}
        {st.tier === 'free' && <span className="muted small">{st.searchesLeft} free searches left today</span>}
      </div>
      {here.length > 0 && !blocked && <PrefsHere key={here.join()} keys={here} title="Can I keep this in mind for you?" sub="Tap to say yes, and I will put these first." />}
      {nearCount > 0 && (
        <p className="note small">Includes {nearCount} {nearCount === 1 ? 'college' : 'colleges'} within {NEAR_KM} km of {title(nearFrom)}. <button className="link small" onClick={() => setNear(false)}>Show only {title(nearFrom)}</button></p>
      )}
      {!near && (state || isPlace(q.trim(), pool)) && <p className="note small"><button className="link small" onClick={() => setNear(true)}>Also show colleges within {NEAR_KM} km</button></p>}

      {blocked && st.tier === 'free' ? (
        <LockCard title="That's today's free searches" body={`The free plan includes ${s.settings.freeSearchesPerDay} searches a day. Premium gives unlimited searches.`} reason="search" />
      ) : (
        <>
          {rows.length === 0 && withinBudget && profile.budgetLakh ? (
            <Empty>
              None of these colleges is within your ₹{profile.budgetLakh} lakh budget.
              <br /><button className="btn btn-soft mt" onClick={() => setWithinBudget(false)}>Show colleges above my budget</button>
            </Empty>
          ) : rows.length === 0 && <Empty>{womenHere ? `${shortName(womenHere)} admits only women, so it is not in your lists.` : 'No colleges match these filters.'}</Empty>}
          {rows.slice(0, 60).map(({ c, p, km }) => <CollegeRow key={c.id} c={c} p={p} showChance={predictorOn} km={km} from={km != null ? title(nearFrom) : undefined} />)}
        </>
      )}

      <Sheet open={sheet} onClose={() => setSheet(false)} title="Filter and sort" footer={<button className="btn btn-primary btn-block" onClick={() => setSheet(false)}>Show {rows.length} colleges</button>}>
        <h3 className="group-label">Sort by</h3>
        <div className="chips">{SORTS.map((x) => <Chip key={x.v} label={x.label} active={sort === x.v} onClick={() => setSort(x.v)} />)}</div>
        <h3 className="group-label">State</h3>
        <select className="select" value={state} onChange={(e) => setStateF(e.target.value)} aria-label="State">
          <option value="">All states</option>
          {states.map((x) => <option key={x}>{x}</option>)}
        </select>
        <label className="toggle"><span>Also show colleges within {NEAR_KM} km</span><input type="checkbox" checked={near} onChange={(e) => setNear(e.target.checked)} /></label>
        <h3 className="group-label">Admits through</h3>
        <div className="chips">
          <Chip label="Any exam" active={!exam} onClick={() => setExam('')} />
          {examChips.map((x) => <Chip key={x.exam} label={x.exam} active={exam === x.exam} onClick={() => setExam(x.exam)} />)}
        </div>
        {profile.budgetLakh ? (
          <label className="toggle"><span>Only within my ₹{profile.budgetLakh} lakh budget</span><input type="checkbox" checked={withinBudget} onChange={(e) => setWithinBudget(e.target.checked)} /></label>
        ) : null}
      </Sheet>
    </>
  );
}

/** For a college that picks by its own test, an interview or marks, how it picks (lib/admission.ts). Nothing when we
 *  don't know: "No cutoff yet" on every private college read as missing data (tester, 21 Dec). */
function noCutoffLine(id: number): string | null {
  const g = admissionGuide(id);
  return g ? `Admission: ${modeShort(g)}` : null;
}
