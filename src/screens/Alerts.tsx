import { useEffect, useState } from 'react';
import { BellRing, CalendarDays, Inbox, Megaphone, MessageCircle } from 'lucide-react';
import { Badge, Card, Empty, Section, SourceLink, TopBar, useNav } from '../components/ui';
import { data } from '../lib/data';
import { toggleFollow } from '../lib/follow';
import { EVENT_KIND, fmtShort, relDays, sureTag } from '../lib/format';
import { followedTimeline, isNative, plannedReminders } from '../lib/notify';
import { planStatus } from '../lib/plan';
import { setState, useStore } from '../lib/store';
import { ALERTS_QUESTION, validPhone } from './questions';
import { EditSheet } from '../components/EditSheet';
import { openExternal } from '../lib/sources';
import { shortName } from '../lib/names';
import { roundTag, schemeName } from '../lib/scholarships';
import { joinYear } from '../lib/season';
import { markInboxRead, screenFor, screenLabel, viaTags } from '../lib/inbox';
import { getUi, setUi } from '../lib/ui';
import type { InboxItem, Scholarship } from '../lib/types';

const KIND_ICON = { admin: Megaphone, alert: BellRing, followup: MessageCircle, reminder: CalendarDays, app: Inbox } as const;
const whenText = (at: string) => new Date(at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function Alerts() {
  const nav = useNav();
  const s = useStore((x) => x);
  const st = planStatus(s);
  // The number is asked for in a sheet over this screen; its WhatsApp box turns the alerts on.
  const [addPhone, setAddPhone] = useState(false);
  const items = followedTimeline(s);
  const schemes = (s.follows.scholarships ?? []).map((id) => data.scholarships.find((x) => x.id === id)).filter((x): x is Scholarship => !!x);
  const season = joinYear(s.profile);
  const count = s.follows.exams.length + s.follows.colleges.length + schemes.length;
  const reminders = plannedReminders(items).length;
  // Unread messages open the inbox; otherwise the tab last open, so Back from a screen a message opened returns here.
  const [tab, setTabNow] = useState<'dates' | 'inbox'>(s.inbox.some((i) => !i.read) ? 'inbox' : getUi().alertsTab ?? 'dates');
  const setTab = (t: 'dates' | 'inbox') => { setTabNow(t); setUi({ alertsTab: t }); };
  // what was unread when the screen opened keeps a New tag while the student is here
  const [fresh] = useState(() => new Set(s.inbox.filter((i) => !i.read).map((i) => i.id)));

  useEffect(() => {
    if (tab === 'inbox') { setUi({ alertsTab: 'inbox' }); void markInboxRead(); }
  }, [tab, s.inbox.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const unread = s.inbox.filter((i) => !i.read).length;
  return (
    <>
      <TopBar title="Alerts" back />
      <div className="page">
        <div className="seg">
          <button className={tab === 'dates' ? 'on' : ''} onClick={() => setTab('dates')}><CalendarDays size={15} /> My dates</button>
          <button className={tab === 'inbox' ? 'on' : ''} onClick={() => setTab('inbox')}><Inbox size={15} /> Inbox{unread ? ` (${unread})` : ''}</button>
        </div>

        {tab === 'dates' && (
          <>
            <Section title="Following">
              {count === 0 && <Empty icon={<BellRing size={28} />}>Tap "Get alerts" on any exam, college or scholarship to follow it.</Empty>}
              {count > 0 && (
                <div className="card">
                  {s.follows.exams.map((e) => (
                    <div className="follow-row" key={e}>
                      <button className="link" onClick={() => nav.push({ name: 'exam', exam: e })}>{e}</button>
                      <button className="btn btn-ghost btn-sm" onClick={() => { toggleFollow('exams', e); nav.toast(`Alerts off for ${e}`); }}>Stop alerts</button>
                    </div>
                  ))}
                  {s.follows.colleges.map((id) => {
                    const c = data.colleges.find((x) => x.id === id);
                    return c ? (
                      <div className="follow-row" key={id}>
                        <button className="link" onClick={() => nav.push({ name: 'college', id })}>{shortName(c)}</button>
                        <button className="btn btn-ghost btn-sm" onClick={() => { toggleFollow('colleges', id); nav.toast(`Alerts off for ${shortName(c)}`); }}>Stop alerts</button>
                      </div>
                    ) : null;
                  })}
                  {schemes.map((x) => (
                    <div className="follow-row" key={`s${x.id}`}>
                      <button className="link" onClick={() => nav.push({ name: 'scholarships', scheme: x.id, from: 'alerts' })}>{schemeName(x)}<small className="fr-tag">{roundTag(x, new Date(), season).text}</small></button>
                      <button className="btn btn-ghost btn-sm" onClick={() => { toggleFollow('scholarships', x.id); nav.toast('Alerts off for this scholarship'); }}>Stop alerts</button>
                    </div>
                  ))}
                </div>
              )}
              {st.tier === 'free' && <p className="muted small">Free plan: {s.settings.freeAlerts} follows. {st.alertsLeft} left.</p>}
              <p className="muted small">
                {isNative() ? `${reminders} phone reminders set, at 9 AM the day before and on the day.` : 'Phone reminders work in the Android app. Here you see them in this list.'}
              </p>
              <label className="toggle">
                <span>WhatsApp alerts{s.profile?.phone && validPhone(s.profile.phone) ? ` to +91 ${s.profile.phone.replace(/\D/g, '').slice(-10)}` : ''}</span>
                <input type="checkbox" checked={!!s.profile?.whatsapp} onChange={(e) => {
                  if (e.target.checked && !validPhone(s.profile?.phone)) { setAddPhone(true); return; }
                  setState((x) => ({ ...x, profile: x.profile ? { ...x.profile, whatsapp: e.target.checked, whatsappAt: e.target.checked ? new Date().toISOString() : undefined } : x.profile }));
                }} />
              </label>
              {s.profile?.whatsapp && <p className="muted small">By turning this on you agree to get these alerts on WhatsApp. Reply STOP there any time to stop them.</p>}
            </Section>
            <Section title="Coming up">
              {items.length === 0 && <Empty icon={<CalendarDays size={28} />}>Nothing coming up for what you follow.</Empty>}
              {items.length > 0 && <div className="card timeline">{items.map((i) => (
                <div className="tl-row" key={i.key}>
                  <div className="tl-date"><strong>{fmtShort(i.date)}</strong><small>{i.scholarship != null && Date.parse(i.date) - Date.now() > 90 * 864e5 ? i.date.slice(0, 4) : relDays(i.date)}</small></div>
                  <div className="tl-body">
                    {i.scholarship != null ? <button type="button" className="link tl-scheme" onClick={() => nav.push({ name: 'scholarships', scheme: i.scholarship, from: 'alerts' })}>{i.title}</button> : <span>{i.title}</span>}
                    {i.scholarship != null ? <small className="muted">Scholarship{i.conf !== 'exact' && <em className="sd-tent">Tentative</em>}</small> : <small className="muted">{EVENT_KIND[i.kind] ?? i.kind}{sureTag(i.conf)}{i.why ? ` · ${i.why}` : ''}</small>}
                    <SourceLink url={i.source} />
                  </div>
                </div>
              ))}</div>}
            </Section>
            {s.follows.exams.length > 0 && (
              <button className="link small" onClick={() => { s.follows.exams.forEach((e) => toggleFollow('exams', e)); nav.toast('Stopped following all exams'); }}>Stop following all exams</button>
            )}
          </>
        )}

        {tab === 'inbox' && (
          <>
            {s.inbox.length === 0 && <Empty icon={<Inbox size={28} />}>No messages yet. Every alert we send you, on WhatsApp, the website or this phone, and announcements from your counsellor show here.</Empty>}
            {s.inbox.map((m) => <InboxCard key={m.id} m={m} isNew={fresh.has(m.id)} />)}
          </>
        )}
      </div>
      <EditSheet q={addPhone ? ALERTS_QUESTION : null} onClose={() => setAddPhone(false)} onSaved={() => nav.toast('WhatsApp alerts are on')} />
    </>
  );
}

/** One inbox message: what it says, when, where it was sent, and buttons for the page or app screen it is about. */
function InboxCard({ m, isNew }: { m: InboxItem; isNew: boolean }) {
  const nav = useNav();
  const Icon = KIND_ICON[m.from] ?? Inbox;
  const tags = viaTags(m);
  const screen = screenFor(m);
  return (
    <Card className="inbox-card">
      <div className="college-top"><span className="ic-row"><Icon size={16} /><strong>{m.title}</strong></span>{isNew && <Badge tone="blue">New</Badge>}</div>
      {m.body && <span>{m.body}</span>}
      {screen && <button className="link small" onClick={() => nav.push(screen)}>{screenLabel(screen)}</button>}
      {m.link && <button className="link small" onClick={() => openExternal(m.link!)}>{m.from === 'admin' ? 'Open the link' : 'Open the source page'}</button>}
      <small className="muted">{whenText(m.at)}{tags.length ? ` · ${tags.join(', ')}` : ''}</small>
    </Card>
  );
}
