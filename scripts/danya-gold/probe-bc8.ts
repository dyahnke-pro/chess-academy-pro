// Builder C (bc8): every fact our computers say on one board.
//   DANYA_FACTS_DIR=… DANYA_RAW_FIRING=1 npx tsx scripts/danya-gold/probe-bc8.ts '<fen>' <san> <w|b> <video> [regex]
import { factsOn } from '../../src/test/danyaFactsOn';
const [fen, san, student, video, re] = process.argv.slice(2);
const fs = factsOn(fen, san, (student ?? 'w') as 'w' | 'b', { history: null, video });
const rx = re ? new RegExp(re, 'i') : null;
for (const f of fs) if (!rx || rx.test(f.text) || rx.test(f.computer)) console.log(f.computer, '|', f.text.slice(0, 300));
console.log(fs.length, 'facts');
