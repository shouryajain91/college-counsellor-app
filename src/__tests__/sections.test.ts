import { afterEach, describe, expect, it } from 'vitest';
import { applySections, hasSection, sectionUsp, setSections, setStudentSection } from '../lib/sections';
import { noCutoffYet, ownNotes, sectionFor } from '../lib/pool';
import { feesFor, parseTrust } from '../lib/trust';
import { collegeRows } from '../lib/similar';
import { admissionGuide } from '../lib/admission';
import { examsForCollege } from '../lib/notify';
import { cutoffsByCollege, data } from '../lib/data';
import type { College, Profile } from '../lib/types';

const pick = () => data.colleges.find((c) => c.fee4yLakh != null && (cutoffsByCollege.get(c.id) ?? []).some((r) => /JoSAA/.test(r.r)))!;
const both = (c: College) => setSections([
  { id: c.id, section: 'Engineering', fee4yLakh: 19.58, feeConf: 'official', salaryLpa: 6.8 },
  { id: c.id, section: 'Commerce', fee4yLakh: 4.42, feeYears: 3, usp: ['a term abroad'] },
]);
afterEach(() => { setSections(null); setStudentSection(null); applySections(); });

describe('one page for a college with several sections', () => {
  it('shows each student their own section\'s fee, and never another section\'s salary', () => {
    const c = pick(), old = { ...c };
    both(c);
    setStudentSection('Engineering');
    expect([c.fee4yLakh, c.feeConf, c.salaryLpa]).toEqual([19.58, 'official', 6.8]);
    setStudentSection('Commerce');
    expect([c.fee4yLakh, c.feeConf, c.feeYears, c.salaryLpa, c.placementPct]).toEqual([4.42, undefined, 3, null, null]);
    expect(sectionUsp(c.id, 'Commerce')).toEqual(['a term abroad']);
    setStudentSection('Law'); // not taught here: the page's own figures
    expect(c.fee4yLakh).toBe(old.fee4yLakh);
    setSections(null); applySections();
    expect(c).toEqual(old);
  });
  it('is listed in every section, and says so when only another section has cutoffs', () => {
    const c = pick();
    both(c);
    expect(hasSection(c.id, 'Commerce')).toBe(true);
    expect(sectionFor(c.id, 'Commerce')).toBe('Commerce');
    expect(noCutoffYet(c, 'Commerce')).toBe(true);
    setStudentSection('Engineering');
    expect(cutoffsByCollege.get(c.id)?.length).toBeGreaterThan(0);
    setStudentSection('Commerce');
    expect((cutoffsByCollege.get(c.id) ?? []).filter((k) => !k.e)).toEqual([]);
    expect(examsForCollege(c.id)).not.toContain('JEE Main');
    const p = { stream: 'Commerce', category: 'OPEN', homeState: c.state, scores: {}, branches: [], classLevel: '12' } as unknown as Profile;
    expect(collegeRows(c.id, p)).toEqual([]);
  });
  it('leaves a college with one section alone', () => {
    const c = pick(), old = { ...c };
    setSections([{ id: c.id, section: 'Engineering', fee4yLakh: 1 }]);
    setStudentSection('Engineering'); applySections();
    expect(c).toEqual(old);
    expect(hasSection(c.id, 'Engineering')).toBe(false);
  });
  it('keeps detailed fees apart by section', () => {
    const row = (type: string, courses: string, total: number) => ({ type, courses, total, source: 'x', year: '2026-27' });
    const t = parseTrust({ fees: [row('Engineering', 'B.Tech Computer Science', 1900000), row('Law', 'BBA LLB', 1180000), row('Commerce and arts', 'BBA', 442000)] });
    expect(feesFor(t, 'Commerce').map((f) => f.total)).toEqual([442000]);
    expect(feesFor(t, 'Law').map((f) => f.total)).toEqual([1180000]);
    expect(feesFor(t, 'Sciences')).toEqual([]);
  });
});

describe('notes written for one section', () => {
  it('are not shown to a student of another', () => {
    const id = 2273; // Jamia Millia Islamia: a guide and an exam list written for B.Tech
    setSections([{ id, section: 'Engineering' }, { id, section: 'Law' }]);
    setStudentSection('Engineering');
    const guide = admissionGuide(id);
    expect(ownNotes(id)).toBe(true);
    setStudentSection('Law');
    expect(ownNotes(id)).toBe(false);
    expect(admissionGuide(id)).toBeNull();
    setSections(null);
    expect(admissionGuide(id)).toEqual(guide);
  });
});
