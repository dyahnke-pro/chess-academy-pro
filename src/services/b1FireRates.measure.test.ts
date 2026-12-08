// Fire rates of the b1 computers on the 3,702 bench boards (DANYA_FIRE=1).
// Each board is read with its own engine lines; the move "played" is the
// engine's best, and the board after it reads the rest of that line — the
// student is the side to move. Writes counts to DANYA_FIRE_OUT.
import { it } from 'vitest';
import fs from 'node:fs';
import { Chess } from 'chess.js';
import { habitMoments } from './habitMoments';
import { lineComesTo, lineGoesDry, moveTradesLeave, decisionWeightOf } from './evalWords';
import { findPinLines } from './pinPressure';
import { pieceCornered } from './queenNet';
import { clockReads } from './timeTroubleDetector';

const RUN = process.env.DANYA_FIRE === '1';
it.runIf(RUN)('b1 fire rates', () => {
  const dir = process.env.DANYA_FIRE_DIR ?? 'data/danya-build-benchmark';
  const rows = fs.readFileSync(`${dir}/reads.jsonl`, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as { fen: string; lines: Array<{ uci: string[]; cp: number | null; mate: number | null }> });
  const count: Record<string, number> = {};
  const hit = (k: string): void => { count[k] = (count[k] ?? 0) + 1; };
  for (const r of rows) {
    const lines = r.lines.map((l, k) => ({ rank: k + 1, evaluation: l.cp ?? 0, mate: l.mate, moves: l.uci }));
    if (lines.length === 0) continue;
    const fen = r.fen;
    const mover = fen.split(' ')[1] as 'w' | 'b';
    let san: string; let fenAfter: string; let to: string;
    try { const c = new Chess(fen); const m = c.move({ from: lines[0].moves[0].slice(0, 2), to: lines[0].moves[0].slice(2, 4), promotion: lines[0].moves[0][4] }); san = m.san; to = m.to; fenAfter = c.fen(); } catch { continue; }
    const after = [{ ...lines[0], moves: lines[0].moves.slice(1) }];
    if (findPinLines(fen).length) hit('pin-line');
    const pcs = pieceCornered(fen).filter((x) => x.piece !== 'q');
    if (pcs.some((x) => x.side === mover)) hit('piece-cornered');
    if (lineComesTo(fenAfter, after[0], to)) hit('line-comes-to');
    if (lineGoesDry(fen, san, after[0])) hit('line-goes-dry');
    if (moveTradesLeave(fen, san, after[0])) hit('trades-leave');
    const dw = decisionWeightOf(fen, lines, san);
    if (dw) hit('choice-hardly-mattered');
    const decision = new Set<string>();
    if (dw) decision.add('choice');
    // The same board with the engine's SECOND move played (the case it is said on).
    try { const c2 = new Chess(fen); const u = lines[1]?.moves[0]; if (u) { const m2 = c2.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); const d2 = decisionWeightOf(fen, lines, m2.san); if (d2) { hit('choice-hardly-mattered:second-move-played');
        const pieces = new Set(d2.moves.map((x) => (/^[NBRQK]/.test(x) ? x[0] : /^O-O/.test(x) ? 'K' : 'P')));
        for (const [n, p] of [[3, 2], [4, 3], [5, 3], [5, 4]] as const) if (d2.moves.length >= n && pieces.size >= p) hit(`choice2:${n}moves/${p}pieces`); } } } catch { /* */ }
    { // the recapture's king-file cost: no own pawn left on the file beside a back-rank king
      try { const c = new Chess(fen); const m = c.move(san); if (m.piece === 'p' && m.captured) {
        const f = m.from[0]; const pawnOn = (col: 'w' | 'b'): boolean => c.board().flat().some((x) => x && x.type === 'p' && x.color === col && x.square[0] === f);
        const king = c.board().flat().find((x) => x && x.type === 'k' && x.color === mover);
        if (!pawnOn(mover) && king && Math.abs(king.square.charCodeAt(0) - f.charCodeAt(0)) <= 1 && Number(king.square[1]) === (mover === 'w' ? 1 : 8)) {
          const them = mover === 'w' ? 'b' : 'w';
          if (c.board().flat().some((x) => x && x.color === them && (x.type === 'r' || x.type === 'q'))) hit('recapture-king-file');
        } } } catch { /* */ }
    }
    for (const m of habitMoments({ fenBefore: fen, san, history: [], student: mover, before: lines, after })) {
      if (m.kind === 'think-budget') { hit(`think-budget:${m.band}`); decision.add(m.band);
}
      else if (m.kind === 'won-not-simple') hit('won-not-simple');
    }
    if (decision.size > 0) hit('decision-reads:any');
    if (decision.size > 1) hit(`decision-reads:overlap:${[...decision].sort().join('+')}`);
  }
  // CLOCK READS: every ply of every clocked benchmark game, both seats as the
  // student; a read counts once a game per kind (the say-once claim).
  const clockFile = `${dir}/clocks.json`;
  let plies = 0; let games = 0;
  if (fs.existsSync(clockFile)) {
    type G = { whiteElo: number | null; blackElo: number | null; timeControl: string | null; moves: Array<{ ply: number; clock: number | null }> };
    for (const g of Object.values(JSON.parse(fs.readFileSync(clockFile, 'utf8')) as Record<string, G[]>).flat()) {
      const ms = g.moves.filter((m) => m.ply >= 1).sort((a, b) => a.ply - b.ply).map((m) => (m.clock == null ? NaN : Math.round(m.clock * 1000)));
      if (ms.some((x) => Number.isNaN(x))) continue;
      games += 1;
      for (const student of ['w', 'b'] as const) {
        const seen = new Set<string>();
        for (let ply = 1; ply < ms.length; ply++) {
          plies += 1;
          const reads = clockReads({ clockRemainingMs: ms, timeControl: g.timeControl, whiteElo: g.whiteElo, blackElo: g.blackElo, ply }, student);
          if (reads.length) hit('clock:any-ply');
          for (const r of reads) if (!seen.has(r.kind)) { seen.add(r.kind); hit(`clock:${r.kind}:once-a-game`); }
        }
      }
    }
  }
  const out = { boards: rows.length, clockGames: games, clockPlies: plies, count };
  fs.writeFileSync(process.env.DANYA_FIRE_OUT ?? '/tmp/b1/fire.json', JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out));
}, 3_600_000);
