// The made-up student the new-look preview is shown for, and the colleges on their shortlist.
import type { Profile } from '../../src/lib/types';

export const DEMO: Profile = {
  name: 'Aarav', stream: 'Engineering', classLevel: '12', homeState: 'Uttar Pradesh', category: 'OPEN', gender: 'male',
  scores: { 'JEE Main': { status: 'upcoming', percentile: 94 } }, branches: ['Computer Science'], class12Pct: 88, incomeInr: 600000,
};
export const SHORTLIST = [511, 510, 138];
