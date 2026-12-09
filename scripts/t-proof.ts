import { factsOn } from '../src/test/danyaFactsOn';
const [fen, san, student, video, grep] = process.argv.slice(2);
const re = new RegExp(grep ?? '.', 'i');
for (const f of factsOn(fen, san, student as 'w' | 'b', { video })) if (re.test(`${f.computer}: ${f.text}`)) console.log(f.computer, f.text.slice(0, 100), JSON.stringify(f.proof).slice(0, 400), f.claims.join(','));
