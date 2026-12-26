import { describe, expect, test } from 'vitest';
import { collegeExamChips, type AcceptedExam } from '../lib/accepted';
import { fetchAcceptedExams } from '../lib/live';

const a = (e: string, l = true, n = false): AcceptedExam => ({ e, l, n });

describe('every exam route on a college page', () => {
  test('Plaksha: no cutoff list, but JEE Main, SAT and ACT from its admission policy all show', () => {
    const c = collegeExamChips([], [a('JEE Main'), a('SAT'), a('ACT')], 'Engineering');
    expect(c.main).toEqual(expect.arrayContaining(['JEE Main', 'SAT', 'ACT']));
    expect(c.main).toHaveLength(3);
    expect(c.nri).toEqual([]);
  });

  test('cutoff exams come first and an exam named in both places shows once', () => {
    const c = collegeExamChips(['JEE Main'], [a('JEE Main'), a('SAT')], 'Engineering');
    expect(c.main).toEqual(['JEE Main', 'SAT']);
  });

  test('JEE Main that only lets students sit JEE Advanced is not listed as a way in (IITs, 26 Dec 2026)', () => {
    const c = collegeExamChips(['JEE Advanced'], [a('JEE Advanced'), { e: 'JEE Main', l: true, n: false, s: true }], 'Engineering');
    expect(c.main).toEqual(['JEE Advanced']);
    expect(collegeExamChips([], [a('JEE Main'), a('JEE Advanced')], 'Engineering').main).toEqual(['JEE Main', 'JEE Advanced']);
  });

  test('an exam only for NRI or foreign seats is listed apart, not with the general routes', () => {
    const c = collegeExamChips(['BITSAT'], [a('BITSAT'), a('SAT', true, true)], 'Engineering');
    expect(c.main).toEqual(['BITSAT']);
    expect(c.nri).toEqual(['SAT']);
  });

  test("a college's own test with no exam page shows as a plain name", () => {
    const c = collegeExamChips([], [a('INSD design aptitude test', false)], 'Design');
    expect(c.main).toEqual([]);
    expect(c.own).toEqual(['INSD design aptitude test']);
  });

  test("exams outside the student's stream drop out, unless that leaves none", () => {
    expect(collegeExamChips(['JEE Main', 'NEET UG'], [], 'Engineering').main).toEqual(['JEE Main']);
    expect(collegeExamChips(['NEET UG'], [], 'Engineering').main).toEqual(['NEET UG']);
  });
});

describe('reading the list', () => {
  test('asks the read-only function for that college and keeps only well-formed rows', async () => {
    let url = '';
    const f = (async (u: string) => { url = String(u); return new Response(JSON.stringify([{ e: 'SAT', l: true, n: false }, { x: 1 }]), { status: 200 }); }) as typeof fetch;
    const list = await fetchAcceptedExams(2272, f);
    expect(url).toContain('rpc/college_exam_list?cid=2272');
    expect(list).toEqual([{ e: 'SAT', l: true, n: false }]);
  });
});
