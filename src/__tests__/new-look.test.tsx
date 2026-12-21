import { describe, it, expect, beforeAll } from 'vitest';
import { renderToString } from 'react-dom/server';
import { setState, getState } from '../lib/store';
import type { Profile } from '../lib/types';
import { homeStories, quotaPairs, stateMark, daysTo } from '../lib/stories';
import { collegeStories, examStories } from '../lib/pageStories';
import { HomeStories } from '../screens/HomeStories';
import { StoryRow, StoryStrip, StoryViewer } from '../components/Stories';
import { collegeById } from '../lib/data';
import { NEW_UX } from '../lib/newUx';

const profile: Profile = {
  name: 'Aarav', stream: 'Engineering', classLevel: '12', homeState: 'Uttar Pradesh', category: 'OPEN', gender: 'male',
  scores: { 'JEE Main': { status: 'upcoming', percentile: 94 } }, branches: ['Computer Science'],
};

describe('new-look test app', () => {
  beforeAll(() => { setState((x) => ({ ...x, profile, shortlist: [511, 138] })); });

  it('is off in the live build', () => { expect(NEW_UX).toBe(false); });

  it('makes a few home insights from the student profile, each saying why it matters', () => {
    const list = homeStories(getState(), 4, '2026-12-19');
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(5);
    for (const st of list) { expect(st.title.length).toBeGreaterThan(5); expect(st.label.length).toBeLessThan(24); expect(!!(st.why || st.body)).toBe(true); }
    expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
  });

  it('works out the home-state edge only from real cutoff pairs', () => {
    for (const x of quotaPairs(profile, () => true)) expect(x.home.m).toBeGreaterThan(x.other.m);
  });

  it('short state marks', () => {
    expect(stateMark('Uttar Pradesh')).toBe('UP');
    expect(stateMark('Delhi')).toBe('DL');
    expect(daysTo('2027-01-22', '2026-12-19')).toBe(34);
  });

  it('renders the new home', () => {
    const html = renderToString(<HomeStories />);
    expect(html).toContain('Hi Aarav');
    expect(html).toContain('ux-pc');
    expect(html).toContain('Colleges');
  });

  it('renders the row, strip and viewer', () => {
    const list = homeStories(getState(), 0, '2026-12-19');
    if (!list.length) list.push({ id: 'x', label: 'Test', mark: '1', tone: 'blue', title: 'A test story title', why: 'Because' });
    if (list.length) expect(renderToString(<StoryRow stories={list} onOpen={() => {}} />)).toContain('ux-insight');
    expect(renderToString(<StoryStrip title="Summary" stories={list} onOpen={() => {}} />)).toContain('ux-card');
    const v = renderToString(<StoryViewer stories={list} start={0} onClose={() => {}} onAction={() => {}} />);
    expect(v).toContain(list[0].title.replace(/'/g, '&#x27;').slice(0, 10));
  });

  it('lists every way in on a college summary', () => {
    const c = (collegeById.get(511) ?? [...collegeById.values()][0])!;
    const ways = [{ key: 'a', label: 'JEE Main', db: 'JEE Main', kind: 'exam', uses: [], courses: [], ncourses: 0, allCourses: true },
      { key: 'b', label: 'UPTAC', db: null, kind: 'exam', uses: [], courses: [], ncourses: 0, allCourses: true }] as never;
    const list = collegeStories({ c, p: profile, pred: null, standsOut: ['strong placements'], ways, schemes: [], short: 'MMMUT' });
    const w = list.find((x) => x.id.includes(':ways:'))!;
    expect(w.body).toContain('JEE Main');
    expect(w.body).toContain('UPTAC');
  });

  it('makes exam stories without crashing for any exam', () => {
    expect(Array.isArray(examStories('JEE Main', '2026-12-19'))).toBe(true);
    expect(examStories('No such exam', '2026-12-19')).toEqual([]);
  });
});
