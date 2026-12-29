import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NavContext } from '../components/ui';
import { collegeFacts, setLiveFacts } from '../lib/info';
import { collegeStanding, pctLine } from '../lib/standing';
import { setState } from '../lib/store';
import type { Profile } from '../lib/types';
import { CollegeDetail } from '../screens/CollegeDetail';

const nav = { push: () => {}, back: () => {}, tab: () => {}, toast: () => {} };
const law: Profile = { name: 'A', stream: 'Law', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: ['BA LLB'] };
const text = (id: number) => renderToString(<NavContext.Provider value={nav}><CollegeDetail id={id} /></NavContext.Provider>).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

describe('richer college pages', () => {
  it('shows NALSAR fees, hostel and NIRF from stored facts', () => {
    const f = collegeFacts(3023, 'Law')!;
    expect(f.fee).toBe(15.2);
    expect(f.hostel).toBe(67000);
    expect(f.feeSource).toBe('official');
    expect(f.nirfLabel).toBe('NIRF Law 2025 #3');
    expect(f.tags).toContain('National Law University');
  });
  it('works out how hard NALSAR is to get into and where it ranks on CLAT', () => {
    const s = collegeStanding(3023, 'Law', collegeFacts(3023, 'Law'), 'NLU');
    expect(s.hardness?.line).toMatch(/^Top 0\.\d% of CLAT takers$/);
    expect(s.peers?.line).toMatch(/hardest of \d+ colleges through CLAT/);
  });
  it('puts fees and standing on the law page, with no blank tiles', () => {
    setState((s) => ({ ...s, profile: law }));
    const t = text(3023);
    expect(t).toContain('₹15.2 lakh');
    expect(t).toMatch(/Top 0\.\d% of CLAT takers/);
    expect(t).toContain('National Law University');
    expect(t).toMatch(/Hostel.*₹67,000 a year/);
    expect(t).not.toContain('—');
  });
  it('lets live facts win over the bundled copy', () => {
    setLiveFacts(3023, { law: { fee: 16 } });
    expect(collegeFacts(3023, 'Law')!.fee).toBe(16);
    expect(collegeFacts(3023, 'Law')!.hostel).toBe(67000);
    setLiveFacts(3023, { law: { fee: 15.2 } });
  });
  it('shows MBBS seats from NMC and the service bond on medical pages', () => {
    const f = collegeFacts(8431, 'Medical')!;
    expect(f.intake).toBe(250);
    expect(f.intakeSource).toBe('official');
    expect(f.bond).toMatch(/1 year of service/);
    expect(f.bondSource).toBe('listed');
    const aiims = collegeFacts(8018, 'Medical')!;
    expect(aiims.intake).toBe(132);
    expect(aiims.intakeSource).toBe('listed');
    expect(aiims.bond).toBe('No service bond');
    setState((s) => ({ ...s, profile: { ...law, stream: 'Medical', branches: ['MBBS'] } }));
    const t = text(8431);
    expect(t).toContain('Service bond');
    expect(t).toContain('from NMC');
  });
  it('shows the internship stipend only where the college reported a clear figure', () => {
    const f = collegeFacts(8329, 'Medical')!;
    expect(f.stipend).toEqual({ amount: 25000, stateRate: 26000, da: false });
    expect(collegeFacts(8364, 'Medical')!.stipend?.stateRate).toBeNull();
    expect(collegeFacts(8431, 'Medical')!.stipend).toBeNull();
    setState((s) => ({ ...s, profile: { ...law, stream: 'Medical', branches: ['MBBS'] } }));
    const t = text(8329);
    expect(t).toContain('Internship stipend');
    expect(t).toContain('a month');
    expect(t).toContain('The state rate is');
    expect(text(8431)).not.toContain('Internship stipend');
  });
  it('words small shares sensibly', () => {
    expect(pctLine(0.004)).toBe('0.01%');
    expect(pctLine(0.09)).toBe('0.09%');
    expect(pctLine(0.28)).toBe('0.3%');
    expect(pctLine(12.4)).toBe('12%');
  });
});
