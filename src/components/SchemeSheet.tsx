// One scholarship in full, opened from the college page and from the scholarship check: what each level gives, every rule in
// plain words with the student's own answer beside it, which colleges it covers, and the official notice.
import { useMemo, useState } from 'react';
import { Check, CircleHelp, ExternalLink, Info, Repeat, X } from 'lucide-react';
import { paysFee, questionFor, rupees, type AidLine, type Odds } from '../lib/aid';
import { whyNot } from '../lib/check';
import { checkCond, coverageAt, ctxFor, describeTier, evalTier, lastingNote, levelName, roundOf, unsaid } from '../lib/scholarships';
import { coverSummary } from '../lib/covers';
import { ruleOf } from '../lib/ruleWords';
import { joinYear } from '../lib/season';
import { GLOSSARY, splitTerms } from '../lib/schemeWords';
import { shortName } from '../lib/names';
import { hostOf, openExternal } from '../lib/sources';
import type { College, Profile, Scholarship, Tier } from '../lib/types';
import { GiverMark, giverOf } from './GiverMark';
import { HowToApply } from './HowToApply';
import { SchemeAwards, awardWords, countInRules } from './SchemeAwards';
import { CoverList, CoverSheet, GivenAt } from './SchemeColleges';
import { SchemeDates } from './SchemeDates';
import { Sheet } from './ui';

