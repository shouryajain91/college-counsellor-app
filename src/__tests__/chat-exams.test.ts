import { describe, expect, test } from 'vitest';
import { parse, reply } from '../lib/chat';
import { withStream } from '../lib/streams';
import { emptyProfile } from '../screens/questions';
import type { Profile } from '../lib/types';

const eng = (state = 'Karnataka'): Profile => withStream({ ...emptyProfile(), name: 'Ravi', homeState: state }, 'Engineering');
const law = (): Profile => withStream({ ...emptyProfile(), name: 'Asha', homeState: 'Bihar' }, 'Law');

describe('a student who does not know their exams', () => {
  test.each([
    'tell me which exams',
    'which exams should I take',
    "I don't know exams",
    'i dont know which exam to give',
    'what exams can i write for engineering',
    'konsa exam dena chahiye',
  ])('"%s" gets the exams to take, not a request for a rank', (msg) => {
    expect(parse(msg).intent).toBe('exams');
    const r = reply(msg, eng());
    expect(r.text).toMatch(/JEE Main/);
    expect(r.text).not.toMatch(/Tell me a rank/);
    expect(r.colleges).toBeUndefined();
  });

  test('engineering lists the home-state exam', () => {
    expect(reply('which exams should I take', eng('Karnataka')).text).toMatch(/KCET/);
    expect(reply('which exams should I take', eng('Maharashtra')).text).toMatch(/MHT CET/);
  });

  test('law lists CLAT first and other law exams', () => {
    const r = reply('I dont know which exams', law());
    expect(r.text).toMatch(/start with CLAT/);
    expect(r.text).toMatch(/AILET|SLAT/);
  });

  test('exam dates questions still go to dates', () => {
    expect(parse('when is the JEE Main exam').intent).toBe('dates');
    expect(parse('what is the exam date').intent).toBe('dates');
  });

  test('"I don\'t know" to a rank shows colleges without asking for the rank again', () => {
    const r = reply("I don't know my rank", eng());
    expect(r.colleges!.length).toBeGreaterThan(0);
    expect(r.text).not.toMatch(/Tell me a rank/);
    expect(r.chips).toContain('Which exams should I take?');
    expect(parse(r.chips![0]).intent).toBe('exams');
  });
});
