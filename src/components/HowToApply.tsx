// How to apply for one scholarship, step by step (Shourya, 28 Dec 2026: "we need more details on how to apply.. like for
// AICTE Tution Fee Waiver"): what to do in order, the papers to keep ready, the catch, and the page to start on.
import { useState } from 'react';
import { ChevronDown, ExternalLink, FileCheck2, Lightbulb } from 'lucide-react';
import { stateName } from '../lib/data';
import { hostOf, openExternal } from '../lib/sources';
import type { Profile, Scholarship } from '../lib/types';
import { Plain } from './SchemeSheet';

/** For a college's own scholarship with no steps of its own in the data: what a student can do anywhere. */
const AT_COLLEGE = [
  "Open the college's page below and find this scholarship by name, to see this year's rules.",
  'Tell the admission office you want it when you apply for the seat, and ask which form and papers it needs.',
  'Before you pay the fee, ask them to show the scholarship in writing, on the offer letter or the fee slip.',
];

export function HowToApply({ s, p }: { s: Scholarship; p: Profile }) {
  const h = s.howto, by = h?.byState ?? [];
  const mine = by.find((b) => b.state === stateName(p.homeState))?.state;
  const [pick, setPick] = useState(mine ?? '');
  const own = by.find((b) => b.state === pick);
  const steps = h?.steps ?? (s.level === 'college' ? AT_COLLEGE : []);
  if (!steps.length) {
    const line = s.cover?.apply;
    return line ? <><h3 className="aid-sheet-h">How to apply</h3><p className="ha-line"><Plain text={line} /></p></> : null;
  }
  const url = own?.url ?? h?.url, name = own ? own.name : h?.name;
  const official = (own ?? h)?.official !== false;
  const list = (xs: string[]) => <ol className="ha-steps">{xs.map((x, i) => <li key={i}><Plain text={x} /></li>)}</ol>;
  return (
    <section className="ha">
      <h3 className="aid-sheet-h">How to apply{h?.fee ? <em className="ha-fee">{/^free$/i.test(h.fee) ? 'Free to apply' : `Form fee: ${h.fee}`}</em> : null}</h3>
      {list(steps)}
      {by.length > 0 && (
        <div className="ha-state">
          <label htmlFor={`ha-${s.id}`}>Where you apply, by state</label>
          <select id={`ha-${s.id}`} value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">{mine ? 'Pick a state' : p.homeState ? `Pick a state (${stateName(p.homeState)} isn't here yet)` : 'Pick a state'}</option>
            {by.map((b) => <option key={b.state} value={b.state}>{b.state}</option>)}
          </select>
          {own && <>{own.name && <strong className="ha-via">{own.name}</strong>}{list(own.steps)}</>}
        </div>
      )}
      {h?.docs && <details className="ha-docs"><summary><FileCheck2 size={15} /><span>Papers to keep ready ({h.docs.length})</span><ChevronDown size={16} /></summary><ul>{h.docs.map((x) => <li key={x}><Plain text={x} /></li>)}</ul></details>}
      {h?.tip && <p className="ha-tip"><Lightbulb size={15} /><span><Plain text={h.tip} /></span></p>}
      {h && !official && <p className="aid-fine">These steps come from guides, not the official page, so go by what the portal says if it differs.</p>}
      {url && <button type="button" className="btn btn-primary btn-block ha-go" onClick={() => openExternal(url)}><ExternalLink size={16} /> Open {name ? name.replace(/^The /, 'the ') : hostOf(url)}</button>}
    </section>
  );
}
