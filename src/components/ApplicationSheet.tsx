// The student's application to one college, in a sheet over the page they are on, so they never leave it
// (Shourya's rule: back to the first view once the action is done). See lib/progress.ts.
import { useState } from 'react';
import { Sheet, useNav } from './ui';
import { Choice } from '../screens/questions';
import { collegeById } from '../lib/data';
import { shortName } from '../lib/names';
import { APP_STATUS, SENT, applicationOf, applicationToast, removeApplication, saveApplication } from '../lib/progress';
import { useStore } from '../lib/store';
import type { AppStatus } from '../lib/types';

/** ways: the ways in the college has (exam names, plus "own" for its own form or test), for "Applied through". */
export function ApplicationSheet({ cid, open, onClose, ways = [], start }: { cid: number; open: boolean; onClose: () => void; ways?: string[]; start?: AppStatus }) {
  const nav = useNav();
  const p = useStore((x) => x.profile);
  const prev = applicationOf(p, cid);
  const [status, setStatus] = useState<AppStatus | undefined>(undefined);
  const [via, setVia] = useState<string | undefined>(undefined);
  const [course, setCourse] = useState('');
  const [on, setOn] = useState('');
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) { setStatus(start ?? prev?.status); setVia(prev?.via ?? (ways.length === 1 ? ways[0] : undefined)); setCourse(prev?.course ?? ''); setOn(prev?.appliedOn ?? ''); }
  }
  const c = collegeById.get(cid);
  if (!open || !c || !p) return null;
  const name = shortName(c);
  const sent = !!status && SENT.includes(status);
  const save = () => {
    if (!status) return;
    const r = saveApplication(cid, { status, via, course: course.trim() || undefined, ...(on ? { appliedOn: on } : {}) });
    nav.toast(applicationToast(cid, status, r));
    onClose();
  };
  const wayLabel = (w: string) => (w === 'own' ? "The college's own form or test" : w);

  return (
    <Sheet open onClose={onClose} title={`Your application to ${name}`} footer={<>
      <button className="btn btn-primary btn-block btn-lg pg-sheen" disabled={!status} onClick={save}>Save</button>
      {prev && <button className="btn btn-ghost btn-block" onClick={() => { removeApplication(cid); nav.toast(`Removed your application to ${name}. It stays on your shortlist.`); onClose(); }}>Remove this application</button>}
    </>}>
      <p className="muted small">Only you set this. We use it to stop form reminders for {name}, to tell you its next step, and so the counsellor chat knows where you have applied.</p>
      <Choice options={APP_STATUS.map((x) => ({ value: x.value, label: x.label }))} value={status} onChange={setStatus} />
      {status && ways.length > 1 && (
        <div>
          <h3 className="group-label">{sent ? 'Applied through' : 'Applying through'} <small className="muted">optional</small></h3>
          <div className="chips">
            {ways.map((w) => <button key={w} className={`chip${via === w ? ' chip-on' : ''}`} aria-pressed={via === w} onClick={() => setVia(via === w ? undefined : w)}>{wayLabel(w)}</button>)}
          </div>
        </div>
      )}
      {status && (
        <label className="field">
          <span className="field-label">Course <small className="muted">optional</small></span>
          <input value={course} maxLength={80} onChange={(e) => setCourse(e.target.value)} placeholder="For example B.Tech Computer Science" />
        </label>
      )}
      {sent && (
        <label className="field">
          <span className="field-label">Applied on <small className="muted">optional</small></span>
          <input type="date" value={on} onChange={(e) => setOn(e.target.value)} />
        </label>
      )}
    </Sheet>
  );
}

/** "Your application" at the top of a college's Admissions tab: the status, or an ask, with the sheet behind one tap. */
export function ApplicationCard({ cid, ways }: { cid: number; ways: string[] }) {
  const p = useStore((x) => x.profile);
  const [open, setOpen] = useState<AppStatus | 'edit' | null>(null);
  const a = applicationOf(p, cid);
  const c = collegeById.get(cid);
  if (!c) return null;
  const info = a ? APP_STATUS.find((x) => x.value === a.status)! : null;
  const via = a?.via ? (a.via === 'own' ? "the college's own form" : a.via) : null;
  return (
    <>
      <div className={`pg-app-card${a ? ` pg-tone-${info!.tone}` : ''}`}>
        {a ? (
          <>
            <div className="pg-app-top"><small>Your application</small><span className={`badge b-${info!.tone}`}>{info!.short}</span></div>
            <strong>{info!.label}{via ? ` through ${via}` : ''}</strong>
            {(a.course || a.appliedOn) && <small className="muted">{[a.course, a.appliedOn ? `applied ${new Date(`${a.appliedOn}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : null].filter(Boolean).join(' · ')}</small>}
            <button className="btn btn-soft pg-app-btn" onClick={() => setOpen('edit')}>Update</button>
          </>
        ) : (
          <>
            <div className="pg-app-top"><small>Your application</small></div>
            <strong>Have you applied to {shortName(c)}?</strong>
            <small className="muted">Tell us and we'll stop its form reminders and keep its next steps in front of you.</small>
            <div className="pg-app-btns">
              <button className="btn btn-primary pg-sheen" onClick={() => setOpen('applied')}>Yes, I've applied</button>
              <button className="btn btn-soft" onClick={() => setOpen('planning')}>Planning to</button>
            </div>
          </>
        )}
      </div>
      <ApplicationSheet cid={cid} open={open != null} start={open && open !== 'edit' ? open : undefined} ways={ways} onClose={() => setOpen(null)} />
    </>
  );
}

/** A small pill with the status, for college cards and lists. Nothing when there is no application. */
export function ApplicationPill({ cid }: { cid: number }) {
  const a = useStore((x) => applicationOf(x.profile, cid));
  if (!a) return null;
  const info = APP_STATUS.find((x) => x.value === a.status)!;
  return <span className={`badge b-${info.tone} pg-pill`}>{info.short}</span>;
}
