import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Badge, Card, Empty, Field, TopBar, useNav } from '../components/ui';
import { openExternal } from '../lib/sources';
import { decide, foundBy, getAdminPassword, listPending, ReviewError, setAdminPassword, showValue, whatChanges, type Proposal } from '../lib/review';

type Done = { applied: boolean; alerted: number | null } | { error: string };

/** Exam and college updates waiting for the admin's OK: the same list as the website's data admin page. */
export function Review() {
  const nav = useNav();
  const [pw, setPw] = useState(getAdminPassword());
  const [typed, setTyped] = useState('');
  const [items, setItems] = useState<Proposal[] | null>(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<number | null>(null);
  const [done, setDone] = useState<Record<number, Done>>({});

  const load = async () => {
    setLoading(true); setErr('');
    try { setItems(await listPending()); setDone({}); }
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

  const open = (items ?? []).filter((p) => !done[p.id] || 'error' in done[p.id]);
  return (
    <>
      <TopBar title="Updates to review" back sub={items ? `${open.length} waiting` : undefined}
        right={<button className="icon-btn" aria-label="Refresh" disabled={loading} onClick={() => void load()}><RefreshCw size={20} /></button>} />
      <div className="page">
        <p className="muted small">New exam dates and college facts found by the server. Nothing changes for students until you approve it. Approved updates reach the app and website within about 10 minutes.</p>
        {err && <Card><p className="small">{err}</p><button className="btn btn-soft btn-block" onClick={() => void load()}>Try again</button></Card>}
        {loading && !items && <p className="muted small">Getting the list…</p>}
        {items && items.length === 0 && <Empty>Nothing is waiting for your OK.</Empty>}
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
