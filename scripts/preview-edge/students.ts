// Made-up students with no score, for trying the "Your edge" card on Home. None is a real person.
import type { Profile } from '../../src/lib/types';
const base: Profile = { name: '', stream: 'Engineering', classLevel: '12', homeState: 'Delhi', category: 'OPEN', gender: 'male', scores: { 'JEE Main': { status: 'upcoming' } }, branches: ['Computer Science'], phone: '9000000101' };
export const STUDENTS: { key: string; /** What they told the app. */ pick: string; profile: Profile }[] = [
  { key: 'aarav', pick: 'Boy, Odisha, General, wants Computer Science', profile: { ...base, name: 'Aarav', homeState: 'Odisha' } },
  { key: 'neel', pick: 'Boy, Delhi, General, wants Computer Science', profile: { ...base, name: 'Neel' } },
  { key: 'divya', pick: 'Girl, Tamil Nadu, General, wants Computer Science', profile: { ...base, name: 'Divya', homeState: 'Tamil Nadu', gender: 'female' } },
  { key: 'sana', pick: 'Girl, UP, OBC, wants Electronics', profile: { ...base, name: 'Sana', homeState: 'Uttar Pradesh', category: 'OBC', gender: 'female', branches: ['Electronics'] } },
  { key: 'farhan', pick: 'Boy, UP, General, wants Computer Science', profile: { ...base, name: 'Farhan', homeState: 'Uttar Pradesh' } },
  { key: 'nikhil', pick: 'Boy, Kerala, SC, wants Mechanical', profile: { ...base, name: 'Nikhil', homeState: 'Kerala', category: 'SC', branches: ['Mechanical'] } },
  { key: 'kunal', pick: 'Boy, Rajasthan, General, wants Computer Science. No edge there, so Home stays as it is now', profile: { ...base, name: 'Kunal', homeState: 'Rajasthan' } },
  { key: 'meera', pick: 'Girl, Rajasthan, General, takes NEET. Home stays as it is now', profile: { ...base, name: 'Meera', stream: 'Medical', homeState: 'Rajasthan', gender: 'female', scores: { 'NEET UG': { status: 'upcoming' } }, branches: [] } },
];
