// Your saved colleges and your exams in one place, with add and remove.
import { WomenSign } from '../components/WomenSign';
import { useState } from 'react';
import { BellRing, BellOff, Columns3, Heart, ListOrdered, Plus, Search, Share2, X } from 'lucide-react';
import { openWhatsApp, payloadFor, shareText } from '../lib/share';
import { ChanceBadge, Chip, Empty, Section, TopBar, useNav } from '../components/ui';
import { collegeById, data } from '../lib/data';
import { followOff, followOn, toggleScheme, toggleShortlist } from '../lib/follow';
import { shortName } from '../lib/names';
import { roundTag } from '../lib/scholarships';
import { joinYear } from '../lib/season';
import { plainName } from '../lib/aidLead';
import { predictCollege } from '../lib/predict';
import { defaultStatus } from '../lib/scores';
import { setState, useStore } from '../lib/store';
import { ApplicationSheet } from '../components/ApplicationSheet';
import { ExamStageSheet } from '../components/ExamStageSheet';
import { examsForCollege } from '../lib/notify';
import { appStatusInfo, applicationsList, stageOf, stageShort } from '../lib/progress';
import { streamInfo, streamOf } from '../lib/streams';

export function Saved() {
  const nav = useNav();
  const s = useStore((x) => x);
  const p = s.profile!;
  const [adding, setAdding] = useState(false);
  const [appOpen, setAppOpen] = useState<number | null>(null);
  const [stageOpen, setStageOpen] = useState<string | null>(null);
  const apps = applicationsList(p);
  const colleges = s.shortlist.map((id) => collegeById.get(id)).filter((c) => c != null);
  const schemes = (p.schemes ?? []).map((id) => data.scholarships.find((x) => x.id === id)).filter((x) => x != null);
  const exams = Object.keys(p.scores);
  const info = streamInfo(streamOf(p));
  const removeExam = (e: string) => {
    setState((x) => {
      const scores = { ...x.profile!.scores };
      delete scores[e];
      return { ...x, profile: { ...x.profile!, scores } };
    });
    followOff('exams', e);
    nav.toast(`Removed ${e}. Its alerts are off and your matches are updated.`);
  };
  // adding an exam here also turns on its alerts (Shourya 15 Dec 2026)
  const addExam = (e: string) => {
    setState((x) => ({ ...x, profile: { ...x.profile!, scores: { ...x.profile!.scores, [e]: { status: defaultStatus(e) } }, notTaking: (x.profile!.notTaking ?? []).filter((n) => n !== e) } }));
    nav.toast(followOn('exams', e) === 'limit' ? `Added ${e}. Your free alerts are used up, so alerts for it are off.` : `Added ${e}. You will get its alerts.`);
  };
  const bell = (on: boolean) => on
    ? <BellRing size={14} className="slim-bell on" aria-label="Getting alerts" />
    : <BellOff size={14} className="slim-bell" aria-label="No alerts" />;

  return (
    <>
      <TopBar title="My colleges and exams" back />
      <div className="page">
        <Section title={`My applications (${apps.length})`}>
          {apps.length === 0 && <p className="muted small">Applied somewhere, or planning to? Open the college and tap "Yes, I've applied" in its Admissions tab, or tap Applied? on a shortlisted college below. We then stop its form reminders and keep its next steps here.</p>}
          {apps.length > 0 && (
            <div className="card slim-list">
              {apps.map((a) => {
                const c = collegeById.get(a.c)!;
                const info = appStatusInfo(a.status);
                return (
                  <div className="slim-row" key={a.c}>
                    <button className="slim-main pg-app-main" onClick={() => nav.push({ name: 'college', id: a.c })}>
                      <strong>{shortName(c)}<WomenSign c={c} /></strong>
                      <small className="muted">{[a.via ? (a.via === 'own' ? 'Own form' : a.via) : null, a.course].filter(Boolean).join(' · ') || c.city}</small>
                    </button>
                    <button className={`badge b-${info.tone} pg-pill pg-pill-btn`} aria-label={`${info.label}. Tap to change`} onClick={() => setAppOpen(a.c)}>{info.short}</button>
                  </div>
                );
              })}
            </div>
          )}
        </Section>

        <Section title={`Shortlisted colleges (${colleges.length})`} action={<button className="link" onClick={() => nav.tab({ name: 'colleges', mode: 'explore' })}><Search size={14} /> Find more</button>}>
          {colleges.length === 0 && <Empty icon={<Heart size={28} />}>Tap the heart on any college to keep it here.</Empty>}
          {colleges.length > 0 && (
            <div className="card slim-list">
              {colleges.map((c) => {
                const pred = predictCollege(p, c.id);
                return (
                  <div className="slim-row" key={c.id}>
                    <button className="slim-main" onClick={() => nav.push({ name: 'college', id: c.id })}>
                      <strong>{shortName(c)}<WomenSign c={c} /></strong>
                      <small className="muted">{c.city}</small>
                    </button>
                    {bell(s.follows.colleges.includes(c.id))}
                    {pred && <ChanceBadge chance={pred.chance} estimated={!!pred.estimated} />}
                    {!apps.some((a) => a.c === c.id) && <button className="pg-ask" onClick={() => setAppOpen(c.id)}>Applied?</button>}
                    <button className="slim-x" aria-label={`Remove ${shortName(c)}`} onClick={() => { toggleShortlist(c.id); nav.toast(`Removed ${shortName(c)}. Its alerts are off.`); }}><X size={16} /></button>
                  </div>
                );
              })}
            </div>
          )}
          {colleges.length > 0 && (
            <button className="btn btn-soft btn-block share-btn" onClick={() => openWhatsApp(shareText(payloadFor(s, { list: colleges, exams })))}><Share2 size={17} /> Share this list on WhatsApp</button>
          )}
          <div className="row-btns share-btn">
            <button className="btn btn-soft" onClick={() => nav.push({ name: 'compare' })}><Columns3 size={17} /> Compare</button>
            <button className="btn btn-soft" onClick={() => nav.push({ name: 'choices' })}><ListOrdered size={17} /> Choice list</button>
          </div>
        </Section>

        {schemes.length > 0 && (
          <Section title={`Saved scholarships (${schemes.length})`} action={<button className="link" onClick={() => nav.push({ name: 'scholarships' })}><Search size={14} /> Find more</button>}>
            <div className="card slim-list">
              {schemes.map((x) => (
                <div className="slim-row" key={x.id}>
                  <button className="slim-main" onClick={() => nav.push({ name: 'scholarships', scheme: x.id, from: 'saved' })}>
                    <strong>{plainName(x)}</strong>
                    <small className="muted">{roundTag(x, new Date(), joinYear(p)).text}</small>
                  </button>
                  {bell((s.follows.scholarships ?? []).includes(x.id))}
                  <button className="slim-x" aria-label={`Remove ${plainName(x)}`} onClick={() => { toggleScheme(x); nav.toast(`Removed ${plainName(x)}. Its alerts are off.`); }}><X size={16} /></button>
                </div>
              ))}
            </div>
          </Section>
        )}

        <Section title={`Your exams (${exams.length})`} action={<button className="link" onClick={() => setAdding(!adding)}><Plus size={14} /> {adding ? 'Done' : 'Add'}</button>}>
          {exams.length > 0 && (
            <div className="card slim-list">
              {exams.map((e) => (
                <div className="slim-row" key={e}>
                  <button className="slim-main" onClick={() => nav.push({ name: 'exam', exam: e })}>
                    <strong>{e}</strong>
                  </button>
                  <button className={`pg-stage${stageOf(p.scores[e]) ? ' set' : ''}`} aria-label={`${e}: ${stageShort(stageOf(p.scores[e]))}. Tap to change`} onClick={() => setStageOpen(e)}>{stageShort(stageOf(p.scores[e]))}</button>
                  {bell(s.follows.exams.includes(e))}
                  <button className="slim-x" aria-label={`Remove ${e}`} onClick={() => removeExam(e)}><X size={16} /></button>
                </div>
              ))}
            </div>
          )}
          {exams.length > 0 && <p className="fine">Tap the label beside an exam to say where you are with it: planning, registered, written or result out. Form reminders stop once you've registered.</p>}
          {adding && info.groups.map(([g, list]) => {
            const rest = list.filter((e) => !exams.includes(e));
            if (!rest.length) return null;
            return (
              <div key={g}>
                <h3 className="group-label">{g}</h3>
                <div className="chips">{rest.map((e) => <Chip key={e} label={e} onClick={() => addExam(e)} />)}</div>
              </div>
            );
          })}
        </Section>
      </div>
      {appOpen != null && <ApplicationSheet cid={appOpen} open onClose={() => setAppOpen(null)} ways={[...examsForCollege(appOpen), 'own']} />}
      {stageOpen && <ExamStageSheet exam={stageOpen} open onClose={() => setStageOpen(null)} />}
    </>
  );
}
