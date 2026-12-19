// Asks once whether the student also counts as a student of the state whose counselling or exam they picked.
import { MapPin } from 'lucide-react';
import { answerState } from '../lib/homeStates';
import { DomicileRuleBox } from './DomicileRule';
import { setState, useStore } from '../lib/store';
import { useNav } from './ui';

export function HomeStateAsk({ state, via, exam }: { state: string; via: string; exam?: boolean }) {
  const nav = useNav();
  const p = useStore((x) => x.profile)!;
  const answer = (yes: boolean) => {
    setState((x) => ({ ...x, profile: x.profile ? answerState(x.profile, state, yes) : x.profile }));
    nav.toast(yes ? `Added ${state}. Your lists now include its home-state seats` : `Okay, ${state} seats stay as other-state seats`);
  };
  return (
    <div className="card state-ask" role="alert">
      <strong><MapPin size={15} /> Are you also a student of {state}?</strong>
      <p>{via} is {state}'s {exam ? 'entrance exam' : 'counselling'}, and most of its seats are for {state} students. Your home state is {p.homeState}. If you also count as a {state} student, those seats open to you too.</p>
      <DomicileRuleBox state={state} p={p} />
      <button className="link-btn" onClick={() => nav.push({ name: 'domicile' })}>Not sure? Check your domicile for every state</button>
      <div className="row-btns">
        <button className="btn btn-soft" onClick={() => answer(false)}>No</button>
        <button className="btn btn-primary" onClick={() => answer(true)}>Yes, add {state}</button>
      </div>
    </div>
  );
}
