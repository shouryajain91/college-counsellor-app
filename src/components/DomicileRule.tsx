// The ways a student can count as a home-state student of a state, for their stream, inside the home-state question.
import { useState } from 'react';
import { domicileRule, STREAM_SEATS } from '../lib/domicile';
import type { Profile } from '../lib/types';

export function DomicileRuleBox({ state, p }: { state: string; p: Pick<Profile, 'stream'> }) {
  const [open, setOpen] = useState(false);
  const found = domicileRule(state, p);
  if (!found) return null;
  const { rule, stream } = found;
  const shown = open ? rule.ways : rule.ways.slice(0, 3);
  const more = rule.ways.length > 3 || rule.proof || rule.trap || rule.outsiders;
  return (
    <div className="domicile-rule">
      <p className="domicile-lead">For {STREAM_SEATS[stream]} seats, {state} counts you as a home student if any one of these fits you:</p>
      <ul>{shown.map((w) => <li key={w}>{w}</li>)}</ul>
      {open && rule.proof && <p><b>Proof:</b> {rule.proof}</p>}
      {open && rule.trap && <p><b>Watch out:</b> {rule.trap}</p>}
      {open && rule.outsiders && <p><b>If none fits:</b> {rule.outsiders}</p>}
      {open && rule.src.length > 0 && <p className="muted small">From {rule.src.join('; ')}{rule.year ? `, ${rule.year}` : ''}.</p>}
      {rule.conf === 'aggregator' && <p className="muted small">This comes from education sites, as we couldn't read the state's own rules. Check the official brochure before you rely on it.</p>}
      {more && <button className="link-btn" onClick={() => setOpen(!open)}>{open ? 'Show less' : rule.ways.length > 3 ? `See all ${rule.ways.length} ways and the proof needed` : 'See the proof needed'}</button>}
    </div>
  );
}
