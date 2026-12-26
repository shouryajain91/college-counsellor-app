// The student's cost at one college once scholarships come off, with each scheme marked Sure, Likely or Check
// (lib/aid.ts). Styled rich, with gradient and sheen (Shourya's rule, 19 Dec).
import { useState } from 'react';
import { Check, ChevronRight, CircleHelp, ExternalLink, Repeat, Wallet, X } from 'lucide-react';
import { costAfterAid, missingFields, paysFee, rupees, saving, tuitionUnknown, type AidLine, type Odds } from '../lib/aid';
import { checkCond, coverageAt, ctxFor, describeTier, evalTier } from '../lib/scholarships';
import { GLOSSARY, splitTerms } from '../lib/schemeWords';
import { shortName } from '../lib/names';
import { hostOf, openExternal } from '../lib/sources';
import type { College, Profile, Scholarship, Tier } from '../lib/types';
import { Sheet, useNav } from './ui';

const ODDS_WORD: Record<Odds, string> = { Sure: 'Sure', Likely: 'Likely', Apply: 'Can apply', Check: 'To check' };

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

const LEVEL_WORD = { central: 'Central government scheme', state: 'State government scheme', college: "The college's own scholarship" } as const;
const levelWord = (s: Scholarship) => (/\(company\/trust\)$/.test(s.name) ? 'Scholarship from a company or trust' : LEVEL_WORD[s.level]);

/** What a level's money goes toward, from the fee parts it names. */
function coversWhat(t: Tier): string | null {
  const a = new Set(t.applies ?? []);
  if (!a.size) return null;
  if (a.has('any') && a.size === 1) return 'Paid to you, for any cost';
  const parts: string[] = [];
  if (a.has('all_inclusive_academic')) parts.push('all academic fees');
  else {
    if (a.has('tuition')) parts.push('tuition');
    if (['development', 'exam', 'admission', 'other_academic', 'establishment'].some((x) => a.has(x))) parts.push('other college fees');
  }
  if (a.has('hostel') || a.has('mess')) parts.push('hostel and mess');
  return parts.length ? `Pays ${parts.join(' and ')}` : null;
}
const PERIOD_WORD: Record<string, string> = { year: 'every year', first_year: 'first year only', semester: 'every semester', one_time: 'once' };

