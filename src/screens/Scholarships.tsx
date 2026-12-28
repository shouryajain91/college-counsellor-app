// Scholarships: the check (lib/check.ts). It answers "which ones can I get?" from what the app already knows, sorted by
// what the student can do about each, and asks one question at a time, only while the answer changes something. Nothing
// here leaves the screen: a question, a scheme and a college's list all open over it and close back to it.
import { useEffect, useMemo, useState } from 'react';
import { BadgeIndianRupee, Building2, CalendarDays, ChevronDown, ChevronRight, CircleHelp, Landmark, ListChecks, School, Search, Wallet } from 'lucide-react';
import { Chip, Empty, LockCard, Sheet, TopBar, useNav } from '../components/ui';
import { EditSheet } from '../components/EditSheet';
import { FollowBell } from '../components/FollowScheme';
import { QuickAsk } from '../components/QuickAsk';
import { RoundRibbon } from '../components/RoundTag';
import { SchemeSheet } from '../components/SchemeSheet';
import { collegeById, data } from '../lib/data';
import { costAfterAid, rupees } from '../lib/aid';
import { checkAt, checkScheme, OPEN_TO_YOU, ownColleges, reachColleges, runCheck, whereWords, whyNot, type CollegeRows, type Group, type Row } from '../lib/check';
import { matchesCollege, shortName } from '../lib/names';
import { placeOf } from '../lib/format';
import { canUse } from '../lib/plan';
import { describeTier, isTrust, roundTag } from '../lib/scholarships';
import { canFollow } from '../lib/schemeDates';
import { joinYear, seasonWords } from '../lib/season';
import { setState, useStore } from '../lib/store';
import type { College, Profile, Scholarship, Tier } from '../lib/types';
import { ASKS, askById, AskInput, KeptLine } from './scholarAsk';
import { SEASON_QUESTION, scoreQuestion, type Question } from './questions';

const GROUPS: { g: Group; title: string; sub: string }[] = [
  { g: 'sure', title: 'You meet every rule', sub: 'Apply for these first. The scheme makes the final decision.' },
  { g: 'likely', title: 'Likely yours', sub: 'You fit so far. One thing still has to come true.' },
  { g: 'apply', title: 'You can apply', sub: 'You fit, but only some of those who apply are picked.' },
  { g: 'ask', title: 'Waiting for an answer', sub: 'Tap one to see what it needs from you.' },
  { g: 'open', title: 'Check one thing yourself', sub: "The app can't settle this one. Open it to see what to check." },
  { g: 'later', title: 'Closed', sub: 'You fit, but this round is over. Look again when the next one opens.' },
];
const PILL: Record<Group, string> = { sure: 'Meets every rule', likely: 'Likely', apply: 'Can apply', ask: 'Needs an answer', open: 'To check', later: 'Closed', no: 'Not for you' };
const nameOf = (s: Scholarship) => s.name.replace(/ \(company\/trust\)$/, '');
const kindOf = (s: Scholarship): 'govt' | 'trust' | 'college' => (s.level === 'college' ? 'college' : isTrust(s) ? 'trust' : 'govt');
const ICON = { govt: <Landmark size={18} />, trust: <BadgeIndianRupee size={18} />, college: <School size={18} /> };
const PER: Record<string, string> = { first_year: ' in first year', one_time: ', once', semester: ' each semester' };
/** The amount as a student would say it: "50% of tuition", "All your fees". */
function amount(t: Tier): string {
  if (t.type !== 'pct_of_fee' || !t.value) return describeTier(t);
  const what = t.applies?.length && t.applies.every((a) => a === 'tuition') ? 'tuition' : 'fees';
  return `${t.value === 100 ? `All your ${what}` : `${t.value}% of ${what}`}${PER[t.period] ?? ''}${t.cap ? `, up to ${rupees(t.cap)}${t.period === 'year' ? ' a year' : ''}` : ''}`;
}
/** Why it sits where it does, in one line. */
function reason(r: Row, p: Profile): string {
  if (r.group === 'sure') return r.asks.length ? 'More answers could get you a bigger award here' : '';
  if (r.group === 'no') return whyNot(r.no!);
  if (r.group === 'ask') { const a = askById.get(r.asks[0]); return `Needs: ${a ? SHORT[a.id] ?? a.title({} as Profile) : `your ${r.asks[0].slice(6)} score`}${r.asks.length > 1 ? ` and ${r.asks.length - 1} more answer${r.asks.length > 2 ? 's' : ''}` : ''}`; }
  const w = r.why ?? '';
  if (r.group === 'open' && p.classLevel === '11' && /% ?\+ in Class 12/.test(w)) return `Once you have your Class 12 marks: it needs ${w.replace(/%\+ in Class 12/, '% or more')}`;
  return w.charAt(0).toUpperCase() + w.slice(1);
}
/** What each question is about, for "Needs: ...". */
const SHORT: Record<string, string> = {
  income: 'your family income', incomeExact: 'your exact family income', gender: 'girl or boy', marks: 'your marks', marks10: 'your Class 10 marks', pcm: 'your PCM marks', govt: 'your kind of school',
  first: 'whether you are a first graduate', hostel: 'whether you take a hostel', defence: 'whether a parent is in the forces', ration: 'your ration card', disability: 'whether you have a disability certificate',
  sports: 'your sports level', board: 'your Class 12 board', fits: 'your family situation', community: 'your community', bclist: 'your state list',
};

