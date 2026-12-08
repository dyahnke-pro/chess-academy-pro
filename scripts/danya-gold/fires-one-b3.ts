import { factsOn } from '../../src/test/danyaFactsOn';
const [fen, san, stu, comp] = process.argv.slice(2);
const fs = factsOn(fen, san, stu as 'w');
console.log('facts', fs.length, [...new Set(fs.map((f) => f.computer))].length);
for (const f of fs) if (!comp || f.computer === comp) console.log(f.computer, '|', f.text.slice(0, 200));
