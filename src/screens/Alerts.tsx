import { useEffect, useState } from 'react';
import { BellRing, CalendarDays, Inbox, Megaphone } from 'lucide-react';
import { Badge, Card, Empty, Section, SourceLink, TopBar, useNav } from '../components/ui';
import { data } from '../lib/data';
import { toggleFollow } from '../lib/follow';
import { EVENT_KIND, fmtShort, relDays } from '../lib/format';
import { followedTimeline, isNative, plannedReminders } from '../lib/notify';
import { planStatus } from '../lib/plan';
import { setState, useStore } from '../lib/store';
import { validPhone } from './questions';
import { openExternal } from '../lib/sources';
import { shortName } from '../lib/names';

export function Alerts() {
  const nav = useNav();
  const s = useStore((x) => x);
  const st = planStatus(s);
  const items = followedTimeline(s);
  const reminders = plannedReminders(items).length;
  const [tab, setTab] = useState<'dates' | 'inbox'>(s.inbox.some((i) => !i.read) ? 'inbox' : 'dates');

  useEffect(() => {
    if (tab === 'inbox' && s.inbox.some((i) => !i.read)) setState((x) => ({ ...x, inbox: x.inbox.map((i) => ({ ...i, read: true })) }));
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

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
              {s.follows.exams.length + s.follows.colleges.length === 0 && <Empty icon={<BellRing size={28} />}>Tap "Get alerts" on any exam or college to follow it.</Empty>}
              {s.follows.exams.length + s.follows.colleges.length > 0 && (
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
                </div>
              )}
              {st.tier === 'free' && <p className="muted small">Free plan: {s.settings.freeAlerts} follows. {st.alertsLeft} left.</p>}
              <p className="muted small">
                {isNative() ? `${reminders} phone reminders set, at 9 AM the day before and on the day.` : 'Phone reminders work in the Android app. Here you see them in this list.'}
              </p>
              <label className="toggle">
                <span>WhatsApp alerts{s.profile?.phone && validPhone(s.profile.phone) ? ` to +91 ${s.profile.phone.replace(/\D/g, '').slice(-10)}` : ''}</span>
                <input type="checkbox" checked={!!s.profile?.whatsapp} onChange={(e) => {
                  if (e.target.checked && !validPhone(s.profile?.phone)) { nav.push({ name: 'profile', why: 'Add your mobile number to get WhatsApp alerts. You come back here once it is saved.' }); return; }
                  setState((x) => ({ ...x, profile: x.profile ? { ...x.profile, whatsapp: e.target.checked, whatsappAt: e.target.checked ? new Date().toISOString() : undefined } : x.profile }));
                }} />
              </label>
              {s.profile?.whatsapp && <p className="muted small">By turning this on you agree to get these alerts on WhatsApp. Reply STOP there any time to stop them.</p>}
            </Section>
            <Section title="Coming up">
              {items.length === 0 && <Empty icon={<CalendarDays size={28} />}>Nothing coming up for what you follow.</Empty>}
              {items.length > 0 && <div className="card timeline">{items.map((i) => (
                <div className="tl-row" key={i.key}>
                  <div className="tl-date"><strong>{fmtShort(i.date)}</strong><small>{relDays(i.date)}</small></div>
                  <div className="tl-body">
                    <span>{i.title}</span>
                    <small className="muted">{EVENT_KIND[i.kind] ?? i.kind}{i.conf !== 'exact' ? ' · expected' : ''}{i.why ? ` · ${i.why}` : ''}</small>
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
            {s.inbox.length === 0 && <Empty icon={<Inbox size={28} />}>No messages yet. Announcements from your counsellor show here.</Empty>}
            {s.inbox.map((m) => (
              <Card key={m.id} className="inbox-card">
                <div className="college-top"><span className="ic-row"><Megaphone size={16} /><strong>{m.title}</strong></span>{m.from === 'admin' && <Badge tone="purple">Counsellor</Badge>}</div>
                <span>{m.body}</span>
                {m.link && <button className="link small" onClick={() => openExternal(m.link!)}>Open the link</button>}
                <small className="muted">{new Date(m.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small>
              </Card>
            ))}
          </>
        )}
      </div>
    </>
  );
}