function SchemeCard({ r, p, where, onOpen }: { r: Row; p: Profile; where?: string | null; onOpen: () => void }) {
  const why = reason(r, p);
  const card = (
    <button type="button" className={`sc-card g-${r.group}`} onClick={onOpen}>
      {r.group !== 'no' && <RoundRibbon s={r.s} season={joinYear(p)} />}
      <span className={`sch-ic l-${kindOf(r.s)}`}>{ICON[kindOf(r.s)]}</span>
      <span className="sc-card-main">
        <strong className="sc-name">{nameOf(r.s)}</strong>
        <span className="sc-amt">{amount(r.tier)}{r.save && r.group !== 'no' && (r.tier.type !== 'fixed_inr' || r.tier.period === 'year' || r.tier.period === 'semester') ? ` · ${r.upTo ? 'up to' : 'about'} ${rupees(r.save)} in all` : ''}</span>
        {why && <small className="sc-reason">{why}</small>}
        {where && <small className="sc-where"><Building2 size={12} /> {where}</small>}
      </span>
      <ChevronRight size={18} className="sc-go" />
    </button>
  );
  // The bell sits over the card, not in it: a button can't hold another.
  return r.group !== 'no' && canFollow(r.s, joinYear(p)) ? <div className="sc-with-bell">{card}<FollowBell s={r.s} /></div> : card;
}

const FIRST = 4;
function GroupList({ rows, p, where, onOpen }: { rows: Row[]; p: Profile; where?: (r: Row) => string | null; onOpen: (r: Row) => void }) {
  const [all, setAll] = useState<Partial<Record<Group, boolean>>>({});
  const [noOpen, setNoOpen] = useState(false);
  const no = rows.filter((r) => r.group === 'no');
  return (
    <>
      {GROUPS.map(({ g, title, sub }) => {
        const list = rows.filter((r) => r.group === g);
        if (!list.length) return null;
        const shown = all[g] ? list : list.slice(0, FIRST);
        return (
          <section key={g} className="sc-group" id={`sc-${g}`}>
            <div className="sc-group-head"><span className={`sc-dot g-${g}`} /><div><h2>{title} <em>{list.length}</em></h2><small>{sub}</small></div></div>
            {shown.map((r) => <SchemeCard key={`${r.s.id}-${r.c?.id ?? 0}`} r={r} p={p} where={where?.(r)} onOpen={() => onOpen(r)} />)}
            {list.length > shown.length && <button type="button" className="btn btn-soft btn-block" onClick={() => setAll({ ...all, [g]: true })}>Show all {list.length}</button>}
          </section>
        );
      })}
      {no.length > 0 && (
        <section className="sc-group">
          <button type="button" className="sc-no-head" aria-expanded={noOpen} onClick={() => setNoOpen(!noOpen)}>
            <span>Not for you <em>{no.length}</em><small>See which rule leaves you out</small></span><ChevronDown size={18} className={`sc-caret ${noOpen ? 'up' : ''}`} />
          </button>
          {noOpen && no.map((r) => <SchemeCard key={`${r.s.id}-${r.c?.id ?? 0}`} r={r} p={p} onOpen={() => onOpen(r)} />)}
        </section>
      )}
    </>
  );
}

