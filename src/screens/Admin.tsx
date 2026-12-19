import { useState } from 'react';
import { Card, Field, Section, TopBar, useNav } from '../components/ui';
import { data } from '../lib/data';
import { APP_BUILD, checkForUpdate } from '../lib/updates';
import { dataSourceLine, getLiveStatus, refreshLive, useLiveStatus } from '../lib/live';
import { uid } from '../lib/format';
import { showNow } from '../lib/notify';
import { getState, setState, useStore } from '../lib/store';
import { getUi, setUi, tryAdminPin } from '../lib/ui';
import { openExternal } from '../lib/sources';
import { ADMIN_PANEL_URL } from './ServerAdmin';
import { getAdminPassword, sendAnnouncement } from '../lib/review';
import type { PlanSettings } from '../lib/types';

/** The PIN for the admin screen in a staff copy of the app. The students' app has no admin screen at all (lib/staff.ts). */
const STAFF_PIN = '2468';

const NUM_FIELDS: [keyof PlanSettings, string][] = [
  ['trialDays', 'Free trial length (days)'],
  ['freeSearchesPerDay', 'Free searches a day'],
  ['freeChatsPerDay', 'Free chats a day'],
  ['freeAlerts', 'Free follows (exams + colleges)'],
  ['priceMonthly', 'Monthly price (₹)'],
  ['priceYearly', 'Yearly price (₹)'],
];

