// Made-up students for trying the difficulty scores, one per stream. None is a real person.
import type { Profile } from '../../src/lib/types';

const base: Profile = { name: '', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: {}, branches: [] };
const exams = (...names: string[]) => Object.fromEntries(names.map((e) => [e, { status: 'upcoming' as const }]));
export interface Student { key: string; pick: string; exam: string; did: string; profile: Profile }
export const STUDENTS: Student[] = [
  { key: 'neel', pick: 'Neel: engineering, computer science', exam: 'JEE Main', did: 'Opens on JEE Main. Switch to an ordinary seat, or go back to see every exam with its tag',
    profile: { ...base, name: 'Neel', branches: ['Computer Science'], scores: exams('JEE Main', 'BITSAT', 'COMEDK') } },
  { key: 'asha', pick: 'Asha: medical, OBC', exam: 'NEET UG', did: 'Opens on NEET. Seats are counted for General, and the page says so',
    profile: { ...base, name: 'Asha', stream: 'Medical', homeState: 'Tamil Nadu', category: 'OBC', branches: ['MBBS'], scores: exams('NEET UG') } },
  { key: 'ishaan', pick: 'Ishaan: law', exam: 'CLAT', did: 'Opens on CLAT. Compare it with AILET and SLAT',
    profile: { ...base, name: 'Ishaan', stream: 'Law', branches: ['BA LLB'], scores: exams('CLAT', 'AILET', 'SLAT') } },
  { key: 'meera', pick: 'Meera: design, fashion', exam: 'NIFT', did: 'Opens on NIFT, with a score for each course',
    profile: { ...base, name: 'Meera', stream: 'Design', branches: ['Fashion'], scores: exams('NIFT', 'UCEED', 'NID DAT') } },
  { key: 'arjun', pick: 'Arjun: commerce', exam: 'CUET UG', did: 'Opens on CUET as a commerce student sees it',
    profile: { ...base, name: 'Arjun', stream: 'Commerce', branches: ['B.Com'], scores: exams('CUET UG', 'IPMAT Indore') } },
  { key: 'tara', pick: 'Tara: sciences', exam: 'CUET UG', did: 'The same CUET page for a science student: easier than it is for commerce',
    profile: { ...base, name: 'Tara', stream: 'Sciences', branches: ['Physics'], scores: exams('CUET UG', 'IISER IAT') } },
];
