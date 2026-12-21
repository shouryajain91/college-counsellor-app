// Home in the new-look test app (lib/newUx.ts): "New for you" stories first, then the next date, how many colleges
// match, the shortlist, the student's exams and today's practice. Every number comes from the same data as the
// live Home; the stories are worked out in lib/stories.ts.
import { useCallback, useMemo, useState } from 'react';
import { ArrowRight, Bell, BellRing, BookOpenCheck, Heart, Sparkles } from 'lucide-react';
import { ChanceBadge, SourceLink, TopBar, useNav } from '../components/ui';
import { runStory } from '../lib/storyActions';
import { StoryRow, StoryViewer } from '../components/Stories';
import { collegeById } from '../lib/data';
import { followOn } from '../lib/follow';
import { EVENT_KIND, fmtDate, todayISO, placeOf } from '../lib/format';
import { dataSourceLine, useLiveStatus } from '../lib/live';
import { examTimeline, followedTimeline } from '../lib/notify';
import { hasAnyScore, predictCollege } from '../lib/predict';
import { anyExpected, awaitingScore } from '../lib/scores';
import { daysTo, homeStories } from '../lib/stories';
import { useStore } from '../lib/store';
import { streamInfo, streamOf } from '../lib/streams';
import { matches } from '../lib/why';
import { hasPrep, showPrepTab } from '../lib/prep/bank';
import { dayOf } from '../lib/prep/engine';
import { usePrep } from '../lib/prep/store';
import { shortName } from '../lib/names';
import { DomicileEntry, PlanBanner } from './Home';
import { ProgressCheck } from '../components/ProgressCheck';
import { ScoreSheet } from './ScoreSheet';
import type { Profile } from '../lib/types';

/** Up to three letters for a college's badge: "Harcourt Butler Technical University" -> "HBT", "DTU" -> "DTU". */
const initials = (name: string) => {
  const words = name.split(/[\s,.-]+/).filter((w) => /^[A-Z]/.test(w));
  return (words.length > 1 ? words.map((w) => w[0]).join('') : name.replace(/[^A-Za-z]/g, '')).slice(0, 3).toUpperCase();
};

const CLASS_WORD: Record<Profile['classLevel'], string> = { '11': 'Class 11', '12': 'Class 12', other: 'After Class 12' };

