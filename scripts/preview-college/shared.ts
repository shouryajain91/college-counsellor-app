// Shared by the recorder and the preview page: the colleges shown and the made-up student they are shown for.
import type { Profile } from '../../src/lib/types';

export const COLLEGES: [number, string][] = [
  [138, 'Delhi Technological University'],
  [2311, 'Amity University, Noida'],
  [2331, 'KIIT, Bhubaneswar'],
  [2609, 'GLA University'],
  [693, 'K. J. Somaiya College of Engineering'],
  [2318, 'Bharati Vidyapeeth College of Engineering, Pune'],
  [8749, 'Puducherry Institute of Medical Sciences'],
  [2260, 'MIT Manipal'],
  [3, 'IIT Delhi'],
  [142, 'IIIT-Delhi'],
  [2272, 'Plaksha University'],
  [51, 'NIT Warangal'],
  [1690, 'Mahindra University'],
  [901, 'R.V. College of Engineering'],
  [1629, 'Chaitanya Bharathi Institute of Technology'],
  [3022, 'NLSIU, Bengaluru (law)'],
  [6004, 'Hindu College (commerce)'],
  [1879, 'Gayatri Vidya Parishad College of Engineering'],
];

export const DEMO: Profile = {
  name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female',
  scores: { 'JEE Main': { status: 'taken', rank: 30000 }, MET: { status: 'taken', rank: 12000 } } as Profile['scores'],
  branches: ['Computer Science'], incomeInr: 800000, class12Pct: 88,
};

const JEE = (rank: number, percentile: number) => ({ 'JEE Main': { status: 'taken', rank, percentile } }) as Profile['scores'];
/** Made-up students for trying how scholarships match and count: key, words for the picker, profile, first college. */
export const STUDENTS: [string, string, Profile, number][] = [
  ['demo', 'JEE Main rank 30,000: girl from Delhi, income Rs 8 lakh', DEMO, 138],
  ['none', 'No rank yet: girl from Delhi, income Rs 8 lakh', { ...DEMO, scores: {} }, 138],
  ['law', 'Law, no CLAT rank yet: girl from Delhi', { ...DEMO, stream: 'Law', scores: {}, branches: ['BA LLB'] }, 3022],
  ['com', 'Commerce, CUET score 218 of 250: girl from Delhi', { ...DEMO, stream: 'Commerce', scores: { 'CUET UG': { status: 'taken', score: 218 } } as Profile['scores'], branches: ['Any'] }, 6004],
  ['top', 'General boy from Telangana, 96%, JEE Main rank 2,000, income Rs 15 lakh', { ...DEMO, name: 'Ravi', classLevel: 'other', gender: 'male', homeState: 'Telangana', class12Pct: 96, class12PcmPct: 96, incomeInr: 1500000, scores: JEE(2000, 99.8), defenceWard: false, hosteller: false }, 2609],
  ['sc', 'SC boy from Maharashtra, 85%, in the hostel, income Rs 2 lakh', { ...DEMO, name: 'Arun', classLevel: 'other', gender: 'male', homeState: 'Maharashtra', category: 'SC', class12Pct: 85, incomeInr: 200000, scores: JEE(30000, 97), defenceWard: false, hosteller: true }, 3],
  ['py', 'OBC girl from Puducherry, medical, income Rs 2 lakh', { ...DEMO, name: 'Meena', classLevel: 'other', stream: 'Medical', homeState: 'Pondicherry', category: 'OBC', class12Pct: 88, incomeInr: 200000, scores: { 'NEET UG': { status: 'taken', rank: 90000 } } as Profile['scores'], branches: [], defenceWard: false, hosteller: false }, 8749],
];

/** A request's key: the page reads a few years relative to today, so years in the query are left out. */
export const keyOf = (url: string) => url.replace(/year=gte\.\d{4}/g, 'year=gte.Y');
