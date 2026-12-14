// A timed mock test: pick the exam and length, answer against the clock with a question palette, then a score card
// with marks, accuracy and time per subject, and every answer with its solution.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Bookmark, CircleCheck, CircleX, Timer, Trophy } from 'lucide-react';
import { Badge, Empty, Field, Section, TopBar, useNav } from '../../components/ui';
import { myExams } from '../../lib/prep/bank';
import { subjectsForExams } from '../../lib/prep/exams';
import { checkAnswer } from '../../lib/prep/engine';
import { buildMock, canBuild, MINI, mockMarks, MOCK_EXAMS, MOCK_PATTERNS, paperPlan, scoreMock, type MockExam, type MockScore, type MockSize } from '../../lib/prep/mock';
import { getPrep, recordMock } from '../../lib/prep/store';
import type { Attempt, Question } from '../../lib/prep/types';
import { useBank } from './useBank';
import './prep.css';

const letter = (i: number) => String.fromCharCode(65 + i);
const clock = (secs: number) => {
  const s = Math.max(0, Math.round(secs));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:` : ''}${String(m).padStart(h ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
};
const minutesOf = (exam: MockExam, size: MockSize) => (size === 'full' ? MOCK_PATTERNS[exam].fullMinutes : MINI.minutes);

interface Run { exam: MockExam; size: MockSize; ids: string[]; ends: number; started: number }

export function PrepMock() {
  const nav = useNav();
  const { bank } = useBank();
  const my = myExams();
  const exams = useMemo(() => [...MOCK_EXAMS.filter((e) => my.exams.includes(e)), ...MOCK_EXAMS.filter((e) => !my.exams.includes(e))], [my.exams]);
  const [exam, setExam] = useState<MockExam>(exams[0]);
  const [size, setSize] = useState<MockSize>('mini');
  const [run, setRun] = useState<Run | null>(null);
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [marked, setMarked] = useState<Set<string>>(new Set());
  const [visited, setVisited] = useState<Set<string>>(new Set());
  const [secs, setSecs] = useState<Record<string, number>>({});
  const [now, setNow] = useState(Date.now());
  const [result, setResult] = useState<MockScore | null>(null);
  const [taken, setTaken] = useState(0);
  const shownAt = useRef(Date.now());

  const available = bank ? [...new Set(bank.questions.map((q) => q.subject))] : [];
  const subjectsOf = (e: MockExam) => (MOCK_PATTERNS[e].pickSubjects
    ? subjectsForExams([e], my.chosen).filter((s) => available.includes(s))
    : Object.keys(MOCK_PATTERNS[e].full));
  const subjects = subjectsOf(exam);
  const okMini = bank ? canBuild(exam, 'mini', subjects, bank.questions) : false;
  const okFull = bank ? canBuild(exam, 'full', subjects, bank.questions) : false;

  const qs: Question[] = run && bank ? run.ids.map((id) => bank.byId.get(id)!).filter(Boolean) : [];
  const left = run ? (run.ends - now) / 1000 : 0;

  // Time spent on the question on screen, added when the student moves away or submits.
  const spend = (id: string | undefined) => {
    if (!id) return {};
    const add = (Date.now() - shownAt.current) / 1000;
    shownAt.current = Date.now();
    const next = { ...secs, [id]: (secs[id] ?? 0) + add };
    setSecs(next);
    return next;
  };

  const submit = (finalSecs = spend(qs[idx]?.id)) => {
    if (!run || result) return;
    const score = scoreMock(run.exam, qs, answers, finalSecs);
    const at = new Date().toISOString();
    const attempts: Attempt[] = qs.filter((q) => (answers[q.id] ?? []).some((g) => g.trim() !== '')).map((q) => ({
      q: q.id, at, score: checkAnswer(q, answers[q.id]), given: answers[q.id], secs: Math.round(finalSecs[q.id] ?? 0), mode: 'mock',
    }));
    const used = Math.round(Math.min(Date.now(), run.ends) - run.started) / 1000;
    setTaken(used);
    recordMock({
      at, exam: run.exam, size: run.size, marks: score.marks, max: score.max, right: score.right, wrong: score.wrong, unanswered: score.unanswered,
      secs: Math.round(used), subjects: score.subjects.map((s) => ({ subject: s.subject, marks: s.marks, max: s.max })),
    }, attempts);
    setResult(score);
  };

  useEffect(() => {
    if (!run || result) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [run, result]);
  useEffect(() => {
    if (run && !result && left <= 0) submit();
  });

  if (!bank) return (<><TopBar title="Mock test" back /><div className="page"><p className="muted">Loading questions…</p></div></>);

  // ---- pick the exam and length
  if (!run) {
    const start = () => {
      const ids = buildMock(exam, size, subjects, bank.questions, getPrep().attempts, `${exam}${Date.now()}`);
      const t = Date.now();
      shownAt.current = t;
      setRun({ exam, size, ids, started: t, ends: t + minutesOf(exam, size) * 60000 });
      setVisited(new Set([ids[0]]));
      setNow(t);
    };
    const m = MOCK_PATTERNS[exam].marking;
    const n = paperPlan(exam, size, subjects).reduce((a, p) => a + p.n, 0);
    return (
      <>
        <TopBar title="Mock test" back sub="Timed, with the exam's own marking" />
        <div className="page">
          <Section title="Which exam?">
            <div className="chips">{exams.map((e) => <button key={e} className={`chip${e === exam ? ' chip-on' : ''}`} onClick={() => { setExam(e); setSize('mini'); }}>{e}</button>)}</div>
          </Section>
          <Section title="How long?">
            <div className="chips">
              <button className={`chip${size === 'mini' ? ' chip-on' : ''}`} onClick={() => setSize('mini')}>Mini: {MINI.questions} questions, {MINI.minutes} min</button>
              {okFull && <button className={`chip${size === 'full' ? ' chip-on' : ''}`} onClick={() => setSize('full')}>Full length: {paperPlan(exam, 'full', subjects).reduce((a, p) => a + p.n, 0)} questions, {MOCK_PATTERNS[exam].fullMinutes} min</button>}
            </div>
          </Section>
          <div className="card">
            <strong>Marking</strong>
            <small className="muted">
              {m.single && `Single answer: +${m.single.plus} right, −${m.single.minus} wrong. `}
              {m.numeric && `Numeric answer: +${m.numeric.plus} right, ${m.numeric.minus ? `−${m.numeric.minus}` : 'nothing off'} wrong. `}
              Unanswered scores 0. Subjects: {subjects.join(', ') || 'none picked'}.
            </small>
            <small className="muted">Wrong answers go to your mistakes to redo later. Stay in the app until you submit; leaving ends the test.</small>
          </div>
          {okMini
            ? <button className="btn btn-primary btn-block" onClick={start}><Timer size={17} /> Start {n}-question test</button>
            : <Empty>There aren't enough questions for a {exam} mock yet{MOCK_PATTERNS[exam].pickSubjects && !subjects.length ? '. Pick your CUET subjects in Prep first' : ''}.</Empty>}
        </div>
      </>
    );
  }

  // ---- score card and review
  if (result) {
    return (
      <>
        <TopBar title={`${run.exam} mock`} back sub={run.size === 'full' ? 'Full length' : 'Mini mock'} />
        <div className="page">
          <div className="prep-hero">
            <Trophy size={26} />
            <h2>{result.marks} of {result.max} marks</h2>
            <small>{result.right} right · {result.wrong} wrong · {result.unanswered} not answered{result.accuracy != null ? ` · ${Math.round(result.accuracy * 100)}% accuracy` : ''}</small>
            <small>Time taken {clock(taken)} of {minutesOf(run.exam, run.size)} minutes</small>
          </div>
          <div className="table mock-table">
            <div className="tr th"><span>Subject</span><span>Marks</span><span>Right / wrong</span><span>Time</span></div>
            {result.subjects.map((s) => (
              <div className="tr" key={s.subject}><span>{s.subject}</span><span>{s.marks} / {s.max}</span><span>{s.right} / {s.wrong}</span><span>{clock(s.secs)}</span></div>
            ))}
          </div>
          <Section title="Review your answers">
            {qs.map((q, i) => {
              const given = answers[q.id] ?? [];
              const r = mockMarks(run.exam, q, given);
              return (
                <details className="card mock-review" key={q.id}>
                  <summary>
                    <span className="prep-row">
                      <span><strong>Q{i + 1}</strong> <small className="muted">{q.subject}, {q.chapter}</small></span>
                      <span className={r.right === true ? 'ok' : r.right === false ? 'bad' : 'muted'}>
                        {r.right === true ? <CircleCheck size={15} /> : r.right === false ? <CircleX size={15} /> : null} {r.marks > 0 ? `+${r.marks}` : r.marks}
                      </span>
                    </span>
                  </summary>
                  <p className="prep-q">{q.text}</p>
                  {q.image && <img className="prep-img" src={q.image} alt="Figure for the question" />}
                  {q.options && <ol className="mock-opts" type="A">{q.options.map((o, j) => <li key={j} className={q.answer.includes(letter(j)) ? 'ok' : given.includes(letter(j)) ? 'bad' : ''}>{o}</li>)}</ol>}
                  <small>Your answer: {given.length ? given.join(', ') : 'not answered'} · Correct: {q.type === 'numeric' && q.answer[1] ? `${q.answer[0]} to ${q.answer[1]}` : q.answer.join(', ')}</small>
                  <p className="prep-sol">{q.solution}</p>
                  {q.solutionImage && <img className="prep-img" src={q.solutionImage} alt="Figure for the solution" />}
                </details>
              );
            })}
          </Section>
          <button className="btn btn-primary btn-block" onClick={() => nav.back()}>Back to Prep</button>
        </div>
      </>
    );
  }

  // ---- the test
  const q = qs[idx];
  const given = answers[q.id] ?? [];
  const go = (i: number) => {
    if (i < 0 || i >= qs.length) return;
    spend(q.id);
    setIdx(i);
    setVisited((v) => new Set(v).add(qs[i].id));
  };
  const set = (g: string[]) => setAnswers((a) => ({ ...a, [q.id]: g }));
  const state = (x: Question) => {
    const done = (answers[x.id] ?? []).some((g) => g.trim() !== '');
    if (marked.has(x.id)) return done ? 'pal-marked-done' : 'pal-marked';
    if (done) return 'pal-done';
    return visited.has(x.id) ? 'pal-seen' : '';
  };
  const answeredCount = qs.filter((x) => (answers[x.id] ?? []).some((g) => g.trim() !== '')).length;
  const plus = MOCK_PATTERNS[run.exam].marking[q.type];

  return (
    <>
      <TopBar title={`${run.exam} mock`} sub={`Question ${idx + 1} of ${qs.length} · ${answeredCount} answered`} right={
        <span className={`mock-clock${left < 300 ? ' low' : ''}`} aria-label="Time left"><Timer size={16} /> {clock(left)}</span>
      } />
      <div className="page">
        <div className="mock-palette" aria-label="Questions">
          {qs.map((x, i) => <button key={x.id} className={`${state(x)}${i === idx ? ' pal-now' : ''}`} onClick={() => go(i)}>{i + 1}</button>)}
        </div>
        <small className="muted mock-legend"><i className="pal-done" /> Answered <i className="pal-seen" /> Seen <i className="pal-marked" /> Marked <i /> Not seen</small>
        <div className="prep-meta">
          <Badge tone="gray">{q.subject}</Badge>
          {plus && <Badge tone="purple">+{plus.plus}{plus.minus ? `, −${plus.minus} if wrong` : ', no minus'}</Badge>}
        </div>
        <p className="prep-q">{q.text}</p>
        {q.image && <img className="prep-img" src={q.image} alt="Figure for the question" />}
        {q.type === 'single' && (
          <div className="prep-opts">
            {q.options!.map((o, i) => (
              <button key={i} className={given.includes(letter(i)) ? 'prep-opt on' : 'prep-opt'} aria-pressed={given.includes(letter(i))} onClick={() => set(given.includes(letter(i)) ? [] : [letter(i)])}>
                <b>{letter(i)}</b><span>{o}</span>
              </button>
            ))}
          </div>
        )}
        {q.type === 'numeric' && (
          <Field label="Your answer"><input inputMode="decimal" value={given[0] ?? ''} onChange={(e) => set([e.target.value])} placeholder="Type a number" /></Field>
        )}
        <div className="prep-bottom">
          <div className="row-btns">
            <button className="btn btn-soft" onClick={() => setMarked((m) => { const n = new Set(m); if (n.has(q.id)) n.delete(q.id); else n.add(q.id); return n; })}>
              <Bookmark size={16} fill={marked.has(q.id) ? 'currentColor' : 'none'} /> {marked.has(q.id) ? 'Marked' : 'Mark'}
            </button>
            <button className="btn btn-soft" disabled={!given.length} onClick={() => set([])}>Clear</button>
            {idx + 1 < qs.length
              ? <button className="btn btn-primary" onClick={() => go(idx + 1)}>Next</button>
              : <button className="btn btn-primary" onClick={() => { if (window.confirm(`Submit now? ${qs.length - answeredCount} not answered.`)) submit(); }}>Submit</button>}
          </div>
          {idx + 1 < qs.length && (
            <button className="link small" onClick={() => { if (window.confirm(`Submit now? ${qs.length - answeredCount} not answered.`)) submit(); }}>Submit test</button>
          )}
        </div>
      </div>
    </>
  );
}
