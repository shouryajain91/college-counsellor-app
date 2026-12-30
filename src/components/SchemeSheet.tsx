// One scholarship in full, opened from the college page and from the scholarship check: what each level gives, every rule in
// plain words with the student's own answer beside it, which colleges it covers, and the official notice.
import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CalendarDays, Check, ExternalLink, IndianRupee, Info, Repeat, School, UserCheck, X } from 'lucide-react';
import { paysFee, questionFor, rupees, type AidLine, type Odds } from '../lib/aid';
import { whyNot } from '../lib/check';
import { checkCond, coverageAt, ctxFor, evalTier, lastingNote, levelName, roundOf, roundTag, unsaid } from '../lib/scholarships';
import { coverSummary, givenAt } from '../lib/covers';
import { coursesOf, fewCourses, isCourse, plainCourses } from '../lib/courseWords';
import { alongName, alongWith, giveDetail, giveSub, giveWords, leftToPay } from '../lib/giveWords';
import { briefLines, ruleOf } from '../lib/ruleWords';
import { canFollow } from '../lib/schemeDates';
import { joinYear } from '../lib/season';
import { GLOSSARY, splitTerms } from '../lib/schemeWords';
import { shortName } from '../lib/names';
import { noteTap } from '../lib/signals';
import { hostOf, openExternal } from '../lib/sources';
import type { College, Cond, Profile, Scholarship } from '../lib/types';
import { FollowBell } from './FollowScheme';
import { GiverMark, giverOf } from './GiverMark';
import { HowToApply } from './HowToApply';
import { SchemeAwards, awardWords, countInRules } from './SchemeAwards';
import { CoverList, CoverSheet, GivenAt } from './SchemeColleges';
import { SchemeDates } from './SchemeDates';
import { SheetTile } from './SheetTile';
import { Sheet } from './ui';

export const ODDS_WORD: Record<Odds, string> = { Sure: 'Sure', Likely: 'Likely', Apply: 'Can apply', Check: 'May qualify' };

const cap = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
const NONE: College[] = [], NONE_IDS: number[] = [];
const LEVEL_WORD = { central: 'Central government scheme', state: 'State government scheme', college: "The college's own scholarship" } as const;
export const levelWord = (s: Scholarship) => (/\(company\/trust\)$/.test(s.name) ? `Scholarship from a ${giverOf(s) === 'company' ? 'company' : 'trust or charity'}` : LEVEL_WORD[s.level]);

