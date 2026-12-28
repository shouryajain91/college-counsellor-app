// Who gives a scholarship, told by its icon: the government, a company or trust, or a college (Shourya's notes, 28 Dec).
import { BriefcaseBusiness, GraduationCap, Landmark } from 'lucide-react';
import { isTrust } from '../lib/scholarships';
import type { Scholarship } from '../lib/types';

export type Giver = 'govt' | 'trust' | 'college';
export const giverOf = (s: Scholarship): Giver => (s.level === 'college' ? 'college' : isTrust(s) ? 'trust' : 'govt');
export const GIVER_WORD: Record<Giver, string> = { govt: 'Government', trust: 'Company or trust', college: 'College' };
const ICON = { govt: Landmark, trust: BriefcaseBusiness, college: GraduationCap };

export function GiverMark({ g }: { g: Giver }) {
  const Icon = ICON[g];
  return <span className={`sch-ic gv gv-${g}`} aria-hidden="true"><Icon size={19} /></span>;
}
export const GiverLabel = ({ g }: { g: Giver }) => <small className={`gv-word gv-w-${g}`}>{GIVER_WORD[g]}</small>;
