// The college page. Redesign, 18 Dec 2026 (Shourya's prototype): a short hero with three numbers and the next date,
// then three tabs. Overview has the student's chances, the facts, fees and scholarships; Cutoffs has last year's
// closings, one exam at a time; Admissions has every way in with its dates, cutoff, steps, documents and fees.
// Everything the page showed before stays: it has only moved into a tab.
import { notForThem } from '../lib/women';
import { WomenSign } from '../components/WomenSign';
import { useEffect, useState } from 'react';
import { Bell, BellRing, ChevronRight, Columns3, Heart, MessageCircle, Scale, Search, Share2 } from 'lucide-react';
import { Badge, Card, ChanceBadge, EstimatedTag, LockCard, ReasonList, Section, TopBar, useNav } from '../components/ui';
import { collegeById, cutoffsByCollege, data, routeByName, ROUTE_EXAM } from '../lib/data';
import { shortlistToast, toggleCompare, toggleFollow } from '../lib/follow';
import { fmtNum, placeOf } from '../lib/format';
import { feeSourceLine, feeWords, fmtYears, isEstimate } from '../lib/fees';
import { hasNumber } from '../lib/scores';
import { examsForCollege } from '../lib/notify';
import { canUse } from '../lib/plan';
import { chanceFor, chanceForRow, predictCollege, scoreForRoute } from '../lib/predict';
import { estimateNote, noCutoffNote } from '../lib/estimate';
import { sectionFor } from '../lib/pool';
import { admissionGuide, guideSourceNote, modeShort, type AdmissionGuide } from '../lib/admission';
import { describeTier, evalScholarship, type Verdict } from '../lib/scholarships';
import { getState, useStore } from '../lib/store';
import { useKept, useTabJumps } from '../lib/visit';
import type { Unit } from '../lib/types';
import { Guide } from '../components/Guide';
import { routeStream, streamOf, wantsHeadline } from '../lib/streams';
import { collegeExamChips, doorExams, type AcceptedExam } from '../lib/accepted';
import { courseWord, fitsWithoutCutoff, whyFits } from '../lib/why';
import { courseLabel, GROUP_LABEL, groupCourses, inBranch, type EngGroup } from '../lib/courses';
import { preferredCourse, rowView } from '../lib/cutoffs';
import { branchCut, branchName, collegeRows, groupMates, mainRows, pickedBranches } from '../lib/similar';
import { loadAcceptedExams, loadAdmissionRoutes, loadApplyWindows, loadCollegeCourses, loadCollegeFacts, useLiveStatus, type ApplyWindow } from '../lib/live';
import { CoursesOffered } from '../components/CoursesOffered';
import { Affiliates } from '../components/Affiliates';
import { collegeStanding } from '../lib/standing';
import type { Cutoff, Profile } from '../lib/types';
import { ScoreSheet } from './ScoreSheet';
import { Answer, CanTrust, Cost, FeeParts, GetIn, More, NeedRank, NextSteps, Say, SubHead, Worth } from '../components/CollegeAnswers';
import { pricedWith, useTrust } from '../lib/trust';
import { CostAfterAid, costLine } from '../components/CostAfterAid';
import { SchemeSheet } from '../components/SchemeSheet';
import { costAfterAid } from '../lib/aid';
import { aidLead } from '../lib/aidLead';
import { AidCard } from '../components/AidCard';
import { checkScheme } from '../lib/check';
import { StateSeatsTag } from '../components/StateSeats';
import { ApplicationCard, ApplicationPill } from '../components/ApplicationSheet';
import { comingDates, HowInBody } from './HowToGetIn';
import { commonElig, routesFor, waysIn, type AdmissionRoute } from '../lib/howIn';
import { fullName, shortName } from '../lib/names';
import { doorsOf } from '../lib/collegeMap';
import { BLACK } from '../lib/look';
import { mySection } from '../lib/sections';
import { nirfOf } from '../lib/nirf';
import { collegeFacts, officialSite, type CollegeFacts } from '../lib/info';
import { placementsMatter } from '../lib/clusters';
import type { College } from '../lib/types';
import { openWhatsApp, payloadFor, shareText } from '../lib/share';
import { ownerWords } from '../lib/owner';

const UNIT_LABEL: Record<Unit, string> = {
  rank: 'Closing rank', pct: 'Closing percentile', mark: 'Closing mark', score390: 'Closing score', score250: 'Closing score', score400: 'Closing score',
};
const QUOTA: Record<string, string> = { A: 'All India', H: 'Home state', O: 'Other state' };

