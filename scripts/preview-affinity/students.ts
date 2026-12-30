// Made-up students for trying the lists that learn. None is a real person. The first three gave the same answers at
// sign-up and differ only in what they did afterwards.
import type { ChatMsg, Profile } from '../../src/lib/types';

const day = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const twin: Profile = { name: '', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: { 'JEE Main': { status: 'upcoming' } }, branches: [], phone: '9000000101' };
const me = (id: string, text: string, d: number, via?: 'whatsapp' | 'web'): ChatMsg => ({ id, from: 'me', text, at: day(d), ...(via ? { via } : {}) });
export interface Student { key: string; pick: string; did: string; profile: Profile; list?: number[]; compare?: number[]; chat?: ChatMsg[]; server?: ChatMsg[]; linked?: boolean; opened?: number[] }
export const STUDENTS: Student[] = [
  { key: 'kabir', pick: 'Kabir: Delhi, no score yet', did: 'Saved Manipal and Ramaiah, compared BMS, asked the counsellor about Bangalore',
    profile: { ...twin, name: 'Kabir' }, list: [2260, 902], compare: [899], chat: [me('a1', 'Which colleges in Bangalore are good for computer science?', 2), me('a2', 'is cse in Bengaluru better than ece', 1)] },
  { key: 'tara', pick: 'Tara: same answers as Kabir', did: 'Saved NIT Trichy, NIT Warangal, MNNIT and VNIT',
    profile: { ...twin, name: 'Tara' }, list: [49, 51, 27, 53] },
  { key: 'neel', pick: 'Neel: same answers, just signed up', did: 'Nothing yet, so the app looks as it does today', profile: { ...twin, name: 'Neel' } },
  { key: 'zoya', pick: 'Zoya: UP, OBC, JEE Main rank 60,000, budget ₹8 lakh', did: 'Asked for low fees and government colleges on WhatsApp (number confirmed), said no to Rajasthan, saved HBTU',
    profile: { ...twin, name: 'Zoya', homeState: 'Uttar Pradesh', category: 'OBC', budgetLakh: 8, branches: ['Computer Science'], scores: { 'JEE Main': { status: 'taken', rank: 60000 } } }, list: [510], linked: true,
    server: [me('w1', 'government colleges with low fees batao', 5, 'whatsapp'), me('w2', 'not Rajasthan', 4, 'whatsapp'), me('w3', 'koi aur govt college with less fees?', 3, 'whatsapp')] },
  { key: 'ishan', pick: 'Ishan: same answers, only opened pages', did: 'Saved nothing. Opened 5 Tamil Nadu and Kerala colleges with "count pages I open" on',
    profile: { ...twin, name: 'Ishan' }, opened: [49, 2269, 1223, 1216, 1222] },
];