export function HomeStories() {
  const nav = useNav();
  const live = useLiveStatus();
  const s = useStore((x) => x);
  const p = s.profile!;
  const [open, setOpen] = useState<number | null>(null);
  const [scoreOpen, setScoreOpen] = useState(false);
  usePrep((x) => x.imported);
  const prepOn = hasPrep();
  const dailyToday = usePrep((x) => x.attempts.filter((a) => a.mode === 'daily' && dayOf(a.at) === todayISO()).length);
  const stories = useMemo(() => homeStories(s, prepOn ? dailyToday : null), [s, prepOn, dailyToday, live.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const close = useCallback(() => setOpen(null), []);

  const stream = streamOf(p);
  const main = streamInfo(stream).main[0];
  const following = s.follows.exams.length + s.follows.colleges.length > 0;
  const today = todayISO();
  const next = (following ? followedTimeline(s) : examTimeline(main)).find((i) => i.date >= today) ?? null;
  const unread = s.inbox.filter((i) => !i.read).length;
  const scored = hasAnyScore(p);
  const top = scored ? matches(p) : [];
  const count = (c: string) => top.filter((x) => x.chance === c).length;
  const myExams = [...new Set([...Object.keys(p.scores ?? {}), ...s.follows.exams])];
  const sub = [CLASS_WORD[p.classLevel], myExams[0], p.homeState].filter(Boolean).join(' · ');

  const remind = (exam: string) => {
    const r = followOn('exams', exam);
    if (r === 'limit') nav.push({ name: 'paywall', reason: 'alerts' });
    else nav.toast(r === 'already' ? `You already get reminders for ${exam}` : `You will get reminders for ${exam}`);
  };

  return (
    <div className="ux2-home">
      <TopBar title={`Hi ${p.name.split(' ')[0]}`} sub={sub} right={
        <>
          <button className="icon-btn" aria-label="Alerts" onClick={() => nav.push({ name: 'alerts' })}><Bell size={22} />{unread > 0 && <span className="dot">{unread}</span>}</button>
          <button className="avatar sm" aria-label="My profile" onClick={() => nav.push({ name: 'profile' })}>{p.name.slice(0, 1).toUpperCase()}</button>
        </>
      } />
      <div className="page">
        {stories.length > 0 && (
          <section className="ux-section">
            <div className="ux-head"><h2 className="ux-big"><Sparkles size={18} /> Did you know?</h2><small>Worked out for you</small></div>
            <StoryRow stories={stories} onOpen={setOpen} />
          </section>
        )}

        <PlanBanner />

        {next && (() => {
          const d = Math.max(0, daysTo(next.date, today));
          const pct = Math.max(6, Math.min(100, 100 - (d / 120) * 100));
          const followed = !!next.exam && s.follows.exams.includes(next.exam);
          return (
            <div className="ux-next">
              <div className="ux-ring-big" style={{ ['--pct' as string]: `${pct}%` }} aria-hidden="true"><div><strong>{d}</strong><small>{d === 1 ? 'day' : 'days'}</small></div></div>
              <div className="ux-next-body">
                <span className={`ux-tag ${next.conf === 'exact' ? 'ok' : 'est'}`}>{next.conf === 'exact' ? 'Official date' : 'Expected'}</span>
                <strong>{next.title}</strong>
                <small>{EVENT_KIND[next.kind] ?? 'Date'} · {fmtDate(next.date)}</small>
                <SourceLink url={next.source} />
              </div>
              {next.exam && (followed
                ? <button className="ux-mini on" onClick={() => nav.push({ name: 'exam', exam: next.exam! })} aria-label={`Reminders on for ${next.exam}. Open its dates`}><BellRing size={16} /> On</button>
                : <button className="ux-mini" onClick={() => remind(next.exam!)}><Bell size={16} /> Remind me</button>)}
            </div>
          );
        })()}

        <ProgressCheck />

        {scored && top.length > 0 ? (
          <section className="ux-section">
            <div className="ux-head"><h2>Colleges that match you</h2>{anyExpected(p) && <small>From your expected score</small>}</div>
            <div className="ux-counts">
              <button className="ux-count safe" onClick={() => nav.tab({ name: 'colleges', mode: 'foryou' })}><strong>{count('Safe')}</strong><span>Strong</span></button>
              <button className="ux-count good" onClick={() => nav.tab({ name: 'colleges', mode: 'foryou' })}><strong>{count('Good')}</strong><span>Good</span></button>
              <button className="ux-count reach" onClick={() => nav.tab({ name: 'colleges', mode: 'foryou' })}><strong>{count('Reach')}</strong><span>Stretch</span></button>
            </div>
          </section>
        ) : (
          <button className="ux-wide" onClick={() => (awaitingScore(p).length || scored ? setScoreOpen(true) : nav.push({ name: 'profile', why: 'Pick the exams you are taking, so we can show where your rank or score gets you in. You come back to Home once it is saved.' }))}>
            <span><strong>See where you can get in</strong><small>{scored ? 'Add another exam to find more matches' : 'Add the rank or score you have or expect'}</small></span><ArrowRight size={18} />
          </button>
        )}

        <DomicileEntry />

        <section className="ux-section">
          <div className="ux-head"><h2>Your shortlist</h2>{s.shortlist.length > 0 && <button className="link" onClick={() => nav.push({ name: 'shortlist' })}>See all</button>}</div>
          {s.shortlist.length === 0 ? (
            <button className="ux-wide" onClick={() => nav.tab({ name: 'colleges', mode: scored ? 'foryou' : 'explore' })}>
              <span><strong>Nothing saved yet</strong><small>Tap the heart on any college to keep it here</small></span><Heart size={18} />
            </button>
          ) : s.shortlist.slice(0, 3).map((id) => {
            const c = collegeById.get(id);
            if (!c) return null;
            const pr = predictCollege(p, id);
            return (
              <button key={id} className="ux-row" onClick={() => nav.push({ name: 'college', id })}>
                <span className="ux-logo">{initials(shortName(c))}</span>
                <span className="ux-row-text"><strong>{shortName(c)}</strong><small>{placeOf(c)}</small></span>
                {pr && <ChanceBadge chance={pr.chance} />}
              </button>
            );
          })}
        </section>

        {myExams.length > 0 && (
          <section className="ux-section">
            <div className="ux-head"><h2>Your exams</h2><button className="link" onClick={() => nav.tab({ name: 'exams' })}>All exams</button></div>
            <div className="ux-exams">
              {myExams.slice(0, 6).map((e) => {
                const n = examTimeline(e).find((i) => i.date >= today);
                const d = n ? daysTo(n.date, today) : null;
                return (
                  <button key={e} className="ux-exam" onClick={() => nav.push({ name: 'exam', exam: e })}>
                    <span className={`ux-tag ${d != null && d <= 30 ? 'hot' : n && n.conf !== 'exact' ? 'est' : 'ok'}`}>{d == null ? 'No dates yet' : d <= 0 ? 'Today' : `In ${d} days`}</span>
                    <strong>{e}</strong>
                    <small>{n ? n.title.replace(`${e} `, '') : 'Dates not out'}</small>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {prepOn && (
          <button className="ux-prep" onClick={() => (showPrepTab(p.classLevel) ? nav.tab({ name: 'prep' }) : nav.push({ name: 'prep', from: 'home' }))}>
            <span><small>Daily 10</small><strong>{dailyToday >= 10 ? 'Done for today' : dailyToday ? `${dailyToday} of 10 done` : 'Ten questions, full solutions'}</strong></span>
            <span className="ux-prep-btn"><BookOpenCheck size={16} /> {dailyToday >= 10 ? 'Practise more' : dailyToday ? 'Carry on' : 'Start'}</span>
          </button>
        )}

        <p className="fine">{dataSourceLine(live)} Expected dates are worked out from last year.</p>
      </div>
      {open != null && <StoryViewer stories={stories} start={open} onClose={close} onAction={(st) => runStory(st, nav)} />}
      <ScoreSheet open={scoreOpen} only={awaitingScore(p)} onClose={() => setScoreOpen(false)} />
    </div>
  );
}
