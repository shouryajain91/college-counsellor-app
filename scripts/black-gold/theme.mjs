// Turns the app's light stylesheet into the black and champagne gold look (Shourya's design document, 2 Jan 2027), so the two
// never drift apart: every colour in src/styles.css is read by what it is used for (text, surface, line, glow) and moved to
// the matching colour of the new palette. What needs a human eye is written by hand in src/black.css, which comes after it.
const GOLD = [213, 183, 121], BLUE = [117, 185, 232], GREEN = [130, 198, 166], AMBER = [228, 182, 107], RED = [226, 125, 120], IVORY = [241, 238, 231], MUTED = [167, 167, 173];
const mix = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
const out = (c, a = 1) => (a >= 1 ? `#${c.map((x) => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('')}` : `rgba(${c.map(Math.round).join(', ')}, ${+a.toFixed(3)})`);

function parse(t) {
  let m = /^#([0-9a-f]{3,8})$/i.exec(t);
  if (m) { let h = m[1]; if (h.length < 6) h = [...h].map((x) => x + x).join(''); return { c: [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)), a: h.length === 8 ? parseInt(h.slice(6), 16) / 255 : 1 }; }
  m = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i.exec(t);
  return m ? { c: [+m[1], +m[2], +m[3]], a: m[4] == null ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : +m[4] } : null;
}
function hsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
  const h = !d ? 0 : mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: d, l, sat: d ? d / (1 - Math.abs(2 * l - 1)) : 0 };
}
/** The app's blue is its own colour, so it becomes gold; the others keep what they mean. */
const family = ({ h, s, l }) => (s < 0.05 || (l < 0.36 && s < 0.28 && h > 190 && h < 245) ? null : h < 20 || h >= 335 ? RED : h < 65 ? AMBER : h < 185 ? GREEN : h < 242 ? GOLD : BLUE);

/** Large areas stay black: gold may show in them, the other colours only hint. */
const QUIET = (f) => (f === GOLD ? 0.8 : f === BLUE ? 0.4 : 0.6);
function text({ c, a }) {
  const x = hsl(c), f = family(x);
  if (x.l > 0.9) return out(IVORY, a);
  if (!f || (x.s < 0.2 && x.h > 190 && x.h < 245)) return out(x.l < 0.24 ? IVORY : x.l < 0.34 ? mix(IVORY, MUTED, 0.35) : x.l < 0.52 ? MUTED : x.l < 0.72 ? [134, 134, 142] : mix(MUTED, [60, 61, 68], 0.5), a);
  return out(x.l < 0.34 ? mix(f, IVORY, 0.35) : f, a);
}
function surface({ c, a }, glass) {
  const x = hsl(c), f = family(x);
  if (glass && a < 1 && x.l > 0.9) return out([255, 246, 224], a * 0.1); // a shine on top of a surface
  if (a < 0.5 && x.l < 0.4 && !f) return out([0, 0, 0], Math.min(0.72, a * 2)); // a shade behind a sheet
  if (x.l > 0.93 && x.s < 0.045) return out(x.l > 0.99 ? [24, 25, 30] : x.l > 0.965 ? [18, 19, 24] : [32, 33, 39], a);
  if (!f) return out(x.l > 0.75 ? [38, 39, 46] : x.l > 0.45 ? [58, 59, 67] : x.l > 0.2 ? [34, 33, 34] : [22, 22, 26], a);
  if (x.l > 0.74) return out(mix([22, 23, 28], f, Math.min(0.24, 0.06 + (1 - x.l) * 0.75) * QUIET(f)), a); // a pastel: a dark surface with a breath of the colour
  return out(mix([20, 20, 24], f, (0.26 + (x.l - 0.3) * 0.22) * QUIET(f)), a); // a strong colour under white words: deep, never bright
}
function line({ c, a }) {
  const x = hsl(c), f = family(x);
  if (x.l > 0.9 && a < 1) return out([255, 246, 224], a * 0.16);
  if (!f || (x.l > 0.86 && x.s < 0.08)) return out(x.l > 0.5 ? [50, 51, 59] : [74, 72, 70], a);
  return out(f, x.l > 0.74 ? 0.28 * a : 0.6 * a);
}
const shade = ({ c, a }) => { const x = hsl(c); return x.l > 0.9 ? out([255, 240, 205], a * 0.09) : family(x) && x.l > 0.3 ? out(mix([0, 0, 0], GOLD, 0.25), Math.min(0.5, a)) : out([0, 0, 0], Math.min(0.75, a * 4)); };

