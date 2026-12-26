// Home in CC v2 (lib/newUx.ts), from Shourya's sketches (21 Dec): it leads with the products that matter most to this
// student right now (lib/homePlan.ts). "Did you know?" stories come first, one for each of the top three products and
// in the same order; then the first product as one main card and the other four as short rows (Shourya, 21 Dec: Home
// was too busy). A menu at the top lists every product, since Scholarships has no tab of its own.
// Dates for exams and colleges that fit the student but aren't on their list count too, each with Add (and a way to
// hide it); dates on their list carry Remove.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowRight, Bell, BookOpenCheck, CalendarClock, ChevronRight, GraduationCap, Menu, MessageCircle, NotebookPen, Plus, Sparkles, UserRound, Wallet, X } from 'lucide-react';
import { Sheet, TopBar, useNav } from '../components/ui';
import { runStory } from '../lib/storyActions';
import { StoryRow, StoryViewer } from '../components/Stories';
import { collegeById } from '../lib/data';
import { followOff, followOn, toggleShortlist } from '../lib/follow';
import { fmtDate, sureTag, todayISO } from '../lib/format';
import { dataSourceLine, loadApplyWindows, useLiveStatus, type ApplyWindow } from '../lib/live';
import { collegesToWatch, daysBetween, homePlan, PRODUCT_NAME, STAGE_WORDS, URGENT_DAYS, whenWords, type HomePlan, type Moment, type Product } from '../lib/homePlan';
import { topStories } from '../lib/productStories';
import { hasAnyScore } from '../lib/predict';
import { anyExpected, awaitingScore } from '../lib/scores';
import { evalAll } from '../lib/scholarships';
import { useStore } from '../lib/store';
import { matches } from '../lib/why';
import { hasPrep, showPrepTab } from '../lib/prep/bank';
import { dayOf } from '../lib/prep/engine';
import { usePrep } from '../lib/prep/store';
import { shortName } from '../lib/names';
import { getUi, setUi } from '../lib/ui';
import { PlanBanner } from './Home';
import { ProgressCheck } from '../components/ProgressCheck';
import { SharpenCard } from '../components/SharpenCard';
import { hello } from '../lib/start';
import { ScoreSheet } from './ScoreSheet';
import type { AppState, Profile } from '../lib/types';

const CLASS_WORD: Record<Profile['classLevel'], string> = { '11': 'Class 11', '12': 'Class 12', other: 'After Class 12' };
const ICON: Record<Product, typeof Wallet> = { prep: BookOpenCheck, scholarships: Wallet, counsellor: MessageCircle, exams: NotebookPen, colleges: GraduationCap };
const TONE: Record<Product, string> = { prep: 'blue', scholarships: 'green', counsellor: 'purple', exams: 'amber', colleges: 'red' };

