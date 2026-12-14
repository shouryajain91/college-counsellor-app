import { ArrowRight, Bell, BookOpenCheck, CalendarDays, Crown, Heart, MessageCircle, Sparkles, Wallet } from 'lucide-react';
import { NOUN, streamPool } from './Colleges';
import { MatchCard } from '../components/MatchCard';
import { Badge, Section, SourceLink, TopBar, useNav } from '../components/ui';
import { data } from '../lib/data';
import { dataSourceLine, useLiveStatus } from '../lib/live';
import { EVENT_KIND, fmtShort, relDays, todayISO } from '../lib/format';
import { examTimeline, followedTimeline } from '../lib/notify';
import { canUse, planStatus } from '../lib/plan';
import { hasAnyScore } from '../lib/predict';
import { anyExpected, awaitingScore, nextResult } from '../lib/scores';
import { evalAll } from '../lib/scholarships';
import { useStore } from '../lib/store';
import { streamInfo, streamOf } from '../lib/streams';
import { matches } from '../lib/why';
import { useState } from 'react';
import { ScoreSheet } from './ScoreSheet';
import { shortName } from '../lib/names';
import { hasPrep, showPrepTab } from '../lib/prep/bank';
import { dayOf } from '../lib/prep/engine';
import { usePrep } from '../lib/prep/store';

export function Home() {
  const nav = useNav();
  const [scoreOpen, setScoreOpen] = useState(false);
  const live = useLiveStatus();
  const s = useStore((x) => x);
  const p = s.profile!;
  const following = s.follows.exams.length + s.follows.colleges.length;
  const firstExam = streamInfo(streamOf(p)).main[0];
  const upcoming = (following ? followedTimeline(s) : examTimeline(firstExam).filter((i) => i.date >= todayISO())).slice(0, 3);
  const unread = s.inbox.filter((i) => !i.read).length;
  const top = hasAnyScore(p) ? matches(p) : [];
  const pool = top.length ? [] : streamPool(streamOf(p)).sort((a, b) => (a.nirf ?? 999) - (b.nirf ?? 999));
  const next = nextResult(p);
  const predictorOn = canUse(s, 'predictor');
  const schemes = evalAll(p).filter((r) => r.verdict === 'Eligible').length;
  // Prep is open to every student from here; the bottom tab shows it only for class 11 and 12.
  usePrep((x) => x.imported);
  const dailyToday = usePrep((x) => x.attempts.filter((a) => a.mode === 'daily' && dayOf(a.at) === todayISO()).length);
  const prepOn = hasPrep();
  const openPrep = () => (showPrepTab(p.classLevel) ? nav.tab({ name: 'prep' }) : nav.push({ name: 'prep', from: 'home' }));

  return (
    <>
      <TopBar title={`Hi ${p.name.split(' ')[0]}`} sub="Let's find your college" right={
        <>
          <button className="icon-btn" aria-label="Alerts" onClick={() => nav.push({ name: 'alerts' })}><Bell size={22} />{unread > 0 && <span className="dot">{unread}</span>}</button>
          <button className="avatar sm" aria-label="My profile" onClick={() => nav.push({ name: 'profile' })}>{p.name.slice(0, 1).toUpperCase()}</button>
        </>
      } />
      <div className="page">
        <PlanBanner />

        {top.length > 0 ? (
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
          <button className="hero-stat" onClick={() => hasAnyScore(p) ? nav.push({ name: 'profile' }) : setScoreOpen(true)}>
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
        )}

        {top.length === 0 && pool.length > 0 && (
          <Section title={`Top ${NOUN[streamOf(p)] ?? ''} colleges`} action={<button className="link" onClick={() => nav.tab({ name: 'colleges', mode: 'explore' })}>See all {pool.length}</button>}>
            {pool.slice(0, 3).map((c) => (
              <button className="card card-btn row-card" key={c.id} onClick={() => nav.push({ name: 'college', id: c.id })}>
                <div className="college-top"><strong>{shortName(c)}</strong></div>
                <small className="muted">{c.city}, {c.state}{c.nirf ? ` · NIRF ${c.nirfBand ?? `#${c.nirf}`}` : ''}</small>
              </button>
            ))}
          </Section>
        )}

        {top.length > 0 && (
          <Section title="Best fits for you" action={<button className="link" onClick={() => nav.tab({ name: 'colleges', mode: 'foryou' })}>See all</button>}>
            <div className="carousel">
              {top.slice(0, predictorOn ? 6 : 2).map((m) => <div className="slide" key={m.college.id}><MatchCard pred={m} reasons={2} /></div>)}
              {!predictorOn && <div className="slide"><button className="card card-btn more-slide" onClick={() => nav.push({ name: 'paywall', reason: 'predictor' })}><Crown size={22} /><strong>{top.length - 2} more matches</strong><small>Unlock with Premium</small></button></div>}
            </div>
          </Section>
        )}

        <button className="card card-btn saved-entry" onClick={() => nav.push({ name: 'shortlist' })}>
          <Heart size={20} />
          <span><strong>My colleges and exams</strong><small className="muted">{s.shortlist.length} shortlisted · {Object.keys(p.scores).length} {Object.keys(p.scores).length === 1 ? 'exam' : 'exams'}</small></span>
          <ArrowRight size={18} />
        </button>

        {prepOn && (
          <button className="card card-btn saved-entry" onClick={openPrep}>
            <BookOpenCheck size={20} />
            <span><strong>Daily practice</strong><small className="muted">{dailyToday >= 10 ? 'Daily 10 done today. Nice work!' : dailyToday ? `${dailyToday} of 10 done today` : 'Ten questions a day, with full solutions'}</small></span>
            <ArrowRight size={18} />
          </button>
        )}

        <div className="quick">
          <button className="quick-tile t-blue" onClick={() => nav.tab({ name: 'scholarships' })}><Wallet size={22} /><strong>Scholarships</strong><small>{schemes ? `${schemes} you qualify for` : `${data.scholarships.length} schemes`}</small></button>
          <button className="quick-tile t-green" onClick={() => nav.tab({ name: 'chat' })}><MessageCircle size={22} /><strong>Ask a counsellor</strong><small>Any question, any time</small></button>
        </div>

        <Section title={following ? 'Your next dates' : `Coming up for ${firstExam}`} action={<button className="link" onClick={() => nav.push({ name: 'alerts' })}>All dates</button>}>
          <div className="card dates">
            {upcoming.length === 0 && <p className="muted small">Nothing coming up yet.</p>}
            {upcoming.map((i) => (
              <div className="tl-row" key={i.key}>
                <div className="tl-date"><strong>{fmtShort(i.date)}</strong><small>{relDays(i.date)}</small></div>
                <div className="tl-body"><span>{i.title}</span><small className="muted">{EVENT_KIND[i.kind] ?? i.kind}{i.conf !== 'exact' ? ' · expected' : ''}</small><SourceLink url={i.source} /></div>
              </div>
            ))}
            {!following && <button className="link small" onClick={() => nav.push({ name: 'exam', exam: firstExam })}><CalendarDays size={14} /> Get reminders for {firstExam}</button>}
          </div>
        </Section>
        <p className="fine">{dataSourceLine(live)} Dates marked expected are estimates.</p>
      </div>
      <ScoreSheet open={scoreOpen} only={awaitingScore(p)} onClose={() => setScoreOpen(false)} />
    </>
  );
}

export function PlanBanner() {
  const nav = useNav();
  const s = useStore((x) => x);
  const st = planStatus(s);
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
