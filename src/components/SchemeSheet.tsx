// One scholarship in full, opened from the college page and from the scholarship check: what each level gives, every rule in
// plain words with the student's own answer beside it, which colleges it covers, and the official notice.
import { useMemo, useState } from 'react';
import { CalendarDays, Check, ExternalLink, IndianRupee, Info, Repeat, School, UserCheck, X } from 'lucide-react';
import { paysFee, questionFor, rupees, type AidLine, type Odds } from '../lib/aid';
import { whyNot } from '../lib/check';
import { checkCond, coverageAt, ctxFor, describeTier, evalTier, lastingNote, levelName, roundOf, roundTag, unsaid } from '../lib/scholarships';
import { coverSummary, givenAt } from '../lib/covers';
import { briefOf, ruleOf } from '../lib/ruleWords';
import { canFollow } from '../lib/schemeDates';
import { joinYear } from '../lib/season';
import { GLOSSARY, splitTerms } from '../lib/schemeWords';
import { shortName } from '../lib/names';
import { hostOf, openExternal } from '../lib/sources';
import type { College, Cond, Profile, Scholarship, Tier } from '../lib/types';
import { FollowBell } from './FollowScheme';
import { GiverMark, giverOf } from './GiverMark';
import { HowToApply } from './HowToApply';
import { SchemeAwards, awardWords, countInRules } from './SchemeAwards';
import { CoverList, CoverSheet, GivenAt } from './SchemeColleges';
import { SchemeDates } from './SchemeDates';
import { SheetRow } from './SheetRow';
import { Sheet } from './ui';

export const ODDS_WORD: Record<Odds, string> = { Sure: 'Sure', Likely: 'Likely', Apply: 'Can apply', Check: 'May qualify' };

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const NONE: College[] = [], NONE_IDS: number[] = [];
const LEVEL_WORD = { central: 'Central government scheme', state: 'State government scheme', college: "The college's own scholarship" } as const;
export const levelWord = (s: Scholarship) => (/\(company\/trust\)$/.test(s.name) ? `Scholarship from a ${giverOf(s) === 'company' ? 'company' : 'trust or charity'}` : LEVEL_WORD[s.level]);

