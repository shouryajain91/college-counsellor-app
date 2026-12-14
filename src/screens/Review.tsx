import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Badge, Card, Empty, Field, TopBar, useNav } from '../components/ui';
import { openExternal } from '../lib/sources';
import { alertKind, decide, decideAlert, foundBy, getAdminPassword, listAlerts, listPending, ReviewError, setAdminPassword, showValue, whatChanges, type AlertGroup, type Proposal } from '../lib/review';

type Done = { applied: boolean; alerted: number | null } | { error: string };

/** Everything waiting for the admin's OK: exam and college alerts before they reach students (the website's admin
 *  page) and data updates (the website's data admin page). */
export function Review() {
  const nav = useNav();
  const [pw, setPw] = useState(getAdminPassword());
  const [typed, setTyped] = useState('');
  const [items, setItems] = useState<Proposal[] | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [done, setDone] = useState<Record<number, Done>>({});
  const [alerts, setAlerts] = useState<AlertGroup[] | null>(null);
  const [sent, setSent] = useState<Record<number, { sentTo: number | null; skipped: boolean } | { error: string }>>({});

  const load = async () => {
    setLoading(true); setErr('');
    try {
      const [a, p] = await Promise.all([listAlerts(), listPending()]);
      setAlerts(a); setItems(p); setDone({}); setSent({});
    }
    catch (e) {
      const x = e as ReviewError;
      if (x.kind === 'password') { setAdminPassword(''); setPw(''); }
      setErr(x.message);
    } finally { setLoading(false); }
  };
  useEffect(() => { if (pw) void load(); }, [pw]); // eslint-disable-line react-hooks/exhaustive-deps

  const act = async (p: Proposal, approve: boolean) => {
    setBusy(p.id);
    const r = await decide(p.id, approve);
    setBusy(null);
    setDone((d) => ({ ...d, [p.id]: r.ok ? { applied: r.applied, alerted: r.alerted } : { error: r.error } }));
    if (r.ok) nav.toast(r.applied ? 'Approved' : 'Skipped');
  };

  const actAlert = async (a: AlertGroup, send: boolean) => {
    setBusy(a.id);
    const r = await decideAlert(a.id, send);
    setBusy(null);
    setSent((d) => ({ ...d, [a.id]: r.ok ? { sentTo: r.sentTo, skipped: !send } : { error: r.error } }));
    if (r.ok) nav.toast(send ? 'Sent' : 'Skipped');
  };

  if (!pw) {
    return (
      <>
        <TopBar title="Updates to review" back />
        <div className="page">
          <p className="muted">Enter the college-finder server admin password. It's the same one the website's admin page asks for, and it's kept only on this phone.</p>
          {err && <p className="muted small">{err}</p>}
          <Field label="Server admin password"><input type="password" value={typed} onChange={(e) => setTyped(e.target.value)} /></Field>
          <button className="btn btn-primary btn-block" disabled={!typed.trim()} onClick={() => { setAdminPassword(typed.trim()); setTyped(''); setPw(typed.trim()); }}>Show updates</button>
        </div>
      </>
    );
  }

  const open = (items ?? []).filter((p) => !done[p.id] || 'error' in done[p.id]).length + (alerts ?? []).filter((a) => !sent[a.id] || 'error' in sent[a.id]).length;
  return (
    <>
      <TopBar title="Updates to review" back sub={items ? `${open} waiting` : undefined}
        right={<button className="icon-btn" aria-label="Refresh" disabled={loading} onClick={() => void load()}><RefreshCw size={20} /></button>} />
      <div className="page">
        {err && <Card><p className="small">{err}</p><button className="btn btn-soft btn-block" onClick={() => void load()}>Try again</button></Card>}
        {loading && !items && <p className="muted small">Getting the list…</p>}

        <h3 className="review-title">Exam alerts for students{alerts ? ` (${alerts.length})` : ''}</h3>
        <p className="muted small">News about an exam or college that followers would get by app and WhatsApp. Admit cards, answer keys, results and allotments confirmed by the official site or two news sites go out by themselves; the rest wait here.</p>
        {alerts && alerts.length === 0 && <Empty>No alerts are waiting right now.</Empty>}
        {(alerts ?? []).map((a) => {
          const d = sent[a.id];
          const outlets = a.outlets?.filter(Boolean) ?? [];
          return (
            <Card key={`a${a.id}`} className="review-card">
              <div className="review-head">
                <strong>{[...a.exams, ...a.colleges].join(', ') || 'Alert'}</strong>
                <Badge tone={a.source === 'official' ? 'green' : 'amber'}>{a.source === 'official' ? 'Official' : 'News'}</Badge>
              </div>
              <p><strong>{a.title}</strong></p>
              <p className="fine">
                {alertKind(a)}{outlets.length ? ` · reported by ${outlets.join(', ')}` : ''}
                {a.url && <> · <a href={a.url} onClick={(e) => { e.preventDefault(); openExternal(a.url!); }}>Open source</a></>}
                {' · '}{new Date(a.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
              </p>
              {d && !('error' in d) ? (
                <p className="small"><strong>{d.skipped ? 'Skipped' : `Sent${d.sentTo != null ? ` to ${d.sentTo} students` : ''}`}</strong></p>
              ) : (
                <>
                  {d && 'error' in d && <p className="small">{d.error}</p>}
                  <div className="review-actions">
                    <button className="btn btn-primary" disabled={busy !== null} onClick={() => void actAlert(a, true)}>{busy === a.id ? 'Working…' : 'Send'}</button>
                    <button className="btn btn-ghost" disabled={busy !== null} onClick={() => void actAlert(a, false)}>Skip</button>
                  </div>
                </>
              )}
            </Card>
          );
        })}

        <h3 className="review-title">Exam dates and college facts{items ? ` (${items.length})` : ''}</h3>
        <p className="muted small">Changes to the app's data found by the server. Nothing changes until you approve; approved updates reach the app and website within about 10 minutes.</p>
        {items && items.length === 0 && <Empty>No data updates are waiting.</Empty>}
        {(items ?? []).map((p) => {
          const d = done[p.id];
          return (
            <Card key={p.id} className="review-card">
              <div className="review-head">
                <strong>{p.exam}</strong>
                <Badge tone={p.official ? 'green' : 'amber'}>{p.official ? 'Official source' : 'Not official'}</Badge>
              </div>
              <p className="small">{whatChanges(p)}{p.target_table === 'calendar_events' && !p.target_key ? ' (new date)' : ''}</p>
              <div className="review-change">
                <div><small className="muted">Now</small><div>{showValue(p.before_value)}</div></div>
                <div aria-hidden>→</div>
                <div><small className="muted">Proposed</small><div><strong>{showValue(p.new_value)}</strong></div></div>
              </div>
              {p.quote && <p className="small">“{p.quote}”</p>}
              <p className="fine">
                {p.source_url && <><a href={p.source_url} onClick={(e) => { e.preventDefault(); openExternal(p.source_url!); }}>Open source</a> · </>}
                {foundBy(p)} · {new Date(p.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
              </p>
              {d && !('error' in d) ? (
                <p className="small"><strong>{d.applied ? `Approved${d.alerted ? `, ${d.alerted} following students alerted` : ''}` : 'Skipped'}</strong></p>
              ) : (
                <>
                  {d && 'error' in d && <p className="small">{d.error}</p>}
                  <div className="review-actions">
                    <button className="btn btn-primary" disabled={busy !== null} onClick={() => void act(p, true)}>{busy === p.id ? 'Working…' : 'Approve'}</button>
                    <button className="btn btn-ghost" disabled={busy !== null} onClick={() => void act(p, false)}>Skip</button>
                  </div>
                </>
              )}
            </Card>
          );
        })}
        <button className="btn btn-ghost btn-block" onClick={() => { setAdminPassword(''); setPw(''); setItems(null); }}>Forget the server password on this phone</button>
      </div>
    </>
  );
}
