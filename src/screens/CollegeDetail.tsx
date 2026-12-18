import { Bell, BellRing, Heart, IndianRupee, MapPin, MessageCircle, Briefcase, TrendingUp } from 'lucide-react';
import { Badge, Card, ChanceBadge, ChanceMeter, EstimatedTag, LockCard, ReasonList, Section, TopBar, useNav } from '../components/ui';
import { collegeById, cutoffsByCollege, data, routeByName } from '../lib/data';
import { shortlistToast, toggleCompare, toggleFollow } from '../lib/follow';
import { fmtNum, placeOf } from '../lib/format';
import { feeAmount, feeSourceLine, feeWords, fmtYears, isEstimate } from '../lib/fees';
import { examsForCollege } from '../lib/notify';
import { canUse } from '../lib/plan';
import { chanceFor, chanceForRow, predictCollege, scoreForRoute } from '../lib/predict';
import { estimateNote, noCutoffNote } from '../lib/estimate';
import { listedStream } from '../lib/pool';
import { admissionGuide, guideSourceNote, modeShort, type AdmissionGuide } from '../lib/admission';
import { describeTier } from '../lib/scholarships';
import { getState, useStore } from '../lib/store';
import type { Unit } from '../lib/types';
import { routeStream, streamOf } from '../lib/streams';
import { collegeExamChips, type AcceptedExam } from '../lib/accepted';
import { courseWord, whyFits } from '../lib/why';
import { useEffect, useState, type ReactNode } from 'react';
import { courseLabel, GROUP_LABEL, groupCourses, type EngGroup } from '../lib/courses';
import { rowView } from '../lib/cutoffs';
import { branchCut, branchName, collegeRows, groupMates, mainRows, pickedBranches } from '../lib/similar';
import { loadAcceptedExams, loadCollegeCourses, loadCollegeFacts, loadOfferedCourses, useLiveStatus, type OfferedCourse } from '../lib/live';
import { feeText, seatsText, sortOffered } from '../lib/offered';
import { collegeStanding, hasStanding, type Standing } from '../lib/standing';
import type { Cutoff, Profile } from '../lib/types';
import { ScoreSheet } from './ScoreSheet';
import { HowToGetIn } from './HowToGetIn';
import { fullName, shortName } from '../lib/names';
import { nirfOf } from '../lib/nirf';
import { collegeFacts, type CollegeFacts } from '../lib/info';
import { placementsMatter } from '../lib/clusters';
import type { College } from '../lib/types';
import { Award, Columns3, Gauge, Landmark, Scale, Share2, Trophy, Users } from 'lucide-react';
import { openWhatsApp, payloadFor, shareText } from '../lib/share';

const UNIT_LABEL: Record<Unit, string> = {
  rank: 'Closing rank', pct: 'Closing percentile', mark: 'Closing mark', score390: 'Closing score', score250: 'Closing score', score400: 'Closing score',
};
const QUOTA: Record<string, string> = { A: 'All India', H: 'Home state', O: 'Other state' };

