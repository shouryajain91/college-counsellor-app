import { ChevronRight } from 'lucide-react';
import { Badge, Card, Section, TopBar, useNav } from '../../components/ui';
import { chapterKey, chapterLabel, chapterList, chapterStats, classFirstFor, type ChapterRef } from '../../lib/prep/engine';
import { MONTH_NAME } from '../../lib/prep/pacing';
import { levelMix, levelName, levelShares } from '../../lib/prep/level';
import { useStore } from '../../lib/store';
import { usePrep } from '../../lib/prep/store';
import { STRENGTH_LABEL, STRENGTH_TONE } from './PrepHome';
import { pct, useBank } from './useBank';
import { useCoverage } from './useCoverage';
import './prep.css';

/** A subject's chapters, grouped by where the student is in class: done, studying now, coming up, and the other class. */
export function PrepSubject({ subject }: { subject: string }) {
  const nav = useNav();
  const { bank } = useBank();
  const attempts = usePrep((s) => s.attempts);
  const pacing = usePrep((s) => s.pacing);
  const classLevel = useStore((x) => x.profile?.classLevel);
  const cov = useCoverage(bank);
  if (!bank || !cov) return (<><TopBar title={subject} back /><div className="page"><p className="muted">Loading questions…</p></div></>);
  const chapters = chapterList(bank.questions, bank.chapters, classFirstFor(classLevel)).find((s) => s.subject === subject)?.chapters ?? [];
  const stats = new Map(chapterStats(bank.questions.filter((q) => q.subject === subject), attempts.filter((a) => bank.byId.has(a.q))).map((c) => [chapterKey(c), c]));
  const stateOf = (c: ChapterRef) => cov.cover.get(chapterKey(c));
  const own = classLevel === '11' || classLevel === '12' ? classLevel : null;

  const subjectQs = bank.questions.filter((q) => q.subject === subject);
  const row = (ch: ChapterRef, note?: string) => {
    const c = stats.get(chapterKey(ch));
    if (!c) return null;
    const top = levelMix(subjectQs.filter((q) => q.chapter === ch.chapter && (!ch.classLevel || !q.classLevel || q.classLevel === ch.classLevel)))[0];
    return (
      <Card key={chapterKey(ch)} onClick={() => nav.push({ name: 'prepPractice', mode: 'chapter', subject, chapter: ch.chapter, cls: ch.classLevel })}>
        <div className="prep-row">
          <span><strong>{chapterLabel(ch, chapters)}</strong><br /><small className="muted">{note ? `${note}. ` : ''}{c.seen}/{c.total} tried{c.recentScore != null ? `, ${pct(c.recentScore)} right lately` : ''}{top ? `. Mostly ${levelName(top.level)}` : ''}</small></span>
          <span className="prep-meta"><Badge tone={STRENGTH_TONE[c.strength]}>{STRENGTH_LABEL[c.strength]}</Badge><ChevronRight size={18} /></span>
        </div>
      </Card>
    );
  };

  // Chapters of the student's own class (or with no class) go by state; the other class's chapters come last.
  const mine = chapters.filter((c) => !own || !c.classLevel || c.classLevel === own);
  const other = own ? chapters.filter((c) => c.classLevel && c.classLevel !== own) : [];
  const done = mine.filter((c) => stateOf(c)?.state === 'done');
  const nowList = mine.filter((c) => stateOf(c)?.state === 'now');
  const ahead = mine.filter((c) => ['next', 'later'].includes(stateOf(c)?.state ?? ''));
  const expected = (c: ChapterRef) => {
    const s = stateOf(c);
    return s?.source === 'not-yet' ? "You haven't studied this yet" : s?.month ? `Expected by ${MONTH_NAME[s.month - 1]}` : undefined;
  };
  const otherDone = other.length > 0 && other.every((c) => stateOf(c)?.state === 'done');

  return (
    <>
      <TopBar title={subject} back sub={`${chapters.length} chapters`} />
      <div className="page">
        <p className="muted small">Exam level of these questions: {levelShares(subjectQs)}. Levels are our estimate from each question's difficulty until a teacher checks them.</p>
        {own && (
          <Card onClick={() => nav.push({ name: 'prepChapters' })}>
            <div className="prep-row">
              <span className="small">{pacing?.board ? 'Grouped by the chapters you have studied.' : 'Grouped by what most students in your class have studied by now.'} Tap to set your board, coaching and finished chapters.</span>
              <ChevronRight size={18} />
            </div>
          </Card>
        )}
        {own ? (
          <>
            {done.length > 0 && <Section title="Done in class">{done.map((c) => row(c))}</Section>}
            {nowList.length > 0 && <Section title="Studying now">{nowList.map((c) => row(c))}</Section>}
            {ahead.length > 0 && <Section title="Coming up">{ahead.map((c) => row(c, expected(c)))}</Section>}
            {other.length > 0 && <Section title={`Class ${other[0].classLevel} chapters${otherDone ? ' to revise' : ''}`}>{other.map((c) => row(c))}</Section>}
          </>
        ) : chapters.map((c) => row(c))}
      </div>
    </>
  );
}
