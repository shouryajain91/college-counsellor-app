import { ExternalLink, FileText } from 'lucide-react';
import { Section, TopBar } from '../../components/ui';
import { PAST_PAPERS, type PaperSet } from '../../data/pastPapers';
import { myExams } from '../../lib/prep/bank';
import { examLabel } from '../../lib/prep/exams';
import { openExternal } from '../../lib/sources';
import './prep.css';

/** Past papers in the student's own exams first. */
export function papersInOrder(mine: string[]): { mine: PaperSet[]; others: PaperSet[] } {
  return {
    mine: mine.map((e) => PAST_PAPERS.find((p) => p.exam === e)).filter((p): p is PaperSet => !!p),
    others: PAST_PAPERS.filter((p) => !mine.includes(p.exam)),
  };
}

/** Official past papers, free for every student. */
export function PrepPapers() {
  const { exams } = myExams();
  const { mine, others } = papersInOrder(exams);

  const set = (p: PaperSet) => (
    <Section key={p.exam} title={`${examLabel(p.exam)} · from ${p.source}`}>
      <div className="card">
        {[...p.papers, ...(p.more ? [p.more] : [])].map((x) => (
          <button key={x.url} className="prep-paper" onClick={() => openExternal(x.url)}>
            <span className="ic-row"><FileText size={18} /> {x.label}</span>
            <ExternalLink size={16} />
          </button>
        ))}
      </div>
    </Section>
  );

  return (
    <>
      <TopBar title="Past papers" back sub="Free for everyone, from the official exam websites" />
      <div className="page">
        {mine.map(set)}
        {others.length > 0 && <p className="muted small">Papers for other exams</p>}
        {others.map(set)}
        <p className="fine">Each paper opens on the exam body's own website, which owns it.</p>
      </div>
    </>
  );
}