export const ODDS_WORD: Record<Odds, string> = { Sure: 'Sure', Likely: 'Likely', Apply: 'Can apply', Check: 'May qualify' };

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const NONE: College[] = [], NONE_IDS: number[] = [];
const LEVEL_WORD = { central: 'Central government scheme', state: 'State government scheme', college: "The college's own scholarship" } as const;
export const levelWord = (s: Scholarship) => (/\(company\/trust\)$/.test(s.name) ? `Scholarship from a ${giverOf(s) === 'company' ? 'company' : 'trust or charity'}` : LEVEL_WORD[s.level]);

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
export function SchemeSheet({ l, c, p, own = NONE, reach = NONE_IDS, no, back = 'Back to the college', onClose, onAnswer, onCollege, listOpen }: {
  l: AidLine; p: Profile; onClose: () => void;
  /** The college it is read at. Without one (a government scheme in the scholarship check) nothing is said about a cost. */
  c?: College;
  /** The student's own colleges, to say which of them a government scheme covers. */
  own?: College[];
  /** Colleges their scores reach, best first, for the examples. */
  reach?: number[];
  /** Why the student is ruled out, when they are. */
  no?: string[];
  back?: string;
  /** Opens the question that settles a rule, over this sheet. */
  onAnswer?: (question: string) => void;
  /** Opens a college's page. Without it the colleges are named but don't open. */
  onCollege?: (id: number, fromList?: boolean) => void;
  /** Opens with the college list on top, when Back from a college's page returns to it. */
  listOpen?: boolean;
}) {
  const [allOpen, setAllOpen] = useState(!!listOpen);
  const covers = useMemo(() => (no ? null : coverSummary(l.s, p, own.filter((x) => x.id !== c?.id), reach.filter((id) => id !== c?.id))), [l.s, p, own, reach, no, c]);
  const ctx = { ...ctxFor(l.s, c), ask: !!onAnswer };
  const levels = l.s.tiers.map((t) => ({ t, r: evalTier(t, p, ctx) }));
  const mine = l.tier;
  const cover = l.s.cover;
  const season = joinYear(p);
  const round = roundOf(l.s, new Date(), season);
  const fit = c ? coverageAt(l.s, c) : null;
  const url = cover?.url ?? l.s.url;
  const official = cover?.url ? cover.urlOfficial !== false : null;
  const host = url ? hostOf(url) : '';
  const college = c ? shortName(c) : '';
  const saves = l.save != null && l.save > 0 ? `${l.upTo ? 'Up to ' : 'About '}${rupees(l.save)} off over the course here` : null;
  const bitsOf = (t: Tier) => [coversWhat(t), t.type === 'pct_of_fee' && t.period === 'year' ? 'every year' : null, t.cap && t.type !== 'pct_of_fee' ? `up to ${rupees(t.cap)} a ${t.period === 'one_time' ? 'time' : 'year'}` : null].filter(Boolean).join(', ');
  const givesOf = (t: Tier) => { const b = bitsOf(t); return `${describeTier(t)}${b ? ` · ${b}` : ''}`; };
  // The levels that aren't theirs, those that give the same under one line.
  const others = [...levels.filter(({ t }) => t !== mine).reduce((m, x) => m.set(givesOf(x.t), [...(m.get(givesOf(x.t)) ?? []), x]), new Map<string, typeof levels>())];
  // Each thing once: what they fall short of is said at the top, so the list below holds the rules that are left.
  const counts = awardWords(l.s.awards), said = no ? null : countInRules(l.s, mine);
  const asks = mine.conds.map((cond) => ({ cond, r: checkCond(cond, p, { ...ctx, tier: mine }) })).filter(({ r }) => !(no && r.ok === false && !r.note && !r.keep))
    // How many are picked stands in its own box.
    .filter(({ cond }) => !(said && cond[0] === 'selection' && cond[4] === said))
    .filter(({ cond, r }) => !(cond[0] === 'selection' && r.ok === null && counts.length && !unsaid(r.why, counts)))
    .sort((x, y) => Number(x.r.ok === true) - Number(y.r.ok === true));
  // Why it sits where it does, only where the rules under it don't say it.
  const flat = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const why = l.why && !(said && flat(l.why).includes(flat(said))) && !asks.some(({ r }) => { const x = flat(r.why), y = flat(l.why!); return x.length > 3 && (y.includes(x) || x.includes(y)); }) ? l.why : null;
  // Without the amount at its end, which stands in big letters over it.
  const money = (x: string) => flat(x.replace(/₹|\bRs\.?/g, ' '));
  const label = levelName(mine).replace(/[:,] ((?:Rs|₹)[^:]*)$/, (all, x: string) => (money(x) === money(describeTier(mine).replace(/ once$/, '')) ? '' : all));
  const note = unsaid(lastingNote(cover?.note), [...counts, describeTier(mine), label, cover?.study ?? '', cover?.who ?? '', cover?.notWho ?? '', ...(no ?? []), ...asks.map(({ r }) => r.why), ...others.flatMap(([g, xs]) => [g, ...xs.map((x) => levelName(x.t))])]);
  const sameUrl = !!l.s.howto?.url && l.s.howto.url === url;
  const checked = cover?.checkedOn ? new Date(cover.checkedOn).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
  return (
    <>
    <Sheet open onClose={onClose} title={l.s.name.replace(/ \(company\/trust\)$/, '')}
      footer={<button className="btn btn-primary btn-block" onClick={onClose}>{back}</button>}>
      <div className="aid-sheet">
        <div className="aid-sheet-top">
          <span className={`aid-odds o-${no || round.closed ? 'no' : l.odds.toLowerCase()}`}>{no ? 'Not for you' : round.closed ? 'Closed' : ODDS_WORD[l.odds]}</span>
          <GiverMark g={giverOf(l.s)} /><small className="muted">{levelWord(l.s)}{l.s.state ? `, ${l.s.state}` : ''}</small>
        </div>
        <div className="aid-sheet-sum">{saves ?? describeTier(mine)}
          <small>{[saves ? describeTier(mine) : null, label && !flat(l.s.name).includes(flat(label)) ? label : null, /fee|tuition/i.test(label) ? null : bitsOf(mine)].filter(Boolean).join(' · ')}</small>
          {cover?.study && <small className="aid-sheet-study"><Plain text={cap(cover.study)} /></small>}
          {no ? <span className="aid-sheet-why why-no"><Plain text={whyNot(no)} />.</span> : why && <span className="aid-sheet-why"><Plain text={why.charAt(0).toUpperCase() + why.slice(1)} />.</span>}
        </div>

        {!no && <SchemeDates s={l.s} season={season} />}

        {!no && <SchemeAwards s={l.s} said={said} />}

        {(!no || asks.length > 0) && <h3 className="aid-sheet-h">{no ? 'The other rules' : 'Who can get it'}</h3>}
        <ul className="aid-needs">
          {asks.length === 0 && !no && <li className="ok"><Check size={14} strokeWidth={3} /><span>No conditions are listed for this level.</span></li>}
          {asks.map(({ cond, r }, i) => {
            const theirs = r.ok === null && (cond[0] === 'selection' || cond[0] === 'need_based');
            const cls = r.note || theirs ? 'keep' : r.keep ? 'keep' : r.ok === true ? 'ok' : r.ok === false ? 'no' : 'ask';
            const q = r.ok === null && onAnswer ? questionFor(cond, p) : null;
            const rule = ruleOf(cond, p, { ...ctx, tier: mine });
            // The student's own figure, where it settles nothing yet or falls short.
            const yours = rule.yours && !r.note && !r.keep && r.ok !== true ? rule.yours : null;
            return (
              <li key={i} className={cls}>
                {r.note || theirs ? <Info size={16} /> : r.keep ? <Repeat size={16} /> : r.ok === true ? <Check size={16} strokeWidth={3} role="img" aria-label="You meet this" /> : r.ok === false ? <X size={16} strokeWidth={3} role="img" aria-label="You don't meet this" /> : <b className="rule-q" role="img" aria-label="Not checked yet">?</b>}
                <span><strong className="rule-name">{rule.name}:</strong> <Plain text={rule.need} />{yours && <small className="rule-yours">Yours: {yours}</small>}{q && <button type="button" className="link small sc-answer" onClick={() => onAnswer!(q)}>{cond[0] === 'income_inr' ? 'Type the exact amount' : 'Answer this'}</button>}</span>
              </li>
            );
          })}
        </ul>
        {note && <p className="aid-note"><Plain text={note} /></p>}

        {no ? cover?.apply && !l.s.howto && <><h3 className="aid-sheet-h">How to apply</h3><p className="ha-line"><Plain text={cover.apply} /></p></> : <HowToApply s={l.s} p={p} />}

        {others.length > 0 && (
          <>
            <h3 className="aid-sheet-h">{no ? 'What it gives' : others.length === 1 ? 'The other level' : 'The other levels'}</h3>
            {others.map(([gives, xs]) => (
              <div key={gives} className="aid-level">
                <strong>{!no && gives === givesOf(mine) ? 'The same amount' : gives}</strong>
                {xs.map(({ t, r }, i) => (
                  <small key={i} className="aid-level-row"><span><Plain text={levelName(t) || 'Another level'} /></span>{!no && <span className={`aid-level-tag ${r.verdict === 'Not eligible' ? 't-no' : 't-maybe'}`}>{r.verdict === 'Not eligible' ? 'Not for you' : 'You may qualify'}</span>}</small>
                ))}
              </div>
            ))}
          </>
        )}

        {l.s.level === 'college' && onCollege && <GivenAt s={l.s} onCollege={onCollege} />}
        {l.s.level !== 'college' && (
          <>
            <h3 className="aid-sheet-h">Colleges it covers</h3>
            {c && <div className={`aid-cover f-${fit ?? 'ask'}`}>
              {fit === 'yes' ? <Check size={16} strokeWidth={3} /> : <CircleHelp size={16} />}
              <span>{fit === 'yes' ? `${college} is covered.` : cover
                ? `We can't tell from the rules whether ${college} is covered, so this saving isn't counted. Ask the college's scholarship office whether it takes part.`
                : `We don't have this scheme's college rules yet, so ask ${college}'s scholarship office whether it takes part.`}</span>
            </div>}
            {covers && <CoverList v={covers} onAll={() => setAllOpen(true)} />}
            {cover && (
              <ul className="aid-who">
                <li><strong>The rule</strong> <Plain text={cover.who} /></li>
                {cover.notWho && <li><strong>Not covered</strong> <Plain text={cover.notWho} /></li>}
              </ul>
            )}
            {cover?.listUrl && cover.listUrl !== url && <button className="link small" onClick={() => openExternal(cover.listUrl!)}>See the official list of colleges ({hostOf(cover.listUrl)}) <ExternalLink size={12} /></button>}
          </>
        )}

        {!c || no || onAnswer ? null : l.counted ? <p className="aid-fine">{l.replaced ? 'This is counted in your cost with the sure ones. If the bigger likely one comes through, that takes its place.' : 'This is counted in your cost here.'}</p>
          : <p className="aid-fine">It isn't counted in your cost above: {l.odds === 'Check' ? 'a detail still needs checking' : l.odds === 'Apply' ? 'it goes to a set number of the students who apply, so it could still be a no' : l.seat ? 'it depends on how you get your seat, or on a rule only you can confirm' : !paysFee(l.tier) ? 'it pays for hostel, mess or travel, not the course fee' : l.upTo ? "we don't have this college's tuition on its own yet" : 'schemes like this usually can\'t be added to the one counted'}.</p>}
        {(url || checked) && (
          <p className="aid-fine aid-src">
            {official === false && "We couldn't find the official notice, so check the details with the college or the scheme's own office. "}
            {url && !sameUrl && <button type="button" className="link small" onClick={() => openExternal(url)}>{official === false ? `Read about it on ${host || 'another page'}` : `Read the official notice${host ? ` (${host})` : ''}`} <ExternalLink size={12} /></button>}
            {checked && <span>Last checked on {checked}.</span>}
          </p>
        )}
      </div>
    </Sheet>
    {allOpen && covers && <CoverSheet s={l.s} v={covers} onClose={() => setAllOpen(false)} onCollege={onCollege && ((id) => onCollege(id, true))} />}
    </>
  );
}
