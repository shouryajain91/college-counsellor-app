// One scholarship in full, opened from the college page and from the scholarship check: what each level gives, every rule in
// plain words with the student's own answer beside it, which colleges it covers, and the official notice.
import { useState } from 'react';
import { Check, CircleHelp, ExternalLink, Info, Repeat, X } from 'lucide-react';
import { paysFee, questionFor, rupees, saving, type AidLine, type Odds } from '../lib/aid';
import { whyNot } from '../lib/check';
import { checkCond, coverageAt, ctxFor, describeTier, evalTier, levelName, roundOf } from '../lib/scholarships';
import { GLOSSARY, splitTerms } from '../lib/schemeWords';
import { shortName } from '../lib/names';
import { hostOf, openExternal } from '../lib/sources';
import type { College, Profile, Scholarship, Tier } from '../lib/types';
import { Sheet } from './ui';

export const ODDS_WORD: Record<Odds, string> = { Sure: 'Sure', Likely: 'Likely', Apply: 'Can apply', Check: 'To check' };

const LEVEL_WORD = { central: 'Central government scheme', state: 'State government scheme', college: "The college's own scholarship" } as const;
export const levelWord = (s: Scholarship) => (/\(company\/trust\)$/.test(s.name) ? 'Scholarship from a company or trust' : LEVEL_WORD[s.level]);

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
export function Plain({ text, className }: { text: string; className?: string }) {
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
export function SchemeSheet({ l, c, p, own = [], no, back = 'Back to the college', onClose, onAnswer }: {
  l: AidLine; p: Profile; onClose: () => void;
  /** The college it is read at. Without one (a government scheme in the scholarship check) nothing is said about a cost. */
  c?: College;
  /** The student's own colleges, to say which of them a government scheme covers. */
  own?: College[];
  /** Why the student is ruled out, when they are. */
  no?: string[];
  back?: string;
  /** Opens the question that settles a rule, over this sheet. */
  onAnswer?: (question: string) => void;
}) {
  const ctx = { ...ctxFor(l.s, c), ask: !!onAnswer };
  const levels = l.s.tiers.map((t) => ({ t, r: evalTier(t, p, ctx), sv: c ? saving(t, c) : { save: null, upTo: false } }));
  const mine = l.tier;
  const cover = l.s.cover;
  const round = roundOf(l.s);
  const fit = c ? coverageAt(l.s, c) : null;
  const url = cover?.url ?? l.s.url;
  const official = cover?.url ? cover.urlOfficial !== false : null;
  const host = url ? hostOf(url) : '';
  const college = c ? shortName(c) : '';
  const amount = l.save != null && l.save > 0 ? `${l.upTo ? 'Up to ' : 'About '}${rupees(l.save)} off over the course here` : describeTier(mine);
  const asks = mine.conds.map((cond) => ({ cond, r: checkCond(cond, p, { ...ctx, tier: mine }) }));
  return (
    <Sheet open onClose={onClose} title={l.s.name.replace(/ \(company\/trust\)$/, '')}
      footer={<button className="btn btn-primary btn-block" onClick={onClose}>{back}</button>}>
      <div className="aid-sheet">
        <div className="aid-sheet-top">
          <span className={`aid-odds o-${no || round.closed ? 'no' : l.odds.toLowerCase()}`}>{no ? 'Not for you' : round.closed ? 'Closed this year' : ODDS_WORD[l.odds]}</span>
          <small className="muted">{levelWord(l.s)}{l.s.state ? `, ${l.s.state}` : ''}</small>
        </div>
        <p className="aid-sheet-sum">{no ? <>{amount}.<span className="aid-sheet-why"> Not for you: <Plain text={whyNot(no)} />.</span></>
          : l.odds === 'Apply' && l.why ? <>{amount}.<span className="aid-sheet-why"> You can apply: <Plain text={l.why} />.</span></> : l.odds === 'Check' && l.why ? <>{amount}.<span className="aid-sheet-why"> To check first: <Plain text={l.why} />.</span></> : `${amount}${l.why ? `, ${l.why}` : ''}.`}</p>

        {!no && round.closed && <p className="aid-note">Applications for {round.closed} are closed. Look again when the next round opens.</p>}
        {!no && round.last && <p className="aid-note">Last date this year: {round.last.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.</p>}

        <h3 className="aid-sheet-h">Amount and levels</h3>
        {(cover?.study || cover?.apply) && (
          <dl className="aid-facts">
            {cover?.study && <><dt>For</dt><dd><Plain text={cover.study} /></dd></>}
            {cover?.apply && <><dt>How to apply</dt><dd><Plain text={cover.apply} /></dd></>}
          </dl>
        )}
        {levels.map(({ t, r, sv }, i) => {
          const isMine = t === mine;
          const tag = no ? 'Not for you' : isMine ? (l.odds === 'Check' ? 'Could be yours' : l.odds === 'Apply' ? 'You can apply' : 'Best fit for you') : r.verdict === 'Not eligible' ? 'Not for you' : 'You may qualify';
          const cls = no ? 't-no' : isMine && (l.odds === 'Sure' || l.odds === 'Likely') ? 't-mine' : r.verdict === 'Not eligible' ? 't-no' : 't-maybe';
          const bits = [coversWhat(t), PERIOD_WORD[t.period], t.cap ? `up to ${rupees(t.cap)} a ${t.period === 'one_time' ? 'time' : 'year'}` : null].filter(Boolean);
          return (
            <div key={i} className={`aid-level${isMine ? ' on' : ''}`}>
              <div className="aid-level-top"><strong><Plain text={levelName(t) || (levels.length > 1 ? `Level ${i + 1}` : 'The award')} /></strong>
                <span className={`aid-level-tag ${cls}`}>{tag}</span></div>
              <small>{describeTier(t)}{sv.save && r.verdict !== 'Not eligible' ? ` · ${sv.upTo ? 'up to ' : 'about '}${rupees(sv.save)} here over the course` : ''}</small>
              {bits.length > 0 && <small className="muted">{bits.join(' · ')}</small>}
            </div>
          );
        })}

        <h3 className="aid-sheet-h">{levels.length > 1 ? (no ? 'Rules for the closest level' : 'Rules for your level') : 'Who can get it'}</h3>
        <ul className="aid-needs">
          {asks.length === 0 && <li className="ok"><Check size={14} strokeWidth={3} /><span>No conditions are listed for this level.</span></li>}
          {asks.map(({ cond, r }, i) => {
            const theirs = r.ok === null && (cond[0] === 'selection' || cond[0] === 'need_based');
            const cls = r.note || theirs ? 'keep' : r.keep ? 'keep' : r.ok === true ? 'ok' : r.ok === false ? 'no' : 'ask';
            const q = r.ok === null && onAnswer ? questionFor(cond, p) : null;
            const text = theirs ? `How they choose: ${r.why}` : r.note ? `Good to know: ${r.why}` : r.keep ? `To keep it: ${r.why}` : r.ok === true ? `You meet this: ${r.why}` : r.ok === false ? `Not met: ${r.why}` : `To check: ${r.why}`;
            return (
              <li key={i} className={cls}>
                {r.note || theirs ? <Info size={14} /> : r.keep ? <Repeat size={14} /> : r.ok === true ? <Check size={14} strokeWidth={3} /> : r.ok === false ? <X size={14} strokeWidth={3} /> : <CircleHelp size={14} />}
                <span><Plain text={text} />{q && <button type="button" className="link small sc-answer" onClick={() => onAnswer!(q)}>Answer this</button>}</span>
              </li>
            );
          })}
        </ul>
        {cover?.note && <p className="aid-note"><Plain text={cover.note} /></p>}

        {l.s.level !== 'college' && (
          <>
            <h3 className="aid-sheet-h">Which colleges it covers</h3>
            {c && <div className={`aid-cover f-${fit ?? 'ask'}`}>
              {fit === 'yes' ? <Check size={16} strokeWidth={3} /> : <CircleHelp size={16} />}
              <span>{fit === 'yes' ? `${college} is covered.` : cover
                ? `We can't tell from the rules whether ${college} is covered, so this saving isn't counted. Ask the college's scholarship office whether it takes part.`
                : `We don't have this scheme's college rules yet, so ask ${college}'s scholarship office whether it takes part.`}</span>
            </div>}
            {!c && own.length > 0 && cover && (
              <ul className="sc-own">
                {own.slice(0, 6).map((x) => { const f = coverageAt(l.s, x); return <li key={x.id} className={`f-${f ?? 'ask'}`}>{f === 'yes' ? <Check size={14} strokeWidth={3} /> : f === 'no' ? <X size={14} strokeWidth={3} /> : <CircleHelp size={14} />}<span>{shortName(x)}: {f === 'yes' ? 'covered' : f === 'no' ? 'not covered' : 'ask the college'}</span></li>; })}
              </ul>
            )}
            {cover && (
              <ul className="aid-who">
                <li><strong>Covers</strong> <Plain text={cover.who} /></li>
                {cover.notWho && <li><strong>Not covered</strong> <Plain text={cover.notWho} /></li>}
              </ul>
            )}
            {cover?.listUrl && cover.listUrl !== url && <button className="link small" onClick={() => openExternal(cover.listUrl!)}>See the official list of colleges ({hostOf(cover.listUrl)}) <ExternalLink size={12} /></button>}
          </>
        )}

        {!c || no || onAnswer ? null : l.counted ? <p className="aid-fine">{l.replaced ? 'This is counted in your cost with the sure ones. If the bigger likely one comes through, that takes its place.' : 'This is counted in your cost here.'}</p>
          : <p className="aid-fine">It isn't counted in your cost above: {l.odds === 'Check' ? 'a detail still needs checking' : l.odds === 'Apply' ? 'it goes to a set number of the students who apply, so it could still be a no' : l.seat ? 'it depends on how you get your seat, or on a rule only you can confirm' : !paysFee(l.tier) ? 'it pays for hostel, mess or travel, not the course fee' : l.upTo ? "we don't have this college's tuition on its own yet" : 'schemes like this usually can\'t be added to the one counted'}.</p>}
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
