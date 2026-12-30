// "Courses offered" on a college page (tester, 21 Dec: the long plain list was hard to read). A short summary on top,
// the student's own courses first and open, then every other course folded under its degree with a count.
import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Check, ChevronDown, GraduationCap, IndianRupee, Layers, Sparkles, Users } from 'lucide-react';
import { loadOfferedCourses, type OfferedCourse } from '../lib/live';
import { degreeGroup, feeChipText, groupOffered, seatsChip, sortOffered, yearlyFeeRange } from '../lib/offered';
import { fmtYears } from '../lib/fees';
import type { Profile } from '../lib/types';
import { Section } from './ui';
import { useKept } from '../lib/visit';

/** How many courses show before "Show all". */
export const FIRST_SHOWN = 5;

/** Loads the college's courses and shows them; nothing while loading or when none are known. */
export function CoursesOffered({ id, profile }: { id: number; profile: Profile | null }) {
  const [list, setList] = useState<OfferedCourse[] | null>(null);
  useEffect(() => {
    let live = true;
    setList(null);
    void loadOfferedCourses(id).then((l) => { if (live) setList(sortOffered(l)); });
    return () => { live = false; };
  }, [id]);
  if (!list?.length) return null;
  return <CoursesOfferedView key={id} list={list} profile={profile} />;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`;

export function CoursesOfferedView({ list, profile }: { list: OfferedCourse[]; profile: Profile | null }) {
  const { mine, groups } = useMemo(() => groupOffered(list, profile), [list, profile]);
  const [all, setAll] = useKept('courses-all', false);
  const [leadMore, setLeadMore] = useKept('courses-lead', false);
  const [open, setOpen] = useKept<Set<string>>('courses-open', () => new Set());
  // A short list needs no folding: every group starts open.
  const small = list.length <= FIRST_SHOWN;
  // With none of the student's own courses here, the biggest group leads instead.
  const lead = mine ? { title: 'For you', sub: mine.why === 'branch' ? 'Matches what you picked' : 'Courses in your stream', list: mine.list, mine: true }
    : { title: groups[0][0], sub: plural(groups[0][1].length, 'course'), list: groups[0][1], mine: false };
  const rest = mine ? groups : groups.slice(1);
  const degrees = new Set(list.map(degreeGroup)).size;
  const fees = yearlyFeeRange(list);
  const leadShown = all || small || leadMore ? lead.list : lead.list.slice(0, FIRST_SHOWN);
  const toggle = (g: string) => setOpen((s) => { const n = new Set(s); if (n.has(g)) n.delete(g); else n.add(g); return n; });

  return (
    <Section title={`Courses offered (${list.length})`}>
      <div className="oc-sum">
        <div><BookOpen size={16} /><strong>{list.length.toLocaleString('en-IN')}</strong><small>{list.length === 1 ? 'course' : 'courses'}</small></div>
        <div><Layers size={16} /><strong>{degrees}</strong><small>{degrees === 1 ? 'kind of degree' : 'kinds of degree'}</small></div>
        {fees && <div><IndianRupee size={16} /><strong>{fees}</strong><small>fee a year</small></div>}
      </div>

      <div className={`oc-group oc-lead${lead.mine ? ' is-mine' : ''}`}>
        <div className="oc-head">
          {lead.mine ? <Sparkles size={16} /> : <GraduationCap size={16} />}
          <span><strong>{lead.title}</strong><small>{lead.mine ? `${lead.sub} · ${plural(lead.list.length, 'course')}` : lead.sub}</small></span>
        </div>
        <div className="oc-rows">{leadShown.map((c, i) => <CourseRow key={i} c={c} />)}</div>
        {!all && !small && lead.list.length > FIRST_SHOWN && (
          <button className="link small oc-more" onClick={() => setLeadMore(!leadMore)}>{leadMore ? 'Show fewer' : `Show ${plural(lead.list.length - FIRST_SHOWN, 'more course')}`}</button>
        )}
      </div>

      {rest.map(([g, courses]) => {
        const isOpen = all || small || open.has(g);
        return (
          <div key={g} className={`oc-group${isOpen ? ' is-open' : ''}`}>
            {all || small ? (
              <div className="oc-head"><GraduationCap size={16} /><span><strong>{g}</strong></span><span className="oc-count">{courses.length}</span></div>
            ) : (
              <button className="oc-head oc-toggle" aria-expanded={isOpen} onClick={() => toggle(g)}>
                <GraduationCap size={16} />
                <span><strong>{g}</strong></span>
                <span className="oc-count">{courses.length}</span>
                <ChevronDown size={16} className={`oc-caret${isOpen ? ' up' : ''}`} />
              </button>
            )}
            {isOpen && <div className="oc-rows">{courses.map((c, i) => <CourseRow key={i} c={c} />)}</div>}
          </div>
        );
      })}

      {!small && (
        <button className="btn btn-soft btn-block oc-all" onClick={() => { setAll(!all); setOpen(new Set()); setLeadMore(false); }}>
          {all ? 'Show fewer courses' : `Show all ${list.length.toLocaleString('en-IN')} courses`}
        </button>
      )}
      <p className="fine">Figures marked Official come from the college, its regulator or its counselling body. The rest come from course listing sites, so check them with the college. Each figure is for the latest year we found.</p>
    </Section>
  );
}

/** One course: the name in bold, then seats, fee and length as small chips. */
function CourseRow({ c }: { c: OfferedCourse }) {
  const seats = seatsChip(c);
  const fee = feeChipText(c);
  const off = <span className="oc-off"><Check size={10} strokeWidth={3} /> Official</span>;
  return (
    <div className="oc-row">
      <strong className="oc-name">{c.n}</strong>
      <div className="oc-chips">
        {seats && <span className="oc-chip oc-seats"><Users size={12} /> {seats}{c.sc === 'official' && off}</span>}
        {fee && <span className="oc-chip oc-fee">{fee}{c.fc === 'official' && off}</span>}
        {c.y ? <span className="oc-chip oc-yrs">{fmtYears(c.y)} years</span> : null}
        {!seats && !fee && <small className="muted">Seats and fees not listed yet</small>}
      </div>
    </div>
  );
}
