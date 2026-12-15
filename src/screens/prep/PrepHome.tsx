import { useEffect } from 'react';
import { TrendingUp, BookOpen, ChevronRight, FileText, Flame, GraduationCap, Lightbulb, RotateCcw, Target, Timer } from 'lucide-react';
import { Badge, Card, Empty, Progress, Section, TopBar, useNav } from '../../components/ui';
import { todayISO } from '../../lib/format';
import { chapterStats, dayOf, dueMistakes, mistakes, pickDaily, practiceDays, streak, summary, syllabus } from '../../lib/prep/engine';
import { examsLine, subjectMix } from '../../lib/prep/exams';
import { levelMix, levelName } from '../../lib/prep/level';
import { flushReports } from '../../lib/prep/reports';
import { setDailyReminder } from '../../lib/prep/remind';
import { usePrep } from '../../lib/prep/store';
import { myExams, prepSubjects } from '../../lib/prep/bank';
import { useStore } from '../../lib/store';
import { pct, useBank } from './useBank';
import { dailyOpts, useCoverage } from './useCoverage';
import { suggestions } from '../../lib/prep/suggest';
import { BOARD_LABEL, COACHING_LABEL } from '../../lib/prep/pacing';
import './prep.css';


export const STRENGTH_TONE = { strong: 'green', average: 'amber', weak: 'red', new: 'gray' } as const;
export const STRENGTH_LABEL = { strong: 'Strong', average: 'Getting there', weak: 'Needs work', new: 'Not started' } as const;

/** Days the Daily 10 was finished, from the answers given in Daily 10 mode. */
export function dailyDoneDays(attempts: { at: string; mode: string }[]) {
  const n = new Map<string, number>();
  for (const a of attempts) if (a.mode === 'daily') n.set(dayOf(a.at), (n.get(dayOf(a.at)) ?? 0) + 1);
  return new Set([...n].filter(([, c]) => c >= 10).map(([d]) => d));
}