type Tab = 'any' | 'mine' | 'find';
/** Where the student was, kept while the app is open: the screen is drawn again when fresh data arrives. */
const kept: { tab: Tab; q: string; kind: 'all' | 'govt' | 'trust' | 'college'; hidden: boolean; /** Answered in this sitting. */ done: number; /** The scheme that was open when they went on to a college's page, so Back finds it open again. */ back?: { id: number; c?: number } } = { tab: 'any', q: '', kind: 'all', hidden: false, done: 0 };
/** After this many answers in one sitting the questions fold away, so they never feel like a form. */
const ENOUGH = 5;
export const resetScholarshipView = () => { kept.tab = 'any'; kept.q = ''; kept.kind = 'all'; kept.hidden = false; kept.done = 0; kept.back = undefined; };

export function Scholarships({ from, open }: { from?: 'chat' | 'alerts'; /** A scheme to open over the list: from an alert or a link. */ open?: number } = {}) {
  const nav = useNav();
  const s = useStore((x) => x);
  const p = s.profile!;
  const [tab, setTabState] = useState<Tab>(kept.tab);
  const setTab = (t: Tab) => { kept.tab = t; setTabState(t); };
  const [hidden, setHiddenState] = useState(kept.hidden);
  const setHidden = (v: boolean) => { kept.hidden = v; kept.done = 0; setHiddenState(v); };
  const [scheme, setScheme] = useState<{ id: number; c?: number } | null>(() => kept.back ?? (open != null ? { id: open } : null));
  useEffect(() => { kept.back = undefined; }, []);
  // Opened from Alerts, closing it goes back there; opened by a link, the list stays, and Back won't open it again.
  const closeScheme = () => { setScheme(null); if (open == null || scheme?.id !== open) return; if (from) nav.back(); else nav.tab({ name: 'scholarships' }); };
  const [college, setCollege] = useState<number | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [score, setScore] = useState<Question | null>(null);
  const [used, setUsed] = useState(false);
  const [news, setNews] = useState<string | null>(null);

  const ownIds = useMemo(() => ownColleges(s, p), [s.shortlist, s.follows.colleges, p.applications]);
  const own = useMemo(() => ownIds.map((id) => collegeById.get(id)).filter((c): c is College => !!c), [ownIds]);
  const reach = useMemo(() => reachColleges(p), [p]);
  const v = useMemo(() => runCheck(p, ownIds, reach), [p, ownIds, reach]);
  // What each of the student's own colleges costs once scholarships come off, cheapest first.
  const costs = useMemo(() => own.map((c) => ({ c, v: costAfterAid(c, p) })).filter((x) => x.v.fee != null).sort((a, b) => a.v.afterLikely! - b.v.afterLikely!), [own, p]);

  if (!canUse(s, 'scholarshipPredictor')) return (
    <>
      <TopBar title="Scholarships" back={!!from} />
      <div className="page">
        <LockCard title="Find scholarships you qualify for" body={`Premium checks all ${data.scholarships.length} schemes against your marks, income, category and state. You can still look through every scheme for free.`} reason="scholarshipPredictor" />
        <Find p={p} onScheme={(id) => setScheme({ id })} onCollege={setCollege} />
      </div>
    </>
  );

  const all = [...v.anywhere, ...v.colleges.flatMap((x) => x.rows)];
  const count = (g: Group) => all.filter((r) => r.group === g).length;
  /** Saves an answer and says what it changed, so the student sees each tap doing something. */
  const save = (next: Profile) => {
    const before = v, after = runCheck(next, ownIds, reach);
    setState((x) => ({ ...x, profile: next }));
    const rows = (k: typeof v) => [...k.anywhere, ...k.colleges.flatMap((x) => x.rows)];
    const up = after.openCount - before.openCount;
    const out = rows(after).filter((r) => r.group === 'no').length - rows(before).filter((r) => r.group === 'no').length;
    const settled = rows(before).filter((r) => r.group === 'ask').length - rows(after).filter((r) => r.group === 'ask').length;
    const bits = [up > 0 ? `${up} more you can go for` : up < 0 ? `${-up} fewer you can go for` : null, out > 0 ? `${out} ruled out` : null, !up && out <= 0 && settled > 0 ? `${settled} settled, nothing new for you` : null].filter(Boolean);
    setNews(bits.length ? `${bits.join(', ')}.` : 'Saved. Nothing changed for you.');
  };
  const skip = (id: string) => { setNews(null); setState((x) => ({ ...x, profile: { ...p, local: { ...p.local, skipped: [...new Set([...(p.local?.skipped ?? []), id])] } } })); };
  const openAsk = (id: string) => { if (id.startsWith('score:')) setScore(scoreQuestion(id.slice(6))); else setAsking(id); };
  // The dates are said once for the whole list: what is open now, and that the rest go by the last round.
  const season = joinYear(p);
  const tags = v.anywhere.filter((r) => r.group !== 'no').map((r) => roundTag(r.s, new Date(), season));
  const openNow = tags.filter((t) => t.kind === 'soon' || t.kind === 'far' || (t.kind === 'open' && t.day)).length;
  const lead = `Government and trust scholarships. Most take forms after you join a college.${openNow ? ` ${openNow} ${openNow === 1 ? 'is' : 'are'} open now.` : ''}${tags.some((t) => t.likely) ? ' Dates marked likely go by the last round.' : ''}`;

  const answers = ASKS.map((a) => ({ a, said: a.said(p) })).filter((x) => x.said && !(x.a.id === 'marks10' && p.classLevel === '11'));
  const next = v.next[0];
  const openRow = scheme ? (() => {
    const x = data.scholarships.find((y) => y.id === scheme.id);
    return x ? checkScheme(x, p, scheme.c != null ? collegeById.get(scheme.c) : undefined) : null;
  })() : null;
  const askNow = asking ? askById.get(asking) : null;
  const openC = college != null ? collegeById.get(college) : null;

  return (
    <>
      <TopBar title="Scholarships" back={!!from} />
      <div className="page sc-page">
        <div className="sc-hero">
          <small>{p.name ? `${p.name.split(' ')[0]}, you can go for` : 'You can go for'}</small>
          <div className="sc-hero-n"><strong>{v.openCount}</strong><span>scholarship{v.openCount === 1 ? '' : 's'}</span></div>
          <button type="button" className="sc-season" onClick={() => setScore(SEASON_QUESTION)}><CalendarDays size={16} /><span>For joining college in {seasonWords(season)}</span><em>Change</em></button>
          <p role="status" className={news ? 'sc-news' : ''}>{news ?? (count('ask') ? `${count('ask')} more ${count('ask') === 1 ? 'waits' : 'wait'} for an answer from you.` : '')}</p>
        </div>

        {next && !hidden && <QuickAsk key={next.id} next={next} p={p} left={v.next.length} onDone={(x) => { save(x); if (++kept.done >= ENOUGH) setHidden(true); }} onSkip={() => skip(next.id)} onHide={() => setHidden(true)} onScore={(e) => setScore(scoreQuestion(e))} />}
        {next && hidden && <button type="button" className="sc-more-ask" onClick={() => setHidden(false)}><CircleHelp size={18} /><span><strong>{v.next.length} quick question{v.next.length === 1 ? '' : 's'} left</strong><small>If you like: each one settles more scholarships</small></span><ChevronRight size={18} /></button>}

        <button type="button" className="sc-used" aria-expanded={used} onClick={() => setUsed(!used)}><ListChecks size={16} /><span>Checked with your answers</span><ChevronDown size={16} className={`sc-caret ${used ? 'up' : ''}`} /></button>
        {used && (
          <div className="sc-used-list">
            <p className="muted small">From your profile: {p.homeState || 'no home state yet'}, {p.category === 'OPEN' ? 'General' : p.category}, {p.stream ?? 'Engineering'}, Class {p.classLevel === '11' ? 11 : 12}. <button type="button" className="link small" onClick={() => nav.push({ name: 'profile', why: 'Change your state, category or stream here. You come back to your scholarships once it is saved.' })}>Change</button></p>
            <div className="chips">
              {answers.map(({ a, said }) => <Chip key={a.id} label={said!} active onClick={() => setAsking(a.id === 'incomeExact' ? 'income' : a.id)} />)}
              {(p.local?.skipped ?? []).filter((id) => askById.has(id) && !answers.some((x) => x.a.id === id)).map((id) => <Chip key={id} label={`Skipped: ${SHORT[id]}`} onClick={() => setAsking(id)} />)}
            </div>
          </div>
        )}

        <div className="seg sc-seg">
          <button className={tab === 'any' ? 'on' : ''} onClick={() => setTab('any')}>Anywhere <em>{v.anywhere.filter((r) => OPEN_TO_YOU.includes(r.group)).length}</em></button>
          <button className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>My colleges <em>{v.colleges.flatMap((x) => x.rows).filter((r) => OPEN_TO_YOU.includes(r.group)).length}</em></button>
          <button className={tab === 'find' ? 'on' : ''} onClick={() => setTab('find')}>Search</button>
        </div>

        {tab === 'any' && (
          <>
            <p className="sc-lead">{lead}</p>
            <GroupList rows={v.anywhere} p={p} where={(r) => whereWords(r.s, own)} onOpen={(r) => setScheme({ id: r.s.id })} />
          </>
        )}

        {tab === 'mine' && (
          <>
            {costs.length > 0 && (
              <div className="aid-list">
                <div className="aid-cost-head"><Wallet size={16} /> <strong>Your colleges, after scholarships</strong></div>
                {costs.slice(0, 6).map(({ c, v: x }) => (
                  <button key={c.id} className="aid-list-row" onClick={() => setCollege(c.id)}>
                    <span><strong>{shortName(c)}</strong><small>{x.lines.filter((l) => l.counted && !l.replaced).map((l) => nameOf(l.s)).join(' + ') || 'Nothing comes off for sure yet'}</small></span>
                    <span className="aid-list-nums">{x.afterLikely! < x.fee! && <s>{rupees(x.fee!)}</s>}<strong>{rupees(x.afterLikely!)}</strong></span>
                    <ChevronRight size={16} />
                  </button>
                ))}
                <small className="muted">Course fee minus the scholarships that are sure or likely for you. Tap a college to see all of them.</small>
              </div>
            )}
            <CollegeList list={v.colleges} onOpen={setCollege} own={own.length > 0} onFind={() => setTab('find')} />
          </>
        )}

        {tab === 'find' && <Find p={p} onScheme={(id) => setScheme({ id })} onCollege={setCollege} />}

        <p className="fine">Read the official page before you apply. Amounts and rules can change each year, and the scheme or college decides.</p>
      </div>

      {openC && <CollegeSheet c={openC} p={p} onClose={() => setCollege(null)} onScheme={(id) => setScheme({ id, c: openC.id })} onPage={() => { setCollege(null); nav.push({ name: 'college', id: openC.id }); }} />}
      {openRow && <SchemeSheet key={openRow.s.id} l={openRow} c={openRow.c} p={p} own={own} reach={reach} no={openRow.no} back={openC ? `Back to ${shortName(openC)}` : from === 'alerts' && openRow.s.id === open ? 'Back to alerts' : 'Back to scholarships'} onClose={closeScheme} onAnswer={openAsk} onCollege={(id) => { kept.back = scheme!; nav.push({ name: 'college', id }); }} />}
      {askNow && (
        <Sheet open onClose={() => setAsking(null)} title={askNow.title(p)}>
          <p className="q-hint">{askNow.why}</p>
          <AskInput key={askNow.id} a={askNow} p={p} onDone={(x) => { save(x); setAsking(null); nav.toast('Saved. Your scholarships are updated'); }} />
          <p><KeptLine kept={askNow.kept} /></p>
        </Sheet>
      )}
      <EditSheet q={score} onClose={() => setScore(null)} onSaved={() => { setNews(null); nav.toast('Saved. Your scholarships are updated'); }} />
    </>
  );
}

