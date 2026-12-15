import { describe, expect, it } from 'vitest';
import { data } from '../lib/data';
import { fullName, matchesCollege, ownAbbreviation, shortName } from '../lib/names';
import type { College } from '../lib/types';

// Real names from the live college list, each one a case the old rules got wrong.
const REAL: Array<Pick<College, 'id' | 'name' | 'city' | 'state'>> = [
  { id: 8018, name: 'AIIMS, New Delhi', city: 'New Delhi', state: 'Delhi' },
  { id: 8063, name: 'Central Armed Police Forces Institute of Medical Sciences Maidangarhi (AIIMS CAPFIMS) Asola Delhi', city: 'New Delhi', state: 'Delhi' },
  { id: 8011, name: 'AIIMS, Bibi Nagar, Hyderabad', city: 'Hyderabad', state: 'Telangana' },
  { id: 5616, name: 'Indian Institute of Management and Commerce, Hyderabad', city: 'Hyderabad', state: 'Telangana' },
  { id: 4081, name: 'Shri Ram College of Commerce, Jabalpur', city: 'Jabalpur', state: 'Madhya Pradesh' },
  { id: 2311, name: 'Amity University', city: 'Gautam Budh Nagar', state: 'Uttar Pradesh' },
  { id: 2325, name: 'Amity University', city: 'North Twenty Four Parganas', state: 'West Bengal' },
  { id: 1061, name: 'Cambridge Institute of Technology', city: 'Bengaluru', state: 'Karnataka' },
  { id: 2418, name: 'Cambridge Institute of Technology', city: 'Ranchi', state: 'Jharkhand' },
  { id: 1041, name: 'Government Engineering College, Karwar MAJALI VILLAGE, KARWAR TALUK, UTTARA KANNADA DIST, KARNATAKA -PIN 581345', city: 'Karnataka -Pin', state: 'Karnataka' },
  { id: 2238, name: 'L.D.College of Engineering, Ahmedabad 028.', city: 'Ahmedabad', state: 'Gujarat' },
  { id: 265, name: 'KIPM-College of Engineering and Technology (751)', city: 'Gorakhpur', state: 'Uttar Pradesh' },
  { id: 1700, name: '(MAAURTROIN LOAMXMOAUNS )REDDY INST OF TECHNOLOGY AND MANAGEMENT', city: 'DUNDIGAL', state: 'Telangana' },
  { id: 98, name: 'International Institute of Information Technology (I?IT)', city: 'Pune', state: 'Maharashtra' },
  { id: 700, name: 'Khandesh College Education Society?s College of Engineering and Management, Jalgaon', city: 'Jalgaon', state: 'Maharashtra' },
  { id: 2241, name: 'FACULTY OF TECHNOLOGY & ENGINEERING(MSU), VADODARA', city: 'Vadodara', state: 'Gujarat' },
  { id: 2244, name: 'FACULTY OF TECHNOLOGY & ENGINEERING(MSU) (SFI), VADODARA', city: 'Vadodara', state: 'Gujarat' },
  { id: 5045, name: 'University of Delhi', city: 'New Delhi', state: 'Delhi' },
  { id: 3262, name: 'Aligarh Muslim University Malappuram Centre, Malappuram', city: 'Anamangad', state: 'Kerala' },
  { id: 2262, name: 'Manipal Institute of Technology Bengaluru MIT Bengaluru', city: '', state: '' },
  { id: 9001, name: 'Vellore Institute of Technology, Chennai', city: 'Chennai', state: 'Tamil Nadu' },
  { id: 9002, name: 'Gujarat National Law University, Silvassa', city: 'Silvassa', state: 'Dadra and Nagar Haveli' },
  { id: 9003, name: 'National Institute of Food Technology Entrepreneurship and Management, Thanjavur', city: 'Thanjavur', state: 'Tamil Nadu' },
];
const extra = REAL.filter((r) => !data.colleges.some((c) => c.id === r.id)).map((r) => ({ ...data.colleges[0], ...r }) as College);
data.colleges.push(...extra);
const byId = (id: number) => data.colleges.find((c) => c.id === id)!;
const short = (id: number) => shortName(byId(id));
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

describe('colleges with similar names are kept apart', () => {
  it('AIIMS New Delhi and AIIMS CAPFIMS are different colleges', () => {
    expect(short(8018)).toBe('AIIMS New Delhi');
    expect(short(8063)).toBe('AIIMS CAPFIMS, New Delhi');
    const find = (q: string) => data.colleges.filter((c) => matchesCollege(c, q)).map((c) => c.id);
    expect(find('AIIMS Delhi')).toContain(8018);
    expect(short(8063)).not.toMatch(/^AIIMS New Delhi$|^AIIMS Delhi$/);
    expect(find('CAPFIMS')).toEqual([8063]);
  });
  it('another college is never given a famous college’s name', () => {
    expect(short(5616)).not.toMatch(/^IIM/); // Indian Institute of Management and Commerce
    expect(short(4081)).not.toBe('SRCC'); // Shri Ram College of Commerce, Jabalpur
    expect(short(9001)).toBe('VIT Chennai');
    expect(short(2262)).toBe('MIT Bengaluru');
    expect(short(3262)).toBe('AMU Malappuram Centre');
    expect(short(9002)).toBe('GNLU Silvassa');
    expect(short(9003)).toBe('NIFTEM Thanjavur');
  });
  it('colleges with the same name in different towns say the town', () => {
    expect(short(2311)).not.toBe(short(2325));
    expect(short(1061)).toBe('Cambridge Institute of Technology, Bengaluru');
    expect(short(2418)).toBe('Cambridge Institute of Technology, Ranchi');
  });
  it('a bracket only gives an abbreviation when it is the college’s own', () => {
    expect(ownAbbreviation('VJTI', 'Veermata Jijabai Technological Institute (VJTI), Mumbai')).toBe(true);
    expect(ownAbbreviation('AIIMS', REAL[1].name)).toBe(false);
    expect(ownAbbreviation('AUTONOMOUS', 'ABC College of Engineering (AUTONOMOUS)')).toBe(false);
  });
  it('no two colleges in different towns end up with the same short name', () => {
    // The same institute is sometimes listed twice (science and commerce seats), so a shared short name is fine in one town.
    const seen = new Map<string, College>();
    for (const c of data.colleges) {
      const k = squash(shortName(c));
      const other = seen.get(k);
      if (other && other.city && c.city) expect([shortName(c), squash(c.city)]).toEqual([shortName(c), squash(other.city)]);
      else if (!other) seen.set(k, c);
    }
  });
});

describe('names are shown cleanly', () => {
  it('drops addresses, PIN codes and counselling codes', () => {
    expect(short(1041)).toBe('Government Engineering College, Karwar');
    expect(short(2238)).toBe('L.D.College of Engineering, Ahmedabad');
    expect(short(265)).toBe('KIPM-College of Engineering and Technology');
  });
  it('fixes broken characters and scrambled names', () => {
    expect(fullName(byId(98))).toBe('International Institute of Information Technology (I²IT)');
    expect(fullName(byId(700))).toContain('Society’s College');
    expect(short(1700)).toBe('MARRI LAXMAN REDDY INST OF TECHNOLOGY AND MANAGEMENT');
  });
  it('keeps both MSU Vadodara seat types apart and never shows an empty name', () => {
    expect(short(2241)).not.toBe(short(2244));
    expect(short(5045)).toBe('University of Delhi');
    expect(data.colleges.every((c) => shortName(c).replace(/\W/g, '').length >= 3)).toBe(true);
  });
});
