import { expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { namesAnswer } from './mistakeLadder';
vi.mock('./appAuditor', () => ({ logAppAudit: () => Promise.resolve() }));
import { learnMistakeTurn, type LearnMistakeInput, type TurnRead } from './learnMistakeTurn';
import { NEW_GAME_MEMORY } from './mistakeLesson';
const read = (evaluation: number, lines: string[][]): TurnRead => ({ isMate: false, mateIn: null, evaluation, topLines: lines.map((moves) => ({ evaluation, mate: null, moves })) });
const base = { theirReplySan: null, studentReplySan: null, holdOf: () => undefined, memory: NEW_GAME_MEMORY, seatLed: false, habitNeed: {} } as const;
const cases: Array<[string, LearnMistakeInput]> = [
  ['worked example …Re4 (video 3)', { ...base, seat: 'you', fenBefore: 'r3r1k1/p4ppp/1pp5/n2p2N1/P7/2q5/5PPP/1Q2RBK1 b - - 2 23', playedSan: 'Re4', moverColor: 'black',
    before: read(-556, [['g7g6', 'e1e8', 'a8e8'], ['c3e1']]), after: read(-136, [['g5e4', 'd5e4', 'b1e4']]), costCp: 402, bestSan: 'g6',
    priorMove: { fenBefore: 'r3r1k1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 w - - 1 23', san: 'Ng5' }, ply: 46 }],
  ['Scandinavian …Bg4?? (queen left on d5)', { ...base, seat: 'you', fenBefore: 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3', playedSan: 'Bg4', moverColor: 'black',
    before: read(-40, [['d5a5', 'd2d4', 'g8f6']]), after: read(900, [['c3d5', 'b8a6', 'f2f3']]), costCp: 900, bestSan: 'Qa5',
    priorMove: { fenBefore: 'rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', san: 'Nc3' }, ply: 6 }],
  ['…Qg5?? walked past: d4 instead of Nxg5', { ...base, seat: 'you', fenBefore: 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', playedSan: 'd4', moverColor: 'white',
    before: read(900, [['f3g5', 'f8e7', 'g5f3']]), after: read(40, [['g5g6', 'f1d3']]), costCp: 860, bestSan: 'Nxg5',
    priorMove: { fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', san: 'Qg5' }, ply: 5 }],
  ['9.Bxf6 (chesscom-1001055178, approved reference)', { ...base, seat: 'you', fenBefore: 'r2qk2r/ppp1bpp1/2n1pn1p/3p2B1/3P4/1P3PP1/P1P2PBP/RN1Q1RK1 w kq - 0 9', playedSan: 'Bxf6', moverColor: 'white',
    before: read(30, [['g5c1', 'f6d7', 'c1b2', 'e7f6', 'f3f4', 'e8g8']]), after: read(-42, [['e7f6', 'c2c3', 'c6e7', 'd1d3', 'e8g8', 'b1d2']]), costCp: 72, bestSan: 'Bc1', priorMove: null, ply: 17 }],
];
// FOUR REAL MISTAKES: every one is corrected, and nothing said before the
// answer rung names the answer. LADDER_PRINT=1 writes the rungs for reading.
it('four real mistakes climb the ladder without handing over the answer', () => {
  const out: string[] = [];
  for (const [name, c] of cases) {
    const t = learnMistakeTurn(c);
    out.push(`## ${name} [${t.silentWhy ?? ''} ${t.ew?.cause?.kind ?? ''}]`, `kind: ${t.ladder?.kind ?? '-'} · direction: ${t.ladder?.direction ?? '-'}`, `SAID WITH THE MOVE: ${t.text ?? '(silent)'}`);
    expect(t.ladder, name).not.toBeNull();
    expect(namesAnswer(t.text ?? '', c.bestSan, c.fenBefore), name).toBe(false);
    for (const r of t.ladder?.rungs ?? []) {
      out.push(`  rung ${r.rung}: ${r.text}`);
      if (r.rung !== 5) expect(namesAnswer(r.text, c.bestSan, c.fenBefore), `${name} rung ${r.rung}`).toBe(false);
    }
    out.push('');
  }
  if (process.env.LADDER_PRINT) writeFileSync('audit-reports/persona-ladder-rungs.txt', out.join('\n'));
});
