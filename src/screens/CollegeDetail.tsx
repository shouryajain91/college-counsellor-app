// The college page. Redesign, 18 Dec 2026 (Shourya's prototype): a short hero with three numbers and the next date,
// then three tabs. Overview has the student's chances, the facts, fees and scholarships; Cutoffs has last year's
// closings, one exam at a time; Admissions has every way in with its dates, cutoff, steps, documents and fees.
// Everything the page showed before stays: it has only moved into a tab.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Award, Bell, BellRing, Briefcase, Check, ChevronRight, Columns3, ExternalLink, Gauge, Globe, GraduationCap, Heart, IndianRupee, Landmark, MapPin, MessageCircle, Scale, Search, Share2, Sparkles, TrendingUp, Trophy, Users } from 'lucide-react';
import { Badge, Card, ChanceBadge, ChanceMeter, EstimatedTag, LockCard, ReasonList, Section, Sheet, TopBar, useNav } from '../components/ui';
import { collegeById, cutoffsByCollege, data, routeByName, ROUTE_EXAM } from '../lib/data';
import { shortlistToast, toggleCompare, toggleFollow } from '../lib/follow';
import { fmtNum, placeOf } from '../lib/format';
import { feeAmount, feeSourceLine, feeWords, fmtYears, isEstimate } from '../lib/fees';
import { hasNumber } from '../lib/scores';
import { examsForCollege } from '../lib/notify';
import { canUse } from '../lib/plan';
import { chanceFor, chanceForRow, predictCollege, scoreForRoute } from '../lib/predict';
import { estimateNote, noCutoffNote } from '../lib/estimate';
import { listedStream } from '../lib/pool';
import { admissionGuide, guideSourceNote, modeShort, type AdmissionGuide } from '../lib/admission';
import { describeTier, evalScholarship, type Verdict } from '../lib/scholarships';
import { getState, useStore } from '../lib/store';
import { useKept, useTabJumps } from '../lib/visit';
import type { Unit } from '../lib/types';
import { routeStream, streamOf, wantsHeadline } from '../lib/streams';
import { collegeExamChips, type AcceptedExam } from '../lib/accepted';
import { courseWord, fitsWithoutCutoff, whyFits } from '../lib/why';
import { courseLabel, GROUP_LABEL, groupCourses, inBranch, type EngGroup } from '../lib/courses';
import { preferredCourse, rowView } from '../lib/cutoffs';
import { branchCut, branchName, collegeRows, groupMates, mainRows, pickedBranches } from '../lib/similar';
import { loadAcceptedExams, loadAdmissionRoutes, loadApplyWindows, loadCollegeCourses, loadCollegeFacts, useLiveStatus, type ApplyWindow } from '../lib/live';
import { CoursesOffered } from '../components/CoursesOffered';
import { Affiliates } from '../components/Affiliates';
import { collegeStanding, hasStanding, type Standing } from '../lib/standing';
import type { Cutoff, Profile } from '../lib/types';
import { ScoreSheet } from './ScoreSheet';
import { CostAfterAid, costLine } from '../components/CostAfterAid';
import { SchemeSheet } from '../components/SchemeSheet';
import { costAfterAid } from '../lib/aid';
import { checkScheme } from '../lib/check';
import { StateSeatsTag } from '../components/StateSeats';
import { ApplicationCard, ApplicationPill } from '../components/ApplicationSheet';
import { HowInBody, nextForCollege, nextWords, RemindButton, type DateEntry } from './HowToGetIn';
import { commonElig, routesFor, waysIn, type AdmissionRoute } from '../lib/howIn';
import { fullName, shortName } from '../lib/names';
import { nirfOf } from '../lib/nirf';
import { collegeFacts, officialSite, type CollegeFacts } from '../lib/info';
import { openExternal } from '../lib/sources';
import { placementsMatter } from '../lib/clusters';
import type { College } from '../lib/types';
import { openWhatsApp, payloadFor, shareText } from '../lib/share';
import { ownerWords } from '../lib/owner';

