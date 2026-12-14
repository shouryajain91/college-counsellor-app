import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Badge, Card, Field, Section, useNav } from '../../components/ui';
import { decidePrepReport, getAdminPassword, groupPrepReports, listPrepReports, ReviewError, setAdminPassword, type PrepReport } from '../../lib/review';
import type { Bank } from '../../lib/prep/bank';

const when = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });

/** Admin: the questions students reported as wrong, from every phone, grouped by question with the most reported first. */
export function StudentReports({ bank }: { bank: Bank | null }) {
  const nav = useNav();
  const [pw, setPw] = useState(getAdminPassword());
  const [typed, setTyped] = useState('');
  const [list, setList] = useState<PrepReport[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setBusy(true); setError('');
    try { setList(await listPrepReports()); }
    catch (e) {
      const x = e as ReviewError;
      if (x.kind === 'password') { setAdminPassword(''); setPw(''); }
      setError(x.message);
    } finally { setBusy(false); }
  };
  useEffect(() => { if (pw) void load(); }, [pw]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = async (q: string, status: 'fixed' | 'not_a_problem') => {
    if (await decidePrepReport(q, status)) { setList((l) => (l ?? []).filter((r) => r.question_id !== q)); nav.toast(status === 'fixed' ? 'Marked fixed' : 'Marked not a problem'); }
    else nav.toast('Could not save. Try again');
  };

  const groups = list ? groupPrepReports(list) : [];
  return (
    <Section title="Questions students reported" action={pw ? <button className="icon-btn" aria-label="Refresh reports" disabled={busy} onClick={() => { void load(); }}><RefreshCw size={18} /></button> : undefined}>
      {!pw && (
        <>
          <p className="muted small">Reports from every student's phone are kept on the server. Enter the server admin password to see them.</p>
          <Field label="Server admin password"><input type="password" value={typed} onChange={(e) => setTyped(e.target.value)} /></Field>
          <button className="btn btn-primary btn-block" disabled={!typed.trim()} onClick={() => { setAdminPassword(typed.trim()); setPw(typed.trim()); setTyped(''); }}>Show reports</button>
        </>
      )}
      {error && <p className="small" style={{ color: 'var(--red)' }}>{error}</p>}
      {pw && busy && !list && <p className="muted small">Loading reports…</p>}
      {list && !groups.length && <p className="muted small">No open reports. When a student reports a problem with a question, it shows here.</p>}
      {groups.map(({ q, reports }) => {
        const question = bank?.byId.get(q);
        const subject = question?.subject ?? reports[0].subject, chapter = question?.chapter ?? reports[0].chapter;
        return (
          <Card key={q}>
            <div className="prep-row"><strong className="small">{q}</strong><Badge tone="red">{reports.length} {reports.length === 1 ? 'report' : 'reports'}</Badge></div>
            {(subject || chapter) && <p className="muted small">{[subject, chapter].filter(Boolean).join(' · ')}</p>}
            {question ? <p className="small prep-report-q">{question.text}</p> : <p className="muted small">This question isn't on this phone.</p>}
            {question && <p className="muted small">Answer in the bank: {question.answer.join(', ') || 'written answer'}</p>}
            <ul className="prep-report-notes">
              {reports.slice(0, 10).map((r) => <li key={r.id}>{r.note} <span className="muted">({when(r.created_at)}{r.app_build ? `, app ${r.app_build}` : ''})</span></li>)}
            </ul>
            <div className="row-btns">
              <button className="btn btn-soft" onClick={() => { void close(q, 'not_a_problem'); }}>Not a problem</button>
              <button className="btn btn-primary" onClick={() => { void close(q, 'fixed'); }}>Fixed</button>
            </div>
          </Card>
        );
      })}
    </Section>
  );
}