/** The five answers, or one of the detail views they open. Back from a detail view returns to the answer it was opened from. */
type Tab = 'overview' | 'cutoffs' | 'admissions' | 'fees';
/** "rank", "percentile", "marks" or "score": what this route's closings are in. */
const wantsNumber = (r: Cutoff) => ({ rank: 'rank', pct: 'percentile', mark: 'marks' } as Record<string, string>)[routeByName.get(r.r)?.unit ?? 'rank'] ?? 'score';
/** The exam a cutoff route belongs to ("JoSAA (NIT/IIIT/GFTI)" is JEE Main). */
const examOfRoute = (route: string) => ROUTE_EXAM.get(route) ?? route.replace(/ \(.*\)$/, '');

export function CollegeDetail({ id, from, today = new Date() }: { id: number; from?: 'chat' | 'alerts'; today?: Date }) {
  const nav = useNav();
  const [scoreOpen, setScoreOpen] = useState(false);
  const [schemeOpen, setSchemeOpen] = useState<number | null>(null);
  // The tab and exam open here. Kept for Back, so the student lands where they were (Shourya's rule, 14 Dec: bring the
  // student back to the first view); a page opened by a link starts on its first tab (30 Dec).
  const [tab, openTab] = useKept<Tab>('tab', 'overview');
  const [cut, setCut] = useKept<string | null>('cut', null);
  const jumps = useTabJumps<Tab>(tab, openTab, () => window.scrollTo(0, 0));
  // NAAC, NBA, and fees with where each was read.
  const trust = useTrust(id);
  const s = useStore((x) => x);
  // Read every course's closing for this college, so each number can name its exact course.
  useLiveStatus();
  const [courseState, setCourseState] = useState<'loading' | 'done'>('loading');
  const profileCat = s.profile?.category;
  // One page for several sections: the exams, steps and dates are those of the student's own.
  const section = mySection(id);
  useEffect(() => {
    let live = true;
    setCourseState('loading');
    loadCollegeCourses(id, s.profile).finally(() => { if (live) setCourseState('done'); });
    return () => { live = false; };
  }, [id, section, profileCat]); // eslint-disable-line react-hooks/exhaustive-deps
  // Fees, hostel costs, NIRF standing and seats, as stored now.
  useEffect(() => { void loadCollegeFacts(id); }, [id, section]);
  // Every exam the college accepts, from its own admission pages too, not only the exams in cutoff lists.
  const [accepted, setAccepted] = useState<AcceptedExam[]>([]);
  useEffect(() => {
    let live = true;
    setAccepted([]);
    void loadAcceptedExams(id).then((l) => { if (live) setAccepted(l); });
    return () => { live = false; };
  }, [id, section]);
  // Every way in, and the college's own application dates: the Admissions tab and the next date at the top use them.
  const [routeList, setRouteList] = useState<AdmissionRoute[] | null>(null);
  const [apply, setApply] = useState<ApplyWindow[]>([]);
  useEffect(() => {
    let live = true;
    setRouteList(null);
    setApply([]);
    void loadAdmissionRoutes(id).then((l) => { if (live) setRouteList(l); });
    void loadApplyWindows(id).then((l) => { if (live) setApply(l); });
    return () => { live = false; };
  }, [id, section]);
  const c = collegeById.get(id);
  if (!c) return <><TopBar title="College" back /><div className="page"><p className="empty">This college is not in the data.</p></div></>;
  const p = s.profile!;
  const short = shortName(c), closed = notForThem(c, p);
  const predictorOn = canUse(s, 'predictor');
  const pred = predictCollege(p, id);
  const following = s.follows.colleges.includes(id);
  const openScheme = schemeOpen == null ? undefined : data.scholarships.find((x) => x.id === schemeOpen);
  const schemeRow = openScheme ? checkScheme(openScheme, p, c) : null;
  const listed = s.shortlist.includes(id);
  const comparing = (s.compare ?? []).includes(id);
  const compare = () => {
    const r = toggleCompare(id);
    if (r === 'full') nav.toast('You can compare up to 3 colleges. Remove one in Compare first.');
    else if (r === 'off') nav.toast('Removed from compare');
    else if ((s.compare ?? []).length >= 1) { nav.toast('Opening Compare to see them side by side'); nav.push({ name: 'compare' }); }
    else nav.toast('Added to compare. Pick one more college to see them side by side.');
  };
  const stream = streamOf(p);
  const word = courseWord(p);
  // Until its own pages have been read (or with no network), the exams the app was built with.
  const examChips = collegeExamChips(BLACK && !accepted.length ? [...new Set([...examsForCollege(id), ...doorsOf(id, stream)])] : examsForCollege(id), accepted, stream);
  const exams = examChips.main;
  // Only this stream's admissions, unless the college has none in it (then show what there is).
  const rows = collegeRows(id, p);
  // Colleges with no cutoff at all that pick by their own test, an interview or marks: say how, with a rough guide.
  const guide = (cutoffsByCollege.get(id) ?? []).length ? null : admissionGuide(id);
  const schemes = data.scholarships.filter((x) => x.college_ids?.includes(id));
  // Central, state and college schemes that can take money off the fee here (scholarship predictor).
  const priced = pricedWith(c, trust, stream);
  const aidCount = costAfterAid(priced, p).lines.length, lead = closed ? null : aidLead(priced, p);
  const picked = pickedBranches(p);
  const mains = mainRows(rows, p.category);
  const mainKeys = new Set(mains.map((r) => `${r.r}|${r.q}|${r.k}`));
  // The route the student's chance is worked out on leads; else the first one.
  const firstMain = mains.find((r) => r.r === pred?.route) ?? mains[0];
  // The course the chance is for, named at the top so the student never asks "which course?" (tester, 21 Dec):
  // their own branch at that route when the college has it, else the stream's usual course, else the one in reach.
  const predRow = pred ? (cutoffsByCollege.get(id) ?? []).find((r) => r.r === pred.route && r.k === pred.category && r.q === pred.quota) : undefined;
  const ownCourse = predRow ? preferredCourse(predRow, p) : null;
  const chanceCourse = pred ? (pred.someCourse ? pred.anyName : ownCourse ? courseLabel(ownCourse.course.n) : wantsHeadline(p) ? pred.cseName : null) : null;
  const facts = collegeFacts(id, stream);
  const standing = collegeStanding(id, stream, facts, c.kind);
  const nirfBadge = nirfOf(id, stream)?.badge ?? null;
  const loadingCourses = rows.length > 0 && !rows.some((r) => rowView(r).courses.length) && courseState === 'loading';
  const routes = routeList ? routesFor(routeList, stream) : [];
  const ways = waysIn(routes);
  // Every exam that opens it for their stream, with the ones only its admission pages name (CUET for B.Tech).
  const doorsHere = doorExams(exams, ways, stream, examChips.nri), chipsHere = [...new Set([...exams, ...doorsHere.map((x) => x.e)])];
  const elig = commonElig(routes);
  // Exams the student said they are taking or applying for (a score or an expected score), and exams they follow.
  const mine = [...new Set([...Object.keys(p.scores ?? {}), ...s.follows.exams])];
  const dates = comingDates(routes, apply, mine, today);
  const intent = listed || (!!pred && (pred.chance === 'Safe' || pred.chance === 'Good'));
  const fees = feeLines(c, facts);
  const site = officialSite(id);

  // Cutoffs, one exam at a time: exams with published closings, then exams the college takes that have none yet.
  const cutExams = [...new Set(rows.map((r) => examOfRoute(r.r)))];
  const emptyExams = exams.filter((e) => !cutExams.includes(e));
  const predExam = pred ? examOfRoute(pred.route) : null;
  const cutSel = cut && (cutExams.includes(cut) || emptyExams.includes(cut)) ? cut : (predExam && cutExams.includes(predExam) ? predExam : cutExams[0] ?? null);

  // A link in the page opens its details at their start; Back returns to the answer and spot it was tapped on.
  const setTab = (t: Tab) => jumps.jump(t);
  const toCutoffs = (exam?: string | null) => { if (exam && cutExams.includes(exam)) setCut(exam); setTab('cutoffs'); };
  const toAid = () => jumps.jump('fees', () => document.getElementById(`cp-aid-${id}`)?.scrollIntoView({ block: 'start' }));
  const toAnswers = () => { if (nav.userBack) nav.userBack(); else jumps.pick('overview'); };
  const scoreExams = exams.length || sectionFor(id, stream) !== 'Medical' ? exams : ['NEET UG'];
  const leadExam = firstMain ? examOfRoute(firstMain.r) : exams[0] ?? null;

  const follow = () => {
    const r = toggleFollow('colleges', id);
    if (r === 'limit') { nav.toast('Your free alerts are used up. Premium shows how to get more.'); nav.push({ name: 'paywall', reason: 'alerts' }); return; }
    nav.toast(r === 'on' ? 'You will get alerts for this college' : 'Alerts turned off');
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
      <TopBar title={short} back right={<>
        <button className={`icon-btn${listed ? ' cp-on' : ''}`} aria-label={listed ? 'Shortlisted. Tap to remove' : 'Add to shortlist'} aria-pressed={listed} onClick={shortlist}><Heart size={21} fill={listed ? 'currentColor' : 'none'} /></button>
        <button className={`icon-btn${following ? ' cp-on-blue' : ''}`} aria-label={following ? 'Alerts on. Tap to turn off' : 'Get alerts'} aria-pressed={following} onClick={follow}>{following ? <BellRing size={21} /> : <Bell size={21} />}</button>
        <button className="icon-btn" aria-label="Share on WhatsApp" onClick={() => openWhatsApp(shareText(payloadFor(s, { college: c })))}><Share2 size={20} /></button>
      </>} />
      <div className="page cp-page">
        {from === 'chat' && <p className="note profile-why">From your chat. Shortlist it (the heart) or get its alerts (the bell) and you go back to the chat, or tap back any time.</p>}
        {from === 'alerts' && <p className="note profile-why">From your inbox. Shortlist it (the heart) or get its alerts (the bell) and you go back to the inbox, or tap back any time.</p>}
        {tab !== 'overview' && <SubHead {...{
          cutoffs: { title: guide ? 'How it picks' : `Every ${word} and exam`, sub: `Can I get into ${short}?` },
          fees: { title: 'Fees and scholarships', sub: `What will ${short} cost me?` },
          admissions: { title: 'Steps, dates and documents', sub: `What do I do next for ${short}?` },
        }[tab]} onBack={toAnswers} />}

        <div className="cp-panel ca" hidden={tab !== 'overview'}>
          <div className="cp-hero ca-hero">
            <h2 className="detail-title cp-name">{fullName(c)}</h2>
            <p className="cp-place">{placeOf(c)}{ownerWords(c) ? `, ${ownerWords(c)!.toLowerCase()}` : ''}</p>
            {(nirfBadge || trust.naac) && <p className="cp-place cp-rank">{[nirfBadge, trust.naac && `NAAC ${trust.naac.grade}`].filter(Boolean).join(' · ')}</p>}
            <div className="cp-pills"><WomenSign c={c} words /><ApplicationPill cid={id} /><StateSeatsTag collegeId={id} withCourses /></div>
          </div>

          <Guide on={{ college: id }} priced={priced} accepted={doorsHere} dates={dates} trust={trust} schemes={aidCount} onScore={() => setScoreOpen(true)} onPanel={(t) => (t === 'fees' && (aidCount || schemes.length) ? toAid() : setTab(t))}
            under={lead ? <AidCard a={lead} c={c} name={short.length <= 16 ? short : 'this college'} onAll={toAid} /> : undefined} />

          <div className="ca-list">
          {closed ? <Answer q="Can I get in?" say="No, it admits only women."><p className="muted small">If your gender is wrong in the app, you can change it in My profile.</p></Answer> : <Answer q={!predictorOn || pred || !firstMain ? 'Can I get in?' : `What ${wantsNumber(firstMain)} do I need?`}>
            {!predictorOn ? (
              <LockCard title="See your chances and why it fits" body="Premium compares your rank with last year's closing ranks here and explains what works for you and what doesn't." reason="predictor" />
            ) : pred && predRow ? (
              <GetIn row={predRow} pred={pred} p={p} word={word} chanceCourse={chanceCourse} loading={loadingCourses} onAll={() => toCutoffs(predExam)} onScore={() => setScoreOpen(true)}>
                <details className="cp-fold"><summary>Why we say this</summary><ReasonList reasons={whyFits(p, pred)} /></details>
              </GetIn>
            ) : !(cutoffsByCollege.get(id) ?? []).length ? (
              <NoCutoffFit c={c} p={p} exams={scoreExams} guideMode={guide ? modeShort(guide) : null}
                onHow={() => setTab(guide ? 'cutoffs' : 'admissions')} onScore={() => setScoreOpen(true)} />
            ) : exams.some((e) => hasNumber(p.scores?.[e])) && (!firstMain || scoreForRoute(p, firstMain.r, firstMain.k !== 'OPEN') != null) ? (
              // The score is in, but none of this college's published cutoffs is for the student's stream, category,
              // quota or branch. Saying "add a score" again only sent them round in a loop (tester, 21 Dec).
              <>
                <p className="ca-sub">We have your {exams.filter((e) => hasNumber(p.scores?.[e])).join(', ')} score, but {short}'s published cutoffs are for other seats (another category, state quota or course), so we can't work out your chance here.</p>
                <More onClick={() => toCutoffs(predExam)}>See the cutoffs it has</More>
              </>
            ) : firstMain ? (
              <NeedRank row={firstMain} p={p} word={word} loading={loadingCourses} onAll={() => toCutoffs(leadExam)} onScore={() => setScoreOpen(true)} scoreFor={leadExam ?? ''} />
            ) : (
              <>
                <p className="ca-sub">Add a score or an expected score for {exams.join(', ') || 'an exam this college uses'} to see your chances here.</p>
                <button className="btn btn-primary btn-block" onClick={() => setScoreOpen(true)}>Add my score</button>
                <More onClick={() => toCutoffs()}>See the cutoffs it has</More>
              </>
            )}
          </Answer>}

          <Cost c={priced} facts={facts} trust={trust} stream={stream} cost={costLine(priced, p)} own={lead ? 0 : schemes.length} onAll={() => setTab('fees')} onAid={toAid} />
          <Worth c={c} facts={facts} standing={standing} stream={stream} trust={trust} />
          <CanTrust trust={trust} nirf={standing.nirf ? { line: standing.nirf, note: null } : null} site={site} today={today} />
          <NextSteps cid={id} dates={dates} today={today} elig={elig} ways={ways.map((w) => w.label)} loading={routeList == null} onAll={() => setTab('admissions')} />

          <Answer q="What else should I know?" say="Courses, seats and the exams that lead here">
          <AboutCollege facts={facts} stream={stream} />
          <CoursesOffered id={id} profile={p} />
          <Affiliates id={id} name={short} />

          {(chipsHere.length > 0 || examChips.own.length > 0 || examChips.nri.length > 0) && (
            <Section title="Exams that lead here">
              {chipsHere.length > 0 && <div className="chips">{chipsHere.map((e) => <button key={e} className="chip" onClick={() => nav.push({ name: 'exam', exam: e })}>{e}</button>)}</div>}
              {exams.includes('JEE Advanced') && <p className="fine">JEE Advanced comes after JEE Main: only the top 2.5 lakh in JEE Main may sit it.</p>}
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
              <p className="fine">Tap an exam to open its page for dates and syllabus. Back brings you here.</p>
            </Section>
          )}
          </Answer>
          </div>
        </div>

        {/* Fees and scholarships */}
        <div className="cp-panel" hidden={tab !== 'fees'}>
          <FeeParts trust={trust} stream={stream} />
          {/* With each part listed above, a second total from elsewhere would only disagree with it. */}
          {fees.length > 0 && priced === c && <Card className="facts-card">{fees.map(([k, v]) => <div key={k} className="fact-row"><small className="muted">{k}</small><span>{v}</span></div>)}</Card>}
          <p className="fine">Fees change each year. The college's fee notice for your year has the final figure.</p>
          {(schemes.length > 0 || aidCount > 0) && (
            <Section title="Scholarships">
              <div id={`cp-aid-${id}`} className="cp-anchor" />
              <CostAfterAid c={priced} p={p} />
              {schemes.map((x) => {
                const r = evalScholarship(x, p);
                return (
                  <Card key={x.id} className="cp-scheme" onClick={checkScheme(x, p, c) ? () => setSchemeOpen(x.id) : undefined}>
                    <div className="college-top"><strong>{x.name}</strong><span className="cp-scheme-end"><VerdictBadge v={r.verdict} /><ChevronRight size={16} /></span></div>
                    {x.tiers.slice(0, 3).map((t, i) => <small key={i} className="muted">{t.label}: {describeTier(t)}</small>)}
                    {r.verdict !== 'Eligible' && r.best && (r.best.unknowns[0] || r.best.reasons[0]) && <small className="cp-catch">{r.verdict === 'Possibly' ? `Depends on: ${r.best.unknowns[0] ?? r.best.reasons[0]}` : `Why not: ${r.best.reasons[0]}`}</small>}
                  </Card>
                );
              })}
            </Section>
          )}
        </div>

        {/* Cutoffs */}
        <div className="cp-panel" hidden={tab !== 'cutoffs'}>
          <Section title={guide ? 'How it picks' : "Last year's cutoffs"}>
            {rows.length === 0 && (guide
              ? <AdmissionGuideCard g={guide} />
              : <p className="empty">{noCutoffNote(id, exams.length || sectionFor(id, stream) !== 'Medical' ? exams : ['NEET UG'], (cutoffsByCollege.get(id) ?? []).length > 0)}</p>)}
            {rows.length > 0 && cutExams.length + emptyExams.length > 1 && (
              <div className="cp-seg" role="tablist" aria-label="Exam">
                {[...cutExams, ...emptyExams].map((e) => (
                  <button key={e} role="tab" aria-selected={e === cutSel} className={`cp-seg-btn${e === cutSel ? ' on' : ''}${emptyExams.includes(e) ? ' other' : ''}`} onClick={() => setCut(e)}>
                    {e}{emptyExams.includes(e) && <span className="chip-count"> · no cutoff yet</span>}
                  </button>
                ))}
              </div>
            )}
            {rows.length > 0 && cutExams.map((e) => {
              const mineRows = rows.filter((r) => examOfRoute(r.r) === e);
              const lead = mains.find((r) => examOfRoute(r.r) === e && r.r === pred?.route) ?? mains.find((r) => examOfRoute(r.r) === e);
              return (
                <div key={e} className="cp-cut" data-exam={e} hidden={e !== cutSel}>
                  <CutTable rows={mineRows} p={p} predictorOn={predictorOn} picked={picked} word={word} stream={stream} mainKeys={mainKeys} loadingCourses={loadingCourses} />
                  <button className="btn btn-soft btn-block similar-btn" onClick={() => nav.push({ name: 'similar', id, route: lead?.r, key: picked[0] })}>
                    <Scale size={17} /> Colleges with a similar cutoff
                  </button>
                  <CourseSearch rows={mineRows} profile={p} predictorOn={predictorOn} word={word} />
                </div>
              );
            })}
            {rows.length > 0 && emptyExams.map((e) => (
              <div key={e} className="cp-cut cp-empty" data-exam={e} hidden={e !== cutSel}>
                <strong>No {e} cutoff here yet</strong>
                <small className="muted">{short} takes {e}, but no closing {e} rank or score has been published for it. The Admissions tab has its dates and steps.</small>
                <div className="cp-empty-btns">
                  {cutExams[0] && <button className="btn btn-soft" onClick={() => setCut(cutExams[0])}>View {cutExams[0]} cutoffs instead</button>}
                  <button className="btn btn-soft" onClick={() => setTab('admissions')}>How to get in</button>
                </div>
              </div>
            ))}
            {rows.length > 0 && <p className="fine">Each number is where that exact {word} closed last year: the last {rows.some((r) => (routeByName.get(r.r)?.unit ?? 'rank') === 'rank') ? 'rank' : 'score'} that got a seat. For ranks a lower number is harder. For percentile, mark and score cutoffs a higher number is harder.{rows.some((r) => r.e) ? ' Numbers marked Estimated were worked out by the app because none is published, and the chance next to them is shown one step lower.' : ''}</p>}
          </Section>
        </div>

        {/* Admissions */}
        <div className="cp-panel" hidden={tab !== 'admissions'}>
          <ApplicationCard cid={id} ways={[...new Set([...ways.filter((w) => w.kind !== 'nri').map((w) => w.label), ...exams, 'own'])]} />
          {routeList == null ? <p className="muted small cp-wait">Getting the ways into {short}…</p>
            : routes.length ? <HowInBody cid={id} routes={routes} apply={apply} category={p.category ?? 'OPEN'} mine={mine} today={today} intent={intent} onCutoffs={toCutoffs} />
            : (
              <Section title="How to get in">
                <Card><span>We don't have {short}'s admission steps yet.{exams.length ? ` It takes ${exams.join(', ')}.` : ''} Ask the counsellor and you get an answer from what is known.</span></Card>
              </Section>
            )}
        </div>

        <div className="cp-bottom">
          <button className={`btn btn-soft ${comparing ? 'is-on' : ''}`} aria-label={comparing ? 'In compare. Tap to remove' : 'Compare'} aria-pressed={comparing} onClick={compare}><Columns3 size={19} /></button>
          <button className="btn btn-primary" onClick={() => nav.push({ name: 'chat', college: { id, name: fullName(c) } })}><MessageCircle size={17} /> Ask about {short.length > 18 ? 'this college' : short}</button>
        </div>
      </div>
      {schemeRow && <SchemeSheet l={schemeRow} c={c} p={p} no={schemeRow.no} onClose={() => setSchemeOpen(null)} />}
      <ScoreSheet open={scoreOpen} only={exams} onClose={() => setScoreOpen(false)} />
    </>
  );
}

