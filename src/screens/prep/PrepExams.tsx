import { useState } from 'react';
import { Section, TopBar, useNav } from '../../components/ui';
import { todayISO } from '../../lib/format';
import { myExams } from '../../lib/prep/bank';
import { examLabel, examsForStream, prepExam } from '../../lib/prep/exams';
import { setExams } from '../../lib/prep/store';
import { useStore } from '../../lib/store';
import './prep.css';

const SHORT: Record<string, string> = { Mathematics: 'Maths' };

/** The student picks the exams they're preparing for, and the subjects for boards and CUET. */
export function PrepExams() {
  const nav = useNav();
  const stream = useStore((x) => x.profile?.stream);
  const start = myExams();
  const [exams, setPicked] = useState<string[]>(start.exams);
  const [chosen, setChosen] = useState<Record<string, string[]>>(start.chosen);
  const list = examsForStream(stream);
  const mainCount = list.findIndex((e) => !e.streams.includes(stream ?? 'Engineering'));

  const toggle = (id: string) => setPicked((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const toggleSubject = (id: string, s: string) => setChosen((c) => {
    const cur = c[id] ?? [];
    return { ...c, [id]: cur.includes(s) ? cur.filter((y) => y !== s) : [...cur, s] };
  });
  const missingSubjects = exams.filter((id) => prepExam(id)?.choose && !prepExam(id)?.subjects.length && !(chosen[id] ?? []).length);

  const save = () => {
    if (!exams.length) return nav.toast('Pick at least one exam');
    if (missingSubjects.length) return nav.toast(`Pick your subjects for ${examLabel(missingSubjects[0])}`);
    const keep: Record<string, string[]> = {};
    for (const id of exams) if (chosen[id]?.length) keep[id] = chosen[id];
    setExams(exams, keep, todayISO());
    nav.toast('Your practice now follows these exams');
    nav.back();
  };

  const row = (id: string) => {
    const e = prepExam(id)!;
    const on = exams.includes(id);
    return (
      <div key={id} className="prep-exam">
        <label className="toggle">
          <span><strong>{examLabel(id)}</strong>{e.subjects.length > 0 && <><br /><small className="muted">{e.subjects.map((s) => SHORT[s] ?? s).join(', ')}{e.choose ? ' + your subjects' : ''}</small></>}</span>
          <input type="checkbox" checked={on} onChange={() => toggle(id)} />
        </label>
        {on && e.choose && (
          <div className="chips" style={{ marginTop: 8 }}>
            {e.choose.map((s) => (
              <button key={s} className={`chip${(chosen[id] ?? []).includes(s) ? ' chip-on' : ''}`} onClick={() => toggleSubject(id, s)}>{SHORT[s] ?? s}</button>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      <TopBar title="Your exams" back sub="Your Daily 10 and subjects follow these" />
      <div className="page">
        <Section title="For your stream">{list.slice(0, mainCount < 0 ? list.length : mainCount).map((e) => row(e.id))}</Section>
        {mainCount >= 0 && <Section title="Other exams">{list.slice(mainCount).map((e) => row(e.id))}</Section>}
        <button className="btn btn-primary btn-block" onClick={save}>Save my exams</button>
      </div>
    </>
  );
}
