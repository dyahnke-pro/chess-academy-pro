import { situationLessons } from '../../src/services/situationLesson';
import { renderSituationLesson } from '../../src/services/teachingSentence';
import { stopReason } from '../../src/services/moveIntent';
import { kingHolesOfPush } from '../../src/services/reviewMoveBriefing';
import { pawnBreak } from '../../src/services/pawnBreak';
import { Chess } from 'chess.js';
const sl = (fen: string, san: string, st: 'w' | 'b', ids: string[]) => {
  for (const l of situationLessons(fen, san)) if (ids.includes(l.id)) console.log(san, l.id, '|', renderSituationLesson(l, st, fen));
};
sl('r1b1kb1r/ppp1pppp/2nq1n2/8/3P4/2N2N1P/PPP2PP1/R1BQKB1R b KQkq - 0 6', 'Bg4', 'w', ['pin-breakable']);
sl('5k2/p1q2Pb1/1p4Q1/6p1/7P/2P5/PP2r1P1/5RK1 w - - 1 31', 'Qxg7+', 'w', ['king-blockade']);
// rook lift: board before Rg3
sl('7k/p4q2/1p3P1b/4BQ1P/8/2P2R2/r5P1/6K1 w - - 4 34', 'Rg3', 'w', ['danger-sources']);
const c = new Chess('r1bq2k1/ppp1prb1/2n3pp/3p4/3P4/2PN1N1P/PP3PP1/R1BQK2R b KQ - 3 11'); c.move('g5'); console.log('holes', kingHolesOfPush(c.fen(), 'g6', 'g5', 'b'));
// 475Q #61: board before Qg3 unknown; check stopReason on board after Qg3 (fen given)
console.log('stop', stopReason('2k1rr2/ppqn1ppp/2pb1n2/4p1B1/2NPP3/2PB1RQ1/PP4PP/R5K1 b - - 8 15', 'e5d4', 'w'));
const pb = pawnBreak('r2q1rk1/1p1bpp2/p2p2pp/2pPb3/2P1P1P1/2N4P/PP3PB1/R2Q1RK1 b - - 0 16', 'b5', 'your', null, true); console.log('pb', pb?.text);
