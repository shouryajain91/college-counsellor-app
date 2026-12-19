import { useCallback, useMemo, useState } from 'react';
import { NEW_UX } from '../lib/newUx';
import { examStories } from '../lib/pageStories';
import { StoryStrip, StoryViewer } from '../components/Stories';
import { runStory } from '../lib/storyActions';
import { Bell, BellRing, CalendarDays, GraduationCap, Search, Trophy, Users } from 'lucide-react';
import { Badge, Chip, Empty, Section, SourceLink, TopBar, useNav } from '../components/ui';
import { data, examByName, EXAM_INPUTS } from '../lib/data';
import { toggleFollow } from '../lib/follow';
import { EVENT_KIND, fmtDate, fmtShort, relDays, todayISO } from '../lib/format';
import { examTimeline } from '../lib/notify';
import { useStore } from '../lib/store';
import { examsOf, examStreams, otherField, STREAM_IDS, streamOf, type Stream } from '../lib/streams';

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
  const [q, setQ] = useState('');
  // Open on the student's own stream; the other streams stay one tap away.
  const [tab, setTab] = useState<string>(mine);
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
        {rows.length === 0 && <Empty icon={<Search size={28} />}>No exams match.</Empty>}
        {rows.map(({ e, next }) => (
          <button className="card card-btn exam-row" key={e.name} onClick={() => nav.push({ name: 'exam', exam: e.name })}>
            <div className={`date-tile ${next ? '' : 'none'}`}>
              {next ? <><strong>{fmtShort(next.date).split(' ')[0]}</strong><small>{fmtShort(next.date).split(' ').slice(1).join(' ')}</small></> : <CalendarDays size={20} />}
            </div>
            <div className="exam-text">
              <div className="college-top"><strong>{e.name}</strong>{following.includes(e.name) ? <span className="following"><BellRing size={14} /> Following</span> : <Badge>{examGroup(e.name, mine)}</Badge>}</div>
              {next ? (
                <small className="muted">{EVENT_KIND[next.kind] ?? next.title} · {relDays(next.date).toLowerCase()}{next.conf !== 'exact' ? ' · expected' : ''}</small>
              ) : (
                <small className="muted">Next dates not announced yet</small>
              )}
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
  const mine = useStore((x) => streamOf(x.profile));
  const e = examByName.get(exam);
  const items = examTimeline(exam);
  const today = todayISO();
  const [storyAt, setStoryAt] = useState<number | null>(null);
  const closeStory = useCallback(() => setStoryAt(null), []);
  const briefing = NEW_UX ? examStories(exam, today) : [];
  const follow = () => {
    const r = toggleFollow('exams', exam);
    if (r === 'limit') nav.push({ name: 'paywall', reason: 'alerts' });
    else nav.toast(r === 'on' ? `You will get alerts for ${exam}` : 'Alerts turned off');
    // opened from the counsellor chat: once alerts are on, the student goes back to the chat (Shourya's rule, 14 Dec)
    if (r === 'on' && from) nav.back();
  };
  return (
    <>
      <TopBar title={exam} back />
      <div className="page">
        {from === 'chat' && <p className="note profile-why">{following ? 'From your chat. You already get alerts for this exam; tap back to return to the chat.' : 'From your chat. Tap Get alerts and you go back to the chat.'}</p>}
        {from === 'alerts' && <p className="note profile-why">{following ? 'From your inbox. You already get alerts for this exam; tap back to return to the inbox.' : 'From your inbox. Tap Get alerts and you go back to the inbox.'}</p>}
        <div className="hero-card">
          <div className="stats"><Badge tone="blue">{examGroup(exam, mine)}</Badge>{e?.conf && e.conf !== 'exact' && <Badge tone="amber">Dates expected</Badge>}</div>
          <h2 className="detail-title">{exam}</h2>
          {e?.note && <p className="muted">{e.note}</p>}
          <div className="kpis">
            <div><CalendarDays size={16} /><strong>{e?.examDate ? fmtShort(e.examDate) : '—'}</strong><small>Exam day</small></div>
            <div><Trophy size={16} /><strong>{e?.resultDate ? fmtShort(e.resultDate) : '—'}</strong><small>Result</small></div>
            <div><Users size={16} /><strong>{e?.pool ? `${(e.pool / 100000).toFixed(1)}L` : '—'}</strong><small>Candidates</small></div>
          </div>
          <div className="row-btns">
            <button className={`btn ${following ? 'btn-soft' : 'btn-primary'}`} onClick={follow}>{following ? <><BellRing size={17} /> Following</> : <><Bell size={17} /> Get alerts</>}</button>
            {EXAM_INPUTS.some((x) => x.exam === exam) && examsOf(mine).includes(exam) && <button className="btn btn-soft" onClick={() => nav.tab({ name: 'colleges', mode: 'foryou', exam })}><GraduationCap size={17} /> My colleges</button>}
          </div>
        </div>
        {NEW_UX && <StoryStrip title="Exam in 30 seconds" stories={briefing} onOpen={setStoryAt} />}
        <Section title="Dates">
          <div className="card timeline">
          {items.length === 0 && <p className="empty">No dates in the data yet.</p>}
          {items.map((i) => (
            <div className={`tl-row ${i.date < today ? 'past' : ''}`} key={i.key}>
              <div className="tl-date"><strong>{fmtShort(i.date)}</strong><small>{i.date < today ? 'Done' : relDays(i.date)}</small></div>
              <div className="tl-body"><span>{i.title}</span><small className="muted">{fmtDate(i.date)}{i.conf !== 'exact' ? ' · expected' : ''}</small><SourceLink url={i.source} /></div>
            </div>
          ))}
          </div>
        </Section>
      </div>
      {NEW_UX && storyAt != null && <StoryViewer stories={briefing} start={storyAt} onClose={closeStory} onAction={(st) => runStory(st, nav)} />}
    </>
  );
}
