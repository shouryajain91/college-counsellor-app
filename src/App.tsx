import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { App as CapApp } from '@capacitor/app';
import { GraduationCap, House, MessageCircle, NotebookPen, SlidersHorizontal, Wallet } from 'lucide-react';
import { NavContext, type Nav } from './components/ui';
import { refreshLive, routesKeyFor, useLiveStatus } from './lib/live';
import { listenForReminderTaps, showNow, syncReminders } from './lib/notify';
import { accountOf, fetchAnnouncements, syncNow } from './lib/sync';
import { fetchServerAlerts, harvestNow } from './lib/inbox';
import { alertsKey, syncAlerts } from './lib/alerts';
import { refreshPremiumOpen, usePremiumOpen } from './lib/openAccess';
import { getState, setState, useStore } from './lib/store';
import { getUi, savedStack, setUi } from './lib/ui';
import { screensForLink } from './lib/applink';
import { pageOf } from './lib/joined';
import { linked, newVisit, numbered, pushed, showsTabs, tabbed, type Entry } from './lib/trail';
import { forgetAllVisits, forgetVisit, undoStep, VisitContext } from './lib/visit';
import { STAFF } from './lib/staff';
import { About } from './screens/About';
import { AskHere } from './components/AskHere';
import { KeyboardNote } from './components/KeyboardNote';
import { Privacy } from './screens/Privacy';
import { Alerts } from './screens/Alerts';
import { Chat } from './screens/Chat';
import { CollegeDetail } from './screens/CollegeDetail';
import { Colleges } from './screens/Colleges';
import { ExamDetail, Exams } from './screens/Exams';
import { Home } from './screens/Home';
import { Onboarding } from './screens/Onboarding';
import { Paywall } from './screens/Paywall';
import { Profile } from './screens/Profile';
import { Scholarships } from './screens/Scholarships';
import { Saved } from './screens/Saved';
import { Similar } from './screens/Similar';
import { Compare } from './screens/Compare';
import { DomicileCheck } from './screens/DomicileCheck';
import { KeepKnown } from './components/Counsellor';
import { Noticed } from './screens/Noticed';
import { Choices } from './screens/Choices';
import { PrepMock } from './screens/prep/PrepMock';
import { showPrepTab } from './lib/prep/bank';
import { usePrep } from './lib/prep/store';
import { PrepHome } from './screens/prep/PrepHome';
import { PrepChapters } from './screens/prep/PrepChapters';
import { PrepPractice } from './screens/prep/PrepPractice';
import { PrepProgress } from './screens/prep/PrepProgress';
import { PrepSubject } from './screens/prep/PrepSubject';
import { PrepExams } from './screens/prep/PrepExams';
import { PrepPapers } from './screens/prep/PrepPapers';

// Staff screens exist only in a staff copy of the app; in the students' app these are null and their code is left out.
const Admin = STAFF ? lazy(() => import('./screens/Admin').then((m) => ({ default: m.Admin }))) : null;
const ServerAdmin = STAFF ? lazy(() => import('./screens/ServerAdmin').then((m) => ({ default: m.ServerAdmin }))) : null;
const Review = STAFF ? lazy(() => import('./screens/Review').then((m) => ({ default: m.Review }))) : null;
const PrepImport = STAFF ? lazy(() => import('./screens/prep/PrepImport').then((m) => ({ default: m.PrepImport }))) : null;
const staffOnly = (C: ComponentType | null) => (C ? <Suspense fallback={null}><C /></Suspense> : <Home />);

type TabName = 'home' | 'colleges' | 'chat' | 'exams' | 'scholarships' | 'noticed';
const ALL_TABS: { name: TabName; label: string; Icon: typeof House }[] = [
  { name: 'home', label: 'Home', Icon: House },
  { name: 'colleges', label: 'Colleges', Icon: GraduationCap },
  { name: 'chat', label: 'Counsellor', Icon: MessageCircle },
  { name: 'exams', label: 'Exams', Icon: NotebookPen },
  { name: 'scholarships', label: 'Scholarships', Icon: Wallet },
  { name: 'noticed', label: 'Preferences', Icon: SlidersHorizontal },
];