const COLOR = /#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi;
function value(prop, v) {
  const swap = (fn) => v.replace(/\bwhite\b/g, '#fff').replace(COLOR, (t) => { const p = parse(t); return p ? fn(p) : t; });
  if (/url\(/.test(v) || prop === 'mask' || prop === '-webkit-mask') return v;
  if (/^(color|fill|stroke|caret-color|-webkit-text-fill-color|text-decoration(-color)?|accent-color)$/.test(prop)) return swap(text);
  if (/shadow|^filter$/.test(prop)) return swap(shade);
  if (/^(border|outline)/.test(prop) && !/radius|width/.test(prop)) return swap(line);
  if (/^background/.test(prop)) return swap((p) => surface(p, /gradient/.test(v)));
  return v;
}
/** Colours some parts keep under a name of their own, by what each name is used for. */
const TOKEN = { ...Object.fromEntries(['--cp-blue', '--cp-green', '--cp-amber', '--cp-ink', '--cp-ink2', '--cp-ink3', '--sk-b', '--rb-t', '--xa', '--xb', '--xt'].map((k) => [k, text])),
  ...Object.fromEntries(['--cp-blue-soft', '--cp-green-soft', '--cp-amber-soft', '--sk-t', '--sk-u', '--sk-a', '--rb-a', '--rb-b', '--rb-f', '--xs'].map((k) => [k, (p) => surface(p)])), '--cp-line': line, '--sk-l': line };
const ROOT = `:root {
  --brand: #d5b779; --brand-dark: #e6cf9c; --brand-soft: rgba(213, 183, 121, .13); --brand-ring: rgba(213, 183, 121, .3);
  --green: #82c6a6; --green-dark: #98d4b8; --green-soft: rgba(130, 198, 166, .14);
  --amber: #e4b66b; --amber-soft: rgba(228, 182, 107, .13); --red: #e27d78; --red-soft: rgba(226, 125, 120, .14); --purple: #75b9e8; --purple-soft: rgba(117, 185, 232, .13);
  --text: #f1eee7; --muted: #a7a7ad; --faint: #85858d; --line: #30323a; --bg: #08090c; --card: #17181d; --gray-soft: #202127;
  --shadow-sm: 0 1px 2px rgba(0, 0, 0, .5); --shadow: 0 10px 28px rgba(0, 0, 0, .42); --shadow-lg: 0 18px 50px rgba(0, 0, 0, .7);
  color-scheme: dark;
}`;
/** The light stylesheet, in black and gold. Only declarations change, so every size and place stays as it was. */
export function toBlack(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  // The accents are light here, so white words on one of them turn dark.
  const dark = clean.replace(/\{[^{}]*\}/g, (b) => (/background(-color)?\s*:[^;}]*var\(--(brand|brand-dark|green|amber|red|purple)\)/.test(b) ? b.replace(/([{;]\s*)color\s*:\s*(#fff(fff)?|white)\b/gi, '$1--on: 1; color: var(--on-gold, #17130a)') : b));
  const body = dark.replace(/([{;]\s*)([-a-z]+)(\s*:\s*)([^;{}]+)(?=[;}])/gi, (all, a, prop, c, v) => (prop.startsWith('--') ? (TOKEN[prop] ? `${a}${prop}${c}${v.replace(COLOR, (t) => TOKEN[prop](parse(t)))}` : all) : `${a}${prop}${c}${value(prop.toLowerCase(), v)}`));
  return `${body}\n${ROOT}\n`;
}
