import { afterEach, describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import type { ReactElement } from 'react';
import { aiAsk, forServer, setAiFetch } from '../lib/ai';
import { starters } from '../lib/chat';
import { CORE_QUESTIONS, emptyProfile } from '../screens/questions';
import type { Profile } from '../lib/types';

const streamQ = CORE_QUESTIONS.find((q) => q.id === 'stream')!;
afterEach(() => setAiFetch(null));

describe('"Not sure yet" at the stream question', () => {
  it('offers Not sure yet, and picking it shows engineering while marking the student unsure', () => {
    let p: Profile = { ...emptyProfile(), name: 'Asha' };
    const pick = (v: string) => ((streamQ.render(p, (n) => { p = n; }) as ReactElement<{ onChange: (v: string) => void }>).props.onChange(v));
    expect(renderToString(<>{streamQ.render(p, () => {})}</>)).toContain('Not sure yet');
    pick('unsure');
    expect(p.stream).toBe('Engineering');
    expect(p.streamUnsure).toBe(true);
    expect(streamQ.valid(p)).toBe(true);
    expect(streamQ.summary(p)).toMatch(/Not sure yet/);
    expect(streamQ.why(p)).toMatch(/counsellor/);
    pick('Law');
    expect(p.stream).toBe('Law');
    expect(p.streamUnsure).toBeUndefined();
  });

  it('sends an unsure student to the counsellor without a stream or branches, so it asks which streams', async () => {
    const p: Profile = { ...emptyProfile(), name: 'Asha', stream: 'Engineering', streamUnsure: true, branches: ['Any'] };
    expect(forServer(p)?.stream).toBeUndefined();
    expect(forServer(p)?.branches).toEqual([]);
    const sure: Profile = { ...p, streamUnsure: undefined };
    expect(forServer(sure)).toBe(sure);
    const bodies: unknown[] = [];
    setAiFetch((async (_u: string, init?: RequestInit) => { bodies.push(JSON.parse(String(init?.body))); return { ok: true, status: 200, json: async () => ({ text: 'Which streams are you considering?' }) } as Response; }) as unknown as typeof fetch);
    await aiAsk({ id: 'i', token: 't', phone: '+919876543210' }, 'hi', p);
    expect((bodies[0] as { profile: Profile }).profile.stream).toBeUndefined();
    expect((bodies[0] as { profile: Profile }).profile.branches).toEqual([]);
  });

  it('starts the chat with "Help me pick a stream" for an unsure student only', () => {
    const p: Profile = { ...emptyProfile(), name: 'Asha', stream: 'Engineering', streamUnsure: true };
    expect(starters(p)[0]).toBe('Help me pick a stream');
    expect(starters({ ...p, streamUnsure: undefined })).not.toContain('Help me pick a stream');
  });
});
