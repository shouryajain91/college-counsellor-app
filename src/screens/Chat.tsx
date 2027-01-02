import { closedToViewer } from '../lib/women';
import { WomenSign } from '../components/WomenSign';
import { feeChip } from '../lib/fees';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useKept, useVisit } from '../lib/visit';
import { aboutName, aboutReply, startersFor } from '../lib/aboutChat';
import { ChevronRight, GraduationCap, Info, MessageCircle, SendHorizontal, Sparkles, X } from 'lucide-react';
import { ChanceBadge, LockCard, TopBar, useNav } from '../components/ui';
import { collegeById, examByName } from '../lib/data';
import { reply, starters } from '../lib/chat';
import { aiAskLive, aiClear, aiHistory, aiLink, aiRegister, aiStatus, FALLBACK_TEXT, type AiAccount, type AiAnswer, type ChatAbout, type ChatCollege, type FallbackWhy } from '../lib/ai';
import { dayLine, fromServer, mergeChat } from '../lib/chatHistory';
import { openWhatsApp } from '../lib/share';
import { App as CapApp } from '@capacitor/app';
import { ensureColleges } from '../lib/live';
import { pageOf } from '../lib/joined';
import { PHONE_QUESTION, validPhone } from './questions';
import { EditSheet } from '../components/EditSheet';
import { hello } from '../lib/start';
import { aidResult, mainAsks } from '../lib/aidAsk';
import { askHere } from '../lib/askHere';
import { hasNumber } from '../lib/scores';
import { sheetExams } from './ScoreSheet';
import { uid } from '../lib/format';
import { canUse, consume, planStatus } from '../lib/plan';
import { predictCollege } from '../lib/predict';
import { getState, setState, useStore } from '../lib/store';
import type { ChatMsg, ChatOpen, Profile } from '../lib/types';
import { shortName } from '../lib/names';
import { TYPING_TICK_MS, typingPieces, typingStep } from '../lib/typing';

/** Shows a counsellor reply word by word, as if it is being typed. */
function Typed({ text, onStep, onDone }: { text: string; onStep: () => void; onDone: () => void }) {
  const pieces = useMemo(() => typingPieces(text), [text]);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= pieces.length) { onDone(); return; }
    const t = setTimeout(() => { setN(Math.min(pieces.length, n + typingStep(pieces.length))); onStep(); }, TYPING_TICK_MS);
    return () => clearTimeout(t);
  }, [n, pieces, onStep, onDone]);
  return <span className="pre">{pieces.slice(0, n).join('')}<span className="caret" aria-hidden /></span>;
}



/** A message from the online counsellor, with the college cards and screen buttons it offers. */
function botFromServer(a: Extract<AiAnswer, { kind: 'ok' }>): ChatMsg {
  const ids = (a.colleges ?? []).map((c) => c.id);
  return {
    id: uid(), from: 'bot', text: a.text, at: new Date().toISOString(), chips: a.chips.length ? a.chips : undefined,
    ...(ids.length ? { colleges: ids, collegeNames: Object.fromEntries((a.colleges ?? []).map((c) => [c.id, c.name])) } : {}),
    ...(a.open?.length ? { open: a.open } : {}),
  };
}

/** Of several colleges under an answer, the ones this student can join. One they asked about by name stays, with its sign. */
const suitable = (ids: number[]): number[] => (ids.length < 2 ? ids : ids.filter((id) => { const c = collegeById.get(id); return !c || !closedToViewer(c); }));

