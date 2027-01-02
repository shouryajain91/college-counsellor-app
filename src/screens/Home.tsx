import { WomenSign } from '../components/WomenSign';
import { nirfOf, nirfSortKey } from '../lib/nirf';
import { MapPinned } from 'lucide-react';
import { checkAll } from '../lib/domicileCheck';
import { ArrowRight, Bell, BookOpenCheck, CalendarDays, Columns3, Compass, Crown, Gauge, Heart, ListOrdered, MessageCircle, Sparkles, UserRound, Wallet } from 'lucide-react';
import { LeanRow, NOUN, StarterRow, streamPool } from './Colleges';
import { useAffinity } from '../lib/useAffinity';
import { starterFor } from '../lib/starter';
import { useSignals } from '../lib/signals';
import { MatchCard } from '../components/MatchCard';
import { CardRow, RowSlide } from '../components/CardRow';
import { Badge, Section, SourceLink, TopBar, useNav } from '../components/ui';
import { data } from '../lib/data';
import { dataSourceLine, useLiveStatus } from '../lib/live';
import { EVENT_KIND, fmtShort, relDays, sureTag, todayISO, placeOf } from '../lib/format';
import { examTimeline, followedTimeline } from '../lib/notify';
import { canUse, planStatus } from '../lib/plan';
import { hasAnyScore } from '../lib/predict';
import { anyExpected, awaitingScore, nextResult } from '../lib/scores';
import { ownColleges, reachColleges, runCheck } from '../lib/check';
import { getState, useStore } from '../lib/store';
import { streamInfo, streamOf } from '../lib/streams';
import { otherBranchOnly } from '../lib/otherBranch';
import { useMemo, useState } from 'react';
import { ScoreSheet } from './ScoreSheet';
import { hasPrep } from '../lib/prep/bank';
import { dayOf } from '../lib/prep/engine';
import { usePrep } from '../lib/prep/store';
import { shortName } from '../lib/names';
import { homeTasks, type HomeTask } from '../lib/hometasks';
import type { ReactNode } from 'react';
import { ProgressCheck } from '../components/ProgressCheck';
import { SharpenCard } from '../components/SharpenCard';
import { Guide } from '../components/Guide';
import { TellMore } from '../components/TellMore';
import { laterAsk } from '../lib/start';
import { progressChecks } from '../lib/progress';
import { hello } from '../lib/start';
import { askHere } from '../lib/askHere';
import { edgeGroups } from '../lib/edge';
import { BLACK } from '../lib/look';
import { HomeMap, useMapPool } from '../components/CollegeMap';
import { homeGroups } from '../lib/collegeMap';
import type { Profile } from '../lib/types';