export function CollegeDetail({ id, from }: { id: number; from?: 'chat' | 'alerts' }) {
  const nav = useNav();
  const [scoreOpen, setScoreOpen] = useState(false);
  const s = useStore((x) => x);
  // Read every course's closing for this college, so each number can name its exact course.
  useLiveStatus();
  const [courseState, setCourseState] = useState<'loading' | 'done'>('loading');
  const profileCat = s.profile?.category;
  useEffect(() => {
    let live = true;
    setCourseState('loading');
    loadCollegeCourses(id, s.profile).finally(() => { if (live) setCourseState('done'); });
    return () => { live = false; };
  }, [id, profileCat]); // eslint-disable-line react-hooks/exhaustive-deps
  // Fees, hostel costs, NIRF standing and seats, as stored now.
  useEffect(() => { void loadCollegeFacts(id); }, [id]);
  // Every exam the college accepts, from its own admission pages too, not only the exams in cutoff lists.
  const [accepted, setAccepted] = useState<AcceptedExam[]>([]);
  useEffect(() => {
    let live = true;
    setAccepted([]);
    void loadAcceptedExams(id).then((l) => { if (live) setAccepted(l); });
    return () => { live = false; };
  }, [id]);
  const c = collegeById.get(id);
  if (!c) return <><TopBar title="College" back /><div className="page"><p className="empty">This college is not in the data.</p></div></>;
  const p = s.profile!;
  const predictorOn = canUse(s, 'predictor');
  const pred = predictCollege(p, id);
  const following = s.follows.colleges.includes(id);
  const listed = s.shortlist.includes(id);
  const comparing = (s.compare ?? []).includes(id);
  const compare = () => {
    const r = toggleCompare(id);
    if (r === 'full') nav.toast('You can compare up to 3 colleges. Remove one in Compare first.');
    else if (r === 'off') nav.toast('Removed from compare');
    else if ((s.compare ?? []).length >= 1) nav.push({ name: 'compare' });
    else nav.toast('Added to compare. Pick one more college to see them side by side.');
  };
  const stream = streamOf(p);
  const word = courseWord(p);
  const examChips = collegeExamChips(examsForCollege(id), accepted, stream);
  const exams = examChips.main;
  // Only this stream's admissions, unless the college has none in it (then show what there is).
  const rows = collegeRows(id, p);
  // Colleges with no cutoff at all that pick by their own test, an interview or marks: say how, with a rough guide.
  const guide = (cutoffsByCollege.get(id) ?? []).length ? null : admissionGuide(id);
  const schemes = data.scholarships.filter((x) => x.college_ids?.includes(id));
  const picked = pickedBranches(p);
  const mains = mainRows(rows, p.category);
  const mainKeys = new Set(mains.map((r) => `${r.r}|${r.q}|${r.k}`));
  // The route the student's chance is worked out on leads; else the first one.
  const firstMain = mains.find((r) => r.r === pred?.route) ?? mains[0];
  const facts = collegeFacts(id, stream);
  const standing = collegeStanding(id, stream, facts, c.kind);
  const nirfBadge = nirfOf(id, stream)?.badge ?? null;
  const loadingCourses = rows.length > 0 && !rows.some((r) => rowView(r).courses.length) && courseState === 'loading';

  const follow = () => {
    const r = toggleFollow('colleges', id);
    if (r === 'limit') nav.push({ name: 'paywall', reason: 'alerts' });
    else nav.toast(r === 'on' ? 'You will get alerts for this college' : 'Alerts turned off');
    // opened from the counsellor chat: once the student acts here, they go back to the chat (Shourya's rule, 14 Dec)
    if (r === 'on' && from) nav.back();
  };
  const shortlist = () => {
    const was = getState().shortlist.includes(id);
    nav.toast(shortlistToast(id));
    if (!was && from) nav.back();
  };

  return (
    <>
      <TopBar title="College" back />
      <div className="page">
        {from === 'chat' && <p className="note profile-why">From your chat. Shortlist it or get its alerts and you go back to the chat, or tap back any time.</p>}
        {from === 'alerts' && <p className="note profile-why">From your inbox. Shortlist it or get its alerts and you go back to the inbox, or tap back any time.</p>}
        <div className="hero-card">
          <div className="stats">
            {c.kind !== 'Other' && <Badge tone="blue">{c.kind}</Badge>}
            {c.ownership && <Badge>{c.ownership}</Badge>}
            {nirfBadge && <Badge tone="purple">{nirfBadge}</Badge>}
          </div>
          <h2 className="detail-title">{shortName(c)}</h2>
          {shortName(c) !== fullName(c) && <p className="full-name">{fullName(c)}</p>}
          <p className="muted"><MapPin size={14} /> {placeOf(c)}</p>
          <Kpis c={c} stream={stream} facts={facts} standing={standing} />
          <div className="row-btns">
            <button className={`btn ${following ? 'btn-soft' : 'btn-primary'}`} onClick={follow}>{following ? <><BellRing size={17} /> Following</> : <><Bell size={17} /> Get alerts</>}</button>
            <button className={`btn btn-soft ${listed ? 'is-on' : ''}`} onClick={shortlist}><Heart size={17} fill={listed ? 'currentColor' : 'none'} /> {listed ? 'Shortlisted' : 'Shortlist'}</button>
          </div>
          <div className="row-btns share-btn">
            <button className={`btn btn-soft ${comparing ? 'is-on' : ''}`} onClick={compare}><Columns3 size={17} /> {comparing ? 'In compare' : 'Compare'}</button>
            <button className="btn btn-soft" onClick={() => openWhatsApp(shareText(payloadFor(s, { college: c })))}><Share2 size={17} /> Share</button>
          </div>
        </div>

        <Section title="Why it fits you">
          {!predictorOn ? (
            <LockCard title="See your chances and why it fits" body="Premium compares your rank with last year's closing ranks here and explains what works for you and what doesn't." reason="predictor" />
          ) : pred ? (
            <Card className="why-card">
              <div className="college-top"><span className="muted small">Your chance{pred.expected ? ' (from your expected score)' : ''}</span><ChanceBadge chance={pred.chance} estimated={!!pred.estimated} /></div>
              <ChanceMeter chance={pred.chance} />
              <ReasonList reasons={whyFits(p, pred)} />
              <small className="muted">Through {pred.route}, {pred.category === 'OPEN' ? 'General' : pred.category} {QUOTA[pred.quota]?.toLowerCase()} seats, {cutoffsByCollege.get(pred.college.id)?.find((r) => r.r === pred.route && r.k === pred.category && r.q === pred.quota)?.y ?? routeByName.get(pred.route)?.year} {pred.estimated ? 'cutoffs, estimated for this college' : 'cutoffs'}.</small>
            </Card>
          ) : guide ? (
            <Card><span>This college publishes no cutoff to compare your score with, so the app can't work out a chance. {modeShort(guide)}: see How it picks below.</span></Card>
          ) : (
            <Card onClick={() => setScoreOpen(true)}><span>Add a score or an expected score for {exams.join(', ') || 'an exam this college uses'} to see your chances here.</span></Card>
          )}
        </Section>

        {hasStanding(standing) && <StandingCard s={standing} />}

        <AboutCollege c={c} facts={facts} stream={stream} />

        <CoursesOffered id={id} />

        <Section title={guide ? 'How it picks' : "Last year's cutoffs"}>
          {rows.length === 0 && (guide
            ? <AdmissionGuideCard g={guide} />
            : <p className="empty">{noCutoffNote(id, exams.length || listedStream(id) !== 'Medical' ? exams : ['NEET UG'], (cutoffsByCollege.get(id) ?? []).length > 0)}</p>)}
          {rows.length > 0 && (
            <div className="table table-3 cut-table">
              <div className="tr th"><span>Route</span><span>Seats</span><span>{picked.length > 1 ? 'Your branches' : picked.length ? branchName(stream, picked[0]) : `Easiest ${word}`}</span></div>
              {rows.map((r, i) => {
                const route = routeByName.get(r.r);
                const unit = route?.unit ?? 'rank';
                const v = rowView(r);
                const mine = scoreForRoute(p, r.r, r.k !== 'OPEN');
                const badge = (n: number | null) => (predictorOn && mine && n != null ? <ChanceBadge chance={chanceForRow(unit, mine, n, r)} /> : null);
                if (r.e) {
                  // The app's estimate: one number, plainly marked, with how it was worked out under it.
                  const v0 = r.e === 'model' ? r.m : r.a;
                  return (
                    <div className="tr-block" key={i}>
                      <div className="tr">
                        <span>{r.r}<small>{r.y ?? route?.year} · {UNIT_LABEL[unit].toLowerCase()}</small></span>
                        <span>{r.k}<small>{QUOTA[r.q]}</small></span>
                        <span className="cut-cell">
                          <span className="cut-line"><strong>about {fmtNum(v0)}</strong><small>{r.e === 'model' ? `typical ${word}` : `easiest ${word}`}</small><EstimatedTag />{badge(v0)}</span>
                        </span>
                      </div>
                      <small className="muted est-note">{estimateNote(r)}</small>
                    </div>
                  );
                }
                // One number per picked branch, each with the exact course it is for.
                const cuts = picked.map((k) => branchCut(r, k));
                const anyCut = cuts.some((x) => x.v != null);
                const easy = v.an ? { v: v.a, note: `Easiest: ${v.an}` } : { v: r.a, note: loadingCourses ? 'Getting course names…' : `any ${word}` };
                const main = mainKeys.has(`${r.r}|${r.q}|${r.k}`);
                const mates = main ? groupMates(r, picked) : [];
                const shownCourses = new Set(cuts.map((x) => x.course));
                const more = mates.reduce((n, g) => n + g.courses.filter((c) => !shownCourses.has(courseLabel(c.n))).length, 0);
                return (
                  <div className="tr-block" key={i}>
                    <div className="tr">
                      <span>{r.r}<small>{r.y ?? route?.year} · {UNIT_LABEL[unit].toLowerCase()}</small></span>
                      <span>{r.k}<small>{QUOTA[r.q]}</small></span>
                      <span className="cut-cell">
                        {cuts.map((x) => (
                          <span key={x.key} className="cut-line">
                            {x.v != null ? <><strong>{fmtNum(x.v)}</strong><small>{x.course}</small>{badge(x.v)}</>
                              : <small>{loadingCourses ? `${x.label}: getting course names…` : `No ${x.label} here`}</small>}
                          </span>
                        ))}
                        {(!picked.length || (!anyCut && !loadingCourses)) && (
                          <span className="cut-line"><strong>{fmtNum(easy.v)}</strong><small>{easy.note}</small>{badge(easy.v)}</span>
                        )}
                      </span>
                    </div>
                    {more > 0 && (
                      <details className="cut-more">
                        <summary>{more} more {mates.length === 1 ? `in ${mates[0].group}` : 'in your branch groups'}</summary>
                        {mates.map((g) => (
                          <div key={g.group} className="course-group">
                            {mates.length > 1 && <h4>{g.group}</h4>}
                            {g.courses.map((c, j) => (
                              <div key={j} className={`course-row${shownCourses.has(courseLabel(c.n)) ? ' is-picked' : ''}`}>
                                <span>{courseLabel(c.n)}</span>
                                <strong>{fmtNum(c.v)}</strong>
                                {badge(c.v) ?? <i />}
                              </div>
                            ))}
                          </div>
                        ))}
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
          )}
          {rows.length > 0 && (
            <button className="btn btn-soft btn-block similar-btn" onClick={() => nav.push({ name: 'similar', id, route: firstMain?.r, key: picked[0] })}>
              <Scale size={17} /> Colleges with a similar cutoff
            </button>
          )}
          <CourseLists rows={rows} profile={p} predictorOn={predictorOn} word={word} />
          <p className="fine">Each number is where that exact {word} closed last year: the last {rows.some((r) => (routeByName.get(r.r)?.unit ?? 'rank') === 'rank') ? 'rank' : 'score'} that got a seat. For ranks a lower number is harder. For percentile, mark and score cutoffs a higher number is harder.{rows.some((r) => r.e) ? ' Numbers marked Estimated were worked out by the app because none is published, and the chance next to them is shown one step lower.' : ''}</p>
        </Section>

        {(exams.length > 0 || examChips.own.length > 0 || examChips.nri.length > 0) && (
          <Section title="Exams that lead here">
            {exams.length > 0 && <div className="chips">{exams.map((e) => <button key={e} className="chip" onClick={() => nav.push({ name: 'exam', exam: e })}>{e}</button>)}</div>}
            {examChips.own.length > 0 && (
              <>
                <p className="fine">The college's own {examChips.own.length > 1 ? 'tests' : 'test'}:</p>
                <div className="chips static">{examChips.own.map((e) => <span key={e} className="chip">{e}</span>)}</div>
              </>
            )}
            {examChips.nri.length > 0 && (
              <>
                <p className="fine">For NRI and foreign seats only:</p>
                <div className="chips">{examChips.nri.map((e) => <button key={e} className="chip" onClick={() => nav.push({ name: 'exam', exam: e })}>{e}</button>)}</div>
              </>
            )}
          </Section>
        )}

        <HowToGetIn id={id} stream={stream} />

        {schemes.length > 0 && (
          <Section title="Scholarships at this college">
            {schemes.map((x) => (
              <Card key={x.id}><strong>{x.name}</strong>{x.tiers.slice(0, 3).map((t, i) => <small key={i} className="muted">{t.label}: {describeTier(t)}</small>)}</Card>
            ))}
          </Section>
        )}

        <button className="btn btn-soft btn-block" onClick={() => nav.tab({ name: 'chat', prompt: `Is ${fullName(c)} a good choice for me?` })}><MessageCircle size={17} /> Ask the counsellor about this college</button>
      </div>
      <ScoreSheet open={scoreOpen} only={exams} onClose={() => setScoreOpen(false)} />
    </>
  );
}

/** Every course behind the cutoffs, grouped by branch, one list per route and quota (the student's own category when it has seats). */
function CourseLists({ rows, profile, predictorOn, word }: { rows: Cutoff[]; profile: Profile; predictorOn: boolean; word: string }) {
  const withCourses = rows.filter((r) => rowView(r).courses.length);
  if (!withCourses.length) return null;
  // One list per route and quota: the student's category if it has its own seats, else General.
  const pick = mainRows(withCourses, profile.category);
  const first = profile.branches.filter((b) => b !== 'Any');
  return (
    <div className="course-lists">
      {pick.map((r) => {
        const v = rowView(r);
        const stream = routeStream(r.r);
        const mine = scoreForRoute(profile, r.r, r.k !== 'OPEN');
        const groups = groupCourses(v.courses, v.unit, stream, first);
        return (
          <details key={`${r.r}|${r.q}|${r.k}`} className="course-list">
            <summary>
              All {v.courses.length} {word === 'branch' ? 'branches' : 'courses'} through {r.r}
              <small>{r.k === 'OPEN' ? 'General' : r.k} seats{r.q !== 'A' ? `, ${QUOTA[r.q].toLowerCase()} quota` : ''}</small>
            </summary>
            {groups.map(([g, list]) => (
              <div key={g} className="course-group">
                {groups.length > 1 && <h4>{GROUP_LABEL[g as EngGroup] ?? g}</h4>}
                {list.map((c, i) => {
                  const ch = predictorOn && mine ? chanceFor(v.unit, mine, c.v) : null;
                  return (
                    <div key={i} className="course-row">
                      <span>{courseLabel(c.n)}</span>
                      <strong>{fmtNum(c.v)}</strong>
                      {ch ? <ChanceBadge chance={ch} /> : <i />}
                    </div>
                  );
                })}
              </div>
            ))}
          </details>
        );
      })}
    </div>
  );
}

/** Up to three numbers at the top of a college page, picked by what matters in the stream and shown only when we
 *  have them. Placements lead for engineering and commerce; for law, medicine, design and sciences the course's own
 *  standing, seats and how hard it is to get in matter more. */
function Kpis({ c, stream, facts, standing }: { c: College; stream: ReturnType<typeof streamOf>; facts: CollegeFacts | null; standing: Standing }) {
  type Tile = { icon: ReactNode; value: string; label: string };
  const fee = c.fee4yLakh ?? facts?.fee ?? null;
  const yrs = c.fee4yLakh != null ? c.feeYears ?? (stream === 'Engineering' || stream === 'Design' ? 4 : null) : facts?.feeYears ?? null;
  const tiles: (Tile | null)[] = [];
  const est = c.fee4yLakh != null && isEstimate(c);
  const feeTile: Tile | null = fee != null
    ? { icon: <IndianRupee size={16} />, value: `${est ? '~' : ''}${feeAmount(fee).replace('₹', '')}`, label: `${yrs ? `${fmtYears(yrs)}-year fees` : 'Total fees'}${est ? ', estimate' : ''}` }
    : null;
  const salary: Tile | null = c.salaryLpa != null ? { icon: <TrendingUp size={16} />, value: fmtNum(c.salaryLpa), label: 'Median LPA' } : null;
  const placed: Tile | null = c.placementPct != null ? { icon: <Briefcase size={16} />, value: `${fmtNum(c.placementPct)}%`, label: 'Placed' } : null;
  const seats: Tile | null = facts?.intake ? { icon: <Users size={16} />, value: fmtNum(facts.intake), label: 'Seats a year' } : null;
  const rating: Tile | null = facts?.rating ? { icon: <Award size={16} />, value: facts.rating.replace('/5', ''), label: 'Student rating /5' } : null;
  const study: Tile | null = facts?.higherStudies ? { icon: <TrendingUp size={16} />, value: `${facts.higherStudies}%`, label: 'Go on to study' } : null;
  const nr = nirfOf(c.id, stream);
  const nirf: Tile | null = nr ? { icon: <Award size={16} />, value: nr.rank != null ? `#${nr.rank}` : nr.band!, label: `NIRF ${nr.list === stream ? `${stream.toLowerCase()} rank` : `${nr.list.toLowerCase()} list`} ${nr.year}` } : null;
  const hard: Tile | null = standing.hardness ? { icon: <Gauge size={16} />, value: standing.hardness.line.replace(/ of .*/, ''), label: standing.hardness.line.replace(/^.*? of /, 'of ') } : null;
  const cl = standing.closing;
  const closingTile: Tile | null = cl && cl.unit === 'rank' ? { icon: <Gauge size={16} />, value: fmtNum(cl.value), label: `${cl.course ? courseLabel(cl.course) : 'General'} closing rank` } : null;
  const pr = standing.peers;
  const peerTile: Tile | null = pr ? { icon: <Trophy size={16} />, value: `#${pr.place} of ${pr.total}`, label: `hardest on ${pr.exam}` } : null;
  const length: Tile | null = facts?.yrs ? { icon: <Award size={16} />, value: `${facts.yrs} yrs`, label: 'Course length' } : null;
  if (placementsMatter(stream)) tiles.push(feeTile, salary, placed, seats, peerTile, rating);
  else if (stream === 'Law' || stream === 'Medical') tiles.push(feeTile, nirf, seats, hard, closingTile, peerTile, rating, length);
  else if (stream === 'Sciences') tiles.push(feeTile, nirf, study, seats, rating, hard, peerTile, length);
  else tiles.push(feeTile, nirf, rating, seats, hard, peerTile, length);
  const shown = tiles.filter((t): t is Tile => t != null).slice(0, 3);
  if (!shown.length) return null;
  return (
    <div className={`kpis kpis-${shown.length}`}>
      {shown.map((t) => <div key={t.label}>{t.icon}<strong>{t.value}</strong><small>{t.label}</small></div>)}
    </div>
  );
}

/** How hard it is to get in, where it ranks among peers, its NIRF standing and labels, each with what it rests on. */
function StandingCard({ s }: { s: Standing }) {
  const rows: { icon: ReactNode; line: string; detail?: string }[] = [];
  if (s.hardness) rows.push({ icon: <Gauge size={18} />, ...s.hardness });
  if (s.peers) rows.push({ icon: <Trophy size={18} />, ...s.peers });
  if (s.nirf) rows.push({ icon: <Award size={18} />, line: s.nirf, detail: s.nirfNote ? `${s.nirfNote} NIRF is India's government ranking of colleges.` : "India's government ranking of colleges." });
  return (
    <Section title="Standing">
      <Card className="facts-card standing-card">
        {s.tags.length > 0 && <div className="stats">{s.tags.map((t) => <Badge key={t} tone="purple"><Landmark size={13} /> {t}</Badge>)}</div>}
        {rows.map((r) => (
          <div key={r.line} className="standing-row">{r.icon}<div><strong>{r.line}</strong>{r.detail && <small className="muted">{r.detail}</small>}</div></div>
        ))}
      </Card>
    </Section>
  );
}

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** The fee with where it comes from and how sure it is. Only for colleges whose fee carries a label. */
function feeRows(c: College): [string, string][] {
  if (c.fee4yLakh == null || !c.feeConf) return [];
  const est = isEstimate(c);
  const amount = `${est ? 'About ' : ''}${feeWords(c.fee4yLakh)}${c.feeYears ? ` over ${fmtYears(c.feeYears)} years` : ''}`;
  return [[est ? 'Total fees (estimate)' : 'Total fees', amount], ['How sure', feeSourceLine(c)!]];
}

const covers = (s: string) => s.replace(/\s*\((?:as reported|official|Careers360[^)]*)\)/gi, '').replace(/\(official\)/gi, '').replace(/\+/g, ', ');

/** Programmes, seats, course length, rating, what fees cover, placements as reported and what stands out. */
function AboutCollege({ c, facts, stream }: { c: College; facts: CollegeFacts | null; stream: ReturnType<typeof streamOf> }) {
  const rows: [string, string][] = [];
  if (!facts) {
    const fee = feeRows(c);
    return fee.length ? <Section title="Fees"><Card className="facts-card">{fee.map(([k, v]) => <div key={k} className="fact-row"><small className="muted">{k}</small><span>{v}</span></div>)}</Card></Section> : null;
  }
  if (facts.progs.length) rows.push([facts.progs.length > 1 ? 'Programmes' : 'Programme', facts.progs.join(', ')]);
  if (facts.yrs) rows.push(['Course length', `${facts.yrs} years`]);
  if (facts.intake) {
    const src = facts.intakeSource === 'official' ? (stream === 'Medical' ? ", from NMC's list" : ', official figure') : facts.intakeSource === 'listed' ? ', as listed online' : '';
    rows.push(['Seats a year', fmtNum(facts.intake) + src]);
  }
  if (facts.rating) rows.push(['Student rating', facts.rating]);
  if (facts.higherStudies) rows.push(['Go on to further study', `${facts.higherStudies}% of graduates`]);
  if (c.feeConf) rows.push(...feeRows(c));
  else if (facts.fee != null) {
    const src = facts.feeSource === 'official' ? 'from the college' : facts.feeSource === 'listed' ? 'as listed online' : null;
    rows.push(['Total fees', `${fmtNum(facts.fee)} lakh${facts.feeYears ? ` over ${facts.feeYears} years` : ''}${src ? `, ${src}` : ''}`]);
  }
  if (facts.tuition) rows.push(['Tuition', `${rupees(facts.tuition)} a year`]);
  if (facts.hostel || facts.mess) rows.push(['Hostel and food', [facts.hostel && `Hostel ${rupees(facts.hostel)} a year`, facts.mess && `mess ${rupees(facts.mess)} a year`].filter(Boolean).join(', ')]);
  if (facts.bond) {
    const note = facts.bondSource === 'listed' ? ' (as listed online for 2026; the counselling notice has the final rule)' : '';
    rows.push(['Service bond', facts.bond + note]);
  }
  if (facts.stipend) {
    const st = facts.stipend;
    const state = st.stateRate && st.stateRate !== st.amount ? `. The state rate is ${rupees(st.stateRate)}` : '';
    rows.push(['Internship stipend', `${rupees(st.amount)} a month${st.da ? ' plus DA' : ''}, as the college told NMC for 2025-26${state}`]);
  }
  if (facts.feeCovers) rows.push(['Fees cover', covers(facts.feeCovers) + (facts.feeYear ? ` (${facts.feeYear})` : '')]);
  // For law, design and sciences placements come last: they're one point among several, not the main one.
  if (facts.placements) rows.push([placementsMatter(stream) ? 'Placements' : 'Placements, as reported', facts.placements]);
  return (
    <Section title={stream === 'Law' ? 'What sets it apart' : 'About the course'}>
      <Card className="facts-card">
        {rows.map(([k, v]) => <div key={k} className="fact-row"><small className="muted">{k}</small><span>{v}</span></div>)}
        {facts.standsOut.length > 0 && (
          <div className="fact-row"><small className="muted">What stands out</small><ul className="stand-out">{facts.standsOut.map((x, i) => <li key={i}>{x.charAt(0).toUpperCase() + x.slice(1)}</li>)}</ul></div>
        )}
      </Card>
    </Section>
  );
}

/** Every course the college runs, with seats and fees where they have been found. */
function CoursesOffered({ id }: { id: number }) {
  const [list, setList] = useState<OfferedCourse[] | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    setList(null);
    setAll(false);
    void loadOfferedCourses(id).then((l) => { if (live) setList(sortOffered(l)); });
    return () => { live = false; };
  }, [id]);
  if (!list?.length) return null;
  const shown = all ? list : list.slice(0, 6);
  return (
    <Section title={`Courses offered (${list.length})`}>
      <Card className="facts-card">
        {shown.map((c, i) => {
          const seats = seatsText(c);
          const fee = feeText(c);
          return (
            <div key={i} className="fact-row">
              <span>{c.n}{c.y ? <small className="muted"> · {c.y} years</small> : null}</span>
              <small className="muted">{[seats, fee].filter(Boolean).join(' · ') || 'Seats and fees not listed yet'}</small>
            </div>
          );
        })}
        {list.length > 6 && (
          <button className="btn btn-soft btn-block" onClick={() => setAll(!all)}>{all ? 'Show fewer courses' : `Show all ${list.length} courses`}</button>
        )}
      </Card>
      <p className="fine">Official figures come from the college, its regulator or its counselling body. Figures listed online come from course listing sites, so check them with the college.</p>
    </Section>
  );
}

/** How a college with no rank cutoff picks students, and a rough guide to what admitted students usually had, marked as not a cutoff. */
function AdmissionGuideCard({ g }: { g: AdmissionGuide }) {
  return (
    <Card className="adm-guide">
      <p><strong>{modeShort(g)}.</strong> {g.how}</p>
      {g.eligibility && <p className="small muted">To apply: {g.eligibility}</p>}
      {g.guide ? (
        <div className="adm-rough">
          <span className="cut-line"><strong>What admitted students usually have</strong><span className="est-tag">Rough guide</span></span>
          <p>{g.guide}</p>
          <small className="muted est-note">{guideSourceNote(g)}</small>
        </div>
      ) : (
        <small className="muted est-note">No cutoff or typical score is published for this college, so we don't show one. Check its admission page for this year's rules.</small>
      )}
    </Card>
  );
}
