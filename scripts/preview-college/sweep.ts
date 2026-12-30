// Prints the cost answer for every college with detailed fees, to spot odd ones before shipping. Run in CI only.
import { feeBySeat, feeRange, feesFor, mainFee, parseTrust } from '../../src/lib/trust';
import { readTrust } from '../../src/lib/live';
import type { Stream } from '../../src/lib/streams';
const ids = (process.argv[2] ?? '').split(',').map(Number);
const S: Stream[] = ['Engineering', 'Medical', 'Law', 'Design', 'Commerce', 'Sciences'];
const out: string[] = [];
async function one(id: number) {
  const t = parseTrust(await readTrust(id));
  for (const s of S) {
    const own = feesFor(t, s); if (!own.length) continue;
    const m = mainFee(t, s), r = m ? null : feeRange(t, s), seats = m || r ? [] : feeBySeat(t, s);
    out.push(`${id} ${s.slice(0, 4)} n=${own.length} ${m ? `ONE ${m.total} f=${m.first} y=${m.years} [${m.courses.slice(0, 50)}]` : r ? `RANGE ${r.low.total}-${r.high.total} [${r.low.courses.slice(0, 30)} | ${r.high.courses.slice(0, 30)}]` : seats.length ? `SEATS ${seats.slice(0, 4).map((x) => `${x.seat.slice(0, 28)}=${x.total ?? `f${x.first}`}${x.from ? '+' : ''}`).join('; ')}` : 'none'}`);
  }
}
for (let i = 0; i < ids.length; i += 12) await Promise.all(ids.slice(i, i + 12).map((x) => one(x).catch((e) => out.push(`${x} ERR ${String(e).slice(0, 80)}`))));
console.log(out.sort().join('\n'));
