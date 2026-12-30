// Made-up students for trying the difficulty scores, one per stream. None is a real person.
import type { Profile } from '../../src/lib/types';

const base: Profile = { name: '', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: {}, branches: [] };
const exams = (...names: string[]) => Object.fromEntries(names.map((e) => [e, { status: 'upcoming' as const }]));
export interface Student { key: string; pick: string; exam: string; did: string; profile: Profile; /** Opens on Compare with these colleges instead of the exam. */ compare?: number[] }
export const STUDENTS: Student[] = [
  { key: 'neel', pick: 'Neel: engineering, computer science', exam: 'JEE Main', did: 'Opens on JEE Main. Scroll to How it compares, or go back to see how hard each exam is in the list',
    profile: { ...base, name: 'Neel', branches: ['Computer Science'], scores: exams('JEE Main', 'BITSAT', 'COMEDK') } },
  { key: 'asha', pick: 'Asha: medical, OBC', exam: 'NEET UG', did: 'Opens on NEET. Seats are counted for General, and the page says so',
    profile: { ...base, name: 'Asha', stream: 'Medical', homeState: 'Tamil Nadu', category: 'OBC', branches: ['MBBS'], scores: exams('NEET UG') } },
  { key: 'ishaan', pick: 'Ishaan: law', exam: 'CLAT', did: 'Opens on CLAT. Compare it with AILET and SLAT',
    profile: { ...base, name: 'Ishaan', stream: 'Law', branches: ['BA LLB'], scores: exams('CLAT', 'AILET', 'SLAT') } },
  { key: 'meera', pick: 'Meera: design, fashion', exam: 'NIFT', did: 'Opens on NIFT, with the courses that are harder and easier to get',
    profile: { ...base, name: 'Meera', stream: 'Design', branches: ['Fashion'], scores: exams('NIFT', 'UCEED', 'NID DAT') } },
  { key: 'arjun', pick: 'Arjun: commerce', exam: 'CUET UG', did: 'Opens on CUET as a commerce student sees it',
    profile: { ...base, name: 'Arjun', stream: 'Commerce', branches: ['B.Com'], scores: exams('CUET UG', 'IPMAT Indore') } },
  { key: 'tara', pick: 'Tara: sciences', exam: 'CUET UG', did: 'The same CUET page for a science student: easier than it is for commerce',
    profile: { ...base, name: 'Tara', stream: 'Sciences', branches: ['Physics'], scores: exams('CUET UG', 'IISER IAT') } },
  { key: 'cmp-nits', pick: 'Neel: two NITs, same exam', exam: 'JEE Main', compare: [49, 39], did: 'Compares NIT Trichy and NIT Raipur, which both take JEE Main',
    profile: { ...base, name: 'Neel', branches: ['Computer Science'], scores: exams('JEE Main', 'BITSAT') } },
  { key: 'cmp-three', pick: 'Neel: three colleges, three exams', exam: 'JEE Main', compare: [3, 49, 2260], did: 'Compares IIT Delhi, NIT Trichy and Manipal, which each take a different exam',
    profile: { ...base, name: 'Neel', branches: ['Computer Science'], scores: exams('JEE Main', 'JEE Advanced', 'MET') } },
  { key: 'cmp-law', pick: 'Ishaan: two law universities', exam: 'CLAT', compare: [3023, 3034], did: 'Compares NALSAR and HNLU, which both take CLAT',
    profile: { ...base, name: 'Ishaan', stream: 'Law', branches: ['BA LLB'], scores: exams('CLAT') } },
];
