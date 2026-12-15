import { Badge, Card, Empty, Section, TopBar, useNav } from '../../components/ui';
import { fmtShort, todayISO } from '../../lib/format';
import { avgSeconds, chapterKey, chapterLabel, chapterStats, dayOf, summary, weeklyTrend, type WeekPoint } from '../../lib/prep/engine';
import { usePrep } from '../../lib/prep/store';
import { STRENGTH_LABEL, STRENGTH_TONE } from './PrepHome';
import { pct, useBank } from './useBank';
import './prep.css';

/** Bars for questions answered each week, with a line for the share right. */
export function TrendChart({ points }: { points: WeekPoint[] }) {
  const W = 320, H = 150, top = 14, bottom = 22, left = 4;
  const n = points.length;
  const step = (W - left * 2) / n;
  const maxN = Math.max(1, ...points.map((p) => p.answered));
  const y = (v: number) => top + (1 - v) * (H - top - bottom);
  const line = points.map((p, i) => (p.score == null ? null : `${left + step * i + step / 2},${y(p.score)}`)).filter(Boolean);
  return (
    <svg className="prep-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Share of answers right each week, and how many were answered">
      {points.map((p, i) => {
        const h = (p.answered / maxN) * (H - top - bottom) * 0.6;
        return <rect key={p.week} x={left + step * i + step * 0.2} y={H - bottom - h} width={step * 0.6} height={h} rx={3} fill="var(--brand-soft)" />;
      })}
      {line.length > 1 && <polyline points={line.join(' ')} fill="none" stroke="var(--brand)" strokeWidth={2.5} strokeLinejoin="round" />}
      {points.map((p, i) => p.score != null && (
        <g key={`d${p.week}`}>
          <circle cx={left + step * i + step / 2} cy={y(p.score)} r={3.5} fill="var(--brand)" />
          <text x={left + step * i + step / 2} y={y(p.score) - 7} textAnchor="middle">{`${Math.round(p.score * 100)}%`}</text>
        </g>
      ))}
      {points.map((p, i) => <text key={`l${p.week}`} x={left + step * i + step / 2} y={H - 6} textAnchor="middle">{fmtShort(p.week)}</text>)}
    </svg>
  );
}

export function PrepProgress() {
  const nav = useNav();
  const { bank } = useBank();
  const all = usePrep((s) => s.attempts);
  const mocks = usePrep((s) => s.mocks ?? []);
  const today = todayISO();
  if (!bank) return (<><TopBar title="Your progress" back /><div className="page"><p className="muted">Loading…</p></div></>);
  const attempts = all.filter((a) => bank.byId.has(a.q));
  if (!attempts.length) return (<><TopBar title="Your progress" back /><div className="page"><Empty>Answer a few questions and your scores and improvement will show here.</Empty></div></>);

  const sum = summary(attempts, today);
  const secs = avgSeconds(attempts);
  const trend = weeklyTrend(attempts, today);
  const stats = chapterStats(bank.questions, attempts);
  const tried = stats.filter((c) => c.strength !== 'new');
  const weakest = [...tried].sort((a, b) => (a.recentScore ?? 0) - (b.recentScore ?? 0)).slice(0, 3);
  const subjects = [...new Set(bank.questions.map((q) => q.subject))];
  const scored = trend.filter((p) => p.score != null);
  const change = scored.length >= 2 ? scored[scored.length - 1].score! - scored[0].score! : null;

  return (
    <>
      <TopBar title="Your progress" back />
      <div className="page">
        <div className="kpis">
          <div><strong>{sum.answered}</strong><small>Answered</small></div>
          <div><strong>{pct(sum.score)}</strong><small>Right overall</small></div>
          <div><strong>{secs != null ? `${secs}s` : '–'}</strong><small>Per question</small></div>
        </div>

        <Section title="Last 8 weeks">
          <Card>
            <TrendChart points={trend} />
            <p className="muted small">{change == null ? 'The line shows the share you got right each week; bars show how many you answered.' : change >= 0.005 ? `Up ${Math.round(change * 100)} points since ${fmtShort(scored[0].week)}.` : change <= -0.005 ? `Down ${Math.round(-change * 100)} points since ${fmtShort(scored[0].week)}. Redoing mistakes helps most.` : 'Steady over these weeks.'}</p>
          </Card>
        </Section>

        {mocks.length > 0 && (
          <Section title="Mock tests" action={<button className="link" onClick={() => nav.push({ name: 'prepMock' })}>Take one</button>}>
            <Card>
              {[...mocks].reverse().slice(0, 10).map((m) => (
                <div key={m.at} className="prep-row" style={{ padding: '6px 0' }}>
                  <span className="small" style={{ flex: 1.4 }}><strong>{m.exam}</strong> {m.size === 'full' ? 'full' : 'mini'}<br /><small className="muted">{fmtShort(dayOf(m.at))} · {m.right} right, {m.wrong} wrong · {Math.round(m.secs / 60)} min</small></span>
                  <strong className="small">{m.marks} / {m.max}</strong>
                </div>
              ))}
            </Card>
          </Section>
        )}

        {weakest.length > 0 && (
          <Section title="Practise these next">
            {weakest.map((c) => (
              <Card key={chapterKey(c)} onClick={() => nav.push({ name: 'prepPractice', mode: 'chapter', subject: c.subject, chapter: c.chapter, cls: c.classLevel })}>
                <div className="prep-row">
                  <span><strong>{chapterLabel(c, stats)}</strong><br /><small className="muted">{c.subject}, {pct(c.recentScore)} right lately</small></span>
                  <Badge tone={STRENGTH_TONE[c.strength]}>{STRENGTH_LABEL[c.strength]}</Badge>
                </div>
              </Card>
            ))}
          </Section>
        )}

        {subjects.map((s) => {
          const list = stats.filter((c) => c.subject === s && c.attempts > 0);
          if (!list.length) return null;
          return (
            <Section key={s} title={s}>
              <Card>
                {list.map((c) => (
                  <div key={chapterKey(c)} className="prep-row" style={{ padding: '6px 0' }}>
                    <span className="small" style={{ flex: 1.4 }}>{chapterLabel(c, stats)}</span>
                    <div className="prep-bar"><span style={{ width: `${Math.round((c.recentScore ?? 0) * 100)}%`, background: `var(--${c.strength === 'strong' ? 'green' : c.strength === 'weak' ? 'red' : c.strength === 'average' ? 'amber' : 'brand'})` }} /></div>
                    <small className="muted" style={{ width: 38, textAlign: 'right' }}>{pct(c.recentScore)}</small>
                  </div>
                ))}
              </Card>
            </Section>
          );
        })}
      </div>
    </>
  );
}
