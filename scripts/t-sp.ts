import { spokenOn } from '../src/test/danyaFactsOn';
const [fen, san, student, video, grep] = process.argv.slice(2);
const s = spokenOn(fen, san, student as 'w' | 'b', { video });
const re = new RegExp(grep ?? '.', 'i');
for (const k of ['live', 'review'] as const) for (const f of s[k]) if (re.test(`${f.computer}: ${f.text}`)) console.log(k, `${f.computer}: ${f.text}`);
