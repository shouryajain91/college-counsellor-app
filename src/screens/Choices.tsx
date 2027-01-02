// The choice-filling list for one counselling route: an ordered list of college and branch options, Reach first, Safe last.
import { WomenSign } from '../components/WomenSign';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, ListOrdered, Plus, RefreshCw, Search, Share2, X } from 'lucide-react';
import { ChanceBadge, Empty, Section, TopBar, useNav } from '../components/ui';
import { OtherBranchNote } from '../components/OtherBranch';
import { HomeStateAsk } from '../components/HomeStateAsk';
import { routeHomeState, shouldAskState } from '../lib/homeStates';
import { collegeById, data } from '../lib/data';
import { homeStates } from '../lib/predict';
import { choicesText, cutToChoice, insertChoice, moveChoice, routeCuts, routesWithScore, startRoute, suggestChoices, type Choice, type ChoiceList } from '../lib/compare';
import { fmtNum, todayISO } from '../lib/format';
import { loadRouteCourses } from '../lib/live';
import { matchesCollege, shortName } from '../lib/names';
import { canUse } from '../lib/plan';
import { askHere } from '../lib/askHere';
import { setState, useStore } from '../lib/store';
import { openWhatsApp } from '../lib/share';
import { ScoreSheet, sheetExams } from './ScoreSheet';
import type { Category } from '../lib/types';
import { useKept } from '../lib/visit';

