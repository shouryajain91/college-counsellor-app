import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App as CapApp } from '@capacitor/app';
import { GraduationCap, House, MessageCircle, NotebookPen, Wallet } from 'lucide-react';
import { NavContext, type Nav, type Screen } from './components/ui';
import { refreshLive, routesKeyFor, useLiveStatus } from './lib/live';
import { syncReminders } from './lib/notify';
import { alertsKey, syncAlerts } from './lib/alerts';
import { getState, setState, useStore } from './lib/store';
import { savedStack, setUi } from './lib/ui';
import { Admin } from './screens/Admin';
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

const TABS: { name: 'home' | 'colleges' | 'exams' | 'scholarships' | 'chat'; label: string; Icon: typeof House }[] = [
  { name: 'home', label: 'Home', Icon: House },
  { name: 'colleges', label: 'Colleges', Icon: GraduationCap },
  { name: 'exams', label: 'Exams', Icon: NotebookPen },
  { name: 'scholarships', label: 'Scholarships', Icon: Wallet },
  { name: 'chat', label: 'Counsellor', Icon: MessageCircle },
];

function render(s: Screen) {
  switch (s.name) {
    case 'home': return <Home />;
    case 'colleges': return <Colleges mode={s.mode} exam={s.exam} fresh={s.fresh} />;
    case 'college': return <CollegeDetail id={s.id} />;
    case 'exams': return <Exams />;
    case 'exam': return <ExamDetail exam={s.exam} />;
    case 'scholarships': return <Scholarships />;
    case 'alerts': return <Alerts />;
    case 'chat': return <Chat prompt={s.prompt} />;
    case 'profile': return <Profile />;
    case 'paywall': return <Paywall reason={s.reason} />;
    case 'admin': return <Admin />;
  }
}

export default function App() {
  const hasProfile = useStore((x) => x.profile != null);
  const follows = useStore((x) => x.follows);
  const routesKey = useStore((x) => routesKeyFor(x.profile));
  const dataVersion = useLiveStatus().version;
  const [stack, setStack] = useState<Screen[]>(() => savedStack() ?? [{ name: 'home' }]);
  const [toast, setToast] = useState<string | null>(null);
  const [adminFromWelcome, setAdminFromWelcome] = useState(false);
  const stackRef = useRef(stack);
  stackRef.current = stack;
  const keyRef = useRef(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2400);
  }, []);

  const nav: Nav = useMemo(() => ({
    push: (s) => { keyRef.current++; setStack((st) => [...st, s]); },
    back: () => {
      if (adminFromWelcome && stackRef.current.length <= 1) { setAdminFromWelcome(false); return; }
      setStack((st) => (st.length > 1 ? st.slice(0, -1) : st));
    },
    tab: (s) => { keyRef.current++; setStack([s]); },
    toast: showToast,
  }), [showToast, adminFromWelcome]);

  // Android back button: go back a screen, or leave the app from the first screen.
  useEffect(() => {
    const sub = CapApp.addListener('backButton', () => {
      if (stackRef.current.length > 1 || adminFromWelcome) nav.back();
      else if (stackRef.current[0].name !== 'home') nav.tab({ name: 'home' });
      else void CapApp.exitApp();
    });
    return () => { void sub.then((h) => h.remove()); };
  }, [nav, adminFromWelcome]);

  // Load live college-finder data for the student's exams; the bundled sample stays in use if this fails.
  useEffect(() => {
    void refreshLive(getState().profile);
  }, [routesKey]);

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

  // Remember where the student is, so reopening the app carries on from the same screen.
  useEffect(() => { if (hasProfile) setUi({ stack }); }, [stack, hasProfile]);

  const top = stack[stack.length - 1];
  const rootTab = stack[0].name;

  let body;
  if (!hasProfile) {
    body = adminFromWelcome ? <Admin /> : <Onboarding onAdmin={() => setAdminFromWelcome(true)} onDone={() => { keyRef.current++; setStack([{ name: 'colleges', mode: 'foryou', fresh: true }]); }} />;
  } else {
    body = (
      <>
        <main className={`screen ${stack.length > 1 ? 'slide-in' : 'fade-in'}`} key={`${stack.length}-${keyRef.current}-${dataVersion}`}>{render(top)}</main>
        {stack.length === 1 && (
          <nav className="tabbar">
            {TABS.map((t) => (
              <button key={t.name} className={rootTab === t.name ? 'on' : ''} onClick={() => nav.tab({ name: t.name })}>
                <t.Icon size={22} strokeWidth={rootTab === t.name ? 2.4 : 1.8} aria-hidden />{t.label}
              </button>
            ))}
          </nav>
        )}
      </>
    );
  }

  return (
    <NavContext.Provider value={nav}>
      <div className="app">
        {body}
        {toast && <div className="toast" role="status">{toast}</div>}
      </div>
    </NavContext.Provider>
  );
}
