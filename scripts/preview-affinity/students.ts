// Made-up students for trying the lists that learn. None is a real person. All but Zoya gave the same answers at
// sign-up and differ only in what they did afterwards.
import type { TapKey } from '../../src/lib/signals';
import type { ChatMsg, Profile } from '../../src/lib/types';

const day = (d: number) => new Date(Date.now() - d * 864e5).toISOString();
const twin: Profile = { name: '', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'other', scores: { 'JEE Main': { status: 'upcoming' } }, branches: [], phone: '9000000101' };
const TN = [2268, 2269, 2282];
const me = (id: string, text: string, d: number, via?: 'whatsapp' | 'web'): ChatMsg => ({ id, from: 'me', text, at: day(d), ...(via ? { via } : {}) });
export interface Student { key: string; pick: string; did: string; profile: Profile; list?: number[]; compare?: number[]; chat?: ChatMsg[]; server?: ChatMsg[]; linked?: boolean; opened?: number[]; searched?: { t: string[]; f?: true; at: string }[]; taps?: { k: TapKey; c?: number; at: string }[] }
export const STUDENTS: Student[] = [
  { key: 'kabir', pick: 'Kabir: Delhi, no score yet', did: 'Saved Manipal and Ramaiah, compared BMS, asked the counsellor about Bangalore',
    profile: { ...twin, name: 'Kabir' }, list: [2260, 902], compare: [899], chat: [me('a1', 'Which colleges in Bangalore are good for computer science?', 2), me('a2', 'is cse in Bengaluru better than ece', 1)] },
  { key: 'tara', pick: 'Tara: same answers as Kabir', did: 'Saved NIT Trichy, NIT Warangal, MNNIT and VNIT',
    profile: { ...twin, name: 'Tara' }, list: [49, 51, 27, 53] },
  { key: 'meera', pick: 'Meera: same answers, only searched', did: 'Searched for Pune, Mumbai and Nagpur on three days. Saved nothing',
    profile: { ...twin, name: 'Meera' }, searched: [3, 2, 1].map((d) => ({ t: ['state:Maharashtra'], at: day(d) })) },
  { key: 'riya', pick: 'Riya: same answers, only used filters', did: 'Filtered by government colleges on three days, sorted by lowest fees twice, and filtered by BITSAT on two days. Saved nothing',
    profile: { ...twin, name: 'Riya' }, searched: [{ t: ['run:govt'], f: true, at: day(3) }, { t: ['run:govt', 'fee:low'], f: true, at: day(2) }, { t: ['run:govt', 'fee:low'], f: true, at: day(1) }], taps: [2, 1].map((d) => ({ k: 'exam:BITSAT' as const, at: day(d) })) },
  { key: 'ishan', pick: 'Ishan: same answers, only opened and tapped', did: 'Opened SRM, VIT Vellore and SSN, tapped their fees and steps, and opened the VITEEE page on two days. Saved nothing',
    profile: { ...twin, name: 'Ishan' }, opened: TN, taps: [...TN.flatMap((c) => [{ k: 'fees' as const, c, at: day(1) }, { k: 'steps' as const, c, at: day(1) }]), { k: 'exam:VITEEE' as const, at: day(3) }, { k: 'exam:VITEEE' as const, at: day(1) }] },
  { key: 'dev', pick: 'Dev: same answers, shared two more details', did: 'Gave a budget of ₹8 lakh and said good placements matter after college. Nothing else',
    profile: { ...twin, name: 'Dev', budgetLakh: 8, goals: ['placements'] } },
  { key: 'neel', pick: 'Neel: same answers, just signed up', did: 'Nothing yet. Press "Yes, learn", then search and open a few colleges, and see the list change', profile: { ...twin, name: 'Neel' } },
  { key: 'zoya', pick: 'Zoya: UP, OBC, JEE Main rank 60,000, budget ₹8 lakh', did: 'Asked for low fees and government colleges on WhatsApp (number confirmed), said no to Rajasthan, saved HBTU',
    profile: { ...twin, name: 'Zoya', homeState: 'Uttar Pradesh', category: 'OBC', budgetLakh: 8, branches: ['Computer Science'], scores: { 'JEE Main': { status: 'taken', rank: 60000 } } }, list: [510], linked: true,
    server: [me('w1', 'government colleges with low fees batao', 5, 'whatsapp'), me('w2', 'not Rajasthan', 4, 'whatsapp'), me('w3', 'koi aur govt college with less fees?', 3, 'whatsapp')] },
];
