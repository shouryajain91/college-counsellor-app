// The colleges in the one-page preview: today's page for each section, the page that would stay, and made-up students.
import type { Profile } from '../../src/lib/types';

export interface Group { name: string; keep: number; pages: [section: string, id: number][] }
export const GROUPS: Group[] = [
  { name: 'Manipal University Jaipur', keep: 2261, pages: [['Engineering', 2261], ['Law', 3063], ['Commerce', 6080]] },
  { name: 'Jamia Millia Islamia, New Delhi', keep: 2273, pages: [['Engineering', 2273], ['Law', 3030]] },
  { name: 'Atma Ram Sanatan Dharma College, Delhi', keep: 5001, pages: [['Commerce', 6000], ['Sciences', 5001]] },
  { name: 'Kasturba Medical College, Mangalore', keep: 8628, pages: [['Medical', 8628], ['Sciences', 5371]] },
  { name: 'Saintgits College of Engineering, Kottayam', keep: 2083, pages: [['Engineering', 2083], ['Design', 2965]] },
  { name: 'Mount Carmel College, Bangalore', keep: 5113, pages: [['Commerce', 6252], ['Sciences', 5113]] },
];
export const IDS = GROUPS.flatMap((g) => g.pages.map(([, id]) => id));
/** Page that goes -> page that stays. */
export const TO = new Map(GROUPS.flatMap((g) => g.pages.map(([, id]) => [id, g.keep] as [number, number])));

/** Schemes read twice under two names (Manipal University Jaipur): the other page's wording, which has one scheme a line, stays. */
export const SAME_SCHEME = ['Rajasthan, local, family, girls, disability and sports scholarships', 'Dr TMA Pai Merit scholarship (all courses, Class 12 topper)', 'BBA Hospitality & Tourism scholarship'];

const BASE: Profile = { name: 'Asha', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'female', scores: {}, branches: ['Any'], incomeInr: 800000, class12Pct: 88 };
export const STUDENT: Record<string, { words: string; p: Profile }> = {
  Engineering: { words: 'JEE Main rank 30,000, wants Computer Science', p: { ...BASE, scores: { 'JEE Main': { status: 'taken', rank: 30000 } } as Profile['scores'], branches: ['Computer Science'] } },
  Law: { words: 'wants BA LLB, no CLAT rank yet', p: { ...BASE, stream: 'Law', branches: ['BA LLB'] } },
  Commerce: { words: 'CUET score 218 of 250', p: { ...BASE, stream: 'Commerce', scores: { 'CUET UG': { status: 'taken', score: 218 } } as Profile['scores'] } },
  Sciences: { words: 'CUET score 218 of 250', p: { ...BASE, stream: 'Sciences', scores: { 'CUET UG': { status: 'taken', score: 218 } } as Profile['scores'] } },
  Medical: { words: 'NEET rank 60,000', p: { ...BASE, stream: 'Medical', scores: { 'NEET UG': { status: 'taken', rank: 60000 } } as Profile['scores'], branches: [] } },
  Design: { words: 'no design exam score yet', p: { ...BASE, stream: 'Design' } },
};
export const SECTION_WORDS: Record<string, string> = { Commerce: 'Commerce', Sciences: 'Science' };
/** A request's key: the app asks for a few years relative to today, so years in the query are left out. */
export const keyOf = (url: string) => url.replace(/year=gte\.\d{4}/g, 'year=gte.Y');