const bestLine = (rows: Row[]) => { const r = rows[0]; return `${amount(r.tier)}: ${nameOf(r.s)}`; };
function CollegeList({ list, own, onOpen, onFind }: { list: CollegeRows[]; own: boolean; onOpen: (id: number) => void; onFind: () => void }) {
  const [n, setN] = useState(10);
  if (!list.length) return <Empty icon={<School size={28} />}>{own ? 'None of your colleges lists a scholarship of its own that fits you yet.' : 'Save a college, or add your exam score, to see which ones have their own scholarships for you.'} <button type="button" className="link" onClick={onFind}>Look one up</button></Empty>;
  const row = (x: CollegeRows) => {
    const open = x.rows.filter((r) => OPEN_TO_YOU.includes(r.group)).length, rest = x.rows.filter((r) => r.group === 'ask' || r.group === 'open').length;
    return (
      <button key={x.c.id} type="button" className="sc-card" onClick={() => onOpen(x.c.id)}>
        <span className="sch-ic l-college"><School size={18} /></span>
        <span className="sc-card-main">
          <strong className="sc-name">{shortName(x.c)}</strong>
          <span className="sc-amt">{bestLine(x.rows)}</span>
          <small className="sc-reason">{[open ? `${open} you can go for` : null, rest ? `${rest} to settle` : null].filter(Boolean).join(' · ')}</small>
        </span>
        <span className={`sc-pill g-${x.rows[0].group}`}>{PILL[x.rows[0].group]}</span>
      </button>
    );
  };
  const mine = list.filter((x) => x.mine), near = list.filter((x) => !x.mine);
  return (
    <>
      {mine.length > 0 && <section className="sc-group"><div className="sc-group-head"><div><h2>Their own scholarships</h2><small>From the colleges you saved, follow or applied to.</small></div></div>{mine.map(row)}</section>}
      {near.length > 0 && <section className="sc-group"><div className="sc-group-head"><div><h2>Within your reach <em>{near.length}</em></h2><small>Colleges your score reaches that give their own scholarships.</small></div></div>{near.slice(0, n).map(row)}
        {near.length > n && <button type="button" className="btn btn-soft btn-block" onClick={() => setN(n + 20)}>Show more colleges</button>}</section>}
    </>
  );
}

