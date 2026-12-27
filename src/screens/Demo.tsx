import { useState } from 'react';
import { ArrowRight, Bell, MessageCircle, Search, UserRound, Wallet } from 'lucide-react';
import { ChanceBadge } from '../components/ui';
import { collegeById, data } from '../lib/data';
import { fmtShort, fmtNum, todayISO } from '../lib/format';
import { examTimeline } from '../lib/notify';
import { usePremiumOpen } from '../lib/openAccess';
import { chanceFor } from '../lib/predict';
import { hostOf } from '../lib/sources';
import { useStore } from '../lib/store';
import type { Chance } from '../lib/types';

/** The example student every demo slide is about. */
export const DEMO_RANK = 20000;
const DEMO_ROUTE = 'JoSAA (NIT/IIIT/GFTI)';

/** Three real colleges from the app's data, one Safe, one Good and one Stretch for a JEE Main rank of 20,000 (General). */
export function demoColleges(): { name: string; closing: number; chance: Chance }[] {
  const out: { name: string; closing: number; chance: Chance }[] = [];
  for (const want of ['Safe', 'Good', 'Reach'] as Chance[]) {
    const row = data.cutoffs
      .filter((c) => c.r === DEMO_ROUTE && c.k === 'OPEN' && (c.q === 'O' || c.q === 'A') && chanceFor('rank', DEMO_RANK, c.a) === want && collegeById.get(c.c))
      .sort((a, b) => (collegeById.get(a.c)!.nirf ?? 999) - (collegeById.get(b.c)!.nirf ?? 999))
      .find((c) => !out.some((o) => o.name === collegeById.get(c.c)!.name));
    if (row) out.push({ name: collegeById.get(row.c)!.name, closing: row.a, chance: want });
  }
  return out;
}

/** The next real date in the app for JEE Main (or any exam), with its source. */
export function demoDate(today = todayISO()) {
  const exams = ['JEE Main', ...data.exams.map((e) => e.name)];
  for (const exam of exams) {
    const next = examTimeline(exam).find((i) => i.date >= today);
    if (next) return next;
  }
  return null;
}

const SLIDES = ['you', 'colleges', 'dates', 'help'] as const;

export function Demo({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const trialDays = useStore((x) => x.settings.trialDays);
  const open = usePremiumOpen();
  const slide = SLIDES[i];
  const last = i === SLIDES.length - 1;
  const cols = slide === 'colleges' ? demoColleges() : [];
  const date = slide === 'dates' ? demoDate() : null;

  return (
    <div className="wizard demo">
      <div className="wizard-top">
        <span className="demo-tag">How it works · {i + 1} of {SLIDES.length}</span>
        <button className="btn btn-ghost btn-sm" onClick={onDone}>Skip</button>
      </div>
      <div className="wizard-body" key={slide}>
        {slide === 'you' && (
          <>
            <h1 className="q-title">You answer a few short questions</h1>
            <p className="muted">Three quick screens, mostly taps. Here's Aarav as an example.</p>
            <div className="demo-card">
              <div className="demo-head"><span className="demo-ic"><UserRound size={18} /></span><strong>Aarav</strong></div>
              <div className="chips static">
                {['Class 12', 'Engineering', 'Delhi', 'General', 'JEE Main'].map((t) => <span key={t} className="chip chip-on">{t}</span>)}
              </div>
            </div>
          </>
        )}
        {slide === 'colleges' && (
          <>
            <h1 className="q-title">You see where you can get in</h1>
            <p className="muted">Every college is checked against last year's closing ranks. Once Aarav adds a JEE Main rank of {fmtNum(DEMO_RANK)}:</p>
            <div className="demo-card">
              <div className="demo-head"><span className="demo-ic"><Search size={18} /></span><strong>Aarav's colleges</strong></div>
              {cols.length ? cols.map((c) => (
                <div key={c.name} className="demo-row">
                  <div><strong>{c.name}</strong><small className="muted">Its last branch closed at rank {fmtNum(c.closing)} last year</small></div>
                  <ChanceBadge chance={c.chance} />
                </div>
              )) : <p className="muted small">Colleges sorted into strong, good and stretch chances, with the reason for each.</p>}
            </div>
            <p className="fine">Real colleges and last year's JoSAA closing ranks, General category.</p>
          </>
        )}
        {slide === 'dates' && (
          <>
            <h1 className="q-title">You never miss a date</h1>
            <p className="muted">We remind you before every application deadline, exam day, result and counselling round of your exams, on your phone and on WhatsApp if you want.</p>
            <div className="demo-card">
              <div className="demo-head"><span className="demo-ic"><Bell size={18} /></span><strong>Next reminder</strong></div>
              {date ? (
                <div className="demo-row">
                  <div><strong>{date.title}</strong><small className="muted">{fmtShort(date.date)}{date.source ? ` · Source: ${hostOf(date.source)}` : ''}</small></div>
                </div>
              ) : <p className="muted small">Each reminder links to the official page it comes from.</p>}
            </div>
          </>
        )}
        {slide === 'help' && (
          <>
            <h1 className="q-title">You get scholarships and a counsellor</h1>
            <div className="demo-card">
              <div className="demo-head"><span className="demo-ic"><Wallet size={18} /></span><strong>Scholarships</strong></div>
              <p className="small">We check {data.scholarships.length} scholarships and show the ones you qualify for, with how much each pays.</p>
            </div>
            <div className="demo-card">
              <div className="demo-head"><span className="demo-ic"><MessageCircle size={18} /></span><strong>Counsellor</strong></div>
              <p className="demo-bubble me">Which NITs can I get Computer Science at?</p>
              <p className="demo-bubble">Here are the NITs where Computer Science closed after your rank last year, and the ones that are a stretch.</p>
            </div>
            <p className="fine">{open ? 'Everything is free right now.' : `Everything is free for ${trialDays} days.`}</p>
          </>
        )}
      </div>
      <div className="wizard-foot">
        <div className="demo-dots">{SLIDES.map((s, k) => <i key={s} className={k === i ? 'on' : ''} />)}</div>
        <button className="btn btn-primary btn-lg grow" onClick={() => (last ? onDone() : setI(i + 1))}>
          {last ? <>Start my profile <ArrowRight size={18} /></> : <>Next <ArrowRight size={18} /></>}
        </button>
      </div>
    </div>
  );
}
