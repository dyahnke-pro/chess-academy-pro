import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { findPawnPassedHoles } from '/home/claude/wt-b2/src/services/positionReadingService';
import { bishopBoxed } from '/home/claude/wt-b2/src/services/boardJudgements';
const dirs = process.argv.slice(2);
let n = 0, ph = 0, bx = 0, chk = 0; const ex: string[] = [];
for (const d of dirs) for (const l of readFileSync(`${d}/reads.jsonl`, 'utf8').split('\n')) {
  if (!l) continue; let r; try { r = JSON.parse(l); } catch { continue; }
  const fen = r.fen as string; n++;
  if (findPawnPassedHoles(fen).length) { ph++; if (ex.length < 6) ex.push(fen + ' ' + JSON.stringify(findPawnPassedHoles(fen))); }
  const c = new Chess(fen); const mv = c.moves()[0]; if (!mv) continue;
  const b = bishopBoxed(fen, mv, 'w'); if (b?.queen) bx++;
  if (c.inCheck()) chk++;
}
console.log({ n, pawnPassedHoles: ph, boxedByQueen: bx, inCheckBoards: chk }); console.log(ex.join('\n'));
