// Made-up students for trying "Tell me more". None is a real person.
import type { Profile } from '../../src/lib/types';
const base: Profile = { name: '', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'male', scores: { 'JEE Main': { status: 'upcoming' } }, branches: ['Computer Science'], phone: '9000000101' };
export const STUDENTS: { key: string; /** What they told the app. */ pick: string; /** What they might write. */ says: string; profile: Profile }[] = [
  { key: 'aarav', pick: 'Boy, Odisha, no score yet', says: 'I love building robots. Our budget is under 8 lakh and I want to study in Karnataka, not Bihar.', profile: { ...base, name: 'Aarav', homeState: 'Odisha' } },
  { key: 'divya', pick: 'Girl, Tamil Nadu, no score yet', says: 'I am the first in my family to go to college. My father is a farmer and earns 2 lakh a year. I will need a hostel.', profile: { ...base, name: 'Divya', homeState: 'Tamil Nadu', gender: 'female' } },
  { key: 'neel', pick: 'Boy, Delhi, no score yet', says: 'I am worried that I will not like engineering. I love music and I sing in a band.', profile: { ...base, name: 'Neel' } },
  { key: 'meera', pick: 'Girl, Rajasthan, takes NEET', says: 'I want to stay close to home and do research later. I got 91% in class 12.', profile: { ...base, name: 'Meera', stream: 'Medical', homeState: 'Rajasthan', gender: 'female', scores: { 'NEET UG': { status: 'upcoming' } }, branches: [] } },
  { key: 'isha', pick: 'Girl, Maharashtra, no score yet', says: 'I want good placements.', profile: { ...base, name: 'Isha', homeState: 'Maharashtra', gender: 'female' } },
  { key: 'ravi', pick: 'Boy, Maharashtra, JEE Main rank 4 lakh', says: 'I want good placements.', profile: { ...base, name: 'Ravi', homeState: 'Maharashtra', scores: { 'JEE Main': { status: 'taken', rank: 400000 } } } },
];
