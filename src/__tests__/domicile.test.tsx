import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DomicileRuleBox } from '../components/DomicileRule';
import { domicileRule, domicileStates, streamKey } from '../lib/domicile';
import { ALL_STATES } from '../lib/data';

describe('domicile rules', () => {
  it('has a rule for every state the app lists', () => {
    const have = new Set(domicileStates());
    expect(ALL_STATES.filter((s) => !have.has(s))).toEqual([]);
  });
  it('picks the rule for the student stream', () => {
    expect(streamKey({ stream: 'Medical' })).toBe('medical');
    expect(streamKey({})).toBe('engineering');
    expect(streamKey({ stream: 'Law' })).toBe('other');
    expect(domicileRule('Karnataka', { stream: 'Medical' })?.stream).toBe('medical');
    expect(domicileRule('Karnataka', { stream: 'Engineering' })?.rule.ways.join(' ')).toMatch(/7 academic years/);
    expect(domicileRule('Puducherry', { stream: 'Medical' })).not.toBeNull();
    expect(domicileRule('Nowhere', { stream: 'Medical' })).toBeNull();
  });
  it('every rule has at least one way and no links', () => {
    for (const s of domicileStates()) for (const k of ['medical', 'engineering', 'other'] as const) {
      const r = domicileRule(s, { stream: k === 'medical' ? 'Medical' : k === 'engineering' ? 'Engineering' : 'Law' });
      if (!r) continue;
      expect(r.rule.ways.length).toBeGreaterThan(0);
      expect(JSON.stringify(r.rule)).not.toMatch(/https?:\/\//);
    }
  });
  it('shows the ways inside the home-state question', () => {
    const html = renderToString(<DomicileRuleBox state="Karnataka" p={{ stream: 'Engineering' }} />).replace(/<!-- -->/g, '');
    expect(html).toContain('Karnataka counts you as a home student');
    expect(html).toContain('7 academic years');
  });
});
