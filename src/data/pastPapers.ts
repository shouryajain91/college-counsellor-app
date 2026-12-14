// Official past papers, free for every student. Each link opens the paper or the list of papers on the exam body's
// own website, so the papers stay the exam body's and are always the latest version. Checked on 14 Dec 2026.
export interface PaperLink { label: string; url: string }
export interface PaperSet { exam: string; source: string; papers: PaperLink[]; more?: PaperLink }

const jeeAdv = (y: number): PaperLink[] => [1, 2].map((p) => ({ label: `${y} Paper ${p}`, url: `https://jeeadv.ac.in/past_qps/${y}_${p}_English.pdf` }));

export const PAST_PAPERS: PaperSet[] = [
  {
    exam: 'CBSE Class 12',
    source: 'CBSE',
    papers: [
      { label: 'Board papers 2025 and 2026, every subject', url: 'https://www.cbse.gov.in/cbsenew/question-paper.html' },
      { label: 'Sample papers with marking schemes', url: 'https://cbseacademic.nic.in/sqp_archive.html' },
      { label: 'Model answers', url: 'https://www.cbse.gov.in/cbsenew/model-answer.html' },
    ],
  },
  {
    exam: 'JEE Main',
    source: 'NTA',
    papers: [{ label: 'Papers 2025 and 2026, every shift', url: 'https://jeemain.nta.nic.in/question-papers-2025/' }],
  },
  {
    exam: 'JEE Advanced',
    source: 'JEE (Advanced), IITs',
    papers: [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019].flatMap(jeeAdv),
    more: { label: 'Every paper since 2007', url: 'https://jeeadv.ac.in/archive.html' },
  },
  {
    exam: 'NEET UG',
    source: 'NTA',
    papers: [{ label: 'Past papers, every set', url: 'https://neet.nta.nic.in/archive/' }],
  },
  {
    exam: 'CLAT',
    source: 'Consortium of NLUs',
    papers: [
      { label: 'CLAT 2027 official mock test 1', url: 'https://consortiumofnlus.ac.in/clat-2027/mock/CLAT_2027_UG_Mock_1.pdf' },
      { label: 'CLAT 2027 official mock test 2', url: 'https://consortiumofnlus.ac.in/clat-2027/mock/CLAT_2027_UG_Mock_2.pdf' },
    ],
  },
];