/** Five tabs with the counsellor in the centre (Shourya, 31 Dec 2026). Preferences took the place of Prep, which opens from Home.
 *  Older profiles that finished class 12 keep the Scholarships tab they had, and reach their preferences from Home. */
const tabsFor = (done: boolean) => ALL_TABS.filter((t) => t.name !== (done ? 'noticed' : 'scholarships'));

/** One line about a tab, shown on the student's first visit to it after onboarding. Home and the counsellor explain
 *  themselves. It sits above the bar and blocks nothing (it was a five-step guide over Home until 26 Dec). */
const TIP: Partial<Record<TabName, string>> = {
  colleges: 'Where you can get in, with your chances. Search any college, even by a short name like DTU.',
  exams: 'Dates for every exam. Follow one to get reminders before each deadline.',
  scholarships: 'The schemes you qualify for and how much each one pays.',
  noticed: 'What I know about you, and what you like. Change anything, or tell me more, any time.',
};

function render(s: Entry) {
  switch (s.name) {
    case 'home': return <Home />;
    case 'colleges': return <Colleges mode={s.mode} exam={s.exam} fresh={s.fresh} from={s.from} bucket={s.bucket} cluster={s.cluster} group={s.group} />;
    case 'college': return <CollegeDetail id={pageOf(s.id)} from={s.from} />;
    case 'exams': return <Exams />;
    case 'exam': return <ExamDetail exam={s.exam} from={s.from} />;
    case 'scholarships': return <Scholarships from={s.from} open={s.scheme} />;
    case 'alerts': return <Alerts />;
    case 'chat': return <Chat prompt={s.prompt} ask={s.ask} from={s.from} college={s.college} exam={s.exam} />;
    case 'profile': return <Profile why={s.why} />;
    case 'paywall': return <Paywall reason={s.reason} />;
    case 'admin': return staffOnly(Admin);
    case 'about': return <About />;
    case 'privacy': return <Privacy />;
    case 'serverAdmin': return staffOnly(ServerAdmin);
    case 'review': return staffOnly(Review);
    case 'shortlist': return <Saved />;
    case 'similar': return <Similar id={s.id} route={s.route} branch={s.key} />;
    case 'compare': return <Compare />;
    case 'choices': return <Choices />;
    case 'prepMock': return <PrepMock />;
    case 'prep': return <PrepHome back={s.from === 'home'} />;
    case 'prepSubject': return <PrepSubject subject={s.subject} />;
    case 'prepPractice': return <PrepPractice mode={s.mode} subject={s.subject} chapter={s.chapter} cls={s.cls} />;
    case 'prepProgress': return <PrepProgress />;
    case 'prepExams': return <PrepExams />;
    case 'prepPapers': return <PrepPapers />;
    case 'prepImport': return staffOnly(PrepImport);
    case 'prepChapters': return <PrepChapters />;
    case 'domicile': return <DomicileCheck />;
    case 'noticed': return <Noticed tab={s.tab} />;
  }
}

interface Spot { y: number; /** How tall the page was. */ h: number }
/** Puts the page at a spot and holds it there while the screen is still drawing its data, until the student touches it.
 *  A page that comes back is given its old height first, so the spot exists before the data does. */
function holdAt(spot: Spot, el: HTMLElement | null, ms = spot.y ? 4000 : 1200): () => void {
  let on = true;
  const stop = () => {
    if (!on) return;
    on = false;
    for (const e of TOUCH) window.removeEventListener(e, stop, true);
  };
  const put = () => { if (on && Math.abs(window.scrollY - spot.y) > 2) window.scrollTo(0, spot.y); };
  // The height stays a little longer than the hold, or the page would jump up under a student who starts reading.
  const tall = el && spot.h > window.innerHeight ? el : null;
  if (tall) { tall.style.minHeight = `${spot.h}px`; setTimeout(() => { tall.style.minHeight = ''; }, 4000); }
  window.scrollTo(0, spot.y);
  for (const e of TOUCH) window.addEventListener(e, stop, { capture: true, passive: true });
  const until = Date.now() + ms;
  const tick = () => { put(); if (!on) return; if (Date.now() > until) stop(); else if (typeof requestAnimationFrame === 'function') requestAnimationFrame(tick); else stop(); };
  tick();
  return stop;
}
const TOUCH = ['touchstart', 'pointerdown', 'wheel', 'keydown'];

