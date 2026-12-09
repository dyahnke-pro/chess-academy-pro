import { factsOn } from '../../src/test/danyaFactsOn';
const rows: [string, string, string, 'w' | 'b', string][] = [
  ['-FRuDd_oXz4#266', 'r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B4/P1P2PK1/R2Q1RN1 w - - 0 20', 'Qf3', 'w', 'perpetualCheck'],
  ['-FRuDd_oXz4#258', 'r1b2rk1/p1p2ppp/1p1p4/2nP3P/2P1Pp1q/3BB3/P1P2PK1/R2Q1RN1 w - - 0 19', 'Bxc5', 'w', 'perpetualCheck'],
  ['1rcEbI44WqE#123', '2k5/1pprb3/4p1r1/2P1N2p/3PR3/6pP/P5PK/1R6 w - - 0 42', 'Kg1', 'w', 'detectLatentFork'],
  ['-FRuDd_oXz4#248', 'r1b2rkn/p1p1qppp/1p1p4/2nPp2P/2P1P3/3BBPP1/P1P4K/R2Q1RN1 b - - 0 17', 'f5', 'w', 'harmlessWeakPawns'],
  ['-FRuDd_oXz4#253', 'r1b2rk1/p1p2ppp/1p1p4/2nP3P/2P1Pp1q/3BB3/P1P2PK1/R2Q1RN1 w - - 0 19', 'Bxc5', 'w', 'harmlessWeakPawns'],
  ['1AMYr01rkHE#176', '3r2k1/p2r2bp/2pnqpp1/Pb2p3/2pPP3/1pP1BNNP/1P3PP1/R1Q1R1K1 w - - 8 24', 'Kh2', 'b', 'guardRemovalConcept'],
  ['-FRuDd_oXz4#115', 'r4rk1/p1p3pp/3p4/2pP1b1P/2P2p1q/3B1Q2/P1P2PK1/R4RN1 w - - 0 22', 'Bxf5', 'w', 'tradeJudgement'],
  ['-FRuDd_oXz4#145', '5k2/p1p2r2/3p2Rp/2pP3r/2P1Qppq/7N/P1P2P2/5K1R w - - 2 30', 'Qe6', 'w', 'situationLesson'],
];
for (const [id, fen, san, st, comp] of rows) {
  const fs = factsOn(fen, san, st, { video: id.split('#')[0] }).filter((f) => f.computer === comp);
  console.log('##', id, comp);
  for (const t of [...new Set(fs.map((f) => f.text))]) console.log('   ', t);
}