const UNIT_LABEL: Record<Unit, string> = {
  rank: 'Closing rank', pct: 'Closing percentile', mark: 'Closing mark', score390: 'Closing score', score250: 'Closing score', score400: 'Closing score',
};
const QUOTA: Record<string, string> = { A: 'All India', H: 'Home state', O: 'Other state' };

type Tab = 'overview' | 'cutoffs' | 'admissions';
const TABS: [Tab, string][] = [['overview', 'Overview'], ['cutoffs', 'Cutoffs'], ['admissions', 'Admissions']];
/** The exam a cutoff route belongs to ("JoSAA (NIT/IIIT/GFTI)" is JEE Main). */
const examOfRoute = (route: string) => ROUTE_EXAM.get(route) ?? route.replace(/ \(.*\)$/, '');

export function CollegeDetail({ id, from, today = new Date() }: { id: number; from?: 'chat' | 'alerts'; today?: Date }) {
  const nav = useNav();
  const [scoreOpen, setScoreOpen] = useState(false);
  const [feeOpen, setFeeOpen] = useState(false);
  const [schemeOpen, setSchemeOpen] = useState<number | null>(null);
  // The tab and exam open here. Kept for Back, so the student lands where they were (Shourya's rule, 14 Dec: bring the
  // student back to the first view); a page opened by a link starts on its first tab (30 Dec).
  const [tab, openTab] = useKept<Tab>('tab', 'overview');
  const [cut, setCut] = useKept<string | null>('cut', null);
  const tabsTop = useRef<HTMLDivElement>(null);
  const jumps = useTabJumps<Tab>(tab, openTab, () => tabsTop.current?.scrollIntoView?.({ block: 'start' }));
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
  }, [id]);
  const c = collegeById.get(id);
  if (!c) return <><TopBar title="College" back /><div className="page"><p className="empty">This college is not in the data.</p></div></>;
  const p = s.profile!;
  const short = shortName(c);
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
  const examChips = collegeExamChips(examsForCollege(id), accepted, stream);
  const exams = examChips.main;
  // Only this stream's admissions, unless the college has none in it (then show what there is).
  const rows = collegeRows(id, p);
  // Colleges with no cutoff at all that pick by their own test, an interview or marks: say how, with a rough guide.
  const guide = (cutoffsByCollege.get(id) ?? []).length ? null : admissionGuide(id);
  const schemes = data.scholarships.filter((x) => x.college_ids?.includes(id));
  // Central, state and college schemes that can take money off the fee here (scholarship predictor).
  const aidCount = costAfterAid(c, p).lines.length;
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
  const elig = commonElig(routes);
  // Exams the student said they are taking or applying for (a score or an expected score), and exams they follow.
  const mine = [...new Set([...Object.keys(p.scores ?? {}), ...s.follows.exams])];
  const next = nextForCollege(routes, apply, mine, today);
  const intent = listed || (!!pred && (pred.chance === 'Safe' || pred.chance === 'Good'));
  const fees = feeLines(c, facts);
  const site = officialSite(id);

  // Cutoffs, one exam at a time: exams with published closings, then exams the college takes that have none yet.
  const cutExams = [...new Set(rows.map((r) => examOfRoute(r.r)))];
  const emptyExams = exams.filter((e) => !cutExams.includes(e));
  const predExam = pred ? examOfRoute(pred.route) : null;
  const cutSel = cut && (cutExams.includes(cut) || emptyExams.includes(cut)) ? cut : (predExam && cutExams.includes(predExam) ? predExam : cutExams[0] ?? null);

  const pickTab = (t: Tab) => {
    jumps.pick(t);
    // Switching tabs from far down the page: start the new tab at its top.
    const el = tabsTop.current;
    if (el && typeof el.getBoundingClientRect === 'function' && el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: 'start' });
  };
  // A link in the page that leads to another tab opens it at its start; Back returns to the spot it was tapped on.
  const setTab = (t: Tab) => jumps.jump(t);
  const toCutoffs = (exam?: string | null) => { if (exam && cutExams.includes(exam)) setCut(exam); setTab('cutoffs'); };
  const toFees = () => {
    setFeeOpen(false);
    jumps.jump('overview', () => document.getElementById(`cp-fees-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  };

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
        <div className="cp-hero">
          <div className="cp-pills">
            {c.kind !== 'Other' && <Badge tone="blue">{c.kind}</Badge>}
            {ownerWords(c) && ownerWords(c) !== c.kind && <Badge>{ownerWords(c)}</Badge>}
            {nirfBadge && <Badge tone="purple">{nirfBadge}</Badge>}
            {listed && <Badge tone="red"><Heart size={11} fill="currentColor" /> Shortlisted</Badge>}
            <ApplicationPill cid={id} />
            <StateSeatsTag collegeId={id} withCourses />
          </div>
          <h2 className="detail-title cp-name">{short}</h2>
          {short !== fullName(c) && <p className="full-name">{fullName(c)}</p>}
          <p className="muted cp-place"><MapPin size={14} /> {placeOf(c)}</p>
          {site && (
            <button type="button" className="cp-site" onClick={() => openExternal(site.url)} aria-label={`${site.label}, ${site.host}. Opens in your browser`}>
              <span className="cp-site-ic"><Globe size={16} /></span>
              <span className="cp-site-text"><strong>{site.label}</strong><small>{site.host}, opens in your browser</small></span>
              <ExternalLink size={15} />
            </button>
          )}
          <Kpis c={c} stream={stream} facts={facts} standing={standing} onFee={fees.length ? () => setFeeOpen(true) : undefined} />
          {next && <NextStrip cid={id} next={next} today={today} onMore={() => setTab('admissions')} />}
          <Highlights points={facts?.standsOut ?? []} p={p} schemes={schemes} cost={costLine(c, p)} onScholarships={toFees} />
        </div>

        <div ref={tabsTop} className="cp-tabs-top" />
        <div className="cp-tabs" role="tablist" aria-label={`${short} details`}>
          {TABS.map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => pickTab(k)}>{label}</button>
          ))}
        </div>

        {/* Overview */}
        <div className="cp-panel" role="tabpanel" hidden={tab !== 'overview'}>
          <Section title="Why it fits you">
            {!predictorOn ? (
              <LockCard title="See your chances and why it fits" body="Premium compares your rank with last year's closing ranks here and explains what works for you and what doesn't." reason="predictor" />
            ) : pred ? (
              <Card className="why-card cp-chance">
                <div className="college-top"><span className="muted small">Admission{pred.expected ? ' (from your expected score)' : ''}</span><ChanceBadge chance={pred.chance} estimated={!!pred.estimated} /></div>
                <div className="cp-for">
                  <GraduationCap size={17} />
                  <span><small>Your chance is for</small><strong>{chanceCourse ?? `A typical ${word} here`}</strong><small>through {!pred.exam || pred.route.includes(pred.exam) ? pred.route : `${pred.exam}, ${pred.route}`}</small></span>
                </div>
                <ChanceMeter chance={pred.chance} />
                <ReasonList reasons={whyFits(p, pred)} />
                <small className="muted">Through {pred.route}, {pred.category === 'OPEN' ? 'General' : pred.category} {QUOTA[pred.quota]?.toLowerCase()} seats, {cutoffsByCollege.get(pred.college.id)?.find((r) => r.r === pred.route && r.k === pred.category && r.q === pred.quota)?.y ?? routeByName.get(pred.route)?.year} {pred.estimated ? 'cutoffs, estimated for this college' : 'cutoffs'}.</small>
                <div className="cp-chance-btns">
                  <button className="link small cp-link" onClick={() => setScoreOpen(true)}>Change my score</button>
                  <button className="link small cp-link" onClick={() => toCutoffs(predExam)}>See the cutoffs <ChevronRight size={14} /></button>
                </div>
              </Card>
            ) : !(cutoffsByCollege.get(id) ?? []).length ? (
              <NoCutoffFit c={c} p={p} exams={exams.length || listedStream(id) !== 'Medical' ? exams : ['NEET UG']} guideMode={guide ? modeShort(guide) : null}
                onHow={() => setTab(guide ? 'cutoffs' : 'admissions')} onScore={() => setScoreOpen(true)} />
            ) : (
              exams.some((e) => hasNumber(p.scores?.[e])) ? (
                // The score is in, but none of this college's published cutoffs is for the student's stream, category,
                // quota or branch. Saying "add a score" again only sent them round in a loop (tester, 21 Dec).
                <Card>
                  <span>We have your {exams.filter((e) => hasNumber(p.scores?.[e])).join(', ')} score, but {short}'s published cutoffs are for other seats (another category, state quota or course), so we can't work out your chance here.</span>
                  <button className="link small cp-link" onClick={() => toCutoffs(predExam)}>See the cutoffs it has <ChevronRight size={14} /></button>
                </Card>
              ) : (
                <Card onClick={() => setScoreOpen(true)}><span>Add a score or an expected score for {exams.join(', ') || 'an exam this college uses'} to see your chances here.</span></Card>
              )
            )}
          </Section>

          <AtAGlance word={word} first={firstMain} elig={elig} ways={ways.map((w) => w.label)} loading={routeList == null}
            onCutoffs={() => toCutoffs(firstMain ? examOfRoute(firstMain.r) : null)} onAdmissions={() => setTab('admissions')} />

          {hasStanding(standing) && <StandingCard s={standing} />}

          <AboutCollege facts={facts} stream={stream} />

          {(fees.length > 0 || schemes.length > 0 || aidCount > 0) && (
            <Section title="Fees and scholarships">
              <div id={`cp-fees-${id}`} className="cp-anchor" />
              <CostAfterAid c={c} p={p} />
              {fees.length > 0 && <Card className="facts-card">{fees.map(([k, v]) => <div key={k} className="fact-row"><small className="muted">{k}</small><span>{v}</span></div>)}</Card>}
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

          <CoursesOffered id={id} profile={p} />
          <Affiliates id={id} name={short} />

          {(exams.length > 0 || examChips.own.length > 0 || examChips.nri.length > 0) && (
            <Section title="Exams that lead here">
              {exams.length > 0 && <div className="chips">{exams.map((e) => <button key={e} className="chip" onClick={() => nav.push({ name: 'exam', exam: e })}>{e}</button>)}</div>}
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
        </div>

        {/* Cutoffs */}
        <div className="cp-panel" role="tabpanel" hidden={tab !== 'cutoffs'}>
          <Section title={guide ? 'How it picks' : "Last year's cutoffs"}>
            {rows.length === 0 && (guide
              ? <AdmissionGuideCard g={guide} />
              : <p className="empty">{noCutoffNote(id, exams.length || listedStream(id) !== 'Medical' ? exams : ['NEET UG'], (cutoffsByCollege.get(id) ?? []).length > 0)}</p>)}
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
        <div className="cp-panel" role="tabpanel" hidden={tab !== 'admissions'}>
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
          <button className={`btn btn-soft ${comparing ? 'is-on' : ''}`} onClick={compare}><Columns3 size={17} /> {comparing ? 'In compare' : 'Compare'}</button>
          <button className="btn btn-primary" onClick={() => nav.push({ name: 'chat', college: { id, name: fullName(c) } })}><MessageCircle size={17} /> Ask about {short.length > 18 ? 'this college' : short}</button>
        </div>
      </div>
      {schemeRow && <SchemeSheet l={schemeRow} c={c} p={p} no={schemeRow.no} onClose={() => setSchemeOpen(null)} />}
      <ScoreSheet open={scoreOpen} only={exams} onClose={() => setScoreOpen(false)} />
      <Sheet open={feeOpen} onClose={() => setFeeOpen(false)} title={`Fees at ${short}`}
        footer={<button className="btn btn-soft btn-block" onClick={toFees}>{schemes.length ? `See the ${schemes.length} scholarship${schemes.length === 1 ? '' : 's'} here` : 'See fees and scholarships'}</button>}>
        <div className="facts-card">{fees.map(([k, v]) => <div key={k} className="fact-row"><small className="muted">{k}</small><span>{v}</span></div>)}</div>
        <p className="fine">Fees change each year. The college's fee notice for your year has the final figure.</p>
      </Sheet>
    </>
  );
}

/** The next date that matters, under the hero numbers, with a reminder. */
function NextStrip({ cid, next, today, onMore }: { cid: number; next: DateEntry; today: Date; onMore: () => void }) {
  const w = nextWords(next, today);
  return (
    <div className={`cp-next${w.open ? ' is-open' : ''}`}>
      <button className="cp-next-text" onClick={onMore}>
        <i className="cp-pulse" />
        <span><strong>{w.head}</strong><small>{w.sub}{next.cd?.tentative ? ". Tentative: last cycle's date" : ''}</small></span>
      </button>
      <RemindButton cid={cid} exam={next.exam} small />
    </div>
  );
}

/** Why it fits when the college publishes no cutoff (Shourya, 19 Dec): says so first, then what the app can still tell. */
function NoCutoffFit({ c, p, exams, guideMode, onHow, onScore }: { c: College; p: Profile; exams: string[]; guideMode: string | null; onHow: () => void; onScore: () => void }) {
  const fit = fitsWithoutCutoff(p, c, exams);
  return (
    <Card className="why-card cp-chance">
      <div className="college-top"><span className="muted small">{guideMode ?? 'Admission'}</span><Badge>No cutoff published</Badge></div>
      <p className="nocut-lead">{fit.lead}</p>
      {fit.reasons.length > 0 && <ReasonList reasons={fit.reasons} />}
      <div className="cp-chance-btns">
        <button className="link small cp-link" onClick={onHow}>How it picks <ChevronRight size={14} /></button>
        <button className="link small cp-link" onClick={onScore}>Add or change my score</button>
      </div>
    </Card>
  );
}

function VerdictBadge({ v }: { v: Verdict }) {
  return v === 'Eligible' ? <Badge tone="green">You qualify</Badge> : v === 'Possibly' ? <Badge tone="amber">You may qualify</Badge> : <Badge>Not for you</Badge>;
}

/** Top of the page, highlighted (Shourya, 19 Dec): what stands out about the college, then its scholarships, with the
 *  best one for the student or the biggest offer here. Shows nothing when the college has neither. */
function Highlights({ points, p, schemes, cost, onScholarships }: { points: string[]; p: Profile; schemes: typeof data.scholarships; cost: string | null; onScholarships: () => void }) {
  const nav = useNav();
  if (!points.length && !schemes.length && !cost) return null;
  const res = schemes.map((x) => evalScholarship(x, p));
  const best = res.find((r) => r.verdict === 'Eligible') ?? res.find((r) => r.verdict === 'Possibly') ?? null;
  const top = Math.max(0, ...schemes.flatMap((x) => x.tiers.filter((t) => t.type === 'pct_of_fee').map((t) => t.value ?? 0)));
  const missing = p.incomeInr == null || p.class12Pct == null;
  const n = schemes.length;
  return (
    <div className="cp-high">
      {points.length > 0 && (
        <>
          <div className="cp-high-head"><Sparkles size={16} /> <strong>Why it stands out</strong></div>
          <ul className="cp-high-list">
            {points.slice(0, 3).map((x, i) => <li key={i}><Check size={14} strokeWidth={3} /><span>{x.charAt(0).toUpperCase() + x.slice(1)}</span></li>)}
          </ul>
        </>
      )}
      {n === 0 && cost && (
        <div className="cp-high-aid">
          <div className="college-top"><span className="cp-high-aid-title"><Award size={15} /> Scholarships for you here</span></div>
          <small>{cost}</small>
          <div className="cp-chance-btns"><button className="link small cp-link cp-high-open" onClick={onScholarships}>See how <ChevronRight size={14} /></button></div>
        </div>
      )}
      {n > 0 && (
        <div className="cp-high-aid">
          <div className="college-top"><span className="cp-high-aid-title"><Award size={15} /> {n} scholarship{n === 1 ? '' : 's'} here</span>{best ? <VerdictBadge v={best.verdict} /> : !missing ? <Badge>None for you yet</Badge> : null}</div>
          <small>{best ? `${best.s.name}${best.best ? `: ${describeTier(best.best.tier)}` : ''}` : top > 0 ? `Up to ${top}% of fees off for students who qualify.` : `${schemes[0].name}${n > 1 ? ` and ${n - 1} more` : ''}.`}</small>
          {cost && <small className="cp-high-cost">{cost}</small>}
          <div className="cp-chance-btns">
            <button className="link small cp-link cp-high-open" onClick={onScholarships}>See {n === 1 ? 'it' : 'them all'} <ChevronRight size={14} /></button>
            {missing && <button className="link small cp-link" onClick={() => nav.push({ name: 'profile', why: 'Add your family income and class 12 marks so we can check which scholarships you qualify for. You come back to the college once it is saved.' })}>Add income and marks to check</button>}
          </div>
        </div>
      )}
    </div>
  );
}

/** A short admissions snapshot: the easiest closing, who can apply, and how many ways in, each leading to its tab. */
function AtAGlance({ word, first, elig, ways, loading, onCutoffs, onAdmissions }: {
  word: string; first: Cutoff | undefined; elig: { class12: string | null; marks: string | null }; ways: string[]; loading: boolean; onCutoffs: () => void; onAdmissions: () => void;
}) {
  const v = first ? rowView(first) : null;
  const unit = first ? routeByName.get(first.r)?.unit ?? 'rank' : 'rank';
  if (!first && !ways.length && !elig.class12 && !elig.marks) return null;
  return (
    <Section title="Admissions at a glance">
      <Card className="facts-card cp-glance">
        {first && v && (
          <button className="fact-row cp-row-btn" onClick={onCutoffs}>
            <small className="muted">Easiest {word}, {first.r} {first.y ?? routeByName.get(first.r)?.year}</small>
            <span><strong>{fmtNum(v.a)}</strong> {UNIT_LABEL[unit].toLowerCase()}{v.an ? `, ${v.an}` : ''}{first.e ? ' (estimated)' : ''}<ChevronRight size={15} /></span>
          </button>
        )}
        {elig.class12 && <div className="fact-row"><small className="muted">Class 12 subjects</small><span>{elig.class12}</span></div>}
        {elig.marks && <div className="fact-row"><small className="muted">Marks to apply</small><span>{elig.marks}</span></div>}
        {ways.length > 0 ? (
          <button className="fact-row cp-row-btn" onClick={onAdmissions}>
            <small className="muted">{ways.length > 1 ? `${ways.length} ways in` : 'Way in'}</small>
            <span>{ways.join(', ')}<ChevronRight size={15} /></span>
          </button>
        ) : loading ? <div className="fact-row"><small className="muted">Ways in</small><span className="muted">Getting them…</span></div> : null}
      </Card>
    </Section>
  );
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

/** Up to three numbers at the top of a college page, picked by what matters in the stream and shown only when we
 *  have them. Placements lead for engineering and commerce; for law, medicine, design and sciences the course's own
 *  standing, seats and how hard it is to get in matter more. */
function Kpis({ c, stream, facts, standing, onFee }: { c: College; stream: ReturnType<typeof streamOf>; facts: CollegeFacts | null; standing: Standing; onFee?: () => void }) {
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
    <div className={`kpis cp-kpis kpis-${shown.length}`}>
      {shown.map((t) => (t === feeTile && onFee
        ? <button key={t.label} className="cp-kpi-btn" onClick={onFee} aria-label={`${t.value} ${t.label}. See the fee breakdown`}>{t.icon}<strong>{t.value}</strong><small>{t.label}</small><span className="cp-kpi-more">Breakdown</span></button>
        : <div key={t.label}>{t.icon}<strong>{t.value}</strong><small>{t.label}</small></div>))}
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
