import { describe, expect, test } from 'vitest';
import { renderToString } from 'react-dom/server';
import { createElement } from 'react';
import { Colleges } from '../screens/Colleges';
import { setState } from '../lib/store';
import { emptyProfile } from '../screens/questions';
import { withStream } from '../lib/streams';
import { homeTasks } from '../lib/hometasks';

describe('Compare is easy to find', () => {
  test('every stage gets a Compare tile on Home', () => {
    for (const c of ['11', '12', 'other'] as const) expect(homeTasks(c, true)).toContain('compare');
  });
  test('the Colleges tab has a Compare button with the number picked', () => {
    const p = withStream({ ...emptyProfile(), name: 'Asha', homeState: 'Delhi' }, 'Engineering');
    setState((x) => ({ ...x, profile: p, compare: [] }));
    expect(renderToString(createElement(Colleges, { mode: 'explore' }))).toMatch(/Compare/);
    setState((x) => ({ ...x, profile: p, compare: [1, 2] }));
    expect(renderToString(createElement(Colleges, { mode: 'explore' })).replace(/<!-- -->/g, '')).toContain('Compare (2)');
  });
});
