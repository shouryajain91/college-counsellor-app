import { expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { Colleges } from '../screens/Colleges';
import { Home } from '../screens/Home';
import { setState } from '../lib/store';
import { emptyProfile } from '../screens/questions';
import { withStream } from '../lib/streams';
import { bundled, data } from '../lib/data';
import { fetchLive, applyLive } from '../lib/live';

const ucd = [[1,16],[3,28],[4,84],[6,42],[12,93],[16,78],[66,171]];
const nid = [[2639,47],[2645,202],[2646,238],[2647,371],[2648,587]];
const nift = [[2640,62],[2641,84],[2642,306],[2643,105],[2644,319]];
const rows = [
  ...ucd.map(([c, v]) => ({ route: 'UCEED', college_id: c, program: 'B.Des (UCEED)', quota: 'A', category: 'OPEN', closing: v, unit: 'rank' })),
  ...nid.map(([c, v]) => ({ route: 'NID DAT', college_id: c, program: 'B.Des / integrated (NID)', quota: 'A', category: 'OPEN', closing: v, unit: 'rank' })),
  ...nift.map(([c, v]) => ({ route: 'NIFT', college_id: c, program: 'NIFT: Bachelor of Design (Fashion Communication)', quota: 'A', category: 'OPEN', closing: v, unit: 'rank' })),
];
const col = (id: number, name: string, fee: number, nirf: number | null = null) => ({ id, name, city: 'X', state: 'Delhi', tier: null, nirf: nirf ? `Rank ${nirf}` : null, nirf_rank: nirf, median_salary_lpa: null, placement_pct: null, fee_4yr_lakh: fee });
const colleges = [...ucd.map(([c]) => col(c, `IIT ${c}`, 12, c)), ...nid.map(([c]) => col(c, `National Institute of Design ${c}`, 18)), ...nift.map(([c]) => col(c, `National Institute of Fashion Technology ${c}`, 17.97))];

const json = (b: unknown) => ({ ok: true, status: 200, json: async () => b }) as Response;
const fake = (async (url: string) => {
  const u = decodeURIComponent(url);
  const off = /offset=(\d+)/.exec(u)?.[1];
  const page = <T,>(a: T[]) => (off && off !== '0' ? [] : a);
  if (u.includes('/exams?')) return json(page(bundled.exams.map((e) => ({ name: e.name, apply: e.apply, exam_date: e.examDate, result_date: e.resultDate, conf: e.conf, note: e.note, pool: e.pool }))));
  if (u.includes('/scholarships?')) return json(page(bundled.scholarships.map((s) => ({ id: s.id, name: s.name, level: s.level, state: s.state ?? null, college_id: s.college_ids?.[0] ?? null, tiers: [] }))));
  if (u.includes('/calendar_events?')) return json(page(bundled.events.map((e) => ({ id: e.id, kind: e.kind, date: e.date, conf: e.conf, label: e.label, exams: e.exams }))));
  if (u.includes('select=year,unit')) { const r = /route=eq\.([^&]+)/.exec(u)![1]; return json(rows.some((x) => x.route === r) ? [{ year: 2026, unit: 'rank' }] : []); }
  if (u.includes('/cutoffs?')) { const r = /route=eq\.([^&]+)/.exec(u)![1]; return json(page(rows.filter((x) => x.route === r))); }
  if (u.includes('/colleges?')) return json(colleges);
  throw new Error('unexpected ' + u);
}) as unknown as typeof fetch;

test('a Design student still sees design colleges after live data loads', async () => {
  const p = withStream({ ...emptyProfile(), name: 'Asha', homeState: 'Delhi', budgetLakh: 10 }, 'Design');
  setState((x) => ({ ...x, profile: p }));
  applyLive(await fetchLive(p, fake));
  expect(data.colleges.length).toBeGreaterThan(0);
  for (const el of [createElement(Colleges, { mode: 'explore' }), createElement(Colleges, { mode: 'foryou' }), createElement(Home)]) {
    expect((renderToString(el).match(/row-card/g) ?? []).length).toBeGreaterThan(0);
  }
});