export function Choices() {
  const nav = useNav();
  const s = useStore((x) => x);
  const p = s.profile!;
  const routes = useMemo(() => routesWithScore(p), [p]);
  const saved = s.choices;
  // Worked out again when a score comes in on this page. It used to be set once, so a student who added a range here was left
  // with no route and a button that did nothing (Shourya, 2 Jan 2027: "the college list dont come").
  const [picked, setRoute] = useKept<string | null>('route', null);
  const start = useMemo(() => (saved && routes.includes(saved.route) ? saved.route : startRoute(p, routes)), [p, routes, saved?.route]); // eslint-disable-line react-hooks/exhaustive-deps
  const route = picked && routes.includes(picked) ? picked : start;
  const [wanted, setWanted] = useState(false), order = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useKept('q', '');
  const [scoreOpen, setScoreOpen] = useState(false);
  const predictorOn = canUse(s, 'predictor');
  const list = saved && saved.route === route ? saved : null;
  const rc = useMemo(() => (route ? routeCuts(p, route) : null), [p, route]);
  const save = (next: ChoiceList | null) => setState((x) => ({ ...x, choices: next ?? undefined }));
  const name = (id: number) => { const c = collegeById.get(id); return c ? shortName(c) : `College ${id}`; };

  const fullCuts = async (r: string) => {
    const first = routeCuts(p, r);
    const courses = await loadRouteCourses(r, first.k as Category);
    return courses.length ? routeCuts(p, r, courses) : first;
  };
  const build = async () => {
    if (!route) return;
    if (list && !window.confirm('Start a new list? This replaces your current order.')) return;
    setBusy(true);
    const items = suggestChoices(await fullCuts(route), s.shortlist, undefined, p.otherBranches !== 'hide');
    setBusy(false);
    save({ route, items, at: todayISO() });
    nav.toast(items.length ? `Made a list of ${items.length} options` : 'No options found for this route yet');
  };
  // The list they added the score for comes straight away, and into view.
  useEffect(() => {
    if (!wanted) return;
    setWanted(false);
    if (!route) { nav.toast('Pick a range or add your number to make your list'); return; }
    if (list) return;
    void build().then(() => setTimeout(() => order.current?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 60));
  }, [wanted]); // eslint-disable-line react-hooks/exhaustive-deps
  const update = (items: Choice[]) => list && save({ ...list, items, at: todayISO() });
  const hits = list && rc && q.trim().length >= 2
    ? [...rc.cuts.keys()].filter((id) => !list.items.some((x) => x.c === id)).map((id) => collegeById.get(id)).filter((c) => c != null && matchesCollege(c, q)).slice(0, 6)
    : [];
  const addOne = (id: number) => {
    if (!list || !rc) return;
    update(insertChoice(list.items, cutToChoice(rc, id, rc.cuts.get(id)!), rc.unit));
    setQ('');
    nav.toast(`Added ${name(id)}`);
  };
  const others = list ? list.items.filter((x) => x.o).length : 0;
  const branch = rc?.branch ?? 'your picked branch';
  // The student's answer holds for both lists. Leaving out takes those options off this list; keeping brings back the ones
  // the list would suggest, each where the usual order puts it.
  const setOthers = async (v: 'keep' | 'hide') => {
    setState((x) => ({ ...x, profile: x.profile ? { ...x.profile, otherBranches: v } : x.profile }));
    if (!list || !route) return;
    if (v === 'hide') {
      if (others) { update(list.items.filter((x) => !x.o)); nav.toast(`Left out ${others} option${others === 1 ? '' : 's'} in other branches`); }
      return;
    }
    setBusy(true);
    const rcFull = await fullCuts(route);
    setBusy(false);
    const back = suggestChoices(rcFull, [], undefined, true).filter((x) => x.o && !list.items.some((y) => y.c === x.c));
    update(back.reduce((items, x) => insertChoice(items, x, rcFull.unit), list.items));
    nav.toast(back.length ? `Added ${back.length} option${back.length === 1 ? '' : 's'} in other branches` : 'Other branches are shown again');
  };
  const routeState = route ? routeHomeState(route) : null;
  const emptyWhy = !rc || rc.cuts.size === 0
    ? `None of ${route}'s seats in the app's data are open to you yet.${routeState && !homeStates(p).includes(routeState) ? ` Most of them are for ${routeState} students.` : ''} Search below to add colleges.`
    : `No college on ${route} is within reach of your number. Search below to add colleges.`;
  const older = route ? data.cutoffs.find((r) => r.r === route && r.y) : undefined;
  const text = list ? choicesText(list, name) : '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); nav.toast('Copied your list'); } catch { nav.toast('Could not copy on this phone'); }
  };

  return (
    <>
      <TopBar title="Choice-filling list" sub={list ? `${list.items.length} options for ${list.route}` : 'Your ordered list for counselling'} back />
      <div className="page">
        {routes.length === 0 ? (
          <Empty icon={<ListOrdered size={28} />}>
            Your list is built from your rank or score, so add it first. Your expected score is fine. You stay on this page.
            <br /><button className="btn btn-primary" onClick={() => sheetExams(p).length ? setScoreOpen(true)
              : askHere({ ids: ['exams'], then: () => setScoreOpen(true) })}>Add my score</button>
          </Empty>
        ) : (
          <>
            <div className="card choice-help">
              <strong>How choice filling works</strong>
              <ul>
                <li>Add more options. A longer list makes it less likely you're left without a seat.</li>
                <li>Put them in the order you'd want them, not by your chance. You get the highest one you qualify for.</li>
                <li>Keep a few safe options at the end.</li>
              </ul>
            </div>

            {routes.length > 1 && (
              <div className="chips">{routes.map((r) => <button key={r} className={`chip${r === route ? ' chip-on' : ''}`} onClick={() => setRoute(r)}>{r}</button>)}</div>
            )}

            {route && (() => { const st = routeHomeState(route); return shouldAskState(p, st) ? <HomeStateAsk state={st} via={route} /> : null; })()}

            {!list && (
              <button className="btn btn-primary btn-block" disabled={busy} onClick={build}>
                <ListOrdered size={17} /> {busy ? 'Making your list…' : `Make my ${route} list`}
              </button>
            )}

            <div ref={order} style={{ scrollMarginTop: 84, marginBottom: -12 }} />
            {list && <OtherBranchNote count={others} branch={branch} setting={p.otherBranches} busy={busy} what="option" onSet={setOthers} />}

            {list && (
              <Section title="Your order" action={<button className="link" disabled={busy} onClick={build}><RefreshCw size={14} /> Start again</button>}>
                {!predictorOn && <p className="muted small">Premium shows the chance for each option.</p>}
                {list.items.length === 0 && <p className="muted small">{emptyWhy}</p>}
                {list.items.map((x, i) => (
                  <div className={`card choice-row${x.o ? ' choice-other' : ''}`} key={x.c}>
                    <div className="choice-top">
                      <span className="choice-no">{i + 1}</span>
                      <button className="choice-main" onClick={() => nav.push({ name: 'college', id: x.c })}>
                        <strong>{name(x.c)}</strong>
                        <small className="muted">{x.o && <span className="tag-other">Other branch</span>}{x.course}{x.v != null ? (x.e ? ` · estimated about ${fmtNum(x.v)}, none published` : ` · closed at ${fmtNum(x.v)}`) : ''}</small>
                      </button>
                    </div>
                    <div className="choice-foot">
                    {predictorOn && x.chance ? <ChanceBadge chance={x.chance} estimated={!!x.e} /> : <span />}
                    <span className="choice-btns">
                      <button className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => update(moveChoice(list.items, i, -1))}><ArrowUp size={16} /></button>
                      <button className="icon-btn" aria-label="Move down" disabled={i === list.items.length - 1} onClick={() => update(moveChoice(list.items, i, 1))}><ArrowDown size={16} /></button>
                      <button className="icon-btn" aria-label={`Remove ${name(x.c)}`} onClick={() => update(list.items.filter((y) => y.c !== x.c))}><X size={16} /></button>
                    </span>
                    </div>
                  </div>
                ))}
                <div className="search-box"><Search size={16} /><input type="search" value={q} placeholder="Add a college" onChange={(e) => setQ(e.target.value)} /></div>
                {hits.map((c) => (
                  <button key={c!.id} className="card card-btn row-card" onClick={() => addOne(c!.id)}>
                    <div className="college-top"><strong>{shortName(c!)}<WomenSign c={c!} /></strong><Plus size={16} /></div>
                    <small className="muted">{rc!.cuts.get(c!.id)!.o && <span className="tag-other">Other branch</span>}{rc!.cuts.get(c!.id)!.course} · {c!.city}</small>
                  </button>
                ))}
                {q.trim().length >= 2 && hits.length === 0 && <p className="muted small">No other college on {route} matches "{q}".</p>}
                {list.items.length > 0 && (
                  <div className="row-btns share-btn">
                    <button className="btn btn-soft" onClick={copy}><Copy size={17} /> Copy list</button>
                    <button className="btn btn-soft" onClick={() => openWhatsApp(text)}><Share2 size={17} /> Send on WhatsApp</button>
                  </div>
                )}
              </Section>
            )}
            <p className="fine">Closing numbers are last year's, for your category and picked branch, or for another branch where it is marked.{older ? ` Some ${route} seats use ${older.y} numbers, the latest published for them.` : ''} Fill the same order on the official counselling site; this list is a plan, not your submission.</p>
          </>
        )}
      </div>
      <ScoreSheet open={scoreOpen} onClose={() => setScoreOpen(false)} title="Add your score to make your list" save="Make my list" onSaved={() => setWanted(true)} />
    </>
  );
}
