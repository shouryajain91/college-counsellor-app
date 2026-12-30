// The college page as five answers, in the order students ask them (Shourya picked "A, answers first", 30 Dec 2026):
// Can I get in, or What rank do I need when there is no score; What will it cost me; Is it worth it; Can I trust it;
// What do I do next. Each answers in one line, then opens its details on the same page, and Back returns to the spot.
import type { ReactNode } from 'react';
import { Award, BadgeCheck, Briefcase, Check, ChevronDown, ChevronRight, DoorOpen, ExternalLink, Gauge, Globe, IndianRupee, Info, TrendingUp, Trophy, Users } from 'lucide-react';
import { costAfterAid } from '../lib/aid';
import { placementsMatter } from '../lib/clusters';
import { rowView } from '../lib/cutoffs';
import { routeByName } from '../lib/data';
import { feeSourceLine, feeWords, fmtYears, isEstimate } from '../lib/fees';
import { fmtNum } from '../lib/format';
import { ownChances, ownCourseName, passes, pickRungs, rungsOf, trySpec, type Rung } from '../lib/getIn';
import type { CollegeFacts } from '../lib/info';
import type { Prediction } from '../lib/predict';
import { scoreForRoute } from '../lib/predict';
import { roundOf } from '../lib/scholarships';
import { joinYear } from '../lib/season';
import { openExternal } from '../lib/sources';
import type { Standing } from '../lib/standing';
import type { Stream } from '../lib/streams';
import { feeBySeat, feeRange, feesFor, mainFee, naacOld, naacWhen, nbaLines, type FeeRow, type Trust } from '../lib/trust';
import type { College, Cutoff, Profile, Unit } from '../lib/types';
import { useKept } from '../lib/visit';
import { CHANCE_LABEL } from '../lib/why';
import { nextWords, RemindButton, type DateEntry } from '../screens/HowToGetIn';
import { ChanceBadge, EstimatedTag, useNav } from './ui';

/** One question with its answer in a line. The rest opens on a tap, so a page is a short list and not a wall (Shourya, 30 Dec:
 *  "too busy UI"). What was open stays open when they come back. */
export function Answer({ q, say, children, id }: { q: string; /** The answer, when the first line inside isn't one already. */ say?: string | null; children: ReactNode; id?: string }) {
  const [open, setOpen] = useKept(`open:${q}`, false);
  return (
    <section className={`ca-card ca-fold${open ? '' : ' shut'}`} id={id} onClick={open ? undefined : () => setOpen(true)}>
      <h2 className="ca-q"><button aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen(!open); }}><span>{q}</span><ChevronDown size={18} /></button></h2>
      {say && <Say>{say}</Say>}
      {children}
    </section>
  );
}
export const Say = ({ children }: { children: ReactNode }) => <p className="ca-a">{children}</p>;
export const More = ({ children, onClick }: { children: ReactNode; onClick: () => void }) => <button className="ca-more" onClick={onClick}>{children}<ChevronRight size={16} /></button>;
export const Src = ({ ok, children }: { ok?: boolean; children: ReactNode }) => <small className={`ca-src${ok ? ' ok' : ''}`}>{ok ? <BadgeCheck size={14} /> : <Info size={14} />}<span>{children}</span></small>;

const many = (word: string) => (word === 'branch' ? 'branches' : `${word}s`);
const SEAT: Record<Cutoff['q'], string> = { A: 'All India seats', H: 'home-state seats', O: 'other-state seats' };
const NOUN: Record<Unit, string> = { rank: 'rank', pct: 'percentile', mark: 'marks', score390: 'score', score250: 'score', score400: 'score' };
const where = (r: Cutoff) => `${r.r} ${r.y ?? routeByName.get(r.r)?.year ?? ''}, ${r.k === 'OPEN' ? 'General' : r.k}, ${SEAT[r.q]}`;

/** Closings as bars with the student's own number across them. */
function Ladder({ rungs, unit, mine }: { rungs: Rung[]; unit: Unit; mine: number }) {
  const vals = rungs.map((r) => r.v), low = unit === 'rank' ? 0 : Math.min(...vals, mine) * 0.92;
  const high = Math.max(...(unit === 'rank' ? vals.map((v) => Math.min(v, mine * 2.2)) : vals), mine) * (unit === 'rank' ? 1.04 : 1.01);
  const at = (v: number) => `${Math.max(2, Math.min(100, ((v - low) / (high - low)) * 100)).toFixed(1)}%`;
  return (
    <div className="ca-ladder">
      {rungs.map((r) => (
        <div key={r.name} className={passes(unit, mine, r.v) ? 'ca-rung in' : 'ca-rung'}>
          <span>{r.name}</span><strong>{fmtNum(r.v)}</strong>
          <i aria-hidden><b style={{ width: at(r.v) }} /><u style={{ left: at(mine) }} /></i>
        </div>
      ))}
    </div>
  );
}

