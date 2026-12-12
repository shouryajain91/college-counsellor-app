import { describe, expect, it } from 'vitest';
import { collegeById, data } from '../lib/data';
import { matchesCollege, shortName } from '../lib/names';

const find = (q: string) => data.colleges.filter((c) => matchesCollege(c, q)).map(shortName);

describe('college short names and search', () => {
  it('finds colleges by the names students use', () => {
    expect(find('DTU')).toContain('DTU');
    expect(find('nsut')).toContain('NSUT');
    expect(find('IITB')).toEqual(['IIT Bombay']);
    expect(find('bits')).toContain('BITS Pilani');
    expect(find('srcc')).toContain('SRCC');
    expect(find('nit trichy')).toContain('NIT Tiruchirappalli');
    expect(find('iit delhi')).toContain('IIT Delhi');
  });
  it('finds every NIFT campus', () => {
    expect(find('NIFT').filter((n) => n.startsWith('NIFT ')).length).toBeGreaterThan(10);
  });
  it('shortens long names', () => {
    expect(shortName(collegeById.get(3)!)).toBe('IIT Delhi');
    expect(shortName(collegeById.get(138)!)).toBe('DTU');
    expect(data.colleges.every((c) => shortName(c).length <= 70)).toBe(true);
  });
});