/** Everything a student could get at one college: its own scholarships and the government ones it accepts. */
function CollegeSheet({ c, p, onClose, onScheme, onPage }: { c: College; p: Profile; onClose: () => void; onScheme: (id: number) => void; onPage: () => void }) {
  const rows = useMemo(() => checkAt(c, p), [c, p]);
  const theirs = rows.filter((r) => !r.govt), open = rows.filter((r) => OPEN_TO_YOU.includes(r.group)).length;
  return (
    <Sheet open onClose={onClose} title={shortName(c)} footer={<button className="btn btn-primary btn-block" onClick={onClose}>Back to scholarships</button>}>
      <p className="sc-lead">{open ? `You can go for ${open} scholarship${open === 1 ? '' : 's'} here.` : 'Nothing here is open to you for sure yet.'}{theirs.length ? '' : " We haven't found a scholarship of the college's own."}</p>
      <GroupList rows={rows} p={p} onOpen={(r) => onScheme(r.s.id)} />
      <button type="button" className="link" onClick={onPage}>Open the college page <ChevronRight size={14} /></button>
    </Sheet>
  );
}

const PAGE = 15;
/** Look up a college or a scheme by name, among everything in the app. */
function Find({ p, onScheme, onCollege }: { p: Profile; onScheme: (id: number) => void; onCollege: (id: number) => void }) {
  const [q, setQ] = useState(kept.q);
  const [kind, setKind] = useState(kept.kind);
  const [n, setN] = useState(PAGE);
  const text = q.trim().toLowerCase();
  const withOwn = useMemo(() => new Set(data.scholarships.flatMap((x) => (x.level === 'college' ? x.college_ids ?? [] : []))), []);
  const colleges = useMemo(() => (text.length < 2 || kind === 'govt' || kind === 'trust' ? [] : data.colleges.filter((c) => matchesCollege(c, q)).sort((a, b) => Number(withOwn.has(b.id)) - Number(withOwn.has(a.id))).slice(0, 8)), [q, kind]); // eslint-disable-line
  const words = text.split(/\s+/).filter(Boolean);
  const schemes = useMemo(() => data.scholarships.filter((x) => x.cover?.scope !== 'closed' && (kind === 'all' || kindOf(x) === kind)
    && (!words.length ? x.level !== 'college' || kind === 'college' : words.every((w) => `${x.name} ${x.state ?? ''}`.toLowerCase().includes(w))))
    .map((x) => checkScheme(x, p)).filter((r): r is Row => !!r).sort((a, b) => Number(a.group === 'no') - Number(b.group === 'no')), [q, kind, p]); // eslint-disable-line
  return (
    <>
      <div className="search-box"><Search size={18} /><input value={q} placeholder="A college, state or scholarship" aria-label="Find a college or scholarship" onChange={(e) => { kept.q = e.target.value; setQ(e.target.value); setN(PAGE); }} /></div>
      <div className="chips scroll">
        {([['all', 'All'], ['govt', 'Government'], ['trust', 'Companies and trusts'], ['college', 'Colleges']] as const).map(([k, label]) => <Chip key={k} label={label} active={kind === k} onClick={() => { kept.kind = k; setKind(k); setN(PAGE); }} />)}
      </div>
      {colleges.length > 0 && (
        <section className="sc-group"><div className="sc-group-head"><div><h2>Colleges</h2><small>Tap one to see everything you could get there.</small></div></div>
          {colleges.map((c) => <button key={c.id} type="button" className="sc-find-row" onClick={() => onCollege(c.id)}><School size={18} /><span><strong>{shortName(c)}</strong><small>{placeOf(c)}{withOwn.has(c.id) ? ' · has its own scholarships' : ''}</small></span><ChevronRight size={16} /></button>)}
        </section>
      )}
      {schemes.length > 0 && (
        <section className="sc-group"><div className="sc-group-head"><div><h2>Scholarships <em>{schemes.length}</em></h2></div></div>
          {schemes.slice(0, n).map((r) => (
            <button key={r.s.id} type="button" className="sc-card" onClick={() => onScheme(r.s.id)}>
              {r.group !== 'no' && <RoundRibbon s={r.s} season={joinYear(p)} />}
              <span className={`sch-ic l-${kindOf(r.s)}`}>{ICON[kindOf(r.s)]}</span>
              <span className="sc-card-main"><strong className="sc-name">{nameOf(r.s)}</strong><span className="sc-amt">{amount(r.tier)}</span><small className="sc-reason sc-from">{r.c ? shortName(r.c) : r.s.state ?? 'All India'}</small></span>
              <span className={`sc-pill g-${r.group}`}>{PILL[r.group]}</span>
            </button>
          ))}
          {schemes.length > n && <button type="button" className="btn btn-soft btn-block" onClick={() => setN(n + PAGE * 2)}>Show more</button>}
        </section>
      )}
      {!colleges.length && !schemes.length && <Empty icon={<Search size={28} />}>Nothing matches "{q}". Try a shorter name.</Empty>}
    </>
  );
}
