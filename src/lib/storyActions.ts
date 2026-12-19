// What a story's button does (components/Stories.tsx). Screens are pushed, so Back returns to where the story was opened.
import type { Nav } from '../components/ui';
import { followOn } from './follow';
import { showPrepTab } from './prep/bank';
import { getState } from './store';
import type { Story } from './stories';
import { getUi, setUi } from './ui';

/** Does what a story's button says. Screens are pushed, so Back returns to the page the story was opened on. */
export function runStory(st: Story, nav: Nav) {
  const d = st.action?.do;
  if (!d) return;
  const p = getState().profile;
  if (d.kind === 'push') nav.push(d.screen);
  else if (d.kind === 'tab') nav.tab(d.screen);
  else if (d.kind === 'prep') (showPrepTab(p?.classLevel) ? nav.tab({ name: 'prep' }) : nav.push({ name: 'prep', from: 'home' }));
  else if (d.kind === 'state') {
    const was = getUi().explore;
    setUi({ collegesTab: 'explore', explore: { q: '', kind: 'All', exam: '', ...was, state: d.state } });
    nav.tab({ name: 'colleges', mode: 'explore' });
  } else if (d.kind === 'follow') {
    const r = followOn('exams', d.exam);
    if (r === 'limit') nav.push({ name: 'paywall', reason: 'alerts' });
    else nav.toast(r === 'already' ? `You already get reminders for ${d.exam}` : `You will get reminders for ${d.exam}`);
  }
}

