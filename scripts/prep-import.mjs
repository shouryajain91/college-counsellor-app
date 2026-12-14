// Turns a question bank file (CSV from a spreadsheet, or JSON) into a test prep pack bundled with the app.
//
//   node scripts/prep-import.mjs bank.csv --id cbse12-physics --title "CBSE Class 12 Physics" [--audience testers|everyone]
//        [--chapters chapters.json] [--check] [--remove]
//
// Writes src/data/prep/packs/<id>.json and lists it in src/data/prep/index.json. Packs start as "testers", so they show
// only on phones where the admin PIN was entered; pass --audience everyone once the questions may go to all students.
// --check only reports problems. Any problem stops the import, with the spreadsheet row of each one.
// Needs Node 23.6 or later (it reads the app's importer, src/lib/prep/importBank.ts, directly).
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { importFile, makePack } from '../src/lib/prep/importBank.ts';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i < 0 ? undefined : args[i + 1];
};
const has = (name) => args.includes(`--${name}`);
const VALUE_FLAGS = ['--id', '--title', '--audience', '--chapters'];
const file = args.find((a, i) => !a.startsWith('--') && !VALUE_FLAGS.includes(args[i - 1]));

const dir = new URL('../src/data/prep/', import.meta.url);
const indexUrl = new URL('index.json', dir);
const readIndex = () => (existsSync(indexUrl) ? JSON.parse(readFileSync(indexUrl, 'utf8')) : []);
const writeIndex = (list) => writeFileSync(indexUrl, `${JSON.stringify(list, null, 2)}\n`);

const id = flag('id');
if (has('remove')) {
  if (!id) { console.error('Give the pack to remove with --id.'); process.exit(1); }
  rmSync(new URL(`packs/${id}.json`, dir), { force: true });
  writeIndex(readIndex().filter((p) => p.id !== id));
  console.log(`Removed pack ${id}.`);
  process.exit(0);
}

if (!file) {
  console.error('Usage: node scripts/prep-import.mjs bank.csv --id cbse12-physics --title "CBSE Class 12 Physics" [--audience testers|everyone] [--chapters chapters.json] [--check]');
  process.exit(1);
}

const res = importFile(file, readFileSync(file, 'utf8'));
const types = res.questions.reduce((m, q) => ({ ...m, [q.type]: (m[q.type] ?? 0) + 1 }), {});
console.log(`${basename(file)}: ${res.rows} rows, ${res.questions.length} questions ready (${Object.entries(types).map(([t, n]) => `${n} ${t}`).join(', ') || 'none'}).`);
const unchecked = res.questions.filter((q) => !q.reviewed).length;
if (unchecked) console.log(`${unchecked} questions are not marked reviewed yet.`);
if (res.problems.length) {
  console.error(`\n${res.problems.length} problems:`);
  for (const p of res.problems.slice(0, 200)) console.error(`  row ${p.row}${p.id ? ` (${p.id})` : ''}: ${p.message}`);
  if (res.problems.length > 200) console.error(`  ...and ${res.problems.length - 200} more.`);
}
if (has('check')) process.exit(res.problems.length ? 1 : 0);
if (res.problems.length) { console.error('\nNothing was imported. Fix the rows above and run it again.'); process.exit(1); }

if (!id || !/^[a-z0-9][a-z0-9-]*$/.test(id)) { console.error('Give the pack an id with --id, using small letters, digits and dashes (e.g. cbse12-physics).'); process.exit(1); }
const audience = flag('audience') ?? 'testers';
if (!['testers', 'everyone'].includes(audience)) { console.error('--audience is testers or everyone.'); process.exit(1); }
const chaptersFile = flag('chapters');
const chapters = chaptersFile ? JSON.parse(readFileSync(chaptersFile, 'utf8')) : res.chapters;

const pack = makePack(res.questions, { id, title: flag('title') ?? id, audience, chapters });
mkdirSync(new URL('packs/', dir), { recursive: true });
writeFileSync(new URL(`packs/${pack.id}.json`, dir), JSON.stringify(pack));
const { questions: _q, chapters: _c, ...meta } = pack;
writeIndex([...readIndex().filter((p) => p.id !== pack.id), meta]);
console.log(`\nSaved pack ${pack.id} (${pack.count} questions, for ${audience === 'everyone' ? 'all students' : 'testers only'}).`);