type Part = 'who' | 'courses' | 'dates' | 'gives' | 'colleges';
/** Where the form is, in a few words. */
function applyAt(s: Scholarship): string | null {
  const h = s.howto;
  if (!h) return s.level === 'college' ? 'Through the college' : null;
  return h.name && h.name.length <= 34 ? `Apply on ${h.name.replace(/^The /, 'the ')}` : h.url ? `Apply on ${hostOf(h.url)}` : h.steps?.length ? `${h.steps.length} steps` : null;
}
/** The first thing a college rule says, short enough for one line. */
const shortWho = (x: string) => { const y = x.split(/[;.]/)[0].trim(); return y.length > 70 ? `${y.slice(0, 68).replace(/\s+\S*$/, '')}...` : y; };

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
  // Which scholarship it was is not kept: some are for a community or a family's situation.
  useEffect(() => { noteTap('scheme', c?.id); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [allOpen, setAllOpen] = useState(!!listOpen);
  const [part, setPart] = useState<Part | null>(listOpen ? 'colleges' : null);
  const counted = useMemo(() => coverSummary(l.s, p, own.filter((x) => x.id !== c?.id), reach.filter((id) => id !== c?.id)), [l.s, p, own, reach, c]);
  const covers = no ? null : counted;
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
  const saves = l.save != null && l.save > 0 ? `You save ${l.upTo ? 'up to' : 'about'} ${rupees(l.save)} here, over the whole course` : null;
  const gives = giveWords(mine, l.s), givesTo = giveSub(mine, l.s), detail = giveDetail(mine, l.s), left = no ? null : leftToPay(l.s, mine);
  // What comes with it under the very same rules, then the levels that aren't theirs, those that give the same under one line.
  const also = no ? [] : alongWith(mine, l.s);
  const others = [...levels.filter(({ t }) => t !== mine && !also.includes(t)).reduce((m, x) => { const g = giveWords(x.t, l.s); return m.set(g, [...(m.get(g) ?? []), x]); }, new Map<string, typeof levels>())];
  // Each thing once: what they fall short of is said at the top, so the list below holds the rules that are left.
  const counts = awardWords(l.s.awards), said = no ? null : countInRules(l.s, mine);
  const rules = mine.conds.map((cond) => ({ cond, r: checkCond(cond, p, { ...ctx, tier: mine }) })).filter(({ r }) => !(no && r.ok === false && !r.note && !r.keep))
    // How many are picked stands in its own box.
    .filter(({ cond }) => !(said && cond[0] === 'selection' && cond[4] === said))
    .filter(({ cond, r }) => !(cond[0] === 'selection' && r.ok === null && counts.length && !unsaid(r.why, counts)))
    .sort((x, y) => Number(x.r.ok === true) - Number(y.r.ok === true));
  // The courses it works for have their own line, apart from the other rules and from the amount.
  const asks = rules.filter(({ cond }) => !isCourse(cond)), byCourse = mine.conds.filter(isCourse).map((cond) => ({ cond, r: checkCond(cond, p, { ...ctx, tier: mine }) }));
  const courses = coursesOf(l.s, mine);
  const forCourses = courses.amount && fewCourses(courses.amount, 24);
  const allCourses = fewCourses(courses.main, 52) !== courses.main;
  const courseMore = byCourse.filter(({ cond, r }) => r.ok === null || !!unsaid(plainCourses(cond[4] ?? ''), [courses.main, forCourses ?? '']));
  const said2 = [...counts, gives, levelName(mine), ...also.flatMap((t) => [giveWords(t, l.s), levelName(t)]), l.s.about ? '' : cover?.study ?? '', cover?.who ?? '', cover?.notWho ?? '', ...(no ?? []), ...asks.map(({ r }) => r.why), ...others.flatMap(([g, xs]) => [g, ...xs.map((x) => levelName(x.t))])];
  const know = l.s.about ? (l.s.about.know ?? []).filter((x) => unsaid(x, [gives, ...also.map((t) => giveWords(t, l.s)), ...asks.map(({ r }) => r.why)], 0.95)) : [unsaid(lastingNote(cover?.note), said2)].filter(Boolean);
  // The tiles in Shourya's order (29 Dec 2026): what you get, who can get it, courses, colleges, application process. One open at a time.
  const row = (id: Part) => ({ open: part === id, onToggle: () => setPart(part === id ? null : id) });
  const isTheirs = (cond: Cond, r: { ok: boolean | null }) => r.ok === null && (cond[0] === 'selection' || cond[0] === 'need_based');
  const ruled = asks.filter(({ cond, r }) => !r.note && !r.keep && !isTheirs(cond, r));
  const met = ruled.filter(({ r }) => r.ok === true).length, open = ruled.filter(({ r }) => r.ok === null).length, short = ruled.filter(({ r }) => r.ok === false).length;
  // Who can get it, one criterion to a line (Shourya, 29 Dec), and how many more there are behind the tap.
  const brief = briefLines(mine.conds.filter((x) => !isCourse(x)), p, { ...ctx, tier: mine });
  const whoLines = no ? no.map((x) => whyNot([x])) : brief.lines, moreRules = no ? 0 : ruled.filter(({ cond }) => !brief.from.includes(cond)).length;
  const tag = roundTag(l.s, new Date(), season);
  const at = l.s.level === 'college' ? givenAt(l.s) : [], atNames = new Set(at.map((x) => shortName(x))).size, own1 = l.s.level === 'college' ? (c ? college : at[0] ? shortName(at[0]) : 'One college') : null;
  const costLine = !c || no || onAnswer ? null : l.counted ? (l.replaced ? 'This is counted in your cost with the sure ones. If the bigger likely one comes through, that takes its place.' : 'This is counted in your cost here.')
    : `It isn't counted in your cost above: ${l.odds === 'Check' ? 'a detail still needs checking' : l.odds === 'Apply' ? 'it goes to a set number of the students who apply, so it could still be a no' : l.seat ? 'it depends on how you get your seat, or on a rule only you can confirm' : !paysFee(l.tier) ? 'it pays for hostel, mess or travel, not the course fee' : l.upTo ? "we don't have this college's tuition on its own yet" : 'schemes like this usually can\'t be added to the one counted'}.`;
  const sameUrl = !!l.s.howto?.url && l.s.howto.url === url;
  const ruleLine = ({ cond, r }: { cond: Cond; r: ReturnType<typeof checkCond> }, i: number) => {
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
  };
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

        <div className={`sk-grid${no ? ' no-dates' : ''}`}>
        <SheetTile id="gives" icon={IndianRupee} label="What you get" main={<span className="sk-amt">{saves ?? gives}</span>} {...row('gives')}
          sub={saves ? gives : also.length ? `Also: ${also.map((t) => alongName(t, l.s)).join('; ')}` : givesTo}>
          <dl className="yg">
            {(detail || ((saves || also.length > 0) && givesTo)) && <><dt>This amount</dt><dd><Plain text={detail || givesTo} /></dd></>}
            {also.length > 0 && <><dt>You also get</dt><dd><ul>{also.map((t, i) => <li key={i}><strong>{giveWords(t, l.s)}</strong> <small><Plain text={levelName(t)} /></small></li>)}</ul></dd></>}
            {left && <><dt>Not included</dt><dd>{left}</dd></>}
            {l.s.about ? l.s.about.years && <><dt>For how long</dt><dd><Plain text={l.s.about.years} /></dd></> : cover?.study && <><dt>Course and years</dt><dd><Plain text={cap(cover.study)} /></dd></>}
            {know.length > 0 && <><dt>Good to know</dt><dd>{know.length === 1 ? <Plain text={know[0]} /> : <ul className="yg-know">{know.map((x) => <li key={x}><Plain text={x} /></li>)}</ul>}</dd></>}
            {costLine && <><dt>In your cost</dt><dd>{costLine}</dd></>}
          </dl>
          {!no && <SchemeAwards s={l.s} said={said} />}
          {others.length > 0 && (
            <>
              <h3 className="aid-sheet-h">Other amounts in this scholarship</h3>
              {others.map(([g, xs]) => (
                <div key={g} className="aid-level">
                  <strong>{!no && g === gives ? 'The same amount' : g}</strong>
                  {xs.map(({ t, r }, i) => (
                    <small key={i} className="aid-level-row"><span><Plain text={levelName(t) || 'Another level'} /></span>{!no && <span className={`aid-level-tag ${r.verdict === 'Not eligible' ? 't-no' : 't-maybe'}`}>{r.verdict === 'Not eligible' ? 'Not for you' : 'You may qualify'}</span>}</small>
                  ))}
                </div>
              ))}
            </>
          )}
        </SheetTile>

        <SheetTile id="who" icon={UserCheck} label="Who can get it" bad={!!no} main={whoLines.map((x) => <span key={x} className="sk-crit">{x}</span>)} {...row('who')}
          sub={no ? null : <>{moreRules > 0 && <span className="sk-more">+{moreRules} more</span>}{met > 0 && <span className="sk-met"><Check size={13} strokeWidth={3.4} /> {met} met</span>}{open > 0 && <span className="sk-ask"><b className="rule-q">?</b> {open} {open === 1 ? 'criterion' : 'criteria'} - data not available</span>}{short > 0 && <span className="sk-no"><X size={13} strokeWidth={3.4} /> {short} not met</span>}</>}>
          <ul className="aid-needs">
            {asks.length === 0 && <li className="ok"><Info size={16} /><span>{no ? 'No other rule is listed.' : 'No conditions are listed for this level.'}</span></li>}
            {asks.map(ruleLine)}
          </ul>
        </SheetTile>

        <SheetTile id="courses" icon={BookOpen} label="Courses" main={fewCourses(courses.main, 52)} {...row('courses')}
          sub={byCourse.some(({ r }) => r.ok === false) ? <span className="sk-no"><X size={13} strokeWidth={3.4} /> Not for your course</span>
            : byCourse.some(({ r }) => r.ok === null) ? <span className="sk-ask"><b className="rule-q">?</b> {forCourses ? `This amount: ${forCourses}` : 'Check your course'}</span>
            : byCourse.length > 0 && <span className="sk-met"><Check size={13} strokeWidth={3.4} /> {forCourses ? `This amount: ${forCourses}` : 'Works for your course'}</span>}>
          {(courseMore.length > 0 || allCourses) && <>{allCourses && <p className="sk-all"><strong>All its courses</strong> {courses.main}</p>}{courseMore.length > 0 && <ul className="aid-needs">{courseMore.map(ruleLine)}</ul>}</>}
        </SheetTile>

        <SheetTile id="colleges" icon={School} label={own1 ? 'College' : 'Colleges'} {...row('colleges')}
          main={own1 ? own1 : c ? (fit === 'yes' ? `${college} is covered` : `${college} is not confirmed`) : covers?.short ?? (cover ? shortWho(cover.who) : 'Ask the college')}
          sub={own1 ? (atNames > 1 ? `Total: ${atNames} colleges` : 'Given only at this college') : c || no || counted?.here ? counted?.total : counted?.all.length ? `That is the total we list.${counted.more[0]?.startsWith('None') ? ` ${counted.more[0]}` : ''}` : null}>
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
        </SheetTile>

        {!no && (
          <SheetTile id="dates" icon={CalendarDays} label="Application process" main={<span className={`sk-when w-${tag.kind}`}>{tag.text}</span>} {...row('dates')}
            sub={[tag.day ? `${tag.day}${tag.news ? ', per news reports' : ''}` : null, applyAt(l.s)].filter(Boolean).join(' · ')}>
            <SchemeDates s={l.s} season={season} ribbon={false} />
            <HowToApply s={l.s} p={p} />
          </SheetTile>
        )}

        </div>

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