export function Home() {
  const nav = useNav();
  const [scoreOpen, setScoreOpen] = useState(false);
  const live = useLiveStatus();
  const s = useStore((x) => x);
  const p = s.profile!;
  const following = s.follows.exams.length + s.follows.colleges.length + (s.follows.scholarships?.length ?? 0);
  const firstExam = streamInfo(streamOf(p)).main[0];
  const upcoming = (BLACK ? nextDates(p, followedTimeline(s)) : following ? followedTimeline(s) : examTimeline(firstExam).filter((i) => i.date >= todayISO())).slice(0, BLACK ? 3 : 1);
  const unread = s.inbox.filter((i) => !i.read).length;
  const lean = useAffinity();
  const top = lean.matches;
  // One question on the page at a time: a form or result check goes before the counsellor's.
  const quiet = progressChecks(s, new Map(), todayISO()).length > 0;
  const off = useSignals().off, start = useMemo(() => !off && starterFor(p).length > 0, [p, off]);
  const later = laterAsk(s, 'home');
  // The colleges the advice names aren't shown a second time in the first list.
  const edged = useMemo(() => { const g = off ? [] : edgeGroups(p); return g.length ? new Set(g.flat().map((e) => e.c.id)) : undefined; }, [p, off]);
  const pool = streamPool(streamOf(p)).sort((a, b) => nirfSortKey(a.id, streamOf(p)) - nirfSortKey(b.id, streamOf(p)));
  const next = nextResult(p);
  const predictorOn = canUse(s, 'predictor');
  // The same check the Scholarships page runs, so the two numbers agree.
  const schemes = runCheck(p, ownColleges(s, p), reachColleges(p)).openCount;
  // Prep opens from here for every student: it has no tab of its own since 31 Dec.
  usePrep((x) => x.imported);
  const dailyToday = usePrep((x) => x.attempts.filter((a) => a.mode === 'daily' && dayOf(a.at) === todayISO()).length);
  const prepOn = hasPrep();
  const openPrep = () => nav.push({ name: 'prep', from: 'home' });

  const scored = hasAnyScore(p);
  const chances = () => (scored ? nav.tab({ name: 'colleges', mode: 'foryou' }) : awaitingScore(p).length ? setScoreOpen(true) : askHere({ ids: ['exams'], then: () => { if (awaitingScore(getState().profile!).length) setScoreOpen(true); } }));
  const tile: Record<HomeTask, { icon: ReactNode; title: string; sub: string; tone: string; go: () => void }> = {
    practise: { icon: <BookOpenCheck size={20} />, title: 'Practise daily', tone: 't-green', go: openPrep,
      sub: dailyToday >= 10 ? 'Daily 10 done today. Nice work!' : dailyToday ? `${dailyToday} of 10 done today` : 'Ten questions a day, and timed mock tests' },
    explore: { icon: <Compass size={20} />, title: 'Explore colleges', tone: 't-blue', go: () => nav.tab({ name: 'colleges', mode: 'explore' }), sub: `${pool.length} ${NOUN[streamOf(p)] ?? ''} colleges, fees and placements` },
    dates: { icon: <CalendarDays size={20} />, title: p.classLevel === 'other' ? 'Counselling dates' : 'Exam dates', tone: 't-amber', go: () => nav.tab({ name: 'exams' }),
      sub: p.classLevel === 'other' ? 'Rounds, choice filling and fee deadlines' : 'Form, exam and result dates, with reminders' },
    scholarships: { icon: <Wallet size={20} />, title: 'Scholarships', tone: 't-purple', go: () => nav.tab({ name: 'scholarships' }), sub: schemes ? `${schemes} you can go for` : `${data.scholarships.length} schemes to check` },
    ask: { icon: <MessageCircle size={20} />, title: 'Ask a counsellor', tone: 't-green', go: () => nav.tab({ name: 'chat' }), sub: 'Any question, any time' },
    chances: { icon: <Gauge size={20} />, title: p.classLevel === '12' ? 'Chances from expected score' : 'My chances', tone: 't-blue', go: chances,
      sub: scored ? `${top.length} colleges you can get into` : p.classLevel === '12' ? 'Add the score you expect to see where it gets you' : 'Add your rank to see where you can get in' },
    compare: { icon: <Columns3 size={20} />, title: 'Compare colleges', tone: 't-purple', go: () => nav.push({ name: 'compare' }), sub: 'Two or three side by side' },
    choices: { icon: <ListOrdered size={20} />, title: 'Choice-filling list', tone: 't-amber', go: () => nav.push({ name: 'choices' }), sub: 'Build your ordered list for counselling' },
  };

  return (
    <>
      <TopBar title={hello(p)} sub="Let's find your college" right={
        <>
          <button className="icon-btn" aria-label="Alerts" onClick={() => nav.push({ name: 'alerts' })}><Bell size={22} />{unread > 0 && <span className="dot">{unread}</span>}</button>
          <button className="avatar sm" aria-label="My profile" onClick={() => nav.push({ name: 'profile' })}>{p.name.slice(0, 1).toUpperCase() || <UserRound size={18} />}</button>
        </>
      } />
      <div className="page calm">
        {planStatus(s).tier !== 'open' && <PlanBanner />}

        {BLACK && <MapHero p={p} schemes={schemes} />}
        <ProgressCheck />
        {/* Advice first, then the money, then one thing to answer: a form or result question goes before the counsellor's. */}
        {!off && <Guide on={{ home: true }} quiet={quiet || !!later} onScore={() => setScoreOpen(true)} />}
        {!quiet && (off || later) && <SharpenCard place="home" />}
        {!BLACK && <TellMore />}

        {off && (top.length > 0 ? (
          <div className="hero-stat" role="button" tabIndex={0} onClick={() => nav.tab({ name: 'colleges', mode: 'foryou' })}>
            <div>
              <small>Colleges that match you</small>
              <strong>{top.length}</strong>
              <span>{top.filter((x) => x.chance === 'Safe').length} strong · {top.filter((x) => x.chance === 'Good').length} good · {top.filter((x) => x.chance === 'Reach').length} stretch</span>
              {anyExpected(p) && <em>From your expected score</em>}
            </div>
            <ArrowRight size={22} />
          </div>
        ) : hasAnyScore(p) || awaitingScore(p).length > 0 ? (
          <button className="hero-stat" onClick={() => setScoreOpen(true)}>
            {hasAnyScore(p)
              ? <div><small>No matches for this score yet</small><strong className="sm">Add more exams</strong><span>Another rank or score can open more colleges.</span></div>
              : <div><small>{awaitingScore(p)[0]} result is out</small><strong className="sm">Add your rank</strong><span>See where you can get in.</span></div>}
            <ArrowRight size={22} />
          </button>
        ) : (
          <button className="hero-stat" onClick={() => nav.tab({ name: 'colleges', mode: 'explore' })}>
            {next
              ? <div><small>{next.exam} results around {fmtShort(next.date)}</small><strong className="sm">No score needed yet</strong><span>Explore colleges now. We'll ask for your rank once results are out.</span></div>
              : <div><small>Explore while you wait</small><strong className="sm">No score needed yet</strong><span>We'll ask for your rank once results are out.</span></div>}
            <ArrowRight size={22} />
          </button>
        ))}

        {top.length === 0 && (lean.picks.length ? <LeanRow lean={lean} calm /> : <StarterRow calm skip={edged} />)}
        {top.length === 0 && !lean.picks.length && !start && pool.length > 0 && (
          <Section title={`Top ${NOUN[streamOf(p)] ?? ''} colleges`} action={<button className="link" onClick={() => nav.tab({ name: 'colleges', mode: 'explore' })}>See all {pool.length}</button>}>
            {pool.slice(0, 3).map((c) => (
              <button className="card card-btn row-card" key={c.id} onClick={() => nav.push({ name: 'college', id: c.id })}>
                <div className="college-top"><strong>{shortName(c)}<WomenSign c={c} /></strong></div>
                <small className="muted">{placeOf(c)}{nirfOf(c.id, streamOf(p)) ? ` · ${nirfOf(c.id, streamOf(p))!.badge}` : ''}</small>
              </button>
            ))}
          </Section>
        )}

        {top.length > 0 && (
          <Section title="Best fits for you" action={<button className="link" onClick={() => nav.tab({ name: 'colleges', mode: 'foryou' })}>See all</button>}>
            <CardRow id="home:best" label="Best fits for you">
              {top.slice(0, predictorOn ? 6 : 2).map((m) => <RowSlide key={m.college.id}><MatchCard compact pred={m} other={otherBranchOnly(p, m)} /></RowSlide>)}
              {!predictorOn && <RowSlide><button className="card card-btn more-slide" onClick={() => nav.push({ name: 'paywall', reason: 'predictor' })}><Crown size={22} /><strong>{top.length - 2} more matches</strong><small>Unlock with Premium</small></button></RowSlide>}
            </CardRow>
            {top.slice(0, predictorOn ? 6 : 2).some((m) => otherBranchOnly(p, m)) && <p className="muted small legend-other"><span className="dot-other" /> {BLACK ? 'Blue' : 'Purple'} cards: your branch is out of reach there, but another branch is within reach.</p>}
          </Section>
        )}

        {off && <DomicileEntry />}

        <Section title={BLACK ? 'Your next dates' : following ? 'Your next date' : `Coming up for ${firstExam}`} action={<button className="link" onClick={() => nav.push({ name: 'alerts' })}>All dates</button>}>
          <div className="card dates">
            {upcoming.length === 0 && <p className="muted small">Nothing coming up yet.</p>}
            {upcoming.map((i) => (
              <div className="tl-row" key={i.key}>
                <div className="tl-date"><strong>{fmtShort(i.date)}</strong><small>{relDays(i.date)}</small></div>
                <div className="tl-body"><span>{i.title}</span><small className="muted">{EVENT_KIND[i.kind] ?? 'Notice'}{sureTag(i.conf)}</small><SourceLink url={i.source} /></div>
              </div>
            ))}
            {!following && <button className="link small" onClick={() => nav.push({ name: 'exam', exam: firstExam })}><CalendarDays size={14} /> Get reminders for {firstExam}</button>}
          </div>
        </Section>
        {BLACK && <TellMore />}
        <Section title="What do you want to do?">
          <div className="tasks">
            {homeTasks(p.classLevel, prepOn).map((t) => {
              const x = tile[t];
              return <button key={t} className={`task-tile ${x.tone}`} onClick={x.go}>{x.icon}<strong>{x.title}</strong><small>{x.sub}</small></button>;
            })}
            <button className="task-tile" onClick={() => nav.push({ name: 'shortlist' })}><Heart size={20} /><strong>My colleges and exams</strong><small>{s.shortlist.length} shortlisted</small></button>
          </div>
        </Section>

        <p className="fine">{planStatus(s).tier === 'open' ? 'Everything in the app is open and free for you right now. ' : ''}{dataSourceLine(live)} Dates marked expected are estimates.</p>
      </div>
      <ScoreSheet open={scoreOpen} only={awaitingScore(p)} onClose={() => setScoreOpen(false)} />
    </>
  );
}

/** The next dates of every exam on their plan, with what they follow. */
function nextDates(p: Profile, followed: ReturnType<typeof followedTimeline>) {
  const mine = Object.keys(p.scores), from = todayISO(), all = [...followed, ...(mine.length ? mine : [streamInfo(streamOf(p)).main[0]]).flatMap((e) => examTimeline(e))].filter((i) => i.date >= from && EVENT_KIND[i.kind]);
  return all.filter((x, i) => all.findIndex((y) => y.key === x.key) === i).sort((a, b) => a.date.localeCompare(b.date));
}
/** Home opens on their map: how much is open to them, and the three numbers they come back for. */
function MapHero({ p, schemes }: { p: Profile; schemes: number }) {
  const nav = useNav(), pool = useMapPool(p), mine = Object.keys(p.scores), n = (x: number) => x.toLocaleString('en-IN');
  const day = mine.map((e) => ({ e, d: examTimeline(e).find((i) => i.kind === 'exam' && i.date >= todayISO()) })).filter((x) => x.d).sort((a, b) => a.d!.date.localeCompare(b.d!.date))[0];
  const dim = homeGroups(p, pool).find((g) => !g.open && g.k.startsWith('kind:'))?.label;
  return (
    <section className="mh" aria-label="Your map">
      <HomeMap p={p} pool={pool} onGroup={(group) => nav.tab({ name: 'colleges', mode: 'map', group })} />
      <button className="mh-top" onClick={() => nav.tab({ name: 'colleges', mode: 'map' })}>
        <span className="mh-text">
          <small>Your map</small>
          <strong>{n(pool.open)} {pool.open === 1 ? 'college is' : 'colleges are'} open to you</strong>
          <span>{pool.more ? `One more exam can open ${n(pool.more)} more${dim ? `, like the ${dim}` : ''}.` : 'Tap to see the way to each.'}</span>
          <em>Explore the map <ArrowRight size={16} /></em>
        </span>
      </button>
      <div className="mh-nums">
        <button onClick={() => nav.tab({ name: 'scholarships' })}><strong>{n(schemes || data.scholarships.length)}</strong><small>{schemes ? 'scholarships you can go for' : 'scholarships to check'}</small></button>
        {day ? <button onClick={() => nav.push({ name: 'exam', exam: day.e })}><strong>{relDays(day.d!.date)}</strong><small>{day.e} exam day{sureTag(day.d!.conf, ', ')}</small></button> : <button onClick={() => nav.tab({ name: 'exams' })}><strong>{pool.exams.length}</strong><small>exams lead to your map</small></button>}
      </div>
    </section>
  );
}

/** The home-state check: what it found, or an ask to run it. Domicile decides which state seats a student gets. */
function DomicileEntry() {
  const nav = useNav();
  const p = useStore((x) => x.profile)!;
  const yes = p.domicile ? checkAll(p.domicile, p).filter((r) => r.verdict === 'yes').map((r) => r.state) : [];
  return (
    <button className="dc-entry" onClick={() => nav.push({ name: 'domicile' })}>
      <MapPinned size={22} />
      <span>
        <strong>{p.domicile ? (yes.length ? `Home-state seats in ${yes.slice(0, 3).join(', ')}${yes.length > 3 ? ` and ${yes.length - 3} more` : ''}` : 'No home-state seats found yet') : 'Which states count you as their student?'}</strong>
        <small>{p.domicile ? 'Your domicile check, used in your college lists' : 'Check your domicile in 1 minute and get the right state seats in your lists'}</small>
      </span>
      <ArrowRight size={18} />
    </button>
  );
}

export function PlanBanner() {
  const nav = useNav();
  const s = useStore((x) => x);
  const st = planStatus(s);
  if (st.tier === 'open') return <div className="banner b-premium"><Sparkles size={16} /> Everything in the app is open and free for you right now</div>;
  if (st.tier === 'premium') return <div className="banner b-premium"><Crown size={16} /> Premium is on{s.plan.premiumKind ? ` (${s.plan.premiumKind}, test mode)` : ''}</div>;
  if (st.tier === 'trial') {
    return (
      <button className="banner b-trial" onClick={() => nav.push({ name: 'paywall', reason: 'trial' })}>
        <Sparkles size={16} /><span>Free trial: <strong>{st.trialDaysLeft} {st.trialDaysLeft === 1 ? 'day' : 'days'} left</strong> with everything unlocked</span>
        <Badge tone="purple">Premium</Badge>
      </button>
    );
  }
  return (
    <button className="banner b-free" onClick={() => nav.push({ name: 'paywall', reason: 'free' })}>
      <span>Free plan: {st.searchesLeft} searches and {st.chatsLeft} chats left today</span>
      <Badge tone="purple">Upgrade</Badge>
    </button>
  );
}
