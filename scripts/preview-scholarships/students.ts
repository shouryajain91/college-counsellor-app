// Made-up students for trying the scholarship check. None is a real person.
import type { Profile } from '../../src/lib/types';

const base: Profile = { name: '', stream: 'Engineering', classLevel: '12', homeState: 'Maharashtra', category: 'OPEN', gender: 'other', scores: {}, branches: [] };
export interface Student { key: string; pick: string; profile: Profile; /** Colleges on their list. */ list: number[] }
export const STUDENTS: Student[] = [
  { key: 'asha', pick: 'Asha: just signed up, no scholarship details yet', list: [693],
    profile: { ...base, name: 'Asha', scores: { 'JEE Main': { status: 'upcoming', percentile: 92 }, 'MHT CET': { status: 'upcoming', percentile: 94 } } } },
  { key: 'ravi', pick: 'Ravi: SC, Tamil Nadu, 82%, income ₹1 to 2.5 lakh', list: [],
    profile: { ...base, name: 'Ravi', homeState: 'Tamil Nadu', category: 'SC', gender: 'male', incomeInr: 250000, class12Pct: 82, firstGraduate: true, scores: { TNEA: { status: 'upcoming', score: 165 } } } },
  { key: 'fatima', pick: 'Fatima: OBC, Uttar Pradesh, medical, 90%', list: [],
    profile: { ...base, name: 'Fatima', stream: 'Medical', homeState: 'Uttar Pradesh', category: 'OBC', gender: 'female', incomeInr: 250000, class12Pct: 90, scores: { 'NEET UG': { status: 'upcoming', rank: 45000 } }, local: { community: 'muslim' } } },
  { key: 'arjun', pick: 'Arjun: General, Delhi, 93%, income above ₹8 lakh', list: [2311, 138],
    profile: { ...base, name: 'Arjun', homeState: 'Delhi', gender: 'male', incomeInr: 1500000, class12Pct: 93, scores: { 'JEE Main': { status: 'upcoming', percentile: 97 } } } },
  { key: 'meera', pick: 'Meera: OBC, Karnataka, Class 11, commerce', list: [],
    profile: { ...base, name: 'Meera', stream: 'Commerce', classLevel: '11', homeState: 'Karnataka', category: 'OBC', gender: 'female', scores: { 'CUET UG': { status: 'upcoming' } } } },
];
