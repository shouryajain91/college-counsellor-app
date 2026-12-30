// Made-up students with no score, for trying the "Your edge" card on Home. None is a real person.
import type { Profile } from '../../src/lib/types';
const base: Profile = { name: '', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'male', scores: { 'JEE Main': { status: 'upcoming' } }, branches: ['Computer Science'], phone: '9000000101' };
export const STUDENTS: { key: string; pick: string; profile: Profile }[] = [
  { key: 'aarav', pick: 'Aarav: boy, Odisha, wants CS', profile: { ...base, name: 'Aarav', homeState: 'Odisha' } },
  { key: 'neel', pick: 'Neel: boy, Delhi, wants CS', profile: { ...base, name: 'Neel' } },
  { key: 'divya', pick: 'Divya: girl, Tamil Nadu, wants CS', profile: { ...base, name: 'Divya', homeState: 'Tamil Nadu', gender: 'female' } },
  { key: 'sana', pick: 'Sana: girl, UP, OBC, wants Electronics', profile: { ...base, name: 'Sana', homeState: 'Uttar Pradesh', category: 'OBC', gender: 'female', branches: ['Electronics'] } },
  { key: 'farhan', pick: 'Farhan: boy, UP, wants CS', profile: { ...base, name: 'Farhan', homeState: 'Uttar Pradesh' } },
  { key: 'harsh', pick: 'Harsh: boy, Haryana, SC, wants Mechanical', profile: { ...base, name: 'Harsh', homeState: 'Haryana', category: 'SC', branches: ['Mechanical'] } },
  { key: 'kunal', pick: 'Kunal: boy, Rajasthan, small edge only', profile: { ...base, name: 'Kunal', homeState: 'Rajasthan' } },
  { key: 'meera', pick: 'Meera: girl, Rajasthan, NEET', profile: { ...base, name: 'Meera', stream: 'Medical', homeState: 'Rajasthan', gender: 'female', scores: { 'NEET UG': { status: 'upcoming' } }, branches: [] } },
];
