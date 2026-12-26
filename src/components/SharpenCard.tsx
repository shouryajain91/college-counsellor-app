// The questions the start no longer asks, one at a time and where the answer changes something: branch, budget and plans
// after college at the top of Colleges > For you, the mobile number on Home (lib/start.ts laterAsk). The answer opens in
// a sheet over the same screen, so the student stays where they are.
import { useState } from 'react';
import { BellRing, SlidersHorizontal } from 'lucide-react';
import { laterAsk, restAsk, type LaterAsk } from '../lib/start';
import { useStore } from '../lib/store';
import { streamInfo, streamOf } from '../lib/streams';
import type { Profile } from '../lib/types';
import { ALERTS_QUESTION, TAIL_QUESTIONS, type Question } from '../screens/questions';
import { EditSheet } from './EditSheet';
import { useNav } from './ui';

const questionOf = (ask: LaterAsk): Question => (ask === 'phone' ? ALERTS_QUESTION : TAIL_QUESTIONS.find((q) => q.id === ask)!);
const HEAD: Record<LaterAsk, (p: Profile) => { title: string; sub: string; go: string }> = {
  branch: (p) => ({ title: streamOf(p) === 'Engineering' ? 'Have a branch in mind?' : 'Have a course in mind?', sub: `See your chances for ${streamInfo(streamOf(p)).headline.short === 'CSE' ? 'that branch' : 'that course'}, not just any seat.`, go: 'Pick' }),
  budget: () => ({ title: 'Have a budget for fees?', sub: 'Colleges you can afford come first in this list.', go: 'Add' }),
  goals: () => ({ title: 'What after college?', sub: 'A job, an MBA or research: we put colleges strong in it first.', go: 'Pick' }),
  phone: () => ({ title: 'Want alerts on WhatsApp?', sub: 'A message before each form, exam and result date. Reply STOP any time.', go: 'Turn on' }),
};

export function SharpenCard({ place }: { place: 'colleges' | 'home' }) {
  const nav = useNav();
  const s = useStore((x) => x);
  const [open, setOpen] = useState<Question | null>(null);
  const ask = laterAsk(s, place);
  const card = ask && HEAD[ask](s.profile!);
  const Icon = ask === 'phone' ? BellRing : SlidersHorizontal;
  return (
    <>
      {ask && card && (
        <div className="es-later" role="group" aria-label={card.title}>
          <span className="es-next-ic"><Icon size={18} aria-hidden /></span>
          <span className="es-later-text"><strong>{card.title}</strong><small>{card.sub}</small></span>
          <span className="es-later-btns">
            <button className="btn btn-primary btn-sm" onClick={() => setOpen(questionOf(ask))}>{card.go}</button>
            <button className="link small" onClick={() => restAsk(place, 7)}>Not now</button>
          </span>
        </div>
      )}
      <EditSheet q={open} onClose={() => setOpen(null)} onSaved={() => nav.toast(open?.id === 'alerts' ? 'WhatsApp alerts are on' : 'Saved. Your college list is updated')} />
    </>
  );
}

