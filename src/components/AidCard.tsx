// Scholarships on the college page, right under the advice and open from the start (Shourya, 31 Dec 2026: "scholarship bit
// should come out and not hide behind the cost question"). The money is said first, and one tap keeps the college and the
// scholarship together. lib/aidLead.ts decides which one leads and how far its amount may be promised.
import { Check, ChevronRight, Heart } from 'lucide-react';
import { plainName, type AidLead } from '../lib/aidLead';
import { keepBoth } from '../lib/follow';
import { useStore } from '../lib/store';
import type { College } from '../lib/types';
import { useNav } from './ui';

export function AidCard({ a, c, name, onAll, home }: { a: AidLead; c: College; /** Short enough for a button. */ name: string; onAll: () => void; /** On Home, where the college has to be named. */ home?: boolean }) {
  const nav = useNav(), s = useStore((x) => x);
  const listed = s.shortlist.includes(c.id), kept = !a.s || (s.profile!.schemes ?? []).includes(a.s.id), both = listed && kept, told = s.follows.colleges.includes(c.id);
  return (
    <section className="aidc" aria-label="Scholarships for you here">
      <button className="aidc-main" onClick={home ? () => nav.push({ name: 'college', id: c.id }) : onAll}>
        <small>{home ? `Scholarships for you at ${name}` : 'Scholarships for you here'} <ChevronRight size={16} /></small>
        <span className="aidc-money">{a.was && <s aria-label={`Down from ${a.was}`}>{a.was}</s>}<b>{a.big}</b></span>
        <span>{home ? a.what.replace(/ here$/, ' there').replace('your course', 'the course') : a.what}</span>
      </button>
      <div className="aidc-one">{a.s && <strong>{plainName(a.s)}</strong>}<p>{a.why}</p></div>
      {both && <p className="aidc-kept" role="status"><Check size={15} strokeWidth={3} /> {a.s ? 'Both are on your list.' : `${name === 'this college' ? 'This college' : name} is on your list.`}{told ? ' I will tell you when dates come.' : ''}</p>}
      <div className="aidc-acts">
        {both ? <button className="btn btn-sm" onClick={() => nav.push({ name: 'shortlist' })}>See my list</button>
          : <button className="btn btn-sm" onClick={() => keepBoth(c.id, a.s)}><Heart size={16} /> {!a.s ? `Save ${name}` : listed ? 'Save this scholarship' : kept ? `Save ${name} too` : name.length <= 6 ? `Save it with ${name}` : 'Save both'}</button>}
        {a.ask ? <button className="aidc-link" onClick={() => nav.push({ name: 'profile', why: 'Add your family income and class 12 marks so I can check which scholarships you qualify for. You come back here once it is saved.' })}>Check if I qualify</button>
          : <button className="aidc-link" onClick={onAll}>{home ? 'See all scholarships' : a.n > 1 ? `See all ${a.n}` : 'See its rules'}</button>}
      </div>
    </section>
  );
}
