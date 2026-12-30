import { useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, MessageCircle, Building2, CalendarDays, ChevronRight, Gauge, GraduationCap, Search, Users } from 'lucide-react';
import { Badge, Chip, Empty, Section, SourceLink, TopBar, useNav } from '../components/ui';
import { collegeById, data, examByName, EXAM_INPUTS } from '../lib/data';
import { exampleColleges, examFacts, roughCount, examOverview } from '../lib/examInfo';
import { DifficultyTag, ExamDifficulty } from '../components/ExamDifficulty';
import { examDifficulty } from '../lib/difficulty';
import { hardestAndEasiest } from '../lib/collegeVersus';
import { toggleFollow } from '../lib/follow';
import { EVENT_KIND, examDateConf, fmtDate, fmtShort, placeOf, relDays, sureTag, todayISO } from '../lib/format';
import { ensureColleges, loadExamOverview } from '../lib/live';
import { shortName } from '../lib/names';
import { examTimeline } from '../lib/notify';
import { useStore } from '../lib/store';
import { ExamIdeas } from '../components/Counsellor';
import { Guide } from '../components/Guide';
import { useSignals } from '../lib/signals';
import { ScoreSheet } from './ScoreSheet';
import { examsOf, examStreams, otherField, STREAM_IDS, streamOf, type Stream } from '../lib/streams';
import { useKept } from '../lib/visit';

/** Which stream an exam belongs to, preferring the student's own when an exam serves several (CUET UG). */
export function examGroup(name: string, mine?: Stream): string {
  const other = otherField(name);
  if (other) return other;
  const all = examStreams(name);
  return mine && all.includes(mine) ? mine : all[0];
}
const TABS: string[] = ['All', ...STREAM_IDS, 'Other'];

function nextDate(name: string) {
  const today = todayISO();
  return examTimeline(name).find((i) => i.date >= today) ?? null;
}

export function Exams() {
  const nav = useNav();
  const following = useStore((x) => x.follows.exams);
  const mine = useStore((x) => streamOf(x.profile));
  const [q, setQ] = useKept('q', '');
  // Open on the student's own stream; the other streams stay one tap away.
  const [tab, setTab] = useKept<string>('tab', mine);
  // Other (NEET, NATA, NDA...) shows only once such exams are in the data.
  const hasOther = data.exams.some((e) => otherField(e.name));
  const tabs = [mine, ...TABS.filter((t) => t !== mine && (t !== 'Other' || hasOther))];
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return data.exams
      .filter((e) => !needle || e.name.toLowerCase().includes(needle))
      .filter((e) => tab === 'All' || (tab === 'Other' ? !!otherField(e.name) : !otherField(e.name) && examStreams(e.name).includes(tab as Stream)))
      .map((e) => ({ e, next: nextDate(e.name) }))
      .sort((a, b) => (a.next?.date ?? '9999').localeCompare(b.next?.date ?? '9999'));
  }, [q, tab]);
  const label = (t: string) => (t === mine ? `My stream: ${t}` : t);

  return (
    <>
      <TopBar title="Exams" />
      <div className="page">
        <div className="search-box"><Search size={18} /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search exams" /></div>
        <div className="chips scroll">{tabs.map((t) => <Chip key={t} label={label(t)} active={tab === t} onClick={() => setTab(t)} />)}</div>
        {tab === mine && !q.trim() && <ExamIdeas />}
        {rows.length === 0 && <Empty icon={<Search size={28} />}>No exams match.</Empty>}
        {rows.map(({ e, next }) => (
          <button className="card card-btn exam-row" key={e.name} onClick={() => nav.push({ name: 'exam', exam: e.name })}>
            <div className={`date-tile ${next ? '' : 'none'}`}>
              {next ? <><strong>{fmtShort(next.date).split(' ')[0]}</strong><small>{fmtShort(next.date).split(' ').slice(1).join(' ')}</small></> : <CalendarDays size={20} />}
            </div>
            <div className="exam-text">
              <div className="college-top"><strong>{e.name}</strong>{following.includes(e.name) ? <span className="following"><BellRing size={14} /> Following</span> : <Badge>{examGroup(e.name, mine)}</Badge>}</div>
              {next ? (
                <small className="muted">{EVENT_KIND[next.kind] ?? next.title} · {relDays(next.date).toLowerCase()}{sureTag(next.conf)}</small>
              ) : (
                <small className="muted">Next dates not announced yet</small>
              )}
              <DifficultyTag exam={e.name} stream={tab === 'All' || tab === 'Other' ? mine : tab as Stream} />
            </div>
          </button>
        ))}
      </div>
    </>
  );
}

