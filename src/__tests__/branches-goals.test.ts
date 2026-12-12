import { describe, expect, it } from 'vitest';
import { branchGroup, inBranch } from '../lib/courses';
import { goalOptions, streamInfo, withStream } from '../lib/streams';
import type { Profile } from '../lib/types';

const base: Profile = { name: 'A', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: {}, branches: [], stream: 'Engineering' };

describe('branches grouped by stream', () => {
  it('groups engineering branches under Computers, Electronics and so on', () => {
    const specs = streamInfo('Engineering').specialisations;
    expect(specs.filter((s) => s.group === 'Computers').map((s) => s.key)).toEqual(['Computer Science', 'AI', 'Data Science', 'IT', 'Cyber']);
  });
  it('matches a picked sub-branch to its own courses only', () => {
    expect(inBranch('Artificial Intelligence and Machine Learning (4 Years, Bachelor of Technology)', 'Engineering', 'AI')).toBe(true);
    expect(inBranch('Computer Science and Engineering (4 Years, Bachelor of Technology)', 'Engineering', 'AI')).toBe(false);
    expect(inBranch('Information Technology (4 Years, Bachelor of Technology)', 'Engineering', 'IT')).toBe(true);
    expect(inBranch('Artificial Intelligence and Machine Learning (4 Years, Bachelor of Technology)', 'Engineering', 'Computer Science')).toBe(true);
    expect(branchGroup('Data Science')).toBe('Computer Science');
  });
  it('knows the other law degrees', () => {
    expect(inBranch('B.Com LLB (Hons.)', 'Law', 'BCom LLB')).toBe(true);
    expect(inBranch('B.A. LL.B. (Hons.)', 'Law', 'BCom LLB')).toBe(false);
  });
});

describe('plans after college', () => {
  it('offers choices that fit the stream', () => {
    expect(goalOptions('Engineering').map((o) => o.value)).toContain('mba');
    expect(goalOptions('Law').map((o) => o.value)).toContain('judiciary');
  });
  it('drops goals that do not fit a new stream', () => {
    const p = withStream({ ...base, goals: ['mba', 'judiciary'] }, 'Law');
    expect(p.goals).toEqual(['judiciary']);
  });
});