export function HomeStories() {
  const nav = useNav();
  const live = useLiveStatus();
  const s = useStore((x) => x);
  const p = s.profile!;
  const [open, setOpen] = useState<number | null>(null);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [hidden, setHidden] = useState<string[]>(() => getUi().homeHidden ?? []);
  const [windows, setWindows] = useState<Map<number, ApplyWindow[]>>(new Map());
  usePrep((x) => x.imported);
  const prepOn = hasPrep();
  const dailyToday = usePrep((x) => x.attempts.filter((a) => a.mode === 'daily' && dayOf(a.at) === todayISO()).length);
  const today = todayISO();

  // Colleges' own application windows, for saved colleges and the best matches (read live, kept for a day).
  const watchKey = collegesToWatch(s).map((x) => x.id).join(',');
  useEffect(() => {
    let off = false;
    const ids = watchKey ? watchKey.split(',').map(Number) : [];
    void Promise.all(ids.map(async (id) => [id, await loadApplyWindows(id)] as const)).then((all) => { if (!off) setWindows(new Map(all)); });
    return () => { off = true; };
  }, [watchKey, live.version]);

  const plan = useMemo(() => homePlan(s, { windows, hidden }, today), [s, windows, hidden, today, live.version]); // eslint-disable-line react-hooks/exhaustive-deps
  const top = useMemo(() => topStories(s, plan, prepOn ? dailyToday : null, today), [s, plan, prepOn, dailyToday, today]);
  const stories = top.map((x) => x.story);
  const close = useCallback(() => setOpen(null), []);

  const hide = (key: string) => { const next = [...hidden, key]; setHidden(next); setUi({ homeHidden: next }); nav.toast('Hidden from Home'); };
  const unread = s.inbox.filter((i) => !i.read).length;
  const countdown = plan.mainDay && plan.mainDay >= today ? `${daysBetween(plan.mainDay, today)} days to ${plan.main}` : null;
  const sub = [countdown ?? CLASS_WORD[p.classLevel], STAGE_WORDS[plan.stage]].join(' · ');

  return (
    <div className="ux2-home">
      <TopBar title={hello(p)} sub={sub} right={
        <>
          <button className="icon-btn" aria-label="All sections" onClick={() => setMenu(true)}><Menu size={22} /></button>
          <button className="icon-btn" aria-label="Alerts" onClick={() => nav.push({ name: 'alerts' })}><Bell size={22} />{unread > 0 && <span className="dot">{unread}</span>}</button>
          <button className="avatar sm" aria-label="My profile" onClick={() => nav.push({ name: 'profile' })}>{p.name.slice(0, 1).toUpperCase() || <UserRound size={18} />}</button>
        </>
      } />
      <div className="page">
        {stories.length > 0 && (
          <section className="ux-section">
            <div className="ux-head"><h2 className="ux-big"><Sparkles size={18} /> Did you know?</h2><small>Worked out for you</small></div>
            <StoryRow stories={stories} onOpen={setOpen} />
          </section>
        )}

        <ProgressCheck />
        <SharpenCard place="home" />

        <ProductCard product={plan.order[0]} big plan={plan} s={s} today={today} prepOn={prepOn} dailyToday={dailyToday}
          onScore={() => setScoreOpen(true)} onHide={hide} />

        <section className="ux-section">
          <div className="ux-head"><h2>Also for you</h2></div>
          <div className="ux-pc-list">
            {plan.order.slice(1).map((product) => (
              <ProductCard key={product} product={product} plan={plan} s={s} today={today} prepOn={prepOn} dailyToday={dailyToday}
                onScore={() => setScoreOpen(true)} onHide={hide} />
            ))}
          </div>
        </section>

        <PlanBanner />

        <p className="fine">{dataSourceLine(live)} Expected dates are worked out from last year. This information is for guidance only. Please check the official sites, as we can't take responsibility for its accuracy.</p>
      </div>
      {open != null && <StoryViewer stories={stories} start={open} onClose={close} onAction={(st) => runStory(st, nav)} />}
      <ScoreSheet open={scoreOpen} only={awaitingScore(p)} onClose={() => setScoreOpen(false)} />
      <MenuSheet open={menu} onClose={() => setMenu(false)} plan={plan} p={p} />
    </div>
  );
}

/** Every product in one list, for the ones without a tab (Scholarships) and for jumping anywhere from Home. */
function MenuSheet({ open, onClose, plan, p }: { open: boolean; onClose: () => void; plan: HomePlan; p: Profile }) {
  const nav = useNav();
  const openProduct = useOpenProduct();
  const go = (f: () => void) => { onClose(); f(); };
  return (
    <Sheet open={open} onClose={onClose} title="Everything in the app">
      <div className="ux-menu">
        {(['colleges', 'scholarships', 'exams', 'prep', 'counsellor'] as Product[]).map((product) => {
          const Icon = ICON[product];
          return (
            <button key={product} className={`ux-menu-row ux-pc-${TONE[product]}`} onClick={() => go(() => openProduct(product, p))}>
              <span className="ux-pc-icon"><Icon size={18} /></span><strong>{PRODUCT_NAME[product]}</strong>
              {plan.order[0] === product && <span className="ux-tag ok">Most useful now</span>}
              <ChevronRight size={18} />
            </button>
          );
        })}
        <button className="ux-menu-row plain" onClick={() => go(() => nav.push({ name: 'alerts' }))}><span className="ux-pc-icon"><Bell size={18} /></span><strong>Alerts</strong><ChevronRight size={18} /></button>
        <button className="ux-menu-row plain" onClick={() => go(() => nav.push({ name: 'profile' }))}><span className="ux-pc-icon"><UserRound size={18} /></span><strong>My profile</strong><ChevronRight size={18} /></button>
      </div>
    </Sheet>
  );
}

interface CardProps { product: Product; big?: boolean; plan: HomePlan; s: AppState; today: string; prepOn: boolean; dailyToday: number; onScore: () => void; onHide: (key: string) => void }

/** Where each product's card goes when tapped. Screens are pushed or tabbed, so Back returns to Home. */
function useOpenProduct() {
  const nav = useNav();
  return (product: Product, p: Profile) => {
    if (product === 'prep') (showPrepTab(p.classLevel) ? nav.tab({ name: 'prep' }) : nav.push({ name: 'prep', from: 'home' }));
    else if (product === 'scholarships') nav.tab({ name: 'scholarships' });
    else if (product === 'counsellor') nav.tab({ name: 'chat' });
    else if (product === 'exams') nav.tab({ name: 'exams' });
    else nav.tab({ name: 'colleges', mode: hasAnyScore(p) ? 'foryou' : 'explore' });
  };
}