/** The answer when the student's number and this college's closings are both there. */
export function GetIn({ row, pred, p, word, chanceCourse, loading, onAll, onScore, children }: {
  row: Cutoff; pred: Prediction; p: Profile; word: string; chanceCourse: string | null; loading: boolean; onAll: () => void; onScore: () => void; children?: ReactNode;
}) {
  const unit = routeByName.get(row.r)?.unit ?? 'rank';
  const mine = scoreForRoute(p, row.r, row.k !== 'OPEN') ?? 0;
  const all = rungsOf(row), n = all.length, k = all.filter((r) => passes(unit, mine, r.v)).length;
  const words = many(word), num = `${NOUN[unit]} of ${fmtNum(mine)}`;
  const on = pred.expected ? 'expected ' : '';
  const own = ownChances(row, p, mine), miss = own.filter((x) => !passes(unit, mine, x.v));
  const chips = own.length ? own : [{ name: chanceCourse ?? `A typical ${word} here`, chance: pred.chance }];
  return (
    <>
      <Say>{n < 2 ? `${CHANCE_LABEL[pred.chance]} on your ${on}${NOUN[unit]}`
        : k === n ? `Yes, for all ${n} ${words}`
        : k > 0 ? `Yes, for ${k} of its ${n} ${words}`
        : `Not on last year's cutoffs`}</Say>
      <p className="ca-sub">{n < 2 ? (loading ? `Getting the ${words}…` : `${unit === 'rank' ? 'It closed at rank' : 'The last seat went at'} ${fmtNum(rowView(row).a)} last year. You have ${fmtNum(mine)}.`)
        : k === n ? `Your ${on}${num} is inside last year's last seat in every ${word}.`
        : k > 0 ? `Your ${on}${num} is inside last year's last seat there${miss.length ? `, but not for ${miss.map((x) => x.name).join(' or ')}` : ''}.`
        : `The easiest ${word}, ${all[n - 1].name}, went at ${fmtNum(all[n - 1].v)}. Your ${on}${NOUN[unit]} is ${fmtNum(mine)}.`}{pred.estimated ? ' These cutoffs are estimated.' : ''}</p>
      <div className="ca-owns"><small>Your chance is for</small>{chips.map((x) => <div key={x.name} className="ca-own"><strong>{x.name}</strong><ChanceBadge chance={x.chance} estimated={!!pred.estimated} /></div>)}</div>
      {n > 1 && <><Ladder rungs={pickRungs(all, ownCourseName(row, p) ?? chanceCourse)} unit={unit} mine={mine} /><small className="ca-fine">The dark line is your {NOUN[unit]}. {where(row)}, seats open to all.</small></>}
      {children}
      <div className="ca-acts"><More onClick={onAll}>{n > 1 ? `See all ${n} ${words}` : 'See the cutoffs'}</More><button className="ca-more quiet" onClick={onScore}>Change my score</button></div>
    </>
  );
}

