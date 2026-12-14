import { useState } from 'react';
import { FileUp, Trash2 } from 'lucide-react';
import { Badge, Card, Field, Section, TopBar, useNav } from '../../components/ui';
import { BUNDLED, removeLocalPack, saveLocalPack } from '../../lib/prep/bank';
import { importFile, makePack, type ImportResult } from '../../lib/prep/importBank';
import { usePrep } from '../../lib/prep/store';
import type { Audience } from '../../lib/prep/types';
import { StudentReports } from './StudentReports';
import { useBank } from './useBank';
import './prep.css';

type Loaded = ImportResult & { name: string; chapters?: Record<string, string[]> };

/** Admin: check a question bank file and load it onto this phone to try it out. */
export function PrepImport() {
  const nav = useNav();
  const imported = usePrep((s) => s.imported);
  const reports = usePrep((s) => s.reports);
  const [file, setFile] = useState<Loaded | null>(null);
  const [title, setTitle] = useState('');
  const [audience, setAudience] = useState<Audience>('testers');
  const [busy, setBusy] = useState(false);
  const { bank } = useBank();

  const pick = async (f: File | undefined) => {
    if (!f) return;
    const text = await f.text();
    const res = importFile(f.name, text);
    setFile({ ...res, name: f.name, chapters: 'chapters' in res ? (res as { chapters?: Record<string, string[]> }).chapters : undefined });
    setTitle(('title' in res && (res as { title?: string }).title) || f.name.replace(/\.(csv|json)$/i, ''));
  };

  const save = async () => {
    if (!file || !file.questions.length) return;
    setBusy(true);
    try {
      const id = `local-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'pack'}`;
      await saveLocalPack(makePack(file.questions, { id, title: title.trim() || file.name, audience, chapters: file.chapters }));
      nav.toast(`Loaded ${file.questions.length} questions on this phone`);
      setFile(null);
    } catch {
      nav.toast('Could not save the questions on this phone');
    } finally {
      setBusy(false);
    }
  };

  const types = file ? file.questions.reduce<Record<string, number>>((m, q) => ({ ...m, [q.type]: (m[q.type] ?? 0) + 1 }), {}) : {};
  const subjects = file ? [...new Set(file.questions.map((q) => q.subject))] : [];

  return (
    <>
      <TopBar title="Question bank" back />
      <div className="page">
        <p className="muted small">Check a question bank file (CSV from a spreadsheet, or JSON) and load it onto this phone to try the Prep tab. Questions loaded here stay on this phone only. The file format is in docs/prep-question-bank.md in the app's code.</p>
        <label className="btn btn-primary btn-block">
          <FileUp size={18} /> Choose file
          <input type="file" accept=".csv,.json,text/csv,application/json" hidden onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>

        {file && (
          <Card>
            <strong>{file.name}</strong>
            <p className="small">{file.rows} rows, {file.questions.length} questions ready{Object.keys(types).length ? ` (${Object.entries(types).map(([t, n]) => `${n} ${t}`).join(', ')})` : ''}.</p>
            {subjects.length > 0 && <p className="muted small">Subjects: {subjects.join(', ')}. {file.questions.filter((q) => !q.reviewed).length} not marked reviewed.</p>}
            {file.problems.length > 0 && (
              <>
                <p className="small"><Badge tone="red">{file.problems.length} rows have problems</Badge> These rows are left out. Fix them in the sheet and choose the file again.</p>
                <ul className="prep-problems">
                  {file.problems.slice(0, 100).map((p, i) => <li key={i}>Row {p.row}{p.id ? ` (${p.id})` : ''}: {p.message}</li>)}
                </ul>
              </>
            )}
            {file.questions.length > 0 && (
              <>
                <Field label="Name of this set"><input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
                <div className="seg seg-sm">
                  <button className={audience === 'testers' ? 'on' : ''} onClick={() => setAudience('testers')}>Only with admin on</button>
                  <button className={audience === 'everyone' ? 'on' : ''} onClick={() => setAudience('everyone')}>Always on this phone</button>
                </div>
                <button className="btn btn-primary btn-block" disabled={busy} onClick={() => { void save(); }}>Load {file.questions.length} questions on this phone</button>
              </>
            )}
          </Card>
        )}

        <button className="btn btn-soft btn-block" onClick={() => nav.push({ name: 'prep' })}>Open Prep</button>

        <Section title="On this phone">
          {!imported.length && !BUNDLED.length && <p className="muted small">No question sets yet.</p>}
          {BUNDLED.map((p) => (
            <div key={p.id} className="prep-row" style={{ padding: '8px 0' }}>
              <span><strong>{p.title}</strong><br /><small className="muted">{p.count} questions, in the app, {p.audience === 'everyone' ? 'for all students' : 'testers only'}</small></span>
            </div>
          ))}
          {imported.map((p) => (
            <div key={p.id} className="prep-row" style={{ padding: '8px 0' }}>
              <span><strong>{p.title}</strong><br /><small className="muted">{p.count} questions, loaded here, {p.audience === 'everyone' ? 'always shown' : 'only with admin on'}</small></span>
              <button className="icon-btn" aria-label={`Remove ${p.title}`} onClick={() => { void removeLocalPack(p.id).then(() => nav.toast('Removed')); }}><Trash2 size={18} /></button>
            </div>
          ))}
        </Section>

        <StudentReports bank={bank} />

        {reports.length > 0 && (
          <Section title="Reported on this phone">
            {reports.slice(-20).reverse().map((r, i) => <p key={i} className="small"><strong>{r.q}</strong>: {r.note}{r.sent ? '' : ' (not sent yet)'}</p>)}
          </Section>
        )}
      </div>
    </>
  );
}