type Part = 'who' | 'dates' | 'gives' | 'colleges';
/** Where the form is, in a few words. */
function applyAt(s: Scholarship): string | null {
  const h = s.howto;
  if (!h) return s.level === 'college' ? 'Through the college' : null;
  return h.name && h.name.length <= 34 ? `Apply on ${h.name.replace(/^The /, 'the ')}` : h.url ? `Apply on ${hostOf(h.url)}` : h.steps?.length ? `${h.steps.length} steps` : null;
}
/** The first thing a college rule says, short enough for one line. */
const shortWho = (x: string) => { const y = x.split(/[;.]/)[0].trim(); return y.length > 70 ? `${y.slice(0, 68).replace(/\s+\S*$/, '')}...` : y; };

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
  const [part, setPart] = useState<Part | null>(listOpen ? 'colleges' : null);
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
  const flat = (x: string) => x.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  // Without the amount at its end, which stands in big letters over it.
  const money = (x: string) => flat(x.replace(/₹|\bRs\.?/g, ' '));
  const label = levelName(mine).replace(/[:,] ((?:Rs|₹)[^:]*)$/, (all, x: string) => (money(x) === money(describeTier(mine).replace(/ once$/, '')) ? '' : all));
  const note = unsaid(lastingNote(cover?.note), [...counts, describeTier(mine), label, cover?.study ?? '', cover?.who ?? '', cover?.notWho ?? '', ...(no ?? []), ...asks.map(({ r }) => r.why), ...others.flatMap(([g, xs]) => [g, ...xs.map((x) => levelName(x.t))])]);
  // The four lines (Shourya, 28 Dec 2026): who can get it, dates and how to apply, what you get, which colleges. One opens at a time.
  const row = (id: Part) => ({ open: part === id, onToggle: () => setPart(part === id ? null : id) });
  const isTheirs = (cond: Cond, r: { ok: boolean | null }) => r.ok === null && (cond[0] === 'selection' || cond[0] === 'need_based');
  const ruled = asks.filter(({ cond, r }) => !r.note && !r.keep && !isTheirs(cond, r));
  const met = ruled.filter(({ r }) => r.ok === true).length, open = ruled.filter(({ r }) => r.ok === null).length, short = ruled.filter(({ r }) => r.ok === false).length;
  const tag = roundTag(l.s, new Date(), season), bits = bitsOf(mine);
  const at = l.s.level === 'college' ? givenAt(l.s) : [], own1 = l.s.level === 'college' ? (c ? college : at[0] ? shortName(at[0]) : 'One college') : null;
  const costLine = !c || no || onAnswer ? null : l.counted ? (l.replaced ? 'This is counted in your cost with the sure ones. If the bigger likely one comes through, that takes its place.' : 'This is counted in your cost here.')
    : `It isn't counted in your cost above: ${l.odds === 'Check' ? 'a detail still needs checking' : l.odds === 'Apply' ? 'it goes to a set number of the students who apply, so it could still be a no' : l.seat ? 'it depends on how you get your seat, or on a rule only you can confirm' : !paysFee(l.tier) ? 'it pays for hostel, mess or travel, not the course fee' : l.upTo ? "we don't have this college's tuition on its own yet" : 'schemes like this usually can\'t be added to the one counted'}.`;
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
          {!no && canFollow(l.s, season) && <FollowBell s={l.s} />}
        </div>

        <SheetRow id="who" icon={UserCheck} label="Who can get it" bad={!!no} main={no ? whyNot(no) : briefOf(mine.conds, p, { ...ctx, tier: mine })} {...row('who')}
          sub={no ? null : <>{met > 0 && <span className="sk-met"><Check size={13} strokeWidth={3.4} /> {met} met</span>}{open > 0 && <span className="sk-ask"><b className="rule-q">?</b> {open} not checked yet</span>}{short > 0 && <span className="sk-no"><X size={13} strokeWidth={3.4} /> {short} not met</span>}</>}>
          <ul className="aid-needs">
            {asks.length === 0 && <li className="ok"><Info size={16} /><span>{no ? 'No other rule is listed.' : 'No conditions are listed for this level.'}</span></li>}
            {asks.map(({ cond, r }, i) => {
              const theirs = isTheirs(cond, r);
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
        </SheetRow>

        {!no && (
          <SheetRow id="dates" icon={CalendarDays} label="Dates and how to apply" main={<span className={`sk-when w-${tag.kind}`}>{tag.text}</span>} {...row('dates')}
            sub={[tag.day ? `${tag.day}${tag.news ? ', per news reports' : ''}` : null, applyAt(l.s)].filter(Boolean).join(' · ')}>
            <SchemeDates s={l.s} season={season} ribbon={false} />
            <HowToApply s={l.s} p={p} />
          </SheetRow>
        )}

        <SheetRow id="gives" icon={IndianRupee} label="What you get" main={<span className="sk-amt">{saves ?? describeTier(mine)}</span>} {...row('gives')}
          sub={[saves ? describeTier(mine) : null, label && !flat(l.s.name).includes(flat(label)) ? label : null].filter(Boolean).join(' · ')}>
          {(bits || cover?.study || note) && <ul className="aid-who">
            {bits && !/fee|tuition/i.test(label) && <li>{cap(bits)}</li>}
            {cover?.study && <li><Plain text={cap(cover.study)} /></li>}
            {note && <li><Plain text={note} /></li>}
          </ul>}
          {!no && <SchemeAwards s={l.s} said={said} />}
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
          {costLine && <p className="aid-fine">{costLine}</p>}
          {!bits && !cover?.study && !note && !counts.length && !said && !others.length && !costLine && <p className="aid-fine">The page gives no more than this about the amount.</p>}
        </SheetRow>

        <SheetRow id="colleges" icon={School} label={own1 ? 'Which college gives it' : 'Colleges it covers'} {...row('colleges')}
          main={own1 ? own1 : c ? (fit === 'yes' ? `${college} is covered` : `${college} is not confirmed`) : covers?.head ?? (cover ? shortWho(cover.who) : 'Ask the college')}
          sub={own1 && at.length > 1 ? `and ${at.length - 1} more` : null}>
          {l.s.level === 'college' ? <GivenAt s={l.s} onCollege={onCollege} /> : (
            <>
              {c && fit !== 'yes' && <p className="aid-fine">{cover ? "We can't tell from the rules whether it takes part, so this saving isn't counted. Ask its scholarship office." : "We don't have this scheme's college rules yet. Ask its scholarship office whether it takes part."}</p>}
              {covers && <CoverList v={covers} onAll={() => setAllOpen(true)} bare />}
              {cover && (
                <ul className="aid-who">
                  <li><strong>The rule</strong> <Plain text={cover.who} /></li>
                  {cover.notWho && <li><strong>Not covered</strong> <Plain text={cover.notWho} /></li>}
                </ul>
              )}
              {cover?.listUrl && cover.listUrl !== url && <button className="link small" onClick={() => openExternal(cover.listUrl!)}>See the official list of colleges ({hostOf(cover.listUrl)}) <ExternalLink size={12} /></button>}
            </>
          )}
        </SheetRow>

        {(url || checked) && (
          <p className="aid-fine aid-src">
            {official === false && "We couldn't find the official notice, so check with the college or the scheme's own office. "}
            {url && !sameUrl && <button type="button" className="link small" onClick={() => openExternal(url)}>{official === false ? `Read about it on ${host || 'another page'}` : 'Official notice'} <ExternalLink size={12} /></button>}
            {checked && <span>Last checked on {checked}.</span>}
          </p>
        )}
      </div>
    </Sheet>
    {allOpen && covers && <CoverSheet s={l.s} v={covers} onClose={() => setAllOpen(false)} onCollege={onCollege && ((id) => onCollege(id, true))} />}
    </>
  );
}