/** Why it fits when the college publishes no cutoff (Shourya, 19 Dec): says so first, then what the app can still tell. */
function NoCutoffFit({ c, p, exams, guideMode, onHow, onScore }: { c: College; p: Profile; exams: string[]; guideMode: string | null; onHow: () => void; onScore: () => void }) {
  const fit = fitsWithoutCutoff(p, c, exams);
  // Fees, pay, placements, NIRF and scholarships have their own answers further down the page.
  const reasons = fit.reasons.filter((r) => ['chance', 'admission', 'home', 'budget'].includes(r.kind));
  return (
    <>
      <Say>No cutoff published</Say>
      {guideMode && <p className="ca-sub"><strong>{guideMode}.</strong></p>}
      <p className="ca-sub">{fit.lead}</p>
      {reasons.length > 0 && <ReasonList reasons={reasons} />}
      <div className="ca-acts"><More onClick={onHow}>How it picks</More><button className="ca-more quiet" onClick={onScore}>Add or change my score</button></div>
    </>
  );
}

function VerdictBadge({ v }: { v: Verdict }) {
  return v === 'Eligible' ? <Badge tone="green">You qualify</Badge> : v === 'Possibly' ? <Badge tone="amber">You may qualify</Badge> : <Badge>Not for you</Badge>;
}

