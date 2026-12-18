// THE WHY BOARDS of the wiring sweep (2026-12-18): one board per board-cause
// reader, chess.js-verified (every line is legal on its board; `whyCauses.test`
// checks it). A decision: the student's move against one other move, both read
// level, so the other is the move weighed. Built by hand (the first six) or
// found by searching move pairs on real opening/middlegame structures.
export interface WhyBoard { name: string; reader: string; fen: string; good: string[]; other: string[] }
const QGD_CARLSBAD = 'r2qr1k1/pp1b1ppp/2n2n2/3p4/3P4/2NB1N2/PP3PPP/R2QR1K1 w - - 0 14';
const QGD = 'r2q1rk1/pp2bppp/2n1pn2/3p4/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 11';
export const WHY_BOARDS: WhyBoard[] = [
  { name: 'Nf3 develops, a3 does not', reader: 'development', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', good: ['g1f3'], other: ['a2a3'] },
  { name: 'Ba3 covers f8', reader: 'castling-taken', fen: 'rnbqk2r/pppp1ppp/5n2/4p3/4P3/1P6/P1PP1PPP/RNBQKBNR w KQkq - 0 4', good: ['c1a3'], other: ['b1c3'] },
  { name: 'Rad1 takes the open d-file', reader: 'open-file', fen: 'r4rk1/ppp2ppp/2n2n2/8/8/2N2N2/PPP2PPP/R4RK1 w - - 0 12', good: ['a1d1'], other: ['a2a3'] },
  { name: 'Kf2 comes to the centre', reader: 'endgame-king', fen: '8/5k2/8/8/8/8/6PP/6K1 w - - 0 40', good: ['g1f2'], other: ['h2h3'] },
  { name: 'b5 makes a passer', reader: 'passed-pawn', fen: '8/8/4k3/2p5/1P6/8/8/4K3 w - - 0 40', good: ['b4b5'], other: ['e1e2'] },
  { name: 'a3 keeps the shield, h4 pulls it and …Ng4 comes in', reader: 'king-shelter', fen: 'r1bq1rk1/ppp2ppp/2n2n2/8/8/2N2N2/PPP2PPP/R2Q1RK1 w - - 0 12', good: ['a2a3'], other: ['h2h4', 'f6g4'] },
  { name: 'Nb5 keeps the bishop on d3, Be2 shuts it', reader: 'piece-activity', fen: QGD, good: ['c3b5'], other: ['d3e2'] },
  { name: 'Rac1 on the open c-file', reader: 'open-file', fen: QGD, good: ['a1c1'], other: ['c3a4'] },
  { name: 'Nd4 blocks …d4', reader: 'break-stopped', fen: 'r1bq1rk1/pp3ppp/2n1pn2/2bp4/8/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 9', good: ['f3d4'], other: ['c3a4', 'd5d4'] },
  { name: 'Bc4 on the isolated d5 pawn', reader: 'pressure', fen: QGD_CARLSBAD, good: ['d3c4'], other: ['c3a4'] },
  { name: '…Nbd7 develops, …Qe7 does not', reader: 'development', fen: 'rnbqkb1r/pp3ppp/4pn2/2ppP3/3P4/2P2N2/PP3PPP/RNBQKB1R b KQkq - 0 5', good: ['b8d7'], other: ['d8e7'] },
  { name: 'Re7 gets into their camp', reader: 'into-camp', fen: '6k1/pp3ppp/2p5/8/8/2P5/PP3PPP/4R1K1 w - - 0 30', good: ['e1e7'], other: ['c3c4'] },
  { name: 'f3 gives the king a square, Rc1 leaves …Re1+', reader: 'back-rank', fen: '4r1k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 30', good: ['f2f3'], other: ['d1c1'] },
  { name: 'Rd1 cuts their king off the pawn', reader: 'cut-off', fen: '8/8/8/2k5/8/8/4P3/R3K3 w - - 0 50', good: ['a1d1'], other: ['e2e3'] },
];
