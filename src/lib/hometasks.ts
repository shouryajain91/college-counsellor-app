// The "What do you want to do?" tiles on Home, by where the student is. Order is the order shown.
import type { Profile } from './types';

export type HomeTask = 'practise' | 'explore' | 'dates' | 'scholarships' | 'ask' | 'chances' | 'compare' | 'choices';

/** Class 11 starts with practice and exploring; class 12 with exam dates; after class 12, with chances and choices.
 *  After class 12, practice comes last, for students writing an exam again. Practice shows only when question packs are bundled. */
export function homeTasks(classLevel: Profile['classLevel'], prepOn: boolean): HomeTask[] {
  const list: HomeTask[] =
    classLevel === '11' ? ['practise', 'explore', 'compare', 'dates', 'scholarships', 'ask']
      : classLevel === '12' ? ['dates', 'practise', 'chances', 'compare', 'choices', 'scholarships', 'ask']
        : ['chances', 'compare', 'choices', 'dates', 'scholarships', 'ask', 'practise'];
  return prepOn ? list : list.filter((t) => t !== 'practise');
}
