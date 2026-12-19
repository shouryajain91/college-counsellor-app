import { useEffect, useSyncExternalStore } from 'react';
import { Card, TopBar, useNav } from '../components/ui';
import { openExternal } from '../lib/sources';
import { APK_URL, APP_BUILD, applyUpdateNow, checkForUpdate, getUpdateStatus, subscribeUpdates, type UpdateStatus } from '../lib/updates';

const time = (at?: number) => (at ? new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

/** What the student sees about their copy of the app and the newest one. */
export function updateLine(s: UpdateStatus): string {
  switch (s.result) {
    case 'checking': return 'Checking for updates…';
    case 'none': return `You have the newest version.${s.checkedAt ? ` Checked at ${time(s.checkedAt)}.` : ''}`;
    case 'queued': return `Build ${s.nextBuild} is downloaded and ready to install.`;
    case 'apk': return `Build ${s.nextBuild} needs the new app to be installed from the download.`;
    case 'failed': return "Couldn't check for updates. Check your internet and try again.";
    case 'web': return 'Updates install in the Android app.';
    default: return 'Not checked yet.';
  }
}

/** About this app: open to every student, admin or not. */
export function About() {
  const nav = useNav();
  const s = useSyncExternalStore(subscribeUpdates, getUpdateStatus, getUpdateStatus);

  useEffect(() => {
    const now = getUpdateStatus();
    if (now.result !== 'checking' && now.result !== 'queued') void checkForUpdate();
  }, []);

  const install = () => {
    void applyUpdateNow().then((ok) => { if (!ok) nav.toast('It installs by itself the next time you open the app'); });
  };

  return (
    <>
      <TopBar title="About this app" back />
      <div className="page">
        <Card>
          <h3>College Counsellor</h3>
          <p className="muted">Build {APP_BUILD || 'dev'}{s.native ? ` · App version ${s.native}` : ''}</p>
        </Card>

        <Card className="about-update">
          <p>{updateLine(s)}</p>
          {s.result === 'queued' && (
            <>
              <button className="btn btn-primary btn-block" onClick={install}>Install now</button>
              <p className="fine">The app restarts for a moment. If you skip this, it installs by itself the next time you open the app.</p>
            </>
          )}
          {s.result === 'apk' && (
            <button className="btn btn-primary btn-block" onClick={() => openExternal(APK_URL)}>Download the new app</button>
          )}
          {s.result !== 'queued' && s.result !== 'web' && (
            <button className="btn btn-soft btn-block" disabled={s.result === 'checking'} onClick={() => void checkForUpdate()}>
              {s.result === 'checking' ? 'Checking…' : 'Check for updates'}
            </button>
          )}
        </Card>

        <button className="btn btn-ghost btn-block" onClick={() => nav.push({ name: 'privacy' })}>Privacy: where your details go</button>
      </div>
    </>
  );
}