/** With no score yet: what it takes, and a slider to try a number. Nothing here is saved to the profile. */
export function NeedRank({ row, p, word, loading, onAll, onScore, scoreFor }: { row: Cutoff; p: Profile; word: string; loading: boolean; onAll: () => void; onScore: () => void; scoreFor: string }) {
  const unit = routeByName.get(row.r)?.unit ?? 'rank', noun = NOUN[unit];
  const v = rowView(row), all = rungsOf(row), n = all.length, words = many(word);
  const hard = all[0], easy = all[n - 1], inside = unit === 'rank' ? 'inside' : 'above';
  const spec = n > 1 ? trySpec(all, unit) : null;
  const [tried, setTried] = useKept<number | null>('try', null);
  const at = spec ? Math.min(spec.max, Math.max(spec.min, tried ?? spec.start)) : 0;
  const fits = all.filter((r) => passes(unit, at, r.v)).length;
  const year = row.y ?? routeByName.get(row.r)?.year;
  return (
    <>
      <Say>{n > 1 ? `A ${noun} ${inside} ${fmtNum(hard.v)} opens every ${word}` : `Aim for a ${noun} ${inside} ${row.e === 'model' ? 'about ' : ''}${fmtNum(row.e === 'model' ? row.m ?? v.a : v.a)}`}{row.e && <EstimatedTag />}</Say>
      <p className="ca-sub">{n > 1 ? `The easiest ${word}, ${easy.name}, closed at ${fmtNum(easy.v)}.` : loading ? `Getting the ${words}…` : `That is where its easiest ${word} closed last year.`}</p>
      {n > 1 && <div className="ca-need">{pickRungs(all, ownCourseName(row, p)).map((r) => <div key={r.name}><span>{r.name}</span><strong>{fmtNum(r.v)}</strong></div>)}</div>}
      <small className="ca-fine">Last {noun} that got in. {where(row)}, seats open to all.</small>
      {spec && (
        <div className="ca-try">
          <label><span>Not sure yet? Try a {noun}: <b>{fmtNum(at)}</b></span>
            <input type="range" min={spec.min} max={spec.max} step={spec.step} value={at} onChange={(e) => setTried(Number(e.target.value))} aria-valuetext={`${noun} ${fmtNum(at)}`} /></label>
          <strong>{fits ? `Would have got ${fits === n ? `all ${n}` : `${fits} of ${n}`} ${words}${year ? ` in ${year}` : ''}` : `Would have missed every ${word}${year ? ` in ${year}` : ''}`}</strong>
          <small>Only a try. It isn't saved to your profile.</small>
        </div>
      )}
      <button className="btn btn-primary btn-block" onClick={onScore}>Add my {scoreFor} score</button>
      <More onClick={onAll}>{n > 1 ? `See all ${n} ${words}` : 'See the cutoffs'}</More>
    </>
  );
}

const rs = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const lakh = (n: number) => feeWords(Math.round(n / 1000) / 100);
/** "Course fee: DTU's own page, 2026-27", with a tick when it comes from the college or a government notice. */
const FeeSource = ({ what, r }: { what: string; r: { source: string; official: boolean; year: string | null } }) => (
  <Src ok={r.official}>{what}: {r.official ? '' : 'listed by '}{/^(college|university) website$/i.test(r.source) ? "the college's own site" : r.source}{r.year ? `, ${r.year}` : ''}{r.official ? '' : ". Not matched with the college's own site yet"}</Src>
);

/** Scholarships the student can go for at this college. The whole box opens the list (Shourya, 30 Dec). */
export function AidBox({ c, p, own, onOpen }: { c: College; p: Profile; own: number; onOpen: () => void }) {
  const lines = costAfterAid(c, p).lines.filter((l) => l.counted || !roundOf(l.s, new Date(), joinYear(p)).closed);
  const go = lines.filter((l) => l.odds !== 'Check'), may = lines.length - go.length;
  const pick = (go.length ? go : lines).map((l) => l.s.name.replace(/ \(.*\)$/, ''));
  if (!lines.length && !own) return null;
  const n = go.length || may;
  return (
    <button className="ca-aid" onClick={onOpen}>
      <Award size={20} />
      <span><strong>{go.length ? `${n} scholarship${n === 1 ? '' : 's'} you can go for` : may ? `${n} scholarship${n === 1 ? '' : 's'} you may get` : `${own} scholarship${own === 1 ? '' : 's'} here, none for you yet`}</strong>
        {pick.length > 0 && <small>{pick.slice(0, 2).join(', ')}{pick.length > 2 ? ` and ${pick.length - 2} more` : ''}</small>}</span>
      <ChevronRight size={18} />
    </button>
  );
}

