// Probe (Builder b19): the situation lessons on (tag, fen, san, student, history) cases. Args: <cases json> [id regex]
import { situationLessons } from '../../src/services/situationLesson';
import { renderSituationLesson } from '../../src/services/teachingSentence';
import { Chess } from 'chess.js';
const IDS = new RegExp(`^(${process.argv[3] ?? '.*'})$`);
const cases: Array<[string, string, string, 'w'|'b', string[]]> = JSON.parse(process.argv[2]);
for (const [tag, fen, san, st, hist] of cases) {
  console.log(`\n${tag}: ${san}`);
  const c = new Chess(fen); c.move(san);
  for (const l of situationLessons(fen, san, hist ?? [])) if (IDS.test(l.id)) console.log('  ', l.id, (l as {event?:string}).event, '::', renderSituationLesson(l, st, c.fen().split(' ').slice(0,4).join(' ')));
}
