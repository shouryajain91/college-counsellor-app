import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { App as CapApp } from '@capacitor/app';
import { BookOpenCheck, GraduationCap, House, MessageCircle, NotebookPen, Wallet } from 'lucide-react';
import { NavContext, type Nav, type Screen } from './components/ui';
import { refreshLive, routesKeyFor, useLiveStatus } from './lib/live';
import { listenForReminderTaps, showNow, syncReminders } from './lib/notify';
import { accountOf, fetchAnnouncements, syncNow } from './lib/sync';
import { fetchServerAlerts, harvestNow } from './lib/inbox';
import { alertsKey, syncAlerts } from './lib/alerts';
import { getState, setState, useStore } from './lib/store';
import { getUi, savedStack, setUi } from './lib/ui';
import { screensForLink } from './lib/applink';
import { STAFF } from './lib/staff';
import { About } from './screens/About';
import { Privacy } from './screens/Privacy';
import { Alerts } from './screens/Alerts';
import { Chat } from './screens/Chat';
import { CollegeDetail } from './screens/CollegeDetail';
import { Colleges } from './screens/Colleges';
import { ExamDetail, Exams } from './screens/Exams';
import { Home } from './screens/Home';
import { HomeStories } from './screens/HomeStories';
import { NEW_UX, overlay } from './lib/newUx';
import { Onboarding } from './screens/Onboarding';
import { Paywall } from './screens/Paywall';
import { Profile } from './screens/Profile';
import { Scholarships } from './screens/Scholarships';
import { Saved } from './screens/Saved';
import { Similar } from './screens/Similar';
import { Compare } from './screens/Compare';
import { DomicileCheck } from './screens/DomicileCheck';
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

type TabName = 'home' | 'colleges' | 'exams' | 'scholarships' | 'prep' | 'chat';
const ALL_TABS: { name: TabName; label: string; Icon: typeof House }[] = [
  { name: 'home', label: 'Home', Icon: House },
  { name: 'colleges', label: 'Colleges', Icon: GraduationCap },
  { name: 'exams', label: 'Exams', Icon: NotebookPen },
  { name: 'scholarships', label: 'Scholarships', Icon: Wallet },
  { name: 'prep', label: 'Prep', Icon: BookOpenCheck },
  { name: 'chat', label: 'Counsellor', Icon: MessageCircle },
];

/** Five tabs: Prep takes the place of Scholarships when it shows (Scholarships stays a tile on Home). */
// CC v2: the counsellor is the centre Ask button. Shourya found six items too crowded (21 Dec), so Scholarships moves
// to the menu at the top of Home (and its card on Home): Home, Colleges, Ask, Exams, Prep.
const tabsFor = (prep: boolean) => (NEW_UX
  ? ALL_TABS.filter((t) => t.name !== 'chat' && t.name !== 'scholarships' && (prep || t.name !== 'prep'))
  : ALL_TABS.filter((t) => (prep ? t.name !== 'scholarships' : t.name !== 'prep')));

/** The guide shown once after onboarding, one bottom tab at a time. */
const TOUR: Record<TabName, string> = {
  home: 'Home has your matches, your next exam dates and your saved colleges, all in one place.',
  colleges: 'Colleges shows where you can get in, with your chances. Search any college, even by a short name like DTU.',
  exams: 'Exams has the dates for every exam. Follow one to get reminders before each deadline.',
  scholarships: 'Scholarships lists the schemes you qualify for and how much each one pays.',
  prep: 'Prep has practice questions with full solutions. Do the Daily 10 each day and watch your scores climb.',
  chat: 'Counsellor answers any question about colleges, cutoffs or exams, any time.',
};

function render(s: Screen) {
  switch (s.name) {
    case 'home': return NEW_UX ? <HomeStories /> : <Home />;
    case 'colleges': return <Colleges mode={s.mode} exam={s.exam} fresh={s.fresh} from={s.from} bucket={s.bucket} cluster={s.cluster} />;
    case 'college': return <CollegeDetail id={s.id} from={s.from} />;
    case 'exams': return <Exams />;
    case 'exam': return <ExamDetail exam={s.exam} from={s.from} />;
    case 'scholarships': return <Scholarships from={s.from} />;
    case 'alerts': return <Alerts />;
    case 'chat': return <Chat prompt={s.prompt} from={s.from} college={s.college} />;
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
  }
}

