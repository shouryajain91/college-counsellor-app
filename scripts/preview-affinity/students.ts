// Made-up students for trying the lists that learn. None is a real person. The first three have only just signed up; Dev,
// Kabir and Tara gave the same sign-up answers and differ only in what they did afterwards.
import type { ChatMsg, Profile } from '../../src/lib/types';

const day = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const exams = (...names: string[]) => Object.fromEntries(names.map((e) => [e, { status: 'upcoming' as const }]));
const twin: Profile = { name: '', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: exams('JEE Main'), branches: [], phone: '9000000101' };
const me = (id: string, text: string, d: number, via?: 'whatsapp' | 'web'): ChatMsg => ({ id, from: 'me', text, at: day(d), ...(via ? { via } : {}) });
export interface Student { key: string; group: 'Just signed up' | 'After some use'; pick: string; did: string; profile: Profile; list?: number[]; compare?: number[]; chat?: ChatMsg[]; server?: ChatMsg[]; linked?: boolean }
export const STUDENTS: Student[] = [
  { key: 'neel', group: 'Just signed up', pick: 'Neel: Delhi, JEE Main and BITSAT', did: 'Only signed up. Answer the counsellor under his first list, then open a college or an exam to see what it asks there',
    profile: { ...twin, name: 'Neel', scores: exams('JEE Main', 'BITSAT') } },
  { key: 'asha', group: 'Just signed up', pick: 'Asha: Tamil Nadu, JEE Main, TNEA and VITEEE', did: 'Only signed up. Different state and exams, so a different first list',
    profile: { ...twin, name: 'Asha', homeState: 'Tamil Nadu', gender: 'female', scores: exams('JEE Main', 'TNEA', 'VITEEE') } },
  { key: 'rohan', group: 'Just signed up', pick: 'Rohan: Odisha, OBC, JEE Main', did: 'Only signed up. His home-state seats close much later than for others',
    profile: { ...twin, name: 'Rohan', homeState: 'Odisha', category: 'OBC' } },
  { key: 'dev', group: 'After some use', pick: 'Dev: Delhi, added preferences', did: 'Tapped Karnataka and strong placements when the app asked. Nothing else',
    profile: { ...twin, name: 'Dev', likes: ['state:Karnataka', 'jobs:high'] } },
  { key: 'kabir', group: 'After some use', pick: 'Kabir: Delhi, saved and asked', did: 'Saved Manipal and Ramaiah, compared BMS, asked the counsellor about Bangalore',
    profile: { ...twin, name: 'Kabir' }, list: [2260, 902], compare: [899], chat: [me('a1', 'Which colleges in Bangalore are good for computer science?', 2), me('a2', 'is cse in Bengaluru better than ece', 1)] },
  { key: 'tara', group: 'After some use', pick: 'Tara: Delhi, saved four NITs', did: 'Saved NIT Trichy, NIT Warangal, MNNIT and VNIT',
    profile: { ...twin, name: 'Tara' }, list: [49, 51, 27, 53] },
  { key: 'zoya', group: 'After some use', pick: 'Zoya: UP, OBC, rank 60,000, budget ₹8 lakh', did: 'Asked for low fees and government colleges on WhatsApp (number confirmed), said no to Rajasthan, saved HBTU',
    profile: { ...twin, name: 'Zoya', homeState: 'Uttar Pradesh', category: 'OBC', budgetLakh: 8, branches: ['Computer Science'], scores: { 'JEE Main': { status: 'taken', rank: 60000 } } }, list: [510], linked: true,
    server: [me('w1', 'government colleges with low fees batao', 5, 'whatsapp'), me('w2', 'not Rajasthan', 4, 'whatsapp'), me('w3', 'koi aur govt college with less fees?', 3, 'whatsapp')] },
];
