// THE BENCH'S SECOND READS (`secondReads`): the reads of a board made apart from the
// read its computers are handed, loaded by position. reads-review-d16.jsonl = the
// board's root search at the app's Review depth (REVIEW_READ_DEPTH 16, from
// branch danya-depth); reads-extra.jsonl = the deep reads (depth 18–20) made for
// the mirrors' sharp boards. The bench's first reads are depth 12.
// Import it first thing in a walk script: `import './second-reads-load';`
import { existsSync, readFileSync } from 'node:fs';
import { addSecondRead } from '../../src/services/secondReads';
import { linesOf } from '../../src/test/replayGame';
const DIR = process.env.DANYA_FACTS_DIR;
type Raw = { uci: string[]; cp: number | null; mate: number | null };
let n = 0;
if (DIR && !process.env.DANYA_NO_SECOND_READS) {
  for (const [name, depth, field] of [['reads-review-d16.jsonl', 16, 'lines'], ['try-reads-review-d16.jsonl', 16, 'fan'], ['reads-extra.jsonl', 20, 'lines']] as const) {
    const f = `${DIR}/${name}`;
    if (!existsSync(f)) continue;
    for (const l of readFileSync(f, 'utf8').split('\n')) {
      if (!l) continue;
      try {
        const r = JSON.parse(l) as { fen: string } & Record<string, Raw[]>;
        if (!r[field]) continue;
        const lines = linesOf(r[field].filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci }))).map((x) => ({ moves: x.moves, evaluation: x.evaluation, mate: x.mate }));
        addSecondRead(r.fen, { depth, lines }); n += 1;
      } catch { /* a bad row is skipped */ }
    }
  }
}
console.log(`second reads loaded: ${n}`);
