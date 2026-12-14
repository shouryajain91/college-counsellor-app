import { ChevronRight } from 'lucide-react';
import { Badge, Card, TopBar, useNav } from '../../components/ui';
import { chapterStats, classFirstFor, syllabus } from '../../lib/prep/engine';
import { useStore } from '../../lib/store';
import { usePrep } from '../../lib/prep/store';
import { STRENGTH_LABEL, STRENGTH_TONE } from './PrepHome';
import { pct, useBank } from './useBank';
import './prep.css';

export function PrepSubject({ subject }: { subject: string }) {
  const nav = useNav();
  const { bank } = useBank();
  const attempts = usePrep((s) => s.attempts);
  const classLevel = useStore((x) => x.profile?.classLevel);
  if (!bank) return (<><TopBar title={subject} back /><div className="page"><p className="muted">Loading questions…</p></div></>);
  const chapters = syllabus(bank.questions, bank.chapters, classFirstFor(classLevel)).find((s) => s.subject === subject)?.chapters ?? [];
  const stats = new Map(chapterStats(bank.questions.filter((q) => q.subject === subject), attempts.filter((a) => bank.byId.has(a.q))).map((c) => [c.chapter, c]));
  return (
    <>
      <TopBar title={subject} back sub={`${chapters.length} chapters`} />
      <div className="page">
        {chapters.map((ch) => {
          const c = stats.get(ch);
          if (!c) return null;
          return (
            <Card key={ch} onClick={() => nav.push({ name: 'prepPractice', mode: 'chapter', subject, chapter: ch })}>
              <div className="prep-row">
                <span><strong>{ch}</strong><br /><small className="muted">{c.seen}/{c.total} tried{c.recentScore != null ? `, ${pct(c.recentScore)} right lately` : ''}</small></span>
                <span className="prep-meta"><Badge tone={STRENGTH_TONE[c.strength]}>{STRENGTH_LABEL[c.strength]}</Badge><ChevronRight size={18} /></span>
              </div>
            </Card>
          );
        })}
      </div>
    </>
  );
}