function ProductCard({ product, big, plan, s, today, prepOn, dailyToday, onScore, onHide }: CardProps) {
  const openProduct = useOpenProduct();
  const p = s.profile!;
  const Icon = ICON[product];
  const line = cardLine(product, plan, s, today, prepOn, dailyToday);
  const next = plan.next[product];
  const hot = !!next && daysBetween(next.date, today) <= URGENT_DAYS;

  if (!big) {
    return (
      <button className={`ux-pc-row ux-pc-${TONE[product]}`} onClick={() => openProduct(product, p)}>
        <span className="ux-pc-icon"><Icon size={18} /></span>
        <span className="ux-pc-title"><strong>{PRODUCT_NAME[product]}</strong><small>{line}</small></span>
        {next && daysBetween(next.date, today) <= 30 && <span className={`ux-tag ${hot ? 'hot' : 'est'}`}>{whenWords(next.date, today)}</span>}
        <ChevronRight size={18} />
      </button>
    );
  }

  const dated = plan.moments.filter((m) => m.product === product).slice(0, 2);
  return (
    <section className={`ux-pc ux-pc-${TONE[product]}`}>
      <button className="ux-pc-head" onClick={() => openProduct(product, p)}>
        <span className="ux-pc-icon"><Icon size={20} /></span>
        <span className="ux-pc-title"><strong>{PRODUCT_NAME[product]}</strong><small>{line}</small></span>
        <ChevronRight size={20} />
      </button>
      <div className="ux-pc-body">
        <CardBody product={product} s={s} plan={plan} prepOn={prepOn} dailyToday={dailyToday} onScore={onScore} />
        {dated.length > 0 && (
          <div className="ux-dates">
            <small className="ux-dates-head"><CalendarClock size={14} /> Coming up</small>
            {dated.map((m) => <DateRow key={m.key} m={m} today={today} s={s} onHide={onHide} />)}
          </div>
        )}
      </div>
    </section>
  );
}

/** One line under a product's name. */
function cardLine(product: Product, plan: HomePlan, s: AppState, today: string, prepOn: boolean, dailyToday: number): string {
  const p = s.profile!;
  if (product === 'prep') {
    const left = plan.mainDay && plan.mainDay >= today ? `${daysBetween(plan.mainDay, today)} days to ${plan.main}` : `Practice for ${plan.main}`;
    return prepOn ? `${left} · ${dailyToday >= 10 ? 'today\'s ten done' : `${dailyToday} of today's ten done`}` : left;
  }
  if (product === 'scholarships') {
    const all = evalAll(p);
    const yes = all.filter((r) => r.verdict === 'Eligible').length;
    const maybe = all.filter((r) => r.verdict === 'Possibly').length;
    return yes ? `You qualify for ${yes}${maybe ? `, and maybe ${maybe} more` : ''}` : maybe ? `You may qualify for ${maybe}` : 'Schemes checked against your profile';
  }
  if (product === 'counsellor') return 'Ask about colleges, exams, fees or dates';
  if (product === 'exams') {
    const mine = new Set([...Object.keys(p.scores ?? {}), ...s.follows.exams]);
    return `${mine.size} on your list`;
  }
  if (!hasAnyScore(p)) return 'Add your score to see where you can get in';
  const list = matches(p);
  return `${list.filter((x) => x.chance === 'Safe').length} strong and ${list.filter((x) => x.chance === 'Good').length} good chances · ${s.shortlist.length} saved`;
}

