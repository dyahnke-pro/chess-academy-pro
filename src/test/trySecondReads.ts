// The tryLines unit tests' second reads (src/test/fixtures/try-second-reads-d16.json:
// the local engine at REVIEW_READ_DEPTH on each test board, the moves it weighs).
// A try's price is said only where a second read agrees (`secondReads`); import this
// in a test whose boards price tries.
import { readFileSync } from 'node:fs';
import { addSecondRead } from '../services/secondReads';
import { linesOf } from './replayGame';
type Raw = { uci: string[]; cp: number | null; mate: number | null };
const F = JSON.parse(readFileSync('src/test/fixtures/try-second-reads-d16.json', 'utf8')) as { reads: Record<string, Raw[]> };
for (const [fen, rows] of Object.entries(F.reads)) {
  addSecondRead(`${fen} 0 1`, { depth: 16, lines: linesOf(rows.map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci }))).map((l) => ({ moves: l.moves, evaluation: l.evaluation, mate: l.mate })) });
}