export function Admin() {
  const nav = useNav();
  const live = useLiveStatus();
  const settings = useStore((x) => x.settings);
  const [pin, setPin] = useState('');
  // A phone where the PIN was already entered opens straight in; the server panel still asks for its own password.
  const [ok, setOk] = useState(() => !!getUi().adminUnlocked);
  const [draft, setDraft] = useState<PlanSettings>(settings);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [link, setLink] = useState('');
  const [toStream, setToStream] = useState('');
  const [toClass, setToClass] = useState('');
  const [sending, setSending] = useState(false);
  const linkOk = !link.trim() || /^https:\/\/\S+$/.test(link.trim());

  if (!ok) {
    return (
      <>
        <TopBar title="Admin" back />
        <div className="page">
          <p className="muted">Enter the admin PIN.</p>
          <Field label="PIN"><input inputMode="numeric" type="password" value={pin} onChange={(e) => setPin(e.target.value)} /></Field>
          <button className="btn btn-primary btn-block" disabled={!pin} onClick={() => {
            const r = tryAdminPin(pin, STAFF_PIN);
            setPin('');
            if (r.result === 'ok') setOk(true);
            else if (r.result === 'wrong') nav.toast(`Wrong PIN. ${r.left} ${r.left === 1 ? 'try' : 'tries'} left`);
            else nav.toast(`Too many wrong tries. Try again in ${r.minutes} minutes`);
          }}>Open admin</button>
          <p className="fine">This PIN opens the admin screen on this phone. The admin panel inside it also asks for the server admin password.</p>
        </div>
      </>
    );
  }

  // With the server admin password on this phone, an announcement goes to every student's app; without it, only here.
  const toServer = !!getAdminPassword();
  const broadcast = async () => {
    if (!title.trim() || !body.trim() || !linkOk) return;
    const a = { title: title.trim(), body: body.trim(), link: link.trim() || undefined, audience: { streams: toStream ? [toStream] : [], classes: toClass ? [toClass] : [] } };
    if (toServer) {
      setSending(true);
      const r = await sendAnnouncement(a);
      setSending(false);
      if (!r.ok) { nav.toast(`Not sent: ${r.error}`); return; }
      nav.toast('Sent. Students get it the next time they open the app');
    } else {
      setState((x) => ({ ...x, inbox: [{ id: uid(), at: new Date().toISOString(), title: a.title, body: a.body, from: 'admin' as const, ...(a.link ? { link: a.link } : {}) }, ...x.inbox] }));
      void showNow(a.title, a.body);
      nav.toast('Sent to the inbox on this phone only');
    }
    setTitle(''); setBody(''); setLink('');
  };

  return (
    <>
      <TopBar title="Admin" back />
      <div className="page">
        <Section title="Waiting for your OK">
          <p className="muted small">Exam alerts before they go to students, and new exam dates and college facts. Send, approve or skip each one here.</p>
          <button className="btn btn-primary btn-block" onClick={() => nav.push({ name: 'review' })}>Review alerts and updates</button>
        </Section>

        <Section title="Admin panel">
          <p className="muted small">Alerts waiting for your OK, WhatsApp templates, API credits, the chat model and students. It asks for the server admin password the first time.</p>
          <button className="btn btn-primary btn-block" onClick={() => openExternal(ADMIN_PANEL_URL)}>Open admin panel</button>
          <button className="btn btn-ghost btn-block" onClick={() => nav.push({ name: 'serverAdmin' })}>Open it inside the app</button>
          <p className="fine">The admin panel opens in your phone's browser. Opening it inside the app needs the latest app file (APK) installed.</p>
          <button className="btn btn-ghost btn-block" onClick={() => { setUi({ adminUnlocked: false }); nav.toast('Admin hidden on this phone'); nav.back(); }}>Hide admin on this phone</button>
          <p className="fine">Only staff copies of the app have admin; the students' app has none. To open it again, tap Admin at the bottom of My profile, then enter the PIN.</p>
        </Section>

        <Section title="Question bank">
          <p className="muted small">Check a test prep question file and load it onto this phone to try the Prep tab.</p>
          <button className="btn btn-soft btn-block" onClick={() => nav.push({ name: 'prepImport' })}>Open question bank</button>
        </Section>

        <Section title="Data in the app">
          <div className="kpis">
            <div><strong>{data.colleges.length}</strong><small>Colleges</small></div>
            <div><strong>{data.exams.length}</strong><small>Exams</small></div>
            <div><strong>{data.scholarships.length}</strong><small>Scholarships</small></div>
          </div>
          <p className="muted small">{data.cutoffs.length} cutoff rows and {data.events.length} dates. {dataSourceLine(live)}</p>
          <button className="btn btn-soft btn-block" disabled={live.loading} onClick={() => {
            const before = live.at;
            void refreshLive(getState().profile, { force: true }).then(() => {
              nav.toast(getLiveStatus().at !== before ? 'Live data updated' : 'Could not reach college-finder');
            });
          }}>{live.loading ? 'Getting live data' : 'Refresh live data'}</button>
          <p className="muted small">App build {APP_BUILD || 'dev'}. New builds install themselves the next time the app is opened.</p>
          <button className="btn btn-soft btn-block" onClick={() => {
            void checkForUpdate().then((r) => nav.toast(
              r === 'queued' ? 'Update downloaded. It applies the next time the app opens' : r === 'none' ? 'This is the newest build' : r === 'web' ? 'Updates apply in the Android app' : r === 'apk' ? 'The newest build needs the new app. Open About this app to download it' : 'Could not check for updates',
            ));
          }}>Check for app update</button>
        </Section>

        <Section title="Freemium settings">
          {NUM_FIELDS.map(([k, label]) => (
            <Field key={k} label={label}>
              <input type="number" min={0} value={String(draft[k])} onChange={(e) => setDraft({ ...draft, [k]: Math.max(0, Number(e.target.value) || 0) })} />
            </Field>
          ))}
          <button className="btn btn-primary btn-block" onClick={() => { setState((x) => ({ ...x, settings: draft })); nav.toast('Settings saved'); }}>Save settings</button>
        </Section>

        <Section title="Send an announcement">
          <Field label="Title"><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="JoSAA round 2 results are out" /></Field>
          <Field label="Message"><textarea rows={3} value={body} onChange={(e) => setBody(e.target.value)} /></Field>
          <Field label="Link (optional, starts with https://)"><input inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://josaa.nic.in" /></Field>
          {toServer && (
            <>
              <Field label="Stream"><select value={toStream} onChange={(e) => setToStream(e.target.value)}>
                <option value="">All streams</option>
                {['Engineering', 'Medical', 'Design', 'Law', 'Sciences', 'Commerce'].map((x) => <option key={x} value={x}>{x}</option>)}
              </select></Field>
              <Field label="Class"><select value={toClass} onChange={(e) => setToClass(e.target.value)}>
                <option value="">All classes</option><option value="11">Class 11</option><option value="12">Class 12</option><option value="other">Finished class 12</option>
              </select></Field>
            </>
          )}
          {!linkOk && <p className="muted small">The link must start with https://</p>}
          <button className="btn btn-primary btn-block" disabled={sending || !title.trim() || !body.trim() || !linkOk} onClick={() => void broadcast()}>{sending ? 'Sending' : toServer ? 'Send to students' : 'Send to this phone'}</button>
          <Card><small className="muted">{toServer
            ? 'Goes to every student in the stream and class you picked. Their app shows it in Alerts and as a phone notification the next time it opens or comes back to the front.'
            : 'The server admin password is not saved on this phone, so this reaches only this phone. Enter it once in "Review alerts and updates" above to send to every student.'}</small></Card>
        </Section>

        <Section title="Testing">
          <button className="btn btn-soft btn-block" onClick={() => { setState((x) => ({ ...x, plan: { ...x.plan, installedAt: new Date(Date.now() - 30 * 86400000).toISOString(), premiumUntil: null, premiumKind: null } })); nav.toast('Trial ended, now on the free plan'); }}>End my trial (see the free plan)</button>
          <button className="btn btn-soft btn-block" onClick={() => { setState((x) => ({ ...x, plan: { ...x.plan, installedAt: new Date().toISOString(), premiumUntil: null, premiumKind: null, usage: { ...x.plan.usage, searches: 0, chats: 0 } } })); nav.toast('Trial restarted'); }}>Restart my trial</button>
        </Section>
      </div>
    </>
  );
}
