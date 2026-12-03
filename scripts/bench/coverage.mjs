// Per-ID coverage of a reads/weigh jsonl against a notes file: prints the
// number of note ids with NO row. A line count cannot answer this — video 1's
// reads held 25 rows for 21 notes and still missed 6 of them.
import { readFileSync, existsSync } from 'node:fs';
const [notesFile, jsonl] = process.argv.slice(2);
const want = JSON.parse(readFileSync(notesFile, 'utf8')).notes.map((n) => n.id);
const have = new Set(existsSync(jsonl)
  ? readFileSync(jsonl, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).id)
  : []);
const missing = want.filter((id) => !have.has(id));
console.log(missing.length);