/** Text whose short forms (NFSA, AICTE, SC...) can be tapped to spell them out, right under the text. */
function Plain({ text, className }: { text: string; className?: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const parts = splitTerms(text);
  const t = open ? GLOSSARY[open] : null;
  return (
    <span className={className}>
      {parts.map((x, i) => x.term
        ? <button key={i} type="button" className={`term${open === x.term ? ' on' : ''}`} onClick={(e) => { e.stopPropagation(); setOpen(open === x.term ? null : x.term!); }} aria-label={`What ${x.term} means`}>{x.text}</button>
        : <span key={i}>{x.text}</span>)}
      {t && <span className="term-box"><strong>{open}: {t.full}.</strong> {t.what}</span>}
    </span>
  );
}

/** One scheme in full (Shourya, 26 Dec): what each level gives and covers, every rule in plain words with short forms
 *  spelled out, which colleges the scheme covers and whether this one is among them, and the official notice to check.
 *  Closing it leaves the student where they were on the college page. */
function SchemeSheet({ l, c, p, onClose }: { l: AidLine; c: College; p: Profile; onClose: () => void }) {
  const ctx = ctxFor(l.s, c);
  const levels = l.s.tiers.map((t) => ({ t, r: evalTier(t, p, ctx), sv: saving(t, c) }));
  const mine = l.tier;
  const cover = l.s.cover;
  const fit = coverageAt(l.s, c);
  const url = cover?.url ?? l.s.url;
  const official = cover?.url ? cover.urlOfficial !== false : null;
  const host = url ? hostOf(url) : '';
  const college = shortName(c);
  const amount = l.save != null && l.save > 0 ? `${l.upTo ? 'Up to ' : 'About '}${rupees(l.save)} off over the course here` : describeTier(mine);
  const asks = mine.conds.map((cond) => ({ cond, r: checkCond(cond, p, { ...ctx, tier: mine }) }));
  return (
    <Sheet open onClose={onClose} title={l.s.name.replace(/ \(company\/trust\)$/, '')}
      footer={<button className="btn btn-primary btn-block" onClick={onClose}>Back to the college</button>}>
      <div className="aid-sheet">
        <div className="aid-sheet-top">
          <span className={`aid-odds o-${l.odds.toLowerCase()}`}>{ODDS_WORD[l.odds]}</span>
          <small className="muted">{levelWord(l.s)}{l.s.state ? `, ${l.s.state}` : ''}</small>
        </div>
        <p className="aid-sheet-sum">{l.odds === 'Check' && l.why ? <>{amount}.<span className="aid-sheet-why"> To check first: <Plain text={l.why} />.</span></> : `${amount}${l.why ? `, ${l.why}` : ''}.`}</p>

        <h3 className="aid-sheet-h">Amount and levels</h3>
        {(cover?.study || cover?.apply) && (
          <dl className="aid-facts">
            {cover?.study && <><dt>For</dt><dd><Plain text={cover.study} /></dd></>}
            {cover?.apply && <><dt>How to apply</dt><dd><Plain text={cover.apply} /></dd></>}
          </dl>
        )}
        {levels.map(({ t, r, sv }, i) => {
          const isMine = t === mine;
          const tag = isMine ? (l.odds === 'Check' ? 'Could be yours' : l.odds === 'Apply' ? 'You can apply' : 'Best fit for you') : r.verdict === 'Not eligible' ? 'Not for you' : 'You may qualify';
          const cls = isMine && (l.odds === 'Sure' || l.odds === 'Likely') ? 't-mine' : r.verdict === 'Not eligible' ? 't-no' : 't-maybe';
          const bits = [coversWhat(t), PERIOD_WORD[t.period], t.cap ? `up to ${rupees(t.cap)} a ${t.period === 'one_time' ? 'time' : 'year'}` : null].filter(Boolean);
          return (
            <div key={i} className={`aid-level${isMine ? ' on' : ''}`}>
              <div className="aid-level-top"><strong><Plain text={t.label || (levels.length > 1 ? `Level ${i + 1}` : 'The award')} /></strong>
                <span className={`aid-level-tag ${cls}`}>{tag}</span></div>
              <small>{describeTier(t)}{sv.save && r.verdict !== 'Not eligible' ? ` · ${sv.upTo ? 'up to ' : 'about '}${rupees(sv.save)} here over the course` : ''}</small>
              {bits.length > 0 && <small className="muted">{bits.join(' · ')}</small>}
            </div>
          );
        })}

        <h3 className="aid-sheet-h">Who can get it</h3>
        <ul className="aid-needs">
          {asks.length === 0 && <li className="ok"><Check size={14} strokeWidth={3} /><span>No conditions are listed for this level.</span></li>}
          {asks.map(({ r }, i) => {
            const cls = r.keep ? 'keep' : r.ok === true ? 'ok' : r.ok === false ? 'no' : 'ask';
            const text = r.keep ? `To keep it: ${r.why}` : r.ok === true ? `You meet this: ${r.why}` : r.ok === false ? `Not met: ${r.why}` : `To check: ${r.why}`;
            return (
              <li key={i} className={cls}>
                {r.keep ? <Repeat size={14} /> : r.ok === true ? <Check size={14} strokeWidth={3} /> : r.ok === false ? <X size={14} strokeWidth={3} /> : <CircleHelp size={14} />}
                <Plain text={text} />
              </li>
            );
          })}
        </ul>
        {cover?.note && <p className="aid-note"><Plain text={cover.note} /></p>}

        {l.s.level !== 'college' && (
          <>
            <h3 className="aid-sheet-h">Which colleges it covers</h3>
            <div className={`aid-cover f-${fit ?? 'ask'}`}>
              {fit === 'yes' ? <Check size={16} strokeWidth={3} /> : <CircleHelp size={16} />}
              <span>{fit === 'yes' ? `${college} is covered.` : cover
                ? `We can't tell from the rules whether ${college} is covered, so this saving isn't counted. Ask the college's scholarship office whether it takes part.`
                : `We don't have this scheme's college rules yet, so ask ${college}'s scholarship office whether it takes part.`}</span>
            </div>
            {cover && (
              <ul className="aid-who">
                <li><strong>Covers</strong> <Plain text={cover.who} /></li>
                {cover.notWho && <li><strong>Not covered</strong> <Plain text={cover.notWho} /></li>}
              </ul>
            )}
            {cover?.listUrl && cover.listUrl !== url && <button className="link small" onClick={() => openExternal(cover.listUrl!)}>See the official list of colleges ({hostOf(cover.listUrl)}) <ExternalLink size={12} /></button>}
          </>
        )}

        {l.counted ? <p className="aid-fine">{l.replaced ? 'This is counted in your cost with the sure ones. If the bigger likely one comes through, that takes its place.' : 'This is counted in your cost here.'}</p>
          : <p className="aid-fine">It isn't counted in your cost above: {l.odds === 'Check' ? 'a detail still needs checking' : l.odds === 'Apply' ? 'it goes to a set number of the students who apply, so it could still be a no' : !paysFee(l.tier) ? 'it pays for hostel, mess or travel, not the course fee' : l.upTo ? "we don't have this college's tuition on its own yet" : 'schemes like this usually can\'t be added to the one counted'}.</p>}
        {url && (
          <>
            <h3 className="aid-sheet-h">Official notice</h3>
            {official === false
              ? <p className="aid-warn">We couldn't find the official notice, so this link is to another page about the scheme. Check the details with the college or the scheme's own office.</p>
              : <p className="aid-fine">Rules and amounts can change each year, so read the notice before you apply. It opens in your browser.{cover?.checkedOn ? ` We last checked it on ${new Date(cover.checkedOn).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.` : ''}</p>}
            <button className="btn btn-soft btn-block" onClick={() => openExternal(url)}><ExternalLink size={16} /> {official === false ? `Open ${host || 'the page'}` : `Open the official notice${host ? ` (${host})` : ''}`}</button>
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