export function ExamDetail({ exam, from }: { exam: string; from?: 'chat' | 'alerts' }) {
  const nav = useNav();
  const following = useStore((x) => x.follows.exams.includes(exam));
  const profile = useStore((x) => x.profile);
  const mine = streamOf(profile);
  const e = examByName.get(exam);
  const items = examTimeline(exam);
  const today = todayISO();
  // Fresh counts from the server when it has them; the bundled copy shows straight away (and offline).
  const [, setFresh] = useState(0);
  useEffect(() => {
    let live = true;
    loadExamOverview(exam).then((changed) => { if (changed && live) setFresh((n) => n + 1); });
    return () => { live = false; };
  }, [exam]);
  const stream = examStreams(exam).includes(mine) ? mine : examStreams(exam)[0];
  const facts = examFacts(exam, mine);
  const off = useSignals().off, [scoreOpen, setScoreOpen] = useState(false);
  const examples = exampleColleges(exam, stream);
  const n = examOverview(exam)?.n ?? 0;
  const scored = !!examDifficulty(exam, mine);
  const versus = scored && profile ? hardestAndEasiest(profile, examples.map((c) => c.id), exam) : null;
  const follow = () => {
    const r = toggleFollow('exams', exam);
    if (r === 'limit') nav.push({ name: 'paywall', reason: 'alerts' });
    else nav.toast(r === 'on' ? `You will get alerts for ${exam}` : 'Alerts turned off');
    // opened from the counsellor chat: once alerts are on, the student goes back to the chat (Shourya's rule, 14 Dec)
    if (r === 'on' && from) nav.back();
  };
  // A college page opens on top of this one, so Back comes straight back here.
  const openCollege = async (id: number) => {
    if (!collegeById.has(id)) await ensureColleges([id]);
    if (collegeById.has(id)) nav.push({ name: 'college', id });
    else nav.toast('Connect to the internet to open this college');
  };
  return (
    <>
      <TopBar title={exam} back />
      <div className="page">
        {from === 'chat' && <p className="note profile-why">{following ? 'From your chat. You already get alerts for this exam; tap back to return to the chat.' : 'From your chat. Tap Get alerts and you go back to the chat.'}</p>}
        {from === 'alerts' && <p className="note profile-why">{following ? 'From your inbox. You already get alerts for this exam; tap back to return to the inbox.' : 'From your inbox. Tap Get alerts and you go back to the inbox.'}</p>}
        <div className="hero-card">
          <div className="stats"><Badge tone="blue">{examGroup(exam, mine)}</Badge>{e?.examDate && (() => { const c = examDateConf(e, 'exam'); return <Badge tone={c === 'exact' ? 'green' : c === 'tentative' ? 'amber' : 'gray'}>{c === 'exact' ? 'Exam date confirmed' : c === 'tentative' ? 'Exam date tentative' : 'Exam date expected'}</Badge>; })()}</div>
          <h2 className="detail-title">{exam}</h2>
          <p className="muted">{facts.who}</p>
          <div className="kpis">
            <div><Building2 size={16} /><strong>{n > 0 ? n.toLocaleString('en-IN') : '—'}</strong><small>Colleges take it</small></div>
            <div><Users size={16} /><strong>{e?.pool ? roughCount(e.pool) : '—'}</strong><small>Students take it</small></div>
            <div><CalendarDays size={16} /><strong>{e?.examDate ? fmtShort(e.examDate) : '—'}</strong><small>Exam day{e?.examDate ? sureTag(examDateConf(e, 'exam'), ', ') : ''}</small></div>
          </div>
          <div className="row-btns">
            <button className={`btn ${following ? 'btn-soft' : 'btn-primary'}`} onClick={follow}>{following ? <><BellRing size={17} /> Following</> : <><Bell size={17} /> Get alerts</>}</button>
            {EXAM_INPUTS.some((x) => x.exam === exam) && examsOf(mine).includes(exam) && <button className="btn btn-soft" onClick={() => nav.tab({ name: 'colleges', mode: 'foryou', exam })}><GraduationCap size={17} /> My colleges</button>}
          </div>
        </div>
        {off ? null : <Guide on={{ exam }} onScore={() => setScoreOpen(true)} />}
        <ScoreSheet open={scoreOpen} only={[exam]} onClose={() => setScoreOpen(false)} />
        {(facts.colleges || facts.hard || facts.takers) && (
          <Section title="What it gets you">
            <div className="card exam-facts">
              {facts.colleges && <div className="ef-row"><span className="ef-ic"><Building2 size={17} /></span><p><strong>{facts.colleges}</strong><small className="muted">From their admission pages and last year's closing ranks.</small></p></div>}
              {facts.hard && !scored && <div className="ef-row"><span className="ef-ic ef-hard"><Gauge size={17} /></span><p><strong>How hard</strong><small>{facts.hard}</small></p></div>}
              {(!facts.hard || scored) && facts.takers && <div className="ef-row"><span className="ef-ic"><Users size={17} /></span><p><strong>{facts.takers}</strong><small className="muted">Each year, going by the last exam.</small></p></div>}
            </div>
          </Section>
        )}
        {scored && (
          <Section title="How hard is it?">
            <ExamDifficulty exam={exam} stream={mine} profile={profile} also={facts.also.map((a) => a.exam)} onExam={(x) => nav.push({ name: 'exam', exam: x })} />
          </Section>
        )}
        {examples.length > 0 && (
          <Section title="Colleges that take it">
            <div className="ef-colleges">
              {examples.map((c) => (
                <button key={c.id} className="card card-btn ef-college" onClick={() => openCollege(c.id)}>
                  <span><strong>{shortName(c)}</strong><small className="muted">{placeOf(c)}</small></span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </div>
            {versus && <p className="xd-because xd-alone"><strong>{versus.head}.</strong> {versus.why}</p>}
          </Section>
        )}
        {facts.also.length > 0 && (
          <Section title="Many of these colleges also take">
            <div className="chips">
              {facts.also.map((a) => (
                <button key={a.exam} className="chip has-sub" onClick={() => nav.push({ name: 'exam', exam: a.exam })}>
                  {a.exam}<small>{a.n.toLocaleString('en-IN')} of the same colleges</small>
                </button>
              ))}
            </div>
          </Section>
        )}
        <Section title="Dates">
          {e?.note && <p className="muted small">{e.note}</p>}
          <div className="card timeline">
          {items.length === 0 && <p className="empty">No dates in the data yet.</p>}
          {items.map((i) => (
            <div className={`tl-row ${i.date < today ? 'past' : ''}`} key={i.key}>
              <div className="tl-date"><strong>{fmtShort(i.date)}</strong><small>{i.date < today ? 'Done' : relDays(i.date)}</small></div>
              <div className="tl-body"><span>{i.title}</span><small className="muted">{fmtDate(i.date)}{sureTag(i.conf)}</small><SourceLink url={i.source} /></div>
            </div>
          ))}
          </div>
        </Section>
        <div className="cp-bottom ef-bottom">
          <button className="btn btn-primary" onClick={() => nav.push({ name: 'chat', exam })}><MessageCircle size={17} /> Ask about {exam.length > 22 ? 'this exam' : exam}</button>
        </div>
      </div>
    </>
  );
}
