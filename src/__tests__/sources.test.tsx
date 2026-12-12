import { afterEach, describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { NavContext, SourceLink, type Nav } from '../components/ui';
import { bundled, data, examByName, reindex } from '../lib/data';
import { applyBundled, withSources } from '../lib/live';
import { examTimeline, plannedReminders, reminderBody, urlOfTapped } from '../lib/notify';
import { eventSource, examSource, hostOf, isUrl, OFFICIAL } from '../lib/sources';

const plain = (html: string) => html.replace(/<!-- -->/g, '');

afterEach(() => applyBundled());

describe('every exam date carries a link to its source', () => {
  test('the bundled data has a source for every event and every exam', () => {
    for (const ev of bundled.events) expect(eventSource(ev, examByName), `event ${ev.id}`).toMatch(/^https:\/\//);
    for (const e of bundled.exams) expect(examSource(e), e.name).toMatch(/^https?:\/\//);
  });

  test('an exam with no source page of its own falls back to its official site', () => {
    const jee = bundled.exams.find((e) => e.name === 'JEE Main')!;
    expect(jee.source).toBeUndefined();
    expect(examSource(jee)).toBe(OFFICIAL['JEE Main']);
    expect(examSource(undefined, 'BITSAT')).toBe('https://www.bitsadmission.com/');
  });

  test('timeline dates, including exam-derived ones, all carry a source', () => {
    for (const exam of ['JEE Main', 'BITSAT', 'CLAT', 'UCEED']) {
      const items = examTimeline(exam);
      expect(items.length, exam).toBeGreaterThan(0);
      for (const it of items) expect(isUrl(it.source), `${exam} ${it.title}`).toBe(true);
    }
  });

  test('phone reminders name the source site and open it on tap', () => {
    const items = examTimeline('JEE Main').filter((i) => i.date >= '2026-12-01');
    const list = plannedReminders(items, new Date('2026-12-01T00:00:00'));
    expect(list.length).toBeGreaterThan(0);
    for (const r of list) {
      expect(r.url).toMatch(/^https:\/\//);
      expect(r.body).toContain(`Source: ${hostOf(r.url!)}`);
    }
    expect(reminderBody({ why: 'For NIT Trichy', source: 'https://www.josaa.nic.in/x' })).toBe('For NIT Trichy. Source: josaa.nic.in. Tap to open it.');
    expect(reminderBody({})).toBe('Tap to see the details in College Counsellor.');
    expect(urlOfTapped({ url: 'https://josaa.nic.in' })).toBe('https://josaa.nic.in');
    expect(urlOfTapped({ url: 'javascript:alert(1)' })).toBeNull();
    expect(urlOfTapped(undefined)).toBeNull();
  });

  test('live data without sources keeps the bundled links', () => {
    const ex = bundled.exams.find((e) => e.source)!;
    const ev = bundled.events.find((e) => e.source)!;
    const got = withSources([{ ...ex, source: undefined }], [{ ...ev, source: undefined }, { ...ev, id: 99999, source: undefined }]);
    expect(got.exams[0].source).toBe(ex.source);
    expect(got.events[0].source).toBe(ev.source);
    expect(got.events[1].source).toBeUndefined();
    // and a live event with no link of its own still gets its exam's page
    data.events = [{ id: 99999, kind: 'exam', date: '2027-04-01', conf: 'estimated', label: 'New date', exams: ['JEE Main'] }];
    reindex();
    expect(examTimeline('JEE Main').find((i) => i.key === 'ev99999')?.source).toBe(OFFICIAL['JEE Main']);
  });

  test('date rows show the source as a link', () => {
    const nav: Nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
    const html = plain(renderToString(createElement(NavContext.Provider, { value: nav }, createElement(SourceLink, { url: 'https://www.uceed.iitb.ac.in/2027/important-dates.html' }))));
    expect(html).toContain('href="https://www.uceed.iitb.ac.in/2027/important-dates.html"');
    expect(html).toContain('Source: uceed.iitb.ac.in');
    expect(html).toContain('target="_blank"');
    expect(renderToString(createElement(SourceLink, { url: undefined }))).toBe('');
  });
});