export default function App() {
  const hasProfile = useStore((x) => x.profile != null);
  const classLevel = useStore((x) => x.profile?.classLevel);
  usePrep((x) => x.imported);
  const TABS = tabsFor(classLevel === 'other');
  const follows = useStore((x) => x.follows);
  const season = useStore((x) => x.profile?.joinYear); // a scholarship's dates go by it
  const routesKey = useStore((x) => routesKeyFor(x.profile));
  const dataVersion = useLiveStatus().version;
  usePremiumOpen(); // every screen draws again when the switch changes
  const [stack, setStack] = useState<Entry[]>(() => numbered(savedStack() ?? [{ name: 'home' }]));
  const [toast, setToast] = useState<string | null>(null);
  const [adminFromWelcome, setAdminFromWelcome] = useState(false);
  const [tips, setTips] = useState<string[]>(() => getUi().tips ?? []);
  const stackRef = useRef(stack);
  stackRef.current = stack;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2400);
  }, []);

  // Where each screen in the trail was scrolled to, by visit. A new screen opens at the top; going back returns the
  // student to the spot they left (tester, 21 Dec: an exam opened at the bottom of the next page, because the scroll
  // carried over). Kept in sessionStorage too, in the trail's order, so a trail restored after Android reloads the app
  // still opens where the student left it.
  const spots = useRef<Map<number, Spot>>(new Map());
  const [firstSpot] = useState(() => {
    try {
      const v = JSON.parse(sessionStorage.getItem('cc-spots') ?? '[]') as Spot[];
      if (Array.isArray(v) && v.length === stack.length) stack.forEach((e, i) => { const x = v[i]; if (x && Number.isFinite(x.y)) spots.current.set(e.visit!, { y: x.y, h: Number(x.h) || 0 }); });
    } catch { /* none saved */ }
    return true;
  });
  const keepSpots = (st: Entry[]) => { try { sessionStorage.setItem('cc-spots', JSON.stringify(st.map((e) => spots.current.get(e.visit!) ?? null))); } catch { /* private mode */ } };
  const leave = () => { const e = stackRef.current[stackRef.current.length - 1]; if (e?.visit) spots.current.set(e.visit, { y: window.scrollY, h: document.documentElement.scrollHeight }); };
  const scrollTo = useRef<'top' | 'back' | null>(firstSpot && spots.current.size ? 'back' : null);
  const returning = useRef(false);
  const mainRef = useRef<HTMLElement>(null);
  const go = useCallback((next: (st: Entry[]) => Entry[], how: 'top' | 'back') => {
    if (how === 'top') leave();
    const was = stackRef.current, now = next(was);
    if (now === was) return;
    stackRef.current = now; // two quick taps build on each other
    const kept = new Set(now.map((e) => e.visit));
    for (const e of was) if (e.visit && !kept.has(e.visit)) { forgetVisit(e.visit); spots.current.delete(e.visit); }
    keepSpots(now);
    scrollTo.current = how;
    returning.current = how === 'back';
    setStack(now);
  }, []);
  const startOver = useCallback(() => {
    forgetAllVisits(); spots.current.clear();
    go(() => [{ name: 'home', visit: newVisit(), tab: true }], 'top');
  }, [go]);
  const nav: Nav = useMemo(() => {
    const back = () => {
      if (adminFromWelcome && stackRef.current.length <= 1) { setAdminFromWelcome(false); return; }
      if (stackRef.current.length > 1) go((st) => st.slice(0, -1), 'back');
    };
    return {
      push: (s) => go((st) => pushed(st, s), 'top'),
      back,
      // the student's own Back: close what is open over the page, or undo a jump inside it, before leaving it
      userBack: () => { if (!undoStep()) back(); },
      tab: (s) => go((st) => tabbed(st, s, true), 'top'),
      toast: showToast,
    };
  }, [go, showToast, adminFromWelcome]);
  // The last place the page was scrolled to, for when fresh data redraws the same screen.
  const lastY = useRef(0);
  useEffect(() => {
    const on = () => { lastY.current = window.scrollY; };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const holding = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const how = scrollTo.current;
    scrollTo.current = null;
    holding.current?.(); // a scroll still being put right belongs to the screen before
    holding.current = null;
    const top = stack[stack.length - 1];
    const spot = how === 'back' ? spots.current.get(top.visit!) ?? { y: 0, h: 0 } : how === 'top' ? { y: 0, h: 0 } : { y: lastY.current, h: 0 };
    // The chat opens on its newest message, and puts itself there; coming back to it finds the spot, briefly held.
    if (top.name === 'chat' && how !== 'back') { if (how) window.scrollTo(0, 0); return; }
    if (!hasProfile) return;
    holding.current = holdAt(spot, mainRef.current, top.name === 'chat' ? 500 : undefined);
    lastY.current = spot.y;
  }, [stack, dataVersion]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => holding.current?.(), []);

  // Android back button: go back a screen, or leave the app from the first screen.
  useEffect(() => {
    const sub = CapApp.addListener('backButton', () => {
      if (undoStep()) return;
      if (stackRef.current.length > 1 || adminFromWelcome) nav.back();
      else if (stackRef.current[0].name !== 'home') startOver();
      else void CapApp.exitApp();
    });
    return () => { void sub.then((h) => h.remove()); };
  }, [nav, startOver, adminFromWelcome]);

  // A link from a WhatsApp message (https://<site>/app/...) opens the matching screen, both when it starts the app
  // and when the app is already open. Before sign-up there is nothing to show, so the link is ignored.
  const linkCtx = useRef({ hasProfile, prep: showPrepTab(classLevel) });
  linkCtx.current = { hasProfile, prep: showPrepTab(classLevel) };
  useEffect(() => {
    const open = (url: string | undefined, cold: boolean) => {
      if (!url || !linkCtx.current.hasProfile) return;
      const screens = screensForLink(url, linkCtx.current.prep);
      if (!screens) return;
      go((st) => linked(cold ? null : st, screens), 'top');
    };
    void CapApp.getLaunchUrl().then((r) => open(r?.url, true)).catch(() => {});
    const sub = CapApp.addListener('appUrlOpen', (e) => open(e.url, false));
    return () => { void sub.then((h) => h.remove()); };
  }, [go]);

  // Load live college-finder data for the student's exams; the bundled sample stays in use if this fails.
  useEffect(() => {
    void refreshLive(getState().profile);
  }, [routesKey]);

  // Is everything open to every student, or do the trial and free limits apply? Asked on launch and on coming back.
  useEffect(() => {
    void refreshPremiumOpen();
    const sub = CapApp.addListener('resume', () => { void refreshPremiumOpen(); });
    return () => { void sub.then((h) => h.remove()); };
  }, []);

  // A tapped date reminder opens the page the date comes from.
  useEffect(() => listenForReminderTaps(), []);

  // Keep phone reminders in step with what the student follows.
  useEffect(() => {
    if (!hasProfile) return;
    syncReminders({ ...getState(), follows }).catch(() => showToast('Could not set phone reminders'));
  }, [follows, hasProfile, showToast, dataVersion, season]);

  // Tell the server the student's number, WhatsApp choice and follows, for WhatsApp alerts. Quietly retried on the next change or launch.
  const alertsKeyNow = useStore((x) => (x.profile ? alertsKey(x) : ''));
  const alertsSynced = useStore((x) => x.alertsSynced);
  useEffect(() => {
    if (!alertsKeyNow || alertsKeyNow === alertsSynced) return;
    const t = setTimeout(() => {
      const key = alertsKeyNow;
      void syncAlerts(getState()).then((r) => {
        if (r.ok) setState((x) => ({ ...x, account: r.account, alertsSynced: key }));
      });
    }, 1500);
    return () => clearTimeout(t);
  }, [alertsKeyNow, alertsSynced]);

  // Keep the student's data saved with their account (lib/sync.ts), so a new phone can get it back: load and join on
  // launch, when the app comes back to the front and when the account changes; save a few seconds after a change.
  // Announcements from the counsellor are fetched at the same times and shown as phone notifications; alerts the server
  // sent on WhatsApp or the website, and phone reminders that have shown, go into the Alerts inbox then too (lib/inbox.ts).
  const acctId = useStore((x) => accountOf(x)?.id ?? '');
  const syncSig = useStore((x) => (x.profile ? JSON.stringify([x.profile, x.shortlist, x.follows, x.choices ?? null, x.compare ?? []]) : ''));
  const prepSig = usePrep((p) => JSON.stringify([p.attempts.length, p.attempts[p.attempts.length - 1]?.at ?? '', p.mocks?.length ?? 0, p.exams ?? null, p.examSubjects ?? null, p.reminder ?? null, p.pacing ?? null]));
  useEffect(() => {
    if (!hasProfile) return;
    const fresh = () => { void syncNow({ pull: true }); void fetchAnnouncements(showNow); void fetchServerAlerts(); harvestNow(); };
    fresh();
    const sub = CapApp.addListener('resume', fresh);
    return () => { void sub.then((h) => h.remove()); };
  }, [acctId, hasProfile]);
  useEffect(() => {
    if (!acctId || !syncSig) return;
    const t = setTimeout(() => { void syncNow(); }, 4000);
    return () => clearTimeout(t);
  }, [acctId, syncSig, prepSig]);

  // Remember where the student is, so reopening the app carries on from the same screen.
  useEffect(() => { if (hasProfile) setUi({ stack }); }, [stack, hasProfile]);
  const visit = useMemo(() => ({ id: stack[stack.length - 1].visit ?? 0, back: returning.current }), [stack]);

  const top = stack[stack.length - 1];
  const bar = showsTabs(stack);
  const rootTab = top.name;
  const tip = bar && tips.includes(rootTab) ? TIP[rootTab as TabName] : undefined;
  const dropTip = (name: string) => { const left = tips.filter((t) => t !== name); if (left.length !== tips.length) { setTips(left); setUi({ tips: left }); } };

  // a tab opened by a link inside another screen gets a Back arrow, like any screen
  const navNow = useMemo(() => ({ ...nav, linked: !!top.link && stack.length > 1 }), [nav, top.link, stack.length]);

  let body;
  if (!hasProfile) {
    body = adminFromWelcome && Admin ? staffOnly(Admin) : <Onboarding onAdmin={() => { if (STAFF) setAdminFromWelcome(true); }} onDone={() => { startOver(); setTips(getUi().tips ?? []); }} onRestored={() => { startOver(); setTips([]); showToast('Your saved data is back on this phone'); }} />;
  } else {
    body = (
      <>
        <VisitContext.Provider value={visit}>
          <main ref={mainRef} className={`screen ${bar ? 'fade-in' : 'slide-in no-tabs'}`} key={`${visit.id}-${dataVersion}`}>{render(top)}</main>
        </VisitContext.Provider>
        {tip && (
          <div className="tab-tip" role="status">
            <span>{tip}</span>
            <button className="btn btn-sm" onClick={() => dropTip(rootTab)}>Got it</button>
          </div>
        )}
        {bar && (
          <nav className="tabbar">
            {TABS.map((t) => (
              <button key={t.name} className={`${t.name === 'chat' ? 'tab-mid' : ''}${rootTab === t.name ? ' on' : ''}`.trim()} aria-current={rootTab === t.name ? 'page' : undefined} onClick={() => { dropTip(rootTab); go((st) => tabbed(st, { name: t.name }), 'top'); }}>
                {t.name === 'chat' ? <span className="tab-face"><t.Icon size={24} strokeWidth={2.2} aria-hidden /></span> : <t.Icon size={22} strokeWidth={rootTab === t.name ? 2.4 : 1.8} aria-hidden />}{t.label}
              </button>
            ))}
          </nav>
        )}
      </>
    );
  }

  return (
    <NavContext.Provider value={navNow}>
      <KeepKnown />
      <div className="app">
        {body}
        {toast && <div className="toast" role="status">{toast}</div>}
        <AskHere />
        <KeyboardNote />
      </div>
    </NavContext.Provider>
  );
}
