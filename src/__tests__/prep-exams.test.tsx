import { readFileSync } from 'node:fs';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { PAST_PAPERS } from '../data/pastPapers';
import { clearBankCache, loadBank, myExams, prepSubjects } from '../lib/prep/bank';
import { BOARDS, PREP_EXAMS, defaultPicks, examsLine, subjectMix, subjectsForExams } from '../lib/prep/exams';
import { getPrep, recordAttempt, resetPrep, setDaily, setExams } from '../lib/prep/store';
import { setState } from '../lib/store';
import type { Profile } from '../lib/types';
import { PrepExams } from '../screens/prep/PrepExams';
import { PrepPapers, papersInOrder } from '../screens/prep/PrepPapers';
import { buildSession } from '../screens/prep/PrepPractice';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const html = (el: JSX.Element) => renderToString(<NavContext.Provider value={nav}>{el}</NavContext.Provider>).replace(/<!-- -->/g, '');
const student = (stream: Profile['stream'], classLevel: Profile['classLevel'] = '12'): Profile => ({ name: 'Asha', stream, classLevel, homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: [] });
const ALL = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Quantitative Aptitude', 'Logical Reasoning', 'English'];

describe('prep tied to exams', () => {
  afterEach(() => resetPrep());

  it('maps each exam to the subjects it tests', () => {
    expect(subjectsForExams(['JEE Main'])).toEqual(['Physics', 'Chemistry', 'Mathematics']);
    expect(subjectsForExams(['NEET UG'])).toEqual(['Physics', 'Chemistry', 'Biology']);
    expect(subjectsForExams(['CLAT'])).toEqual(['English', 'Logical Reasoning', 'Quantitative Aptitude']);
    expect(subjectsForExams([BOARDS], { [BOARDS]: ['Biology', 'Chemistry'] })).toEqual(['Biology', 'Chemistry']);
    expect(subjectsForExams(['CUET UG'], { 'CUET UG': ['Mathematics'] })).toEqual(['Mathematics', 'English', 'Quantitative Aptitude', 'Logical Reasoning']);
    expect(subjectsForExams([BOARDS], { [BOARDS]: ['Hacking'] })).toEqual([]);
    expect(new Set(PREP_EXAMS.map((e) => e.id)).size).toBe(PREP_EXAMS.length);
  });

  it('starts from the exams the student follows, else the stream, plus boards in class 11 and 12', () => {
    expect(defaultPicks(student('Engineering'), [])).toEqual({ exams: [BOARDS, 'JEE Main'], chosen: { [BOARDS]: ['Physics', 'Chemistry', 'Mathematics'] } });
    expect(defaultPicks(student('Medical', 'dropper'), []).exams).toEqual(['NEET UG']);
    expect(defaultPicks(student('Engineering', 'dropper'), ['BITSAT', 'Some College Test', 'JEE Advanced']).exams).toEqual(['BITSAT', 'JEE Advanced']);
    expect(defaultPicks(student('Law'), []).exams).toEqual(['CLAT']);
  });

  it("uses the student's own picks once saved, and repicks today's Daily 10 if it wasn't started", () => {
    setState((x) => ({ ...x, profile: student('Engineering'), follows: { exams: [], colleges: [] } }));
    expect(myExams().picked).toBe(false);
    setDaily('2099-01-01', ['x']);
    setExams(['NEET UG'], {}, '2099-01-01');
    expect(myExams()).toEqual({ exams: ['NEET UG'], chosen: {}, picked: true });
    expect(getPrep().daily).toBeUndefined();
    expect(prepSubjects(ALL)).toEqual(['Physics', 'Chemistry', 'Biology']);
  });

  it("keeps today's Daily 10 once the student has started it", () => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    setDaily(today, ['a']);
    recordAttempt({ q: 'a', at: now.toISOString(), score: 1, given: ['A'], secs: 5, mode: 'daily' });
    setExams(['CLAT'], {}, today);
    expect(getPrep().daily?.ids).toEqual(['a']);
  });

  it('builds the Daily 10 only from the picked exams', async () => {
    setState((x) => ({ ...x, profile: student('Engineering'), follows: { exams: [], colleges: [] } }));
    setExams(['CLAT'], {}, '2099-01-02');
    clearBankCache();
    const bank = await loadBank();
    const ids = buildSession(bank, 'daily', '2099-01-02').ids;
    expect(ids.length).toBe(10);
    expect(ids.every((id) => ['English', 'Logical Reasoning', 'Quantitative Aptitude'].includes(bank.byId.get(id)!.subject))).toBe(true);
  });

  it('says what today is for and what is in it', () => {
    expect(examsLine([BOARDS, 'JEE Main'])).toBe('boards and JEE Main');
    expect(examsLine(['JEE Main', 'NEET UG', BOARDS])).toBe('JEE Main, NEET UG and boards');
    expect(subjectMix(['Physics', 'Mathematics', 'Physics', 'Chemistry'])).toBe('2 Physics, 1 Maths, 1 Chemistry');
  });

  it('shows the picker with subjects to choose for boards', () => {
    setState((x) => ({ ...x, profile: student('Medical'), follows: { exams: [], colleges: [] } }));
    const out = html(<PrepExams />);
    expect(out).toContain('Your exams');
    expect(out).toContain('NEET UG');
    expect(out).toContain('Class 12 boards');
    expect(out).toContain('Save my exams');
    expect(out.indexOf('NEET UG')).toBeLessThan(out.indexOf('JEE Main'));
  });

  it('lists official past papers, the student’s exams first, from official sites only', () => {
    const { mine, others } = papersInOrder(['NEET UG']);
    expect(mine.map((p) => p.exam)).toEqual(['NEET UG']);
    expect(others.some((p) => p.exam === 'JEE Advanced')).toBe(true);
    const hosts = new Set(PAST_PAPERS.flatMap((p) => [...p.papers, ...(p.more ? [p.more] : [])]).map((x) => new URL(x.url).host));
    for (const h of hosts) expect(['jeeadv.ac.in', 'www.cbse.gov.in', 'cbseacademic.nic.in', 'jeemain.nta.nic.in', 'neet.nta.nic.in', 'consortiumofnlus.ac.in']).toContain(h);
    for (const p of PAST_PAPERS) for (const x of p.papers) expect(x.url.startsWith('https://')).toBe(true);
    setState((x) => ({ ...x, profile: student('Medical'), follows: { exams: [], colleges: [] } }));
    const out = html(<PrepPapers />);
    expect(out).toContain('Past papers');
    expect(out).toContain('from NTA');
  });

  it('links Prep home to the exam picker and past papers', () => {
    const src = readFileSync(new URL('../screens/prep/PrepHome.tsx', import.meta.url), 'utf8');
    expect(src).toContain("name: 'prepExams'");
    expect(src).toContain("name: 'prepPapers'");
    expect(src).toContain('Which exams are you preparing for?');
  });

});
