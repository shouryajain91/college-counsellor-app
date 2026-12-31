import { describe, expect, it } from 'vitest';
import { screensForLink } from '../lib/applink';
import { data } from '../lib/data';

const SITE = 'https://college-finder-eosin.vercel.app';
// The same encoding as the server's lib/app-links.mjs (base64url, no padding).
const enc = (s: string) => Buffer.from(s, 'utf8').toString('base64url');

describe('Open in app links from WhatsApp', () => {
  it('opens Home for the bare link and for unknown screens', () => {
    expect(screensForLink(`${SITE}/app`)).toEqual([{ name: 'home' }]);
    expect(screensForLink(`${SITE}/app/`)).toEqual([{ name: 'home' }]);
    expect(screensForLink(`${SITE}/app/whatever`)).toEqual([{ name: 'home' }]);
  });

  it('opens the alerts and colleges tabs', () => {
    expect(screensForLink(`${SITE}/app/alerts`)).toEqual([{ name: 'alerts' }]);
    expect(screensForLink(`${SITE}/app/colleges`)).toEqual([{ name: 'colleges', mode: 'foryou' }]);
  });

  it('opens an exam by name, under the Exams tab', () => {
    const exam = data.exams[0].name;
    expect(screensForLink(`${SITE}/app/exam/${enc(exam)}`)).toEqual([{ name: 'exams' }, { name: 'exam', exam }]);
    expect(screensForLink(`${SITE}/app/exam/${enc(exam.toUpperCase())}`)).toEqual([{ name: 'exams' }, { name: 'exam', exam }]);
    expect(screensForLink(`${SITE}/app/exam/${enc('No Such Exam')}`)).toEqual([{ name: 'exams' }]);
  });

  it('opens a college by name, under the Colleges tab', () => {
    const c = data.colleges[0];
    expect(screensForLink(`${SITE}/app/college/${enc(c.name)}`)).toEqual([{ name: 'colleges', mode: 'foryou' }, { name: 'college', id: c.id }]);
    expect(screensForLink(`${SITE}/app/college/${enc('Nowhere Institute')}`)).toEqual([{ name: 'colleges', mode: 'foryou' }]);
  });

  it('opens Prep over Home, only for students it is for', () => {
    expect(screensForLink(`${SITE}/app/prep`, true)).toEqual([{ name: 'home' }, { name: 'prep', from: 'home' }]);
    expect(screensForLink(`${SITE}/app/prep`, false)).toEqual([{ name: 'home' }]);
  });

  it('ignores links that are not app links', () => {
    expect(screensForLink(`${SITE}/`)).toBeNull();
    expect(screensForLink(`${SITE}/share?x=1`)).toBeNull();
    expect(screensForLink('not a url')).toBeNull();
    expect(screensForLink(`${SITE}/app/exam/bad%20name`)).toBeNull();
  });
});
