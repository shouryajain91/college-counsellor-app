// Date alerts for one scholarship (Shourya, 28 Dec 2026: "allow user to subscribe for the scholarship also where we will send
// event alerts for scholarship"): the bell on its card, and the button beside its dates. Same follow as an exam or a college:
// phone reminders, and WhatsApp for those who turned it on in Alerts.
import { Bell, BellRing, Heart } from 'lucide-react';
import { toggleFollow, toggleScheme } from '../lib/follow';
import { useStore } from '../lib/store';
import type { Scholarship } from '../lib/types';
import { useNav } from './ui';

function useFollow(s: Scholarship): [boolean, () => void] {
  const nav = useNav();
  const on = useStore((x) => (x.follows.scholarships ?? []).includes(s.id));
  return [on, () => {
    const r = toggleFollow('scholarships', s.id);
    if (r === 'limit') { nav.toast('Your free alerts are used up. Premium shows how to get more.'); nav.push({ name: 'paywall', reason: 'alerts' }); return; }
    nav.toast(r === 'on' ? 'You will get alerts for its dates' : 'Alerts turned off');
  }];
}

export function FollowBell({ s }: { s: Scholarship }) {
  const [on, toggle] = useFollow(s);
  return (
    <button type="button" className={`fs-bell${on ? ' on' : ''}`} aria-pressed={on} aria-label={on ? `Date alerts on for ${s.name}. Tap to turn off` : `Get date alerts for ${s.name}`} onClick={(e) => { e.stopPropagation(); toggle(); }}>
      <span>{on ? <BellRing size={17} /> : <Bell size={17} />}</span>
    </button>
  );
}

/** Keeps a scholarship on My list, as a college's heart does. */
export function SaveScheme({ s }: { s: Scholarship }) {
  const nav = useNav(), on = useStore((x) => (x.profile?.schemes ?? []).includes(s.id));
  return (
    <button type="button" className={`fs-bell${on ? ' on' : ''}`} aria-pressed={on} aria-label={on ? `${s.name} is on your list. Tap to remove` : `Save ${s.name} to your list`} onClick={(e) => { e.stopPropagation(); nav.toast(toggleScheme(s) ? 'Saved to your list' : 'Removed from your list. Its alerts are off.'); }}>
      <span><Heart size={17} fill={on ? 'currentColor' : 'none'} /></span>
    </button>
  );
}

export function FollowButton({ s }: { s: Scholarship }) {
  const [on, toggle] = useFollow(s);
  return (
    <button type="button" className={`fs-btn${on ? ' on' : ''}`} aria-pressed={on} onClick={toggle}>
      {on ? <BellRing size={17} /> : <Bell size={17} />}<span>{on ? 'Alerts on' : 'Get date alerts'}</span>
    </button>
  );
}
