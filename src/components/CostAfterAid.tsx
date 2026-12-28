// The student's cost at one college once scholarships come off, with each scheme marked Sure, Likely or Check
// (lib/aid.ts). Styled rich, with gradient and sheen (Shourya's rule, 19 Dec).
import { useState } from 'react';
import { ChevronRight, Wallet } from 'lucide-react';
import { costAfterAid, missingFields, rupees, tuitionUnknown, type AidLine } from '../lib/aid';
import { describeTier, roundOf } from '../lib/scholarships';
import { joinYear } from '../lib/season';
import type { College, Profile } from '../lib/types';
import { ODDS_WORD, SchemeSheet } from './SchemeSheet';
import { useNav } from './ui';

function Line({ l, onOpen }: { l: AidLine; onOpen: () => void }) {
  const amount = l.save != null && l.save > 0 ? `${l.upTo ? 'Up to ' : l.odds === 'Sure' || l.odds === 'Likely' ? 'Saves ' : 'Worth '}${rupees(l.save)}` : describeTier(l.tier);
  return (
    <button type="button" className={`aid-line${l.counted ? '' : ' aid-extra'}`} onClick={onOpen} aria-label={`See details of ${l.s.name}`}>
      <span className="aid-line-main">
        <span className="aid-line-top">
          <span className={`aid-odds o-${l.odds.toLowerCase()}`}>{ODDS_WORD[l.odds]}</span>
          <strong>{l.s.name.replace(/ \(company\/trust\)$/, '')}</strong>
        </span>
        <small>{amount}{l.why ? ` · ${l.odds === 'Check' ? 'to check: ' : ''}${l.why}` : ''}</small>
      </span>
      <ChevronRight size={16} className="aid-line-go" />
    </button>
  );
}

export function CostAfterAid({ c, p }: { c: College; p: Profile }) {
  const nav = useNav();
  const [open, setOpen] = useState<AidLine | null>(null);
  const v = costAfterAid(c, p);
  if (!v.lines.length) return null;
  const counted = v.lines.filter((l) => l.counted);
  // What the student can go for now, then what still needs checking; a round that has closed is left to the Scholarships page.
  const extra = v.lines.filter((l) => !l.counted && !roundOf(l.s, new Date(), joinYear(p)).closed);
  const more = extra.slice(4), firmMore = more.filter((l) => l.odds !== 'Check').length;
  const asks = missingFields(v.lines, p).size;
  const drop = v.fee != null && v.afterLikely != null && v.afterLikely < v.fee;
  return (
    <>
    <div className="aid-cost">
      <div className="aid-cost-head"><Wallet size={16} /> <strong>Your cost here, after scholarships</strong></div>
      {v.fee != null && (
        <div className="aid-cost-nums">
          <div><small>Course fee</small><span className={drop ? 'aid-was' : ''}>{rupees(v.fee)}</span></div>
          {drop && (
            <div className="aid-now">
              <small>{v.afterSure! < v.fee ? 'With the sure ones' : 'Could fall to'}</small>
              <strong>{rupees(v.afterSure! < v.fee ? v.afterSure! : v.afterLikely!)}</strong>
              {v.afterSure! < v.fee && v.afterLikely! < v.afterSure! && <small>and {rupees(v.afterLikely!)} if the likely one comes through</small>}
            </div>
          )}
        </div>
      )}
      {counted.map((l) => <Line key={l.s.id} l={l} onOpen={() => setOpen(l)} />)}
      {extra.length > 0 && (
        <>
          <p className="aid-also">{extra[0].odds === 'Check' ? 'You may qualify for these' : 'Also open to you'}{counted.length ? ', but they usually can\'t be added to the ones above' : ''}:</p>
          {extra.slice(0, 4).map((l) => <Line key={l.s.id} l={l} onOpen={() => setOpen(l)} />)}
          {more.length > 0 && <small className="muted">{firmMore ? `And ${firmMore} more you can go for` : 'And'}{more.length > firmMore ? `${firmMore ? ', and ' : ' '}${more.length - firmMore} you may qualify for` : ''}. The Scholarships page has them all.</small>}
        </>
      )}
      {asks > 0 && (
        <button className="link small cp-link" onClick={() => nav.push({ name: 'profile', why: 'A few answers under "For scholarships" tell us which of these you get. You come back to the college once it is saved.' })}>
          Answer {asks} quick question{asks === 1 ? '' : 's'} to firm these up <ChevronRight size={14} />
        </button>
      )}
      {tuitionUnknown(v) && <p className="aid-fine">Tuition waivers show as "up to" because we don't have this college's tuition on its own yet, so they aren't taken off the fee above.</p>}
      <p className="aid-fine">Worked out from each scheme's own rules and this college's fee. Government fee schemes don't add up with each other, so only the best one counts. Tap a scholarship to see what it needs.</p>
    </div>
    {open && <SchemeSheet l={open} c={c} p={p} onClose={() => setOpen(null)} />}
    </>
  );
}

/** One line for the top card: what the cost could fall to, or nothing when no scheme takes money off. */
export function costLine(c: College, p: Profile): string | null {
  const v = costAfterAid(c, p);
  if (v.fee == null || v.afterLikely == null || v.afterLikely >= v.fee) return null;
  return `Your fee here could fall from ${rupees(v.fee)} to ${rupees(v.afterLikely)}.`;
}