export function PrepHome({ back }: { back?: boolean } = {}) {
  const nav = useNav();
  const { bank, error } = useBank();
  const cov = useCoverage(bank);
  const pacing = usePrep((s) => s.pacing);
  const classLevel = useStore((x) => x.profile?.classLevel);
  const attempts = usePrep((s) => s.attempts);
  const daily = usePrep((s) => s.daily);
  const reminder = usePrep((s) => s.reminder);
  const lastMock = usePrep((s) => s.mocks?.[s.mocks.length - 1]);
  // Re-read the picks when the profile, follows or saved exams change.
  useStore((x) => x.profile);
  useStore((x) => x.follows);
  usePrep((s) => s.exams);
  usePrep((s) => s.examSubjects);
  const today = todayISO();
  // Reports that couldn't go when they were made (no internet) are sent when Prep opens.
  useEffect(() => { void flushReports(); }, []);

  if (error) return (<><TopBar title="Prep" back={back} /><div className="page"><Empty icon={<BookOpen />}>The practice questions could not be opened. Close the app and open it again.</Empty></div></>);
  if (!bank || !cov) return (<><TopBar title="Prep" back={back} /><div className="page"><p className="muted">Loading questions…</p></div></>);
  if (!bank.questions.length) {
    return (<><TopBar title="Prep" back={back} /><div className="page"><Empty icon={<BookOpen />}>Practice questions from past papers are on their way. They'll show here soon.</Empty></div></>);
  }

  const known = attempts.filter((a) => bank.byId.has(a.q));
  const st = streak(practiceDays(known, dailyDoneDays(known)), today);
  const sum = summary(known, today);
  const doneToday = known.filter((a) => a.mode === 'daily' && dayOf(a.at) === today && (daily?.date !== today || daily.ids.includes(a.q))).length;
  const due = dueMistakes(known, today).filter((m) => bank.byId.has(m.q)).length;
  const open = mistakes(known).filter((m) => !m.mastered && bank.byId.has(m.q)).length;
  const stats = chapterStats(bank.questions, known);
  const all = syllabus(bank.questions, bank.chapters);
  const my = myExams();
  const mine = prepSubjects(all.map((x) => x.subject));
  const subjects = mine.map((m) => all.find((x) => x.subject === m)!).filter(Boolean);
  const others = all.filter((x) => !mine.includes(x.subject));
  const target = daily?.date === today && daily.ids.length ? daily.ids.length : 10;
  const dailyDone = doneToday >= target;
  // Same pick as the Daily 10 will make when it starts (it is seeded by the day), so the mix shown is the one they get.
  const todayIds = daily?.date === today && daily.ids.length ? daily.ids : pickDaily(bank.questions, known, today, { subjects: mine, ...dailyOpts(cov) });
  const mix = subjectMix(todayIds.map((id) => bank.byId.get(id)?.subject).filter((x): x is string => !!x));
  const forExams = examsLine(my.exams);
  const topLevel = levelMix(todayIds.map((id) => bank.byId.get(id)).filter((q): q is NonNullable<typeof q> => !!q))[0];
  const tips = suggestions(cov.cover, bank.questions, known, cov.input, mine, today);
  const inClass = classLevel === '11' || classLevel === '12';

  const subjectCard = ({ subject, chapters }: { subject: string; chapters: string[] }) => {
    const ss = stats.filter((c) => c.subject === subject);
    const total = ss.reduce((n, c) => n + c.total, 0);
    const seen = ss.reduce((n, c) => n + c.seen, 0);
    const weak = ss.filter((c) => c.strength === 'weak').length;
    return (
      <Card key={subject} onClick={() => nav.push({ name: 'prepSubject', subject })}>
        <div className="prep-row">
          <span><strong>{subject}</strong><br /><small className="muted">{chapters.length} chapters, {total} questions</small></span>
          <span className="prep-meta">{weak > 0 && <Badge tone="red">{weak} need work</Badge>}<ChevronRight size={18} /></span>
        </div>
        <div className="prep-row" style={{ marginTop: 8 }}>
          <div className="prep-bar"><span style={{ width: `${total ? Math.round((seen / total) * 100) : 0}%` }} /></div>
          <small className="muted">{seen}/{total} tried</small>
        </div>
      </Card>
    );
  };

  return (
    <>
      <TopBar title="Prep" back={back} sub="Practice questions with full solutions" />
      <div className="page">
        <div className="prep-hero">
          <div className="prep-row">
            <small>Today's Daily 10{forExams ? ` for ${forExams}` : ''}</small>
            <span className="prep-streak"><Flame size={18} /> {st.current} day{st.current === 1 ? '' : 's'}</span>
          </div>
          <h2>{dailyDone ? 'Done for today. Nice work!' : doneToday ? `${doneToday} of ${target} done` : 'Ten questions, about 15 minutes'}</h2>
          {!dailyDone && mix && <small>{mix}{topLevel ? `. Mostly ${levelName(topLevel.level)}` : ''}</small>}
          <Progress value={Math.min(doneToday, target) / target} />
          {dailyDone ? (
            <button className="btn btn-block" onClick={() => nav.push({ name: 'prepPractice', mode: 'chapter' })}>Practise more</button>
          ) : (
            <button className="btn btn-block" onClick={() => nav.push({ name: 'prepPractice', mode: 'daily' })}>{doneToday ? 'Carry on' : 'Start Daily 10'}</button>
          )}
        </div>

        <Card onClick={() => nav.push({ name: 'prepExams' })}>
          <div className="prep-row">
            <span className="ic-row"><Target size={18} /> <span><strong>{my.picked ? `Preparing for ${forExams}` : 'Which exams are you preparing for?'}</strong><br /><small className="muted">{my.picked ? 'Tap to change your exams and subjects' : `We've started you on ${forExams}. Pick yours to tune your practice.`}</small></span></span>
            <ChevronRight size={18} />
          </div>
        </Card>

        {inClass && (
          <Card onClick={() => nav.push({ name: 'prepChapters' })}>
            <div className="prep-row">
              <span className="ic-row"><GraduationCap size={18} /> <span><strong>{pacing?.board ? `${BOARD_LABEL[pacing.board]}, ${(pacing.coaching ?? 'none') === 'none' ? 'no coaching' : COACHING_LABEL[pacing.coaching!]}` : 'Where are you in class?'}</strong><br /><small className="muted">{pacing?.board ? 'Tap to change your board, coaching or finished chapters' : "Tell us your board and coaching, so practice only uses chapters you've studied"}</small></span></span>
              <ChevronRight size={18} />
            </div>
          </Card>
        )}

        {tips.length > 0 && (
          <Section title="Suggested for you">
            {tips.map((t) => (
              <Card key={t.text} onClick={() => nav.push(t.chapter ? { name: 'prepPractice', mode: 'chapter', subject: t.chapter.subject, chapter: t.chapter.chapter, cls: t.chapter.classLevel } : { name: 'prepPractice', mode: 'daily' })}>
                <div className="prep-row">
                  <span className="ic-row"><Lightbulb size={18} /> <span className="small">{t.text}</span></span>
                  <ChevronRight size={18} />
                </div>
              </Card>
            ))}
          </Section>
        )}

        <div className="kpis">
          <div><strong>{sum.week}</strong><small>Answered this week</small></div>
          <div><strong>{pct(sum.weekScore)}</strong><small>Right this week</small></div>
          <div><strong>{st.best}</strong><small>Best streak</small></div>
        </div>

        {open > 0 && (
          <Card onClick={() => nav.push({ name: 'prepPractice', mode: 'mistakes' })}>
            <div className="prep-row">
              <span className="ic-row"><RotateCcw size={18} /> <span><strong>Redo your mistakes</strong><br /><small className="muted">{due ? `${due} ready to try again today` : `${open} to master, next ones come back soon`}</small></span></span>
              <ChevronRight size={18} />
            </div>
          </Card>
        )}

        <Card onClick={() => nav.push({ name: 'prepMock' })}>
          <div className="prep-row">
            <span className="ic-row"><Timer size={18} /> <span><strong>Timed mock test</strong><br /><small className="muted">{lastMock ? `Last: ${lastMock.exam}, ${lastMock.marks} of ${lastMock.max}` : 'JEE Main, NEET or CUET marking, against the clock'}</small></span></span>
            <ChevronRight size={18} />
          </div>
        </Card>

        <Card onClick={() => nav.push({ name: 'prepProgress' })}>
          <div className="prep-row">
            <span className="ic-row"><TrendingUp size={18} /> <span><strong>Your progress</strong><br /><small className="muted">{sum.answered ? `${sum.answered} answered, ${pct(sum.score)} right overall` : 'Your scores and improvement show here'}</small></span></span>
            <ChevronRight size={18} />
          </div>
        </Card>

        <Card onClick={() => nav.push({ name: 'prepPapers' })}>
          <div className="prep-row">
            <span className="ic-row"><FileText size={18} /> <span><strong>Past papers</strong><br /><small className="muted">Official papers for your exams, free for everyone</small></span></span>
            <ChevronRight size={18} />
          </div>
        </Card>

        <Section title={others.length ? 'Your subjects' : 'Practise by chapter'}>
          {subjects.map(subjectCard)}
        </Section>

        {others.length > 0 && (
          <Section title="More subjects">
            {others.map(subjectCard)}
          </Section>
        )}

        <Section title="Daily reminder">
          <label className="toggle">
            <span className="ic-row"><Timer size={18} /> Remind me every day</span>
            <input type="checkbox" checked={!!reminder?.on} onChange={(e) => {
              void setDailyReminder(e.target.checked, reminder?.hour ?? 19, reminder?.minute ?? 0, st.current).then((ok) => { if (!ok) nav.toast('Allow notifications for College Counsellor to get reminders'); });
            }} />
          </label>
          {reminder?.on && (
            <select className="select" aria-label="Reminder time" value={reminder.hour} onChange={(e) => { void setDailyReminder(true, Number(e.target.value), 0, st.current); }}>
              {[6, 7, 8, 16, 17, 18, 19, 20, 21, 22].map((h) => <option key={h} value={h}>{h > 12 ? h - 12 : h}:00 {h >= 12 ? 'PM' : 'AM'}</option>)}
            </select>
          )}
        </Section>
      </div>
    </>
  );
}