function CardBody({ product, s, plan, prepOn, dailyToday, onScore }: { product: Product; s: AppState; plan: HomePlan; prepOn: boolean; dailyToday: number; onScore: () => void }) {
  const nav = useNav();
  const p = s.profile!;
  if (product === 'prep') {
    return (
      <button className="ux-prep" onClick={() => (showPrepTab(p.classLevel) ? nav.tab({ name: 'prep' }) : nav.push({ name: 'prep', from: 'home' }))}>
        <span><small>Daily 10</small><strong>{!prepOn ? 'Practice questions for your exams' : dailyToday >= 10 ? 'Done for today' : dailyToday ? `${dailyToday} of 10 done` : 'Ten questions, full solutions'}</strong></span>
        <span className="ux-prep-btn"><BookOpenCheck size={16} /> {dailyToday >= 10 ? 'Practise more' : dailyToday ? 'Carry on' : 'Start'}</span>
      </button>
    );
  }
  if (product === 'counsellor') {
    const asks = plan.stage === 'before'
      ? [`Which exams besides ${plan.main} suit me?`, 'Which scholarships can I apply for now?']
      : plan.stage === 'between'
        ? [`What should I do before the ${plan.main} result?`, 'Which other exams are still open?']
        : [`Which colleges can I get with my ${plan.main} result?`, 'How do I fill my choices?'];
    return (
      <div className="ux-asks">
        {asks.map((a) => <button key={a} className="ux-ask-chip" onClick={() => nav.push({ name: 'chat', prompt: a })}>{a}</button>)}
      </div>
    );
  }
  if (product === 'scholarships') {
    return (
      <button className="ux-wide" onClick={() => nav.tab({ name: 'scholarships' })}>
        <span><strong>See what you can get</strong><small>And your cost after scholarships at each college</small></span><ArrowRight size={18} />
      </button>
    );
  }
  if (product === 'exams') {
    const mine = [...new Set([...Object.keys(p.scores ?? {}), ...s.follows.exams])];
    return (
      <div className="ux-chips">
        {mine.slice(0, 6).map((e) => <button key={e} className="ux-chip" onClick={() => nav.push({ name: 'exam', exam: e })}>{e}</button>)}
        <button className="ux-chip add" onClick={() => nav.tab({ name: 'exams' })}><Plus size={14} /> Add exams</button>
      </div>
    );
  }
  // Colleges: chances, home-state check, then the shortlist.
  const scored = hasAnyScore(p);
  const list = scored ? matches(p) : [];
  return (
    <>
      {scored && list.length > 0 ? (
        <div className="ux-counts">
          {(['Safe', 'Good', 'Reach'] as const).map((c) => (
            <button key={c} className={`ux-count ${c === 'Safe' ? 'safe' : c === 'Good' ? 'good' : 'reach'}`} onClick={() => nav.tab({ name: 'colleges', mode: 'foryou' })}>
              <strong>{list.filter((x) => x.chance === c).length}</strong><span>{c === 'Safe' ? 'Strong' : c === 'Good' ? 'Good' : 'Stretch'}</span>
            </button>
          ))}
        </div>
      ) : (
        <button className="ux-wide" onClick={() => (awaitingScore(p).length || scored ? onScore() : nav.push({ name: 'profile', why: 'Pick the exams you are taking, so we can show where your rank or score gets you in. You come back to Home once it is saved.' }))}>
          <span><strong>See where you can get in</strong><small>{anyExpected(p) ? 'From your expected score' : 'Add the rank or score you have or expect'}</small></span><ArrowRight size={18} />
        </button>
      )}
    </>
  );
}

/** A date with Add (not on the student's list yet) or Remove (on it). Hiding a suggestion keeps it off Home. */
function DateRow({ m, today, s, onHide }: { m: Moment; today: string; s: AppState; onHide: (key: string) => void }) {
  const nav = useNav();
  const d = daysBetween(m.date, today);
  const picked = !!m.exam && Object.keys(s.profile?.scores ?? {}).includes(m.exam);
  const suggestion = !m.mine && !picked && (m.college != null || m.why !== 'Your main exam');
  const add = () => {
    if (m.exam) {
      const r = followOn('exams', m.exam);
      if (r === 'limit') nav.push({ name: 'paywall', reason: 'alerts' });
      else nav.toast(`${m.exam} added. You'll get reminders for its dates.`);
    } else if (m.college != null && !s.shortlist.includes(m.college)) {
      toggleShortlist(m.college);
      nav.toast(`${shortName(collegeById.get(m.college)!)} saved to your shortlist`);
    }
  };
  const remove = () => {
    if (m.exam) { followOff('exams', m.exam); nav.toast(`${m.exam} removed from your list`); }
    else if (m.college != null && s.shortlist.includes(m.college)) { toggleShortlist(m.college); nav.toast(`${shortName(collegeById.get(m.college)!)} taken off your shortlist`); }
  };
  const open = () => { if (m.exam) nav.push({ name: 'exam', exam: m.exam }); else if (m.college != null) nav.push({ name: 'college', id: m.college }); };
  return (
    <div className={`ux-date${d <= URGENT_DAYS ? ' hot' : ''}`}>
      <button className="ux-date-main" onClick={open}>
        <span className="ux-date-when"><strong>{d <= 0 ? 'Today' : d}</strong>{d > 0 && <small>{d === 1 ? 'day' : 'days'}</small>}</span>
        <span className="ux-date-text"><strong>{m.title}</strong><small>{fmtDate(m.date)}{m.tentative ? ' · expected' : sureTag(m.conf)}{m.why ? ` · ${m.why}` : ''}</small></span>
      </button>
      {m.mine
        ? <button className="ux-mini" onClick={remove}>Remove</button>
        : <button className="ux-mini add" onClick={add}><Plus size={14} /> Add</button>}
      {suggestion && <button className="ux-x" aria-label={`Hide ${m.exam ?? 'this college'} from Home`} onClick={() => onHide(m.exam ? `exam:${m.exam}` : `college:${m.college}`)}><X size={16} /></button>}
    </div>
  );
}
