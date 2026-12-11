import { describe, expect, it } from 'vitest';
import { reply } from '../lib/chat';
import { data } from '../lib/data';
import { routesFor } from '../lib/live';
import { predictAll } from '../lib/predict';
import { evalAll } from '../lib/scholarships';
import { ensureMainExams, routeStream, streamInfo, withStream } from '../lib/streams';
import type { Profile } from '../lib/types';
import { whyFits } from '../lib/why';
import { questionsFor } from '../screens/questions';

const base = (patch: Partial<Profile> = {}): Profile => ({
  name: 'Asha', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: [], ...patch,
});

describe('streams', () => {
  it('picking a stream adds its main exams and drops other streams', () => {
    const eng = base({ stream: 'Engineering', scores: { 'JEE Main': { rank: 20000 }, BITSAT: { score: 250 } }, branches: ['Computer Science'] });
    const d = withStream(eng, 'Design');
    expect(d.stream).toBe('Design');
    expect(Object.keys(d.scores).sort()).toEqual(['NID DAT', 'NIFT', 'UCEED']);
    expect(d.branches).toEqual([]);
    const law = withStream(eng, 'Law');
    expect(Object.keys(law.scores)).toEqual(['CLAT']);
  });

  it('keeps an engineering student\'s exams and always adds JEE Main', () => {
    const p = withStream(base({ scores: { KCET: { rank: 5000 } } }), 'Engineering');
    expect(Object.keys(p.scores).sort()).toEqual(['JEE Main', 'KCET']);
    expect(Object.keys(ensureMainExams(base()).scores)).toEqual(['JEE Main']);
  });

  it('shows design colleges, and only design colleges, to a design student', () => {
    const p = withStream(base(), 'Design');
    p.scores.NIFT = { status: 'taken', rank: 800 };
    const preds = predictAll(p);
    expect(preds.length).toBeGreaterThan(5);
    expect(preds.every((x) => routeStream(x.route) === 'Design')).toBe(true);
    expect(preds.some((x) => /Fashion Technology/.test(x.college.name))).toBe(true);
  });

  it('does not show design seats to an engineering student, even at IITs', () => {
    const p = base({ stream: 'Engineering', scores: { 'JEE Main': { rank: 5000 }, UCEED: { rank: 10 } } });
    expect(predictAll(p).every((x) => routeStream(x.route) === 'Engineering')).toBe(true);
  });

  it('matches law, sciences and commerce students to their own colleges', () => {
    const law = withStream(base(), 'Law');
    law.scores.CLAT = { status: 'taken', rank: 1500 };
    const lp = predictAll(law);
    expect(lp.length).toBeGreaterThan(5);
    expect(lp.every((x) => x.route === 'CLAT')).toBe(true);

    const sci = withStream(base(), 'Sciences');
    sci.scores['CUET UG'] = { status: 'taken', score: 180 };
    expect(predictAll(sci).some((x) => x.route === 'DU CSAS (CUET UG)')).toBe(true);
    expect(predictAll(sci).some((x) => x.route === 'DU CSAS B.Com (CUET UG)')).toBe(false);

    const com = withStream(base(), 'Commerce');
    com.scores['CUET UG'] = { status: 'taken', score: 210 };
    const cp = predictAll(com);
    expect(cp.length).toBeGreaterThan(5);
    expect(cp.every((x) => x.route === 'DU CSAS B.Com (CUET UG)')).toBe(true);
  });

  it('talks about the stream\'s headline course, not Computer Science', () => {
    const law = withStream(base(), 'Law');
    law.scores.CLAT = { status: 'taken', rank: 1500 };
    law.branches = ['BA LLB'];
    const pred = predictAll(law).find((x) => x.cseClosing != null)!;
    const text = whyFits(law, pred).map((r) => r.text).join(' ');
    expect(text).toMatch(/BA LLB/);
    expect(text).not.toMatch(/Computer Science|branch/);
  });

  it('asks the stream before exams and specialisation, with the stream\'s own options', () => {
    const p = withStream(base(), 'Design');
    const ids = questionsFor(p).map((q) => q.id);
    expect(ids.indexOf('stream')).toBeGreaterThan(ids.indexOf('class'));
    expect(ids.indexOf('stream')).toBeLessThan(ids.indexOf('exams'));
    expect(ids.indexOf('stream')).toBeLessThan(ids.indexOf('branch'));
    expect(ids).toContain('score:NIFT');
    expect(streamInfo('Design').specialisations.map((s) => s.label)).toContain('Fashion design');
  });

  it('only asks a score for exams that have cutoffs', () => {
    const p = withStream(base(), 'Design');
    p.scores.SEED = { status: 'upcoming' };
    expect(questionsFor(p).map((q) => q.id)).not.toContain('score:SEED');
  });

  it('fetches live cutoffs for the stream\'s routes only', () => {
    expect(routesFor(withStream(base(), 'Design'))).toEqual(['NID DAT', 'NIFT', 'UCEED']);
    const com = withStream(base(), 'Commerce');
    expect(routesFor(com)).toEqual(['DU CSAS B.Com (CUET UG)']);
    expect(routesFor(withStream(base(), 'Engineering'))).toContain('JoSAA (NIT/IIIT/GFTI)');
  });

  it('switches the chat to the stream of the exam asked about', () => {
    const r = reply('NIFT rank 800', base({ stream: 'Engineering', scores: { 'JEE Main': {} } }));
    expect(r.colleges?.length).toBeGreaterThan(0);
    expect(r.colleges!.every((id) => /Fashion|NIFT/.test(data.colleges.find((c) => c.id === id)!.name))).toBe(true);
    expect(r.learned?.stream).toBe('Design');
  });

  it('leaves out scholarships that need another stream\'s exam', () => {
    const d = withStream(base(), 'Design');
    const names = evalAll(d).map((r) => r.s);
    expect(names.every((s) => s.tiers.some((t) => t.conds.every((c) => !c[1] || ['UCEED', 'NID DAT', 'NIFT', 'SEED', 'MITID DAT', 'NMIMS DAT', 'UID DAT', 'FDDI AIST', 'MAH B.Design CET'].includes(c[1]))))).toBe(true);
    const eng = withStream(base(), 'Engineering');
    expect(evalAll(eng).length).toBeGreaterThan(evalAll(d).length);
  });

  it('suggests the stream\'s top colleges in chat before any score is saved', () => {
    for (const stream of ['Design', 'Engineering'] as const) {
      const r = reply('Suggest colleges for me', base({ stream, scores: { [stream === 'Design' ? 'UCEED' : 'JEE Main']: { status: 'upcoming' } } }));
      expect(r.text).toMatch(/haven't added a rank or score yet/);
      expect(r.colleges?.length).toBeGreaterThan(0);
    }
    // a rank in the message still gives chances
    expect(reply('JEE Main rank 15000', base({ stream: 'Engineering', scores: { 'JEE Main': { status: 'upcoming' } } })).text).not.toMatch(/haven't added/);
  });
});
