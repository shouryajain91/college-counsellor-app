// One short question on Home when a date makes it useful ("Have you filled the JEE Main form?", "Did you write
// it?", "Have you applied to VIT?"). The answer is saved right here; nothing opens another screen except "Update it",
// which opens the application sheet over Home. See lib/progress.ts progressChecks.
import { useEffect, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { useNav } from './ui';
import { ApplicationSheet } from './ApplicationSheet';
import { loadApplyWindows, type ApplyWindow } from '../lib/live';
import { applicationToast, progressChecks, saveApplication, setExamStage, snoozeCheck, type Check, type CheckAnswer } from '../lib/progress';
import { useStore } from '../lib/store';
import { examsForCollege } from '../lib/notify';

export function ProgressCheck({ today }: { today?: string }) {
  const nav = useNav();
  const s = useStore((x) => x);
  const [windows, setWindows] = useState<Map<number, ApplyWindow[]>>(new Map());
  const [sheet, setSheet] = useState<number | null>(null);
  const key = s.shortlist.join(',');
  useEffect(() => {
    let live = true;
    void Promise.all(s.shortlist.slice(0, 20).map(async (id) => [id, await loadApplyWindows(id)] as const)).then((l) => { if (live) setWindows(new Map(l)); });
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const checks = progressChecks(s, windows, today);
  const ck: Check | undefined = checks[0];

  const answer = (c: Check, a: CheckAnswer) => {
    if (a.kind === 'stage') {
      setExamStage(a.exam, a.stage);
      nav.toast(a.stage === 'not' ? `Took ${a.exam} off your exams. Its alerts are off.` : a.stage === 'registered' ? `Saved: registered for ${a.exam}. Form reminders for it stop.`
        : a.stage === 'appeared' ? `Saved: you wrote ${a.exam}. We'll ask for your result when it's out.` : `Noted. We'll ask again closer to the last date.`);
      if (a.stage === 'planning') snoozeCheck(c.id, 3, today);
    } else if (a.kind === 'app') {
      nav.toast(applicationToast(a.cid, a.status, saveApplication(a.cid, { status: a.status })));
      if (a.status === 'planning') snoozeCheck(c.id, 3, today);
    } else if (a.kind === 'open') setSheet(a.cid);
    else if (a.kind === 'snooze') snoozeCheck(c.id, a.days, today);
    else snoozeCheck(c.id, 365, today);
  };

  return (
    <>
      {ck && (
        <div className="pg-check" role="group" aria-label="A quick question">
          <div className="pg-check-head">
            <ClipboardCheck size={18} />
            <span><strong>{ck.title}</strong><small>{ck.sub}</small></span>
            {checks.length > 1 && <span className="pg-count">1 of {checks.length}</span>}
          </div>
          <div className="pg-check-btns">
            {ck.answers.map((x) => <button key={x.label} className={`btn ${x.primary ? 'btn-primary pg-sheen' : 'btn-soft'}`} onClick={() => answer(ck, x.a)}>{x.label}</button>)}
          </div>
          <button className="link small pg-later" onClick={() => snoozeCheck(ck.id, 7, today)}>Not now</button>
        </div>
      )}
      {sheet != null && <ApplicationSheet cid={sheet} open onClose={() => setSheet(null)} ways={[...examsForCollege(sheet), 'own']} />}
    </>
  );
}
