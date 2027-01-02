// Made-up students for trying the counsellor-led pages. None is a real person.
import type { Application, Profile } from '../../src/lib/types';
const exams = (...names: string[]) => Object.fromEntries(names.map((e) => [e, { status: 'upcoming' as const }]));
const base: Profile = { name: '', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: exams('JEE Main'), branches: [], phone: '9000000101' };
const app = (c: number, status: Application['status']): Application => ({ c, status, at: new Date(Date.now() - 3 * 864e5).toISOString() });
export interface Student { key: string; pick: string; did: string; college: number; /** More colleges read live for the preview. */ also?: number[]; profile: Profile; list?: number[] }
export const STUDENTS: Student[] = [
  { key: 'isha', pick: 'Isha: Delhi, girl, rank 30,000, wants CS', did: 'On DTU, where CS is just out of reach', college: 138, also: [142], profile: { ...base, name: 'Isha', gender: 'female', branches: ['Computer Science'], scores: { 'JEE Main': { status: 'taken', rank: 30000 } } } },
  { key: 'neel', pick: 'Neel: Delhi, boy, only signed up', did: 'On DTU with no score yet', college: 138, profile: { ...base, name: 'Neel', gender: 'male' } },
  { key: 'kavya', pick: 'Kavya: Karnataka, only JEE Main', did: 'On RV College, which other exams open more easily', college: 901, profile: { ...base, name: 'Kavya', homeState: 'Karnataka', branches: ['Computer Science'] } },
  { key: 'zoya', pick: 'Zoya: UP, OBC, rank 60,000, budget ₹8 lakh', did: 'On Manipal, which costs more than suits their family', college: 2260, profile: { ...base, name: 'Zoya', homeState: 'Uttar Pradesh', category: 'OBC', budgetLakh: 8, incomeInr: 500000, class12Pct: 86, branches: ['Computer Science'], scores: { 'JEE Main': { status: 'taken', rank: 60000 }, MET: { status: 'upcoming' } } }, list: [510] },
  { key: 'arjun', pick: 'Arjun: got a seat at NIT Trichy', did: 'Deciding before the admission fee', college: 49, profile: { ...base, name: 'Arjun', homeState: 'Tamil Nadu', branches: ['Mechanical'], scores: { 'JEE Main': { status: 'taken', rank: 9000 } }, applications: [app(49, 'offer')], incomeInr: 350000, class12Pct: 91 }, list: [49] },
  { key: 'meera', pick: 'Meera: Rajasthan, NEET', did: 'On a medical college with no score yet', college: 8014, profile: { ...base, name: 'Meera', stream: 'Medical', homeState: 'Rajasthan', scores: exams('NEET UG') } },
  { key: 'dev', pick: 'Dev: Maharashtra, CLAT', did: 'On NLSIU Bangalore', college: 3022, profile: { ...base, name: 'Dev', stream: 'Law', homeState: 'Maharashtra', scores: exams('CLAT') } },
  { key: 'riya', pick: 'Riya: class 11, nothing told yet, no cutoff', did: 'On Plaksha, which publishes no cutoff', college: 2272, profile: { ...base, name: 'Riya', classLevel: '11', homeState: 'Punjab', scores: {} } },
  { key: 'omar', pick: 'Omar: wants low fees and jobs, no score', did: 'On KIIT, which picks by its own test', college: 2331, profile: { ...base, name: 'Omar', homeState: 'West Bengal', likes: ['fee:low', 'jobs:high'] } },
  { key: 'kabir', pick: 'Kabir: wants IIT Bombay, 96% in class 12', did: 'On IIT Bombay, where getting in is the question', college: 1, profile: { ...base, name: 'Kabir', homeState: 'Gujarat', branches: ['Computer Science'], class12Pct: 96, scores: exams('JEE Main', 'JEE Advanced') }, list: [1] },
  { key: 'tara', pick: 'Tara: design, wrote NID DAT, result awaited', did: 'On an NID, after the paper', college: 2646, profile: { ...base, name: 'Tara', stream: 'Design', homeState: 'Delhi', scores: { 'NID DAT': { status: 'upcoming', stage: 'appeared', band: '2', bandAt: '2026-12-01', rank: 480 } } } },
];
