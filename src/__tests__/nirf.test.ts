import { afterEach, describe, expect, it } from 'vitest';
import { nirfOf, nirfSortKey, resetNirf, setLiveNirf } from '../lib/nirf';
import { compareColleges } from '../lib/compare';

describe('NIRF rank per stream', () => {
  afterEach(() => resetNirf());

  it('shows IIT Delhi as #2 for engineering', () => {
    const r = nirfOf(3, 'Engineering')!;
    expect(r).toMatchObject({ list: 'Engineering', year: 2025, rank: 2, otherList: false, label: 'NIRF Engineering 2025 #2', badge: 'NIRF Engineering #2' });
  });
  it('shows IIT Delhi in design from the overall list, and says why', () => {
    const r = nirfOf(3, 'Design')!;
    expect(r).toMatchObject({ list: 'Overall', rank: 4, otherList: true, label: 'NIRF Overall 2025 #4' });
    expect(r.note).toMatch(/no design list/);
  });
  it('uses the architecture list for a design school NIRF ranks there', () => {
    expect(nirfOf(2666, 'Design')).toMatchObject({ list: 'Architecture', rank: 6, label: 'NIRF Architecture and Planning 2025 #6' });
  });
  it('shows each stream its own list', () => {
    expect(nirfOf(3022, 'Law')?.label).toBe('NIRF Law 2025 #1');
    expect(nirfOf(8018, 'Medical')?.label).toBe('NIRF Medical 2025 #1');
    expect(nirfOf(5004, 'Sciences')?.label).toBe('NIRF College 2025 #1');
  });
  it('shows nothing where NIRF does not rank the college', () => {
    expect(nirfOf(3022, 'Engineering')).toBeNull();
    expect(nirfOf(2639, 'Design')).toBeNull();
    expect(nirfSortKey(2639, 'Design')).toBe(999);
  });
  it('sorts a band after exact ranks', () => {
    const band = nirfOf(1776, 'Engineering')!;
    expect(band.rank).toBeNull();
    expect(band.band).toBe('101-150');
    expect(nirfSortKey(1776, 'Engineering')).toBe(101.5);
  });
  it('takes live ranks over the bundled copy', () => {
    setLiveNirf([{ college_id: 3, list: 'Engineering', year: 2026, rank: 1, band: null }]);
    expect(nirfOf(3, 'Engineering')?.label).toBe('NIRF Engineering 2026 #1');
    expect(nirfOf(3, 'Design')).toBeNull();
  });
  it("doesn't call a rank in one list better than a rank in another", () => {
    const profile = { name: 'A', stream: 'Design' as const, classLevel: '12' as const, homeState: 'Delhi', category: 'OPEN' as const, gender: 'female' as const, scores: {}, branches: [] };
    const nirfRow = (ids: number[]) => compareColleges(profile, ids, true).find((r) => r.key === 'nirf')!;
    expect(nirfRow([3, 1])).toMatchObject({ cells: ['#4 (overall list)', '#3 (overall list)'], best: [1] });
    setLiveNirf([{ college_id: 3, list: 'Overall', year: 2025, rank: 4, band: null }, { college_id: 1, list: 'Architecture', year: 2025, rank: 6, band: null }]);
    expect(nirfRow([3, 1])).toMatchObject({ cells: ['#4 (overall list)', '#6 (architecture list)'], best: [] });
  });
});
