import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importCsv, importFile, importJson, letters, makePack, numericAnswer, parseCsv } from '../lib/prep/importBank';

const head = 'exam,year,subject,chapter,type,question,option_a,option_b,option_c,option_d,answer,solution,marks,negative\n';

describe('question bank import', () => {
  it('reads quoted cells with commas, quotes and line breaks', () => {
    const rows = parseCsv('﻿a,b\r\n"x, y","say ""hi""\nthere"\n');
    expect(rows).toEqual([['a', 'b'], ['x, y', 'say "hi"\nthere']]);
  });

  it('understands the ways answers are written', () => {
    expect(letters('(B)', 4)).toEqual(['B']);
    expect(letters('b', 4)).toEqual(['B']);
    expect(letters('2', 4)).toEqual(['B']);
    expect(letters('A, C', 4)).toEqual(['A', 'C']);
    expect(letters('AC', 4)).toEqual(['A', 'C']);
    expect(letters('E', 4)).toBeNull();
    expect(numericAnswer('2.5')).toEqual(['2.5']);
    expect(numericAnswer('2.6 - 2.4')).toEqual(['2.4', '2.6']);
    expect(numericAnswer('2.4 to 2.6')).toEqual(['2.4', '2.6']);
    expect(numericAnswer('about 3')).toBeNull();
  });

  it('turns rows into questions and works out the type when it is left empty', () => {
    const res = importCsv(head + [
      'JEE Main,2024,Physics,Units,,Q1,1,2,3,4,B,because,4,1',
      'JEE Main,2024,Physics,Units,,Q2,1,2,3,4,"A,D",both,4,2',
      'JEE Main,2024,Physics,Units,,Q3,,,,,9.8,g,4,0',
      'CBSE Class 12,2024,Physics,Units,,Explain units,,,,,,model answer,3,',
    ].join('\n'));
    expect(res.problems).toEqual([]);
    expect(res.questions.map((q) => q.type)).toEqual(['single', 'multi', 'numeric', 'written']);
    expect(res.questions[0]).toMatchObject({ exam: 'JEE Main', year: 2024, marks: 4, negative: 1, answer: ['B'], options: ['1', '2', '3', '4'] });
    expect(new Set(res.questions.map((q) => q.id)).size).toBe(4);
  });

  it('lists problems by spreadsheet row and leaves those rows out', () => {
    const res = importCsv(head + [
      ',,Physics,Units,single,Q1,1,2,3,4,E,sol,,',
      ',,Physics,,single,Q2,1,2,3,4,A,sol,,',
      ',,Physics,Units,single,Q3,1,2,3,4,"A,B",sol,,',
      ',,Physics,Units,single,Q4,1,2,3,4,A,,,',
      ',,Physics,Units,single,Q5,1,2,3,4,A,fine,,',
    ].join('\n'));
    expect(res.questions).toHaveLength(1);
    expect(res.problems.map((p) => p.row)).toEqual([2, 3, 4, 5]);
    expect(res.problems[0].message).toContain('isn\'t an option letter');
    expect(res.problems[1].message).toContain('Chapter');
  });

  it('refuses a file without the needed columns, and the same id twice', () => {
    expect(importCsv('subject,question\nP,Q').problems[0].message).toContain('chapter, solution');
    const dup = importCsv('id,subject,chapter,question,solution,type\nx1,P,C,Q,S,written\nx1,P,C,Q2,S,written');
    expect(dup.questions).toHaveLength(1);
    expect(dup.problems[0]).toMatchObject({ row: 3, id: 'x1' });
  });

  it('reads JSON with an options list and a chapter order', () => {
    const res = importJson(JSON.stringify({ title: 'Set', chapters: { Maths: ['B', 'A'] }, questions: [{ subject: 'Maths', chapter: 'A', question: 'q', options: ['x', 'y'], answer: 'A', solution: 's' }] }));
    expect(res.problems).toEqual([]);
    expect(res.title).toBe('Set');
    expect(res.chapters).toEqual({ Maths: ['B', 'A'] });
    const pack = makePack(res.questions, { id: 'My Set', title: 'Set', audience: 'testers' });
    expect(pack).toMatchObject({ id: 'My-Set', count: 1, subjects: ['Maths'], audience: 'testers' });
  });

  it('the template in the docs imports cleanly', () => {
    const text = readFileSync(new URL('../../docs/prep-question-bank-template.csv', import.meta.url), 'utf8');
    const res = importFile('template.csv', text);
    expect(res.problems).toEqual([]);
    expect(res.questions).toHaveLength(2);
    expect(res.questions.every((q) => q.reviewed)).toBe(true);
  });
});
