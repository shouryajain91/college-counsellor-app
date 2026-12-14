import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushReports, reportBody, setReportSend } from '../lib/prep/reports';
import { getPrep, reportQuestion, resetPrep } from '../lib/prep/store';
import { groupPrepReports, setReviewPost, setAdminPassword, listPrepReports, decidePrepReport, type PrepReport } from '../lib/review';

const ls = new Map<string, string>();
beforeEach(() => { ls.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => ls.get(k) ?? null, setItem: (k: string, v: string) => void ls.set(k, v), removeItem: (k: string) => void ls.delete(k) }); });
afterEach(() => { setReportSend(null); setReviewPost(null); resetPrep(); vi.unstubAllGlobals(); });

describe('students report a wrong question', () => {
  it('sends each note once, with its chapter, and keeps it when offline', async () => {
    resetPrep();
    reportQuestion('PHY-12-001', '  answer should be B  ', { subject: 'Physics', chapter: 'Electrostatics' });
    expect(getPrep().reports[0]).toMatchObject({ q: 'PHY-12-001', note: 'answer should be B', subject: 'Physics', chapter: 'Electrostatics' });
    expect(reportBody(getPrep().reports[0])).toMatchObject({ action: 'prep_report', question_id: 'PHY-12-001', note: 'answer should be B', chapter: 'Electrostatics' });

    setReportSend(async () => 0);
    expect(await flushReports()).toBe(0);
    expect(getPrep().reports[0].sent).toBeFalsy();

    const sent: unknown[] = [];
    setReportSend(async (b) => { sent.push(b); return 200; });
    expect(await flushReports()).toBe(1);
    expect(getPrep().reports[0].sent).toBe(true);
    expect(await flushReports()).toBe(0);
    expect(sent).toHaveLength(1);
  });

  it('stops at a rate limit and tries the rest later', async () => {
    resetPrep();
    reportQuestion('A1', 'one'); reportQuestion('A2', 'two');
    let n = 0;
    setReportSend(async () => (++n === 1 ? 200 : 429));
    expect(await flushReports()).toBe(1);
    expect(getPrep().reports.map((r) => !!r.sent)).toEqual([true, false]);
  });

  it('admin sees reports grouped by question, most reported first, and can close one', async () => {
    const r = (id: number, q: string, at: string): PrepReport => ({ id, created_at: at, question_id: q, subject: 'Physics', chapter: null, note: `n${id}`, app_build: 39, status: 'open' });
    const list = [r(3, 'B', '2026-12-14T10:00:00Z'), r(2, 'A', '2026-12-13T10:00:00Z'), r(1, 'A', '2026-12-12T10:00:00Z')];
    expect(groupPrepReports(list).map((g) => [g.q, g.reports.length])).toEqual([['A', 2], ['B', 1]]);

    setAdminPassword('pw');
    const calls: unknown[] = [];
    setReviewPost(async (body) => { calls.push(body); return (body as { action: string }).action === 'prep_reports_list' ? { status: 200, json: { reports: list } } : { status: 200, json: { ok: true } }; });
    expect(await listPrepReports()).toHaveLength(3);
    expect(await decidePrepReport('A', 'fixed')).toBe(true);
    expect(calls[1]).toMatchObject({ action: 'prep_report_decide', question_id: 'A', status: 'fixed' });
  });
});