export function Cost({ c, p, facts, trust, stream, cost, own, onAll, onAid }: { c: College; p: Profile; facts: CollegeFacts | null; trust: Trust; stream: Stream; cost: string | null; own: number; onAll: () => void; onAid: () => void }) {
  const nav = useNav();
  const f = mainFee(trust, stream), rows = feesFor(trust, stream);
  const total = f ? f.total! / 1e5 : c.fee4yLakh ?? facts?.fee ?? null;
  const yrs = f ? f.years : c.fee4yLakh != null ? c.feeYears ?? null : facts?.feeYears ?? null;
  const span = f ? null : feeRange(trust, stream), seats = f || span ? [] : feeBySeat(trust, stream);
  const est = !f && c.fee4yLakh != null && isEstimate(c);
  const h = trust.hostel, hl = h.map((x) => x.total), hasHostel = hl.length > 0;
  const own1 = facts?.hostel ? facts.hostel + (facts.mess ?? 0) : null;
  const first = f?.first ?? null;
  // a fee read for named courses says which, so it is not taken for every course here
  const only1 = f && rows.length === 1 && !/\ball\b/i.test(f.courses) && f.courses.length <= 60 ? f.courses.replace(/\s*;\s*/g, ', ') : null;
  if (total == null && !rows.length && !own) return null;
  const hostel = hasHostel ? `A hostel bed${h.every((x) => x.mess) ? ' with food' : ''} adds ${Math.min(...hl) === Math.max(...hl) ? lakh(hl[0]) : `${lakh(Math.min(...hl))} to ${lakh(Math.max(...hl))}`} a year.`
    : own1 ? `Hostel${facts!.mess ? ' and food' : ''} add about ${lakh(own1)} a year.` : null;
  return (
    <Answer q="What will it cost me?">
      <Say>{seats.length ? 'It depends on your seat' : span ? `${feeWords(span.low.total! / 1e5).replace(' lakh', '')} to ${feeWords(span.high.total! / 1e5).replace('₹', '')}${span.high.years ? ` for ${fmtYears(span.high.years)} years, by course` : ', by course'}` : total != null ? `${est ? 'About ' : ''}${feeWords(total)}${yrs ? ` for ${fmtYears(yrs)} years` : ' in all'}` : rows.length > 1 ? 'It depends on the course and seat' : 'The fee is worked out each year'}</Say>
      {(only1 || first || hostel || (cost && !seats.length)) && <p className="ca-sub">{[only1 && `This is for ${only1}.`, first && `${lakh(first)} in the first year.`, hostel, !seats.length && cost].filter(Boolean).join(' ')}</p>}
      {seats.length > 0 && <div>{seats.slice(0, 4).map((x) => <div key={x.seat} className="ca-row"><span>{x.seat}</span><strong>{x.from ? 'From ' : ''}{x.total ? `${lakh(x.total)}${x.years ? ` for ${fmtYears(x.years)} years` : ''}` : `${lakh(x.first!)} in the first year`}</strong></div>)}</div>}
      <AidBox c={c} p={p} own={own} onOpen={onAid} />
      {(p.incomeInr == null || p.class12Pct == null) && <button className="ca-more quiet" onClick={() => nav.push({ name: 'profile', why: 'Add your family income and class 12 marks so we can check which scholarships you qualify for. You come back to the college once it is saved.' })}>Add income and marks to check scholarships</button>}
      <div className="ca-srcs">
        {f || span || seats.length ? <FeeSource what="Course fee" r={f ?? span?.high ?? rows[0]} /> : total != null && feeSourceLine(c) ? <Src ok={/official|college's own/i.test(feeSourceLine(c)!)}>Course fee: {feeSourceLine(c)!.replace(/^Listed online: Third-party(?: \((.*)\))?$/i, (_m, x?: string) => (x ? `listed by ${x}` : "listed online, not on the college's own site")).replace(/^Official: Official(?: \((.*)\))?$/i, (_m, x?: string) => (x ?? 'from the college')).replace(/^([A-Z])(?=[a-z])/, (m) => m.toLowerCase())}</Src> : null}
        {hasHostel && <FeeSource what="Hostel" r={h[0]} />}
      </div>
      <More onClick={onAll}>{rows.length || hasHostel ? 'See each part, room and source' : 'See the fees in full'}</More>
    </Answer>
  );
}

/** The fee details view: every fee row part by part, hostel rooms, and where each was read. */
export function FeeParts({ trust, stream }: { trust: Trust; stream: Stream }) {
  const rows = feesFor(trust, stream);
  const Row = ({ a, b, big }: { a: string; b: string; big?: boolean }) => <div className={`ca-row${big ? ' big' : ''}`}><span>{a}</span><strong>{b}</strong></div>;
  const one = (f: FeeRow, i: number) => (
    <section className="ca-card" key={i}>
      <h2 className="ca-q"><IndianRupee size={17} />{f.courses}</h2>
      {f.quota && !/^(all|general|any)$/i.test(f.quota) && <p className="ca-sub">For {f.quota}</p>}
      <div>
        {f.parts.map((x) => <Row key={x.name} a={x.per ? `${x.name}, ${x.per === 'once' ? 'once' : 'each semester'}` : x.name} b={rs(x.amount)} />)}
        {!f.parts.length && f.tuition && <Row a="Tuition, a year" b={rs(f.tuition)} />}
        {f.first && <Row a="First year in all" b={rs(f.first)} big />}
        {f.total && <Row a={f.years ? `Whole course, ${fmtYears(f.years)} years` : 'Whole course'} b={rs(f.total)} big />}
      </div>
      <FeeSource what="Read from" r={f} />
    </section>
  );
  return (
    <>
      {rows.slice(0, 12).map(one)}
      {trust.hostel.length > 0 && (
        <section className="ca-card">
          <h2 className="ca-q"><DoorOpen size={17} />Hostel{trust.hostel.every((x) => x.mess) ? ' with food' : ''}, a year</h2>
          <div>{trust.hostel.slice(0, 12).map((x, i) => <Row key={i} a={`${/not printed/i.test(x.room) ? 'Room type not given' : x.room}${x.who && !/^any$/i.test(x.who) ? `, ${x.who}` : ''}${x.mess || trust.hostel.every((y) => y.mess) ? '' : ', food extra'}`} b={rs(x.total)} />)}</div>
          <FeeSource what="Read from" r={trust.hostel[0]} />
        </section>
      )}
    </>
  );
}

/** Pay and placements where they matter; how hard it is to get and what stands out everywhere. */
export function Worth({ c, facts, standing, stream, trust }: { c: College; facts: CollegeFacts | null; standing: Standing; stream: Stream; trust: Trust }) {
  const jobs = placementsMatter(stream), pay = c.salaryLpa, placed = c.placementPct;
  // c already carries the page's own fee; with fees that differ by seat there is no one figure to weigh against pay.
  const fee = feeBySeat(trust, stream).length ? null : c.fee4yLakh ?? null, years = c.feeYears;
  const points = (facts?.standsOut ?? []).filter((x) => !(standing.nirf && /\bNIRF\b/.test(x)) && !(jobs && placed != null && /\bplaced\b/.test(x))).slice(0, 3).map((x) => x.charAt(0).toUpperCase() + x.slice(1));
  const tiles: [ReactNode, string, string][] = [];
  if (jobs && pay != null) tiles.push([<TrendingUp size={16} />, feeWords(pay), 'middle salary a year']);
  if (jobs && placed != null) tiles.push([<Briefcase size={16} />, `${fmtNum(placed)}%`, 'placed']);
  if (!jobs && facts?.intake) tiles.push([<Users size={16} />, fmtNum(facts.intake), 'seats a year']);
  if (!jobs && facts?.higherStudies) tiles.push([<TrendingUp size={16} />, `${facts.higherStudies}%`, 'go on to study']);
  const rows = [standing.hardness && { icon: <Gauge size={17} />, ...standing.hardness }, standing.peers && { icon: <Trophy size={17} />, ...standing.peers }].filter((x): x is { icon: JSX.Element; line: string; detail: string } => !!x);
  if (!tiles.length && !rows.length && !points.length) return null;
  const r = jobs && pay && fee && !isEstimate(c) ? fee / pay : null, span = years ? `${fmtYears(years)} years of course fees` : 'The course fees';
  const lead = r != null ? (r <= 1 ? `${span} cost less than one year's middle salary` : r <= 4 ? `${span} equal about ${r < 1.25 ? 'one year' : `${(Math.round(r * 2) / 2).toString()} years`} of the middle salary` : 'The fees are high next to what graduates earn')
    : jobs && placed != null ? `${fmtNum(placed)}% of students who sat for jobs got one` : standing.hardness?.line ?? points[0] ?? standing.peers?.line ?? `${tiles[0]?.[1]} ${tiles[0]?.[2]}`;
  const only = tiles.length === 1 && lead === `${tiles[0][1]} ${tiles[0][2]}`;
  return (
    <Answer q={jobs ? 'Is it worth it?' : 'What stands out?'}>
      <Say>{lead.charAt(0).toUpperCase() + lead.slice(1)}</Say>
      {tiles.length > 0 && !only && <div className="ca-tiles">{tiles.map(([i, v, l]) => <div key={l}>{i}<strong>{v}</strong><small>{l}</small></div>)}</div>}
      {points.filter((x) => x !== lead).map((x) => <div key={x} className="ca-point"><Check size={16} strokeWidth={3} /><span>{x}</span></div>)}
      {rows.filter((x) => x.line !== lead).map((x) => <div key={x.line} className="ca-point">{x.icon}<span><strong>{x.line}</strong><small>{x.detail}</small></span></div>)}
    </Answer>
  );
}

/** Government checks on the college, and its own site. */
export function CanTrust({ trust, nirf, site, today }: { trust: Trust; nirf: { line: string; note: string | null } | null; site: { url: string; label: string; host: string } | null; today: Date }) {
  const n = trust.naac, nba = nbaLines(trust, today);
  if (!n && !nba.length && !nirf && !site) return null;
  return (
    <Answer q="Can I trust it?" say={[n && `NAAC grade ${n.grade}`, nba.length > 0 && 'NBA approved', !n && nirf?.line].filter(Boolean).join(', ') || 'It has an official site'}>
      {n && <div className="ca-naac"><b>{n.grade}</b><span><strong>NAAC grade {n.grade}{n.part ? ' for its university' : ''}</strong><small>{[n.cgpa && `${n.cgpa} out of 4`, naacWhen(n) && `given in ${naacWhen(n)}`].filter(Boolean).join(', ')}{naacOld(n, today) ? '. That is over 5 years ago, so check if it was renewed' : ''}</small></span></div>}
      {(nba.length > 0 || nirf) && (
        <div>
          {nba.map((x) => <div key={x.till} className="ca-row"><span>NBA approved: {x.courses}</span><strong>until {x.till}</strong></div>)}
          {nirf && <div className="ca-row"><span>{nirf.line}</span>{nirf.note && <strong>{nirf.note}</strong>}</div>}
        </div>
      )}
      {(n || nba.length > 0) && <small className="ca-fine">{n ? 'NAAC checks the whole college. ' : ''}{nba.length ? 'NBA checks one course at a time. ' : ''}{n && nba.length ? "Both are government bodies' lists." : "It is a government body's list."}</small>}
      {site && (
        <button type="button" className="cp-site" onClick={() => openExternal(site.url)} aria-label={`${site.label}, ${site.host}. Opens in your browser`}>
          <span className="cp-site-ic"><Globe size={16} /></span>
          <span className="cp-site-text"><strong>{site.label}</strong><small>{site.host}, opens in your browser</small></span>
          <ExternalLink size={15} />
        </button>
      )}
    </Answer>
  );
}

/** The day a step is about: when an open form closes, otherwise when it starts. */
const shown = (d: DateEntry) => (d.cd!.status === 'now' ? d.cd!.end : d.cd!.start);
const Fact = ({ k, v }: { k: string; v: string }) => <div className={`ca-row${v.length > 44 ? ' long' : ''}`}><span>{k}</span><strong>{v}</strong></div>;
export function NextSteps({ cid, dates, today, elig, ways, loading, onAll }: { cid: number; dates: DateEntry[]; today: Date; elig: { class12: string | null; marks: string | null }; ways: string[]; loading: boolean; onAll: () => void }) {
  const soon = [...dates].sort((a, b) => shown(a).getTime() - shown(b).getTime()), lead = soon[0] && nextWords(soon[0], today);
  const short = (h: string) => h.replace(/: (open till|on|opens) .*/, (_m, x: string) => (x === 'opens' ? ' opens' : x === 'open till' ? ': last day' : ''));
  return (
    <Answer q="What do I do next?" say={lead ? `${short(lead.head)}, ${shown(soon[0]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}` : loading ? 'Getting the dates…' : 'No coming dates for it in the app yet.'}>
      {soon.map((d) => {
        const w = nextWords(d, today), day = shown(d);
        return (
          <div key={`${d.title}${day.getTime()}`} className={`ca-step${w.open ? ' open' : ''}`}>
            <b><span>{day.getDate()}</span>{day.toLocaleDateString('en-IN', { month: 'short' })}</b>
            <span><strong>{short(w.head)}</strong><small>{w.sub}{d.cd!.tentative ? ". Tentative: last cycle's date" : ''}</small></span>
          </div>
        );
      })}
      {dates[0] && <RemindButton cid={cid} exam={dates[0].exam} />}
      {(ways.length > 0 || elig.class12 || elig.marks) && (
        <div>
          {ways.length > 0 && <Fact k={ways.length > 1 ? `${ways.length} ways in` : 'Way in'} v={ways.join(', ')} />}
          {elig.class12 && <Fact k="Class 12 subjects" v={elig.class12} />}
          {elig.marks && <Fact k="Marks to apply" v={elig.marks} />}
        </div>
      )}
      <More onClick={onAll}>All steps, dates and documents</More>
    </Answer>
  );
}

/** The hero shrinks to its name once a detail view is open. */
export function SubHead({ title, sub, onBack }: { title: string; sub: string; onBack: () => void }) {
  return <div className="ca-subhead"><div><h2>{title}</h2><small>{sub}</small></div><button className="btn btn-sm" onClick={onBack}>All answers</button></div>;
}