export default function App() {
  const hasProfile = useStore((x) => x.profile != null);
  const classLevel = useStore((x) => x.profile?.classLevel);
  usePrep((x) => x.imported);
  const TABS = tabsFor(showPrepTab(classLevel));
  const follows = useStore((x) => x.follows);
  const routesKey = useStore((x) => routesKeyFor(x.profile));
  const dataVersion = useLiveStatus().version;
  const [stack, setStack] = useState<Screen[]>(() => savedStack() ?? [{ name: 'home' }]);
  const [toast, setToast] = useState<string | null>(null);
  const [adminFromWelcome, setAdminFromWelcome] = useState(false);
  const [tour, setTourState] = useState(() => getUi().tour);
  const setTour = (t: number | 'done') => { setTourState(t); setUi({ tour: t }); };
  const stackRef = useRef(stack);
  stackRef.current = stack;
  const keyRef = useRef(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2400);
  }, []);

  // Where each screen in the stack was scrolled to. A new screen opens at the top; going back returns the student to
  // the spot they left (tester, 21 Dec: an exam opened at the bottom of the next page, because the scroll carried over).
  // Kept in sessionStorage too, so a screen restored after Android reloads the app (the stack is saved) still opens
  // where the student left it.
  const scrolls = useRef<number[]>((() => { try { const v = JSON.parse(sessionStorage.getItem('cc-scrolls') ?? '[]'); return Array.isArray(v) ? v.map(Number) : []; } catch { return []; } })());
  const keepScrolls = () => { try { sessionStorage.setItem('cc-scrolls', JSON.stringify(scrolls.current)); } catch { /* private mode */ } };
  const scrollTo = useRef<'top' | 'restore' | null>(null);
  const nav: Nav = useMemo(() => ({
    push: (s) => { scrolls.current[stackRef.current.length - 1] = window.scrollY; keepScrolls(); scrollTo.current = 'top'; keyRef.current++; setStack((st) => [...st, s]); },
    back: () => {
      if (adminFromWelcome && stackRef.current.length <= 1) { setAdminFromWelcome(false); return; }
      scrollTo.current = 'restore';
      setStack((st) => (st.length > 1 ? st.slice(0, -1) : st));
    },
    tab: (s) => { scrolls.current = []; keepScrolls(); scrollTo.current = 'top'; keyRef.current++; setStack([s]); },
    toast: showToast,
  }), [showToast, adminFromWelcome]);
  useLayoutEffect(() => {
    const how = scrollTo.current;
    scrollTo.current = null;
    if (how === 'top') window.scrollTo(0, 0);
    else if (how === 'restore') {
      const y = scrolls.current[stack.length - 1] ?? 0;
      scrolls.current.length = stack.length;
      keepScrolls();
      // The screen is drawn again from scratch and may still be laying out its data, so keep trying for about a
      // second until the page is tall enough to reach the old spot (persona test, 22 Dec: Back landed at the top).
      let tries = 0;
      const go = () => {
        window.scrollTo(0, y);
        if (Math.abs(window.scrollY - y) > 4 && tries++ < 60) requestAnimationFrame(go);
      };
      go();
    }
  }, [stack]);

  // Android back button: go back a screen, or leave the app from the first screen.
  useEffect(() => {
    const sub = CapApp.addListener('backButton', () => {
      if (overlay.close) { overlay.close(); return; }
      if (stackRef.current.length > 1 || adminFromWelcome) nav.back();
      else if (stackRef.current[0].name !== 'home') nav.tab({ name: 'home' });
      else void CapApp.exitApp();
    });
    return () => { void sub.then((h) => h.remove()); };
  }, [nav, adminFromWelcome]);

  // A link from a WhatsApp message (https://<site>/app/...) opens the matching screen, both when it starts the app
  // and when the app is already open. Before sign-up there is nothing to show, so the link is ignored.
  const linkCtx = useRef({ hasProfile, prep: TABS.some((t) => t.name === 'prep') });
  linkCtx.current = { hasProfile, prep: TABS.some((t) => t.name === 'prep') };
  useEffect(() => {
    const open = (url?: string) => {
      if (!url || !linkCtx.current.hasProfile) return;
      const screens = screensForLink(url, linkCtx.current.prep);
      if (screens) { scrolls.current = []; scrollTo.current = 'top'; keyRef.current++; setStack(screens); }
    };
    void CapApp.getLaunchUrl().then((r) => open(r?.url)).catch(() => {});
    const sub = CapApp.addListener('appUrlOpen', (e) => open(e.url));
    return () => { void sub.then((h) => h.remove()); };
  }, []);

  // Load live college-finder data for the student's exams; the bundled sample stays in use if this fails.
  useEffect(() => {
    void refreshLive(getState().profile);
  }, [routesKey]);

  // A tapped date reminder opens the page the date comes from.
  useEffect(() => listenForReminderTaps(), []);

  // Keep phone reminders in step with what the student follows.
  useEffect(() => {
    if (!hasProfile) return;
    syncReminders({ ...getState(), follows }).catch(() => showToast('Could not set phone reminders'));
  }, [follows, hasProfile, showToast, dataVersion]);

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

  const top = stack[stack.length - 1];
  const rootTab = stack[0].name;

  let body;
  if (!hasProfile) {
    body = adminFromWelcome && Admin ? staffOnly(Admin) : <Onboarding onAdmin={() => { if (STAFF) setAdminFromWelcome(true); }} onDone={() => { keyRef.current++; setStack([{ name: 'home' }]); setTour(0); }} onRestored={() => { keyRef.current++; setStack([{ name: 'home' }]); setTour('done'); showToast('Your saved data is back on this phone'); }} />;
  } else {
    body = (
      <>
        <main className={`screen ${stack.length > 1 ? 'slide-in' : 'fade-in'}`} key={`${stack.length}-${keyRef.current}-${dataVersion}`}>{render(top)}</main>
        {stack.length === 1 && typeof tour === 'number' && tour < TABS.length && (
          <div className="tour" role="dialog" aria-label="How the app works">
            <div className="tour-bubble" style={{ ['--tour-x' as string]: `${(tour + (NEW_UX && tour >= 2 ? 1 : 0) + 0.5) * (100 / (TABS.length + (NEW_UX ? 1 : 0)))}%` }}>
              <small>{tour + 1} of {TABS.length}</small>
              <p>{TOUR[TABS[tour].name]}</p>
              <div className="tour-actions">
                <button className="link small" onClick={() => { setTour('done'); nav.tab({ name: 'home' }); }}>Skip</button>
                <button className="btn btn-primary btn-sm" onClick={() => {
                  const next = tour + 1;
                  if (next >= TABS.length) { setTour('done'); nav.tab({ name: 'home' }); } else { setTour(next); nav.tab({ name: TABS[next].name }); }
                }}>{tour + 1 >= TABS.length ? 'Got it' : 'Next'}</button>
              </div>
            </div>
          </div>
        )}
        {stack.length === 1 && (
          <nav className="tabbar">
            {TABS.map((t, i) => [
              <button key={t.name} className={`${rootTab === t.name ? 'on' : ''}${typeof tour === 'number' && tour === i ? ' tour-hl' : ''}`} onClick={() => nav.tab({ name: t.name })}>
                <t.Icon size={22} strokeWidth={rootTab === t.name ? 2.4 : 1.8} aria-hidden />{t.label}
              </button>,
              // New look: the counsellor is a raised Ask button in the middle of the bar, not a tab of its own.
              NEW_UX && i === (TABS.length >= 5 ? 2 : 1) ? <button key="ask" className={`ux-ask${rootTab === 'chat' ? ' on' : ''}`} aria-label="Ask the counsellor" onClick={() => nav.tab({ name: 'chat' })}><span><MessageCircle size={24} strokeWidth={2.2} aria-hidden /></span>Ask</button> : null,
            ])}
          </nav>
        )}
      </>
    );
  }

  return (
    <NavContext.Provider value={nav}>
      <div className={`app${NEW_UX ? ' ux2' : ''}`}>
        {body}
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>
    </NavContext.Provider>
  );
}
