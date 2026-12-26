// The student's cost at one college once scholarships come off, with each scheme marked Sure, Likely or Check
// (lib/aid.ts). Styled rich, with gradient and sheen (Shourya's rule, 19 Dec).
import { useState } from 'react';
import { Check, ChevronRight, CircleHelp, ExternalLink, Wallet, X } from 'lucide-react';
import { costAfterAid, missingFields, rupees, saving, tuitionUnknown, type AidLine, type Odds } from '../lib/aid';
import { checkCond, ctxFor, describeTier, evalTier } from '../lib/scholarships';
import { hostOf, openExternal } from '../lib/sources';
import type { College, Profile } from '../lib/types';
import { Sheet, useNav } from './ui';

const ODDS_WORD: Record<Odds, string> = { Sure: 'Sure', Likely: 'Likely', Check: 'To check' };

function Line({ l, onOpen }: { l: AidLine; onOpen: () => void }) {
  const amount = l.save != null && l.save > 0 ? `${l.upTo ? 'Up to ' : 'Saves '}${rupees(l.save)}` : describeTier(l.tier);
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

const LEVEL_WORD = { central: 'Central government scheme', state: 'State government scheme', college: "The college's own scholarship" } as const;

/** One scheme in full (Shourya, 26 Dec: the cards opened nothing): every level with what it gives here and whether it is
 *  the student's, what the student's level needs and where they stand on each rule, and the scheme's own page. Closing it
 *  leaves the student where they were on the college page. */
function SchemeSheet({ l, c, p, onClose }: { l: AidLine; c: College; p: Profile; onClose: () => void }) {
  const ctx = ctxFor(l.s, c);
  const levels = l.s.tiers.map((t) => ({ t, r: evalTier(t, p, ctx), sv: saving(t, c) }));
  const mine = l.tier;
  const host = l.s.url ? hostOf(l.s.url) : '';
  return (
    <Sheet open onClose={onClose} title={l.s.name.replace(/ \(company\/trust\)$/, '')}
      footer={<button className="btn btn-primary btn-block" onClick={onClose}>Back to the college</button>}>
      <div className="aid-sheet">
        <div className="aid-sheet-top">
          <span className={`aid-odds o-${l.odds.toLowerCase()}`}>{ODDS_WORD[l.odds]}</span>
          <small className="muted">{LEVEL_WORD[l.s.level]}{l.s.state ? `, ${l.s.state}` : ''}</small>
        </div>
        <p className="aid-sheet-sum">
          {l.save != null && l.save > 0 ? `${l.upTo ? 'Up to ' : 'About '}${rupees(l.save)} off over the course here` : describeTier(mine)}
          {l.why ? `, ${l.odds === 'Check' ? 'once we know ' : ''}${l.why}.` : '.'}
        </p>

        <h3 className="aid-sheet-h">What your level needs</h3>
        <ul className="aid-needs">
          {mine.conds.length === 0 && <li className="ok"><Check size={14} strokeWidth={3} /><span>No conditions are listed.</span></li>}
          {mine.conds.map((cond, i) => {
            const r = checkCond(cond, p, ctx);
            const cls = r.ok === true ? 'ok' : r.ok === false ? 'no' : 'ask';
            return (
              <li key={i} className={cls}>
                {r.ok === true ? <Check size={14} strokeWidth={3} /> : r.ok === false ? <X size={14} strokeWidth={3} /> : <CircleHelp size={14} />}
                <span>{r.ok === true ? `You meet this: ${r.why}` : r.ok === false ? `Not met: ${r.why}` : `To check: ${r.why}`}</span>
              </li>
            );
          })}
        </ul>

        {levels.length > 1 && (
          <>
            <h3 className="aid-sheet-h">All its levels</h3>
            {levels.map(({ t, r, sv }, i) => (
              <div key={i} className={`aid-level${t === mine ? ' on' : ''}`}>
                <div className="aid-level-top"><strong>{t.label || `Level ${i + 1}`}</strong>
                  <span className={`aid-level-tag ${t === mine ? 't-mine' : r.verdict === 'Not eligible' ? 't-no' : 't-maybe'}`}>{t === mine ? 'Your level' : r.verdict === 'Not eligible' ? 'Not for you' : 'You may qualify'}</span></div>
                <small>{describeTier(t)}{sv.save && r.verdict !== 'Not eligible' ? ` · ${sv.upTo ? 'up to ' : 'about '}${rupees(sv.save)} here` : ''}</small>
              </div>
            ))}
          </>
        )}

        {l.counted ? <p className="aid-fine">This is the one counted in your cost here.</p>
          : <p className="aid-fine">It isn't counted in your cost above: {l.odds === 'Check' ? 'a detail still needs checking' : l.upTo ? "we don't have this college's tuition on its own yet" : 'schemes like this usually can\'t be added to the one counted'}.</p>}
        {l.s.url && (
          <>
            <p className="aid-fine">Rules and amounts can change each year, so check the scheme's own page before you apply. It opens in your browser.</p>
            <button className="btn btn-soft btn-block" onClick={() => openExternal(l.s.url!)}><ExternalLink size={16} /> Open {host || 'the scheme page'}</button>
          </>
        )}
      </div>
    </Sheet>
  );
}

export function CostAfterAid({ c, p }: { c: College; p: Profile }) {
  const nav = useNav();
  const [open, setOpen] = useState<AidLine | null>(null);
  const v = costAfterAid(c, p);
  if (!v.lines.length) return null;
  const counted = v.lines.filter((l) => l.counted);
  const extra = v.lines.filter((l) => !l.counted);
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
          <p className="aid-also">Also open to you{counted.length ? ', but they usually can\'t be added to the ones above' : ''}:</p>
          {extra.slice(0, 4).map((l) => <Line key={l.s.id} l={l} onOpen={() => setOpen(l)} />)}
          {extra.length > 4 && <small className="muted">and {extra.length - 4} more on the Scholarships page</small>}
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