export function Chat({ prompt, ask, from, college, exam }: { prompt?: string; ask?: string; from?: 'alerts'; college?: ChatCollege; exam?: string }) {
  // The college or exam this chat was opened about, sent with every question until the student clears it. It belongs to
  // this opening of the chat: coming in from anywhere else starts with none (Shourya, 30 Dec).
  const [about, setAbout] = useKept<ChatAbout | null>('about', college ?? (exam ? { exam } : null));
  const { back: returned } = useVisit();
  const nav = useNav();
  const s = useStore((x) => x);
  const st = planStatus(s);
  const [text, setText] = useKept('text', prompt ?? '');
  const [pending, setPending] = useState<Partial<Profile> | null>(null);
  const [server, setServer] = useState<'on' | 'off' | 'offline' | 'checking'>('checking');
  const [busy, setBusy] = useState(false);
  // The reply being typed out right now. Not saved, so a reopened chat shows every reply in full.
  const [typing, setTyping] = useState<string | null>(null);
  // The online counsellor's words so far, while it is still writing its answer.
  const [liveText, setLiveText] = useState<string | null>(null);
  // The chat keeps to its newest message, unless the student has scrolled up to read, or came back to a spot in it
  // (a college card they opened): new words never pull them away from there.
  const follow = useRef(!returned);
  const toEnd = useRef(() => { if (follow.current) window.scrollTo(0, document.documentElement.scrollHeight); }).current;
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Only moving up stops it: a page that grows (an answer, a note at the top) leaves the end further away by itself.
    let was = window.scrollY;
    const near = () => {
      const y = window.scrollY, gap = document.documentElement.scrollHeight - y - window.innerHeight;
      if (gap < 80) follow.current = true; else if (y < was - 2) follow.current = false;
      was = y;
    };
    window.addEventListener('scroll', near, { passive: true });
    const grows = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(toEnd);
    if (box.current) grows?.observe(box.current);
    return () => { window.removeEventListener('scroll', near); grows?.disconnect(); };
  }, []);
  const doneTyping = useRef(() => setTyping(null)).current;
  const allowed = canUse(s, 'chat');
  const showChances = canUse(s, 'predictor');
  const STARTERS = starters(s.profile);

  useEffect(() => { toEnd(); }, [s.chat.length, s.chatServer?.length, busy, liveText, toEnd]);
  useEffect(() => { let on = true; aiStatus().then((r) => on && setServer(r)); return () => { on = false; }; }, []);
  // The whole chat with us from the server (WhatsApp and website too, once the number is checked), read when the chat
  // opens and when the app comes back to the front (after sending the WhatsApp check, for one). Kept for offline.
  const [linking, setLinking] = useState(false);
  // The number is asked for in a sheet over the chat, so the student never leaves it.
  const [addPhone, setAddPhone] = useState(false);
  const loadHistory = useRef(async () => {
    const now = getState();
    const a = typeof now.ai === 'object' ? now.ai : now.account ?? null;
    if (!a) return;
    const h = await aiHistory(a);
    if (!h) return;
    setState((x) => ({ ...x, chatServer: fromServer(h.messages), chatLinked: h.linked, chatCanLink: h.canLink }));
    if (h.linked) setLinking(false);
  }).current;
  useEffect(() => {
    void loadHistory();
    const sub = CapApp.addListener('resume', () => { void loadHistory(); });
    const vis = () => { if (document.visibilityState === 'visible') void loadHistory(); };
    document.addEventListener('visibilitychange', vis);
    return () => { void sub.then((h) => h.remove()); document.removeEventListener('visibilitychange', vis); };
  }, [loadHistory]);
  const shown = useMemo(() => mergeChat(s.chat, s.chatServer, s.chatClearedAt), [s.chat, s.chatServer, s.chatClearedAt]);
  // The online counsellor (the same one as on WhatsApp and the website) uses the student's record on the server.
  const acct: AiAccount | null = typeof s.ai === 'object' ? s.ai : s.account ?? null;
  const hasPhone = validPhone(s.profile?.phone);
  // Why answers would come from the app's own data right now, shown pinned at the top of the chat.
  const lastBot = [...s.chat].reverse().find((m) => m.from === 'bot');
  // The WhatsApp check: WhatsApp opens with a plain line typed in, to our number; sending it from this number proves it is
  // theirs, and their WhatsApp and website chats then show here. No code (Shourya, 30 Dec). While it is on its way the
  // chat keeps looking, so the messages appear without another tap.
  useEffect(() => {
    if (!linking) return;
    let n = 0;
    const t = setInterval(() => { if (++n > 40) clearInterval(t); else if (document.visibilityState === 'visible') void loadHistory(); }, 3000);
    return () => clearInterval(t);
  }, [linking, loadHistory]);
  const startCheck = async () => {
    if (!acct) return;
    const l = await aiLink(acct);
    if (!l) { nav.toast("Couldn't start the check right now. Try again in a minute."); return; }
    setLinking(true);
    openWhatsApp(l.text, l.number);
  };
  const offerCheck = !!acct && s.chatCanLink === true && s.chatLinked === false && !s.chatLinkHidden;
  const why: FallbackWhy | null = !acct && !hasPhone ? 'nophone' : server === 'off' || server === 'offline' ? server : lastBot?.fallback ?? null;

  const aboutRef = useRef(about);
  aboutRef.current = about;
  const send = (raw: string) => {
    const msg = raw.trim();
    if (!msg) return;
    if (msg === 'Save these details' && pending) {
      setState((x) => ({ ...x, profile: { ...x.profile!, ...pending } }));
      setPending(null);
      nav.toast('Saved to your profile');
      return;
    }
    if (msg === 'Add income and marks') { const ids = mainAsks(getState().profile!); askHere({ ids: ids.length ? ids : ['income', 'marks'], result: (x) => aidResult(x, null) }); return; }
    if (msg === 'Pick my exams') { askHere({ ids: ['exams'], then: () => nav.toast('Your exams are saved') }); return; }
    if (msg === 'Add my score') { const p = getState().profile!, e = sheetExams(p).filter((x) => !hasNumber(p.scores[x])); askHere({ ids: e.length ? e.slice(0, 1).map((x) => `score:${x}`) : ['exams'], then: () => nav.toast('Saved. Ask me again to see your chance') }); return; }
    if (msg === 'Open my profile') { nav.push({ name: 'profile' }); return; }
    if (msg === 'See all scholarships') { nav.tab({ name: 'scholarships' }); return; }
    const alertFor = msg.match(/^Alert me for (.+)$/);
    if (alertFor) { nav.push({ name: 'exam', exam: alertFor[1] }); return; }
    if (!canUse(getState(), 'chat') || busy) return;
    setTyping(null);
    const local = (fallback: FallbackWhy): ChatMsg => {
      const r = (aboutRef.current && aboutReply(msg, aboutRef.current, getState().profile)) || reply(msg, getState().profile, { shown: getState().chat.slice(-12).flatMap((m) => m.colleges ?? []) });
      if (r.learned && Object.keys(r.learned).length) setPending(r.learned);
      return { id: uid(), from: 'bot', text: r.text, at: new Date().toISOString(), colleges: r.colleges, chips: r.chips, fallback };
    };
    const add = (bot: ChatMsg[], typed = true) => {
      setState((x) => ({ ...x, chat: [...x.chat, ...bot].slice(-60) }));
      const lastNew = bot[bot.length - 1];
      if (typed && lastNew?.text) setTyping(lastNew.id);
    };
    const on = aboutRef.current ? { about: aboutName(aboutRef.current) } : {};
    follow.current = true;
    setState((x) => ({ ...consume(x, 'chats'), chat: [...x.chat, { id: uid(), from: 'me' as const, text: msg, at: new Date().toISOString(), ...on }].slice(-60) }));
    setText('');
    setBusy(true);
    let streamed = false;
    void askServer(msg, (t) => { streamed = true; setLiveText(t); }).then(async (a) => {
      // the colleges the answer talked about open from cards under it, so their data has to be on the phone
      if (a.kind === 'ok' && a.colleges?.length) await ensureColleges(a.colleges.map((c) => c.id));
      setBusy(false);
      setLiveText(null);
      // words already shown as they were written aren't typed out a second time
      if (a.kind === 'ok') { setServer('on'); add([botFromServer(a)], !streamed); }
      else if (a.kind === 'limited') add([{ id: uid(), from: 'bot', text: a.text, at: new Date().toISOString() }, local('limited')]);
      else { if (a.why === 'off' || a.why === 'offline') setServer(a.why); add([local(a.why)]); }
    });
  };

  // A question the counsellor suggested on another page is asked once, as the chat opens.
  const [asked, setAsked] = useKept('asked', false);
  useEffect(() => { if (ask && !asked) { setAsked(true); send(ask); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Asks the online counsellor, signing the student up first with their profile's number. Re-signs up once if the server lost the record. */
  const askServer = async (msg: string, onWords: (t: string) => void): Promise<Exclude<AiAnswer, { kind: 'signup' }>> => {
    const now = getState();
    let a: AiAccount | null = typeof now.ai === 'object' ? now.ai : now.account ?? null;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (!a) {
        const r = await aiRegister(now.profile?.name.trim() || 'Student', now.profile?.phone ?? '');
        if (typeof r === 'string') return { kind: 'fail', why: r };
        a = r;
        const acctNew = r;
        setState((x) => ({ ...x, ai: acctNew }));
      }
      const ans = await aiAskLive(a, msg, getState().profile, onWords, aboutRef.current);
      if (ans.kind !== 'signup') return ans;
      a = null;
      setState((x) => ({ ...x, ai: undefined, account: undefined, alertsSynced: undefined }));
    }
    return { kind: 'fail', why: 'error' };
  };

  /** Opens a screen the answer offered; Back, or the action there, brings the student back to this chat. */
  const openScreen = (o: ChatOpen) => {
    if (o.kind === 'exam') nav.push(o.name && examByName.has(o.name) ? { name: 'exam', exam: o.name, from: 'chat' } : { name: 'exams' });
    else if (o.kind === 'colleges') nav.push({ name: 'colleges', mode: 'foryou', from: 'chat' });
    else nav.push({ name: 'scholarships', from: 'chat' });
  };
  const openCollege = async (id: number) => {
    const at = pageOf(id);
    if (!collegeById.has(at)) await ensureColleges([at]);
    if (collegeById.has(at)) nav.push({ name: 'college', id: at, from: 'chat' });
    else nav.toast("That college's page needs the internet. Try again when you're online.");
  };

  const last = shown[shown.length - 1];
  return (
    <>
      <TopBar title="Counsellor" back={from === 'alerts' || !!college || !!exam} sub={why ? "Simple answers from the app's own data" : 'Same counsellor as WhatsApp and the website'} right={shown.length ? <button className="link" onClick={() => { if (acct) aiClear(acct); setState((x) => ({ ...x, chat: [], chatClearedAt: new Date().toISOString() })); }}>Clear</button> : null} />
      <div ref={box} className="page chat">
        {why && (
          <div className="chat-fallback" role="status">
            <Info size={16} />
            <span>{FALLBACK_TEXT[why]}</span>
            {why === 'nophone' && <button className="btn btn-soft btn-sm" onClick={() => setAddPhone(true)}>Add number</button>}
          </div>
        )}
        {offerCheck && (
          <div className="chat-link" role="note">
            <MessageCircle size={18} />
            <div>
              <strong>{linking ? 'Pressed send on WhatsApp?' : 'See your WhatsApp and website chats here too'}</strong>
              <p>{linking
                ? 'Your chats show up here by themselves in a few seconds.'
                : 'WhatsApp opens with a message to us already typed. Press send and come back: that shows this number is yours. You do it once.'}</p>
              <div className="row">
                {linking
                  ? <><button className="btn btn-soft btn-sm" onClick={() => void loadHistory()}>Show my chats</button><button className="link" onClick={() => void startCheck()}>Open WhatsApp again</button></>
                  : <><button className="btn btn-primary btn-sm" onClick={() => void startCheck()}>Verify on WhatsApp</button><button className="link" onClick={() => setState((x) => ({ ...x, chatLinkHidden: true }))}>Not now</button></>}
              </div>
            </div>
          </div>
        )}
        {shown.length === 0 && (
          <div className="chat-intro">
            <div className="hero-badge"><GraduationCap size={28} /></div>
            <h2>{hello(s.profile)}, I'm your counsellor</h2>
            <p className="muted">Tell me your exam, rank and what you want, and I'll suggest colleges. I can also find scholarships and exam dates.</p>
          </div>
        )}
        {shown.map((m, i) => {
          const isTyping = m.id === typing;
          const day = dayLine(m.at, shown[i - 1]?.at);
          return (
          <div key={m.id} className="msg-wrap">
          {day && i > 0 && <div className="chat-day">{day}</div>}
          <div className={`msg ${m.from}`}>
            {m.from === 'bot' && <span className="bot-av"><GraduationCap size={16} /></span>}
            <div className={`bubble ${m.from}${m.via ? ` via-${m.via}` : ''}`} onClick={isTyping ? doneTyping : undefined}>
            {m.about && <span className="msg-about">About {m.about}</span>}
            {m.via && <span className={`via-tag ${m.via}`}>{m.via === 'whatsapp' ? 'WhatsApp' : 'Website'}{m.at && !m.est ? ` · ${new Date(m.at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit' })}` : ''}</span>}
            {isTyping ? <Typed text={m.text} onStep={toEnd} onDone={doneTyping} /> : <span className="pre">{m.text}</span>}
            {!isTyping && m.fallback && m.fallback !== 'nophone' && <span className="fallback-note">From the app's own data. {FALLBACK_TEXT[m.fallback].split('. ')[0].replace(/, so .*/, '')}.</span>}
            {!isTyping && suitable([...new Set(m.colleges?.map(pageOf))]).map((id) => {
              const c = collegeById.get(id);
              const p = s.profile ? predictCollege(s.profile, id) : null;
              return c ? (
                <button key={id} className="mini-college" onClick={() => nav.push({ name: 'college', id, from: 'chat' })}>
                  <span><strong>{shortName(c)}<WomenSign c={c} /></strong><small>{c.city}{c.fee4yLakh != null ? ` · ${feeChip(c)}` : ''}</small></span>
                  {showChances && p ? <ChanceBadge chance={p.chance} estimated={!!p.estimated} /> : <ChevronRight size={16} />}
                </button>
              ) : m.collegeNames?.[id] ? (
                <button key={id} className="mini-college" onClick={() => void openCollege(id)}>
                  <span><strong>{m.collegeNames[id]}</strong><small>Open its page</small></span><ChevronRight size={16} />
                </button>
              ) : null;
            })}
            {!isTyping && m.open?.map((o) => (
              <button key={o.kind + (o.name ?? '')} className="mini-college chat-open" onClick={() => openScreen(o)}>
                <span><strong>{o.label}</strong></span><ChevronRight size={16} />
              </button>
            ))}
            </div>
          </div>
          </div>
          );
        })}
        {busy && <div className="msg bot"><span className="bot-av"><GraduationCap size={16} /></span><div className="bubble bot">{liveText ? <span className="pre">{liveText}<span className="caret" aria-hidden /></span> : <span className="typing-dots" aria-label="Typing"><i /><i /><i /></span>}</div></div>}
        {about && !busy && !typing && (
          <div className="chips suggest">{startersFor(about).map((c) => <button key={c} className="chip" onClick={() => send(c)}><Sparkles size={13} />{c}</button>)}</div>
        )}
        {!about && !busy && !typing && (last?.chips ?? (shown.length === 0 ? STARTERS : [])).length > 0 && (
          <div className="chips suggest">{(last?.chips ?? STARTERS).map((c) => <button key={c} className="chip" onClick={() => send(c)}><Sparkles size={13} />{c}</button>)}</div>
        )}
        {!allowed && <LockCard title="That's today's free chats" body={`The free plan includes ${s.settings.freeChatsPerDay} questions a day. Premium gives unlimited chat.`} reason="chat" />}
      </div>
      <form className="composer" onSubmit={(e) => { e.preventDefault(); send(text); }}>
        {about && (
          <div className="chat-about">
            <span>Asking about <b>{aboutName(about)}</b></span>
            <button type="button" aria-label={`Stop asking about ${aboutName(about)}`} onClick={() => setAbout(null)}><X size={15} /></button>
          </div>
        )}
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder={allowed ? (about ? `Ask about ${aboutName(about)}` : 'Ask about colleges, exams or scholarships') : 'Free chats used up for today'} disabled={!allowed} />
        <button className="send" aria-label="Send" disabled={!allowed || busy || !text.trim()}><SendHorizontal size={20} /></button>
      </form>
      {st.tier === 'free' && allowed && <p className="composer-note">{st.chatsLeft} free {st.chatsLeft === 1 ? 'question' : 'questions'} left today</p>}
      <EditSheet q={addPhone ? PHONE_QUESTION : null} onClose={() => setAddPhone(false)} onSaved={() => nav.toast('Saved. The counsellor can answer you now')} />
    </>
  );
}