/** Last year's closings for one exam: one number per picked branch, each with its exact course. */
function CutTable({ rows, p, predictorOn, picked, word, stream, mainKeys, loadingCourses }: {
  rows: Cutoff[]; p: Profile; predictorOn: boolean; picked: string[]; word: string; stream: ReturnType<typeof streamOf>; mainKeys: Set<string>; loadingCourses: boolean;
}) {
  return (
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
  );
}

/** A search box and filters over every course behind one exam's cutoffs. */
function CourseSearch({ rows, profile, predictorOn, word }: { rows: Cutoff[]; profile: Profile; predictorOn: boolean; word: string }) {
  const at = rows[0]?.r ?? ''; // one search box per exam
  const [q, setQ] = useKept(`course-q:${at}`, '');
  const [onlyMine, setOnlyMine] = useKept(`course-mine:${at}`, false);
  if (!rows.some((r) => rowView(r).courses.length)) return null;
  const picked = pickedBranches(profile);
  return (
    <div className="cp-search-wrap">
      <label className="cp-search"><Search size={16} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search a ${word}, like Computer or Civil`} aria-label={`Search ${word === 'branch' ? 'branches' : 'courses'}`} /></label>
      {picked.length > 0 && (
        <div className="chips cp-filters">
          <button className={`chip${!onlyMine ? ' chip-on' : ''}`} onClick={() => setOnlyMine(false)}>All {word === 'branch' ? 'branches' : 'courses'}</button>
          <button className={`chip${onlyMine ? ' chip-on' : ''}`} onClick={() => setOnlyMine(true)}>Your {picked.length > 1 ? 'branches' : branchName(streamOf(profile), picked[0])}</button>
        </div>
      )}
      <CourseLists rows={rows} profile={profile} predictorOn={predictorOn} word={word} q={q} onlyMine={onlyMine} />
    </div>
  );
}

/** Every course behind the cutoffs, grouped by branch, one list per route and quota (the student's own category when it has seats). */
function CourseLists({ rows, profile, predictorOn, word, q = '', onlyMine = false }: { rows: Cutoff[]; profile: Profile; predictorOn: boolean; word: string; q?: string; onlyMine?: boolean }) {
  const withCourses = rows.filter((r) => rowView(r).courses.length);
  if (!withCourses.length) return null;
  // One list per route and quota: the student's category if it has its own seats, else General.
  const pick = mainRows(withCourses, profile.category);
  const first = profile.branches.filter((b) => b !== 'Any');
  const words = q.trim().toLowerCase();
  const filtering = !!words || onlyMine;
  return (
    <div className="course-lists">
      {pick.map((r) => {
        const v = rowView(r);
        const stream = routeStream(r.r);
        const mine = scoreForRoute(profile, r.r, r.k !== 'OPEN');
        const keep = v.courses.filter((c) => (!words || courseLabel(c.n).toLowerCase().includes(words) || c.n.toLowerCase().includes(words)) && (!onlyMine || first.some((k) => inBranch(c.n, stream, k))));
        const groups = groupCourses(keep, v.unit, stream, first);
        if (filtering && !keep.length) return <p key={`${r.r}|${r.q}|${r.k}`} className="fine">No {word === 'branch' ? 'branch' : 'course'} through {r.r} matches.</p>;
        return (
          <details key={`${r.r}|${r.q}|${r.k}${filtering ? '|f' : ''}`} className="course-list" open={filtering || undefined}>
            <summary>
              {filtering ? `${keep.length} of ${v.courses.length}` : `All ${v.courses.length}`} {word === 'branch' ? 'branches' : 'courses'} through {r.r}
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

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** The fee with where it comes from and how sure it is. Only for colleges whose fee carries a label. */
function feeRows(c: College): [string, string][] {
  if (c.fee4yLakh == null || !c.feeConf) return [];
  const est = isEstimate(c);
  const amount = `${est ? 'About ' : ''}${feeWords(c.fee4yLakh)}${c.feeYears ? ` over ${fmtYears(c.feeYears)} years` : ''}`;
  return [[est ? 'Total fees (estimate)' : 'Total fees', amount], ['Where the fee comes from', feeSourceLine(c)!]];
}

/** Every fee line we have for the college: the total with how sure it is, tuition, hostel and food, what fees cover. */
function feeLines(c: College, facts: CollegeFacts | null): [string, string][] {
  const rows: [string, string][] = [];
  if (c.feeConf) rows.push(...feeRows(c));
  else if (facts?.fee != null) {
    const src = facts.feeSource === 'official' ? 'from the college' : null;
    rows.push(['Total fees', `${feeWords(facts.fee)}${facts.feeYears ? ` over ${fmtYears(facts.feeYears)} years` : ''}${src ? `, ${src}` : ''}`]);
  }
  if (!facts) return rows;
  if (facts.tuition) rows.push(['Tuition', `${rupees(facts.tuition)} a year`]);
  if (facts.hostel || facts.mess) rows.push(['Hostel and food', [facts.hostel && `Hostel ${rupees(facts.hostel)} a year`, facts.mess && `food ${rupees(facts.mess)} a year`].filter(Boolean).join(', ')]);
  if (facts.feeCovers) rows.push(['What the fee includes', covers(facts.feeCovers) + (facts.feeYear ? ` These are ${facts.feeYear} fees.` : '')]);
  return rows;
}

/** "tuition+fees+hostel" as a plain sentence: what the total includes and what is extra (tester, 21 Dec: "Fees cover
 *  tuition, fees" said nothing). "fees" is the college's other charges: exam, library, labs and the like. */
function covers(s: string): string {
  const t = s.toLowerCase();
  if (/brochure total/.test(t)) return 'Tuition, other college fees and hostel, as in the brochure. It includes deposits you get back later.';
  const has = (re: RegExp) => re.test(t);
  const parts = [has(/tuition/) && 'tuition', has(/\bfees\b|academic/) && 'other college fees (exam, library, labs)', has(/hostel/) && 'hostel', has(/mess|food/) && 'food'].filter((x): x is string => !!x);
  if (!parts.length) return s;
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0];
  const extra = [!has(/hostel/) && 'hostel', !has(/mess|food/) && 'food'].filter(Boolean).join(' and ');
  return `${list[0].toUpperCase()}${list.slice(1)}.${extra ? ` ${extra[0].toUpperCase()}${extra.slice(1)} ${extra.includes(' and ') ? 'are' : 'is'} extra.` : ''}`;
}

/** Programmes, seats, course length, rating, what fees cover, placements as reported and what stands out. */
function AboutCollege({ facts, stream }: { facts: CollegeFacts | null; stream: ReturnType<typeof streamOf> }) {
  const rows: [string, string][] = [];
  if (!facts) return null;
  if (facts.progs.length) rows.push([facts.progs.length > 1 ? 'Programmes' : 'Programme', facts.progs.join(', ')]);
  if (facts.yrs) rows.push(['Course length', `${facts.yrs} years`]);
  if (facts.intake) {
    const src = facts.intakeSource === 'official' ? (stream === 'Medical' ? ", from NMC's list" : ', official figure') : '';
    rows.push(['Seats a year', fmtNum(facts.intake) + src]);
  }
  if (facts.rating) rows.push(['Student rating', facts.rating]);
  if (facts.higherStudies) rows.push(['Go on to further study', `${facts.higherStudies}% of graduates`]);
  if (facts.bond) {
    const note = facts.bondSource === 'listed' ? ' (as listed online for 2026; the counselling notice has the final rule)' : '';
    rows.push(['Service bond', facts.bond + note]);
  }
  if (facts.stipend) {
    const st = facts.stipend;
    const state = st.stateRate && st.stateRate !== st.amount ? `. The state rate is ${rupees(st.stateRate)}` : '';
    rows.push(['Internship stipend', `${rupees(st.amount)} a month${st.da ? ' plus DA' : ''}, as the college told NMC for 2025-26${state}`]);
  }
  // For law, design and sciences placements come last: they're one point among several, not the main one.
  if (facts.placements) rows.push([placementsMatter(stream) ? 'Placements' : 'Placements, as reported', facts.placements]);
  // What stands out moved to the highlights card at the top of the page (Shourya, 19 Dec).
  if (!rows.length) return null;
  return (
    <Section title={stream === 'Law' ? 'What sets it apart' : 'About the course'}>
      <Card className="facts-card">
        {rows.map(([k, v]) => <div key={k} className="fact-row"><small className="muted">{k}</small><span>{v}</span></div>)}
      </Card>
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
