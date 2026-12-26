// Shared by the recorder and the preview page: the colleges shown and the made-up student they are shown for.
import type { Profile } from '../../src/lib/types';

export const COLLEGES: [number, string][] = [
  [2311, 'Amity University, Noida'],
  [2331, 'KIIT, Bhubaneswar'],
  [2260, 'MIT Manipal'],
  [138, 'Delhi Technological University'],
  [3, 'IIT Delhi'],
  [142, 'IIIT-Delhi'],
  [2272, 'Plaksha University'],
  [51, 'NIT Warangal'],
  [1690, 'Mahindra University'],
  [901, 'R.V. College of Engineering'],
  [1629, 'Chaitanya Bharathi Institute of Technology'],
  [1879, 'Gayatri Vidya Parishad College of Engineering'],
];

export const DEMO: Profile = {
  name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female',
  scores: { 'JEE Main': { status: 'taken', rank: 30000 }, MET: { status: 'taken', rank: 12000 } } as Profile['scores'],
  branches: ['Computer Science'], incomeInr: 800000, class12Pct: 88,
};

/** A request's key: the page reads a few years relative to today, so years in the query are left out. */
export const keyOf = (url: string) => url.replace(/year=gte\.\d{4}/g, 'year=gte.Y');
