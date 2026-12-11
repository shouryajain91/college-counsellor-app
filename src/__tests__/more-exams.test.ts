import { describe, expect, it } from 'vitest';
import { examGroup } from '../screens/Exams';
import { examStreams, examsOf, otherField } from '../lib/streams';

describe('more exams (Dec 2026)', () => {
  it('files new law, design and commerce exams under their stream', () => {
    expect(examStreams('ILSAT')).toEqual(['Law']);
    expect(examStreams('Pearl Academy Entrance Exam')).toEqual(['Design']);
    expect(examStreams('UGAT')).toEqual(['Commerce']);
    expect(examsOf('Engineering')).toContain('LPU NEST');
    expect(examsOf('Engineering')).toContain('Assam CEE');
  });
  it('keeps NEET and the other non-stream exams out of Engineering', () => {
    expect(otherField('NEET UG')).toBe('Medical');
    expect(otherField('NDA')).toBe('Defence');
    expect(otherField('JEE Main')).toBeNull();
    expect(examGroup('NATA', 'Engineering')).toBe('Architecture');
    expect(examGroup('KIITEE', 'Engineering')).toBe('Engineering');
  });
});
