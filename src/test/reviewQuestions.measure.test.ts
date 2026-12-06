// THE REVIEW'S QUESTIONS on real games (David 2026-12-05: "a coach sitting next
// to you telling you the best way to deal with your opponent's threats and why
// each other attempt fails. Asking questions along the way"). For each turning
// point the review asks at: the question, the game move tried on the board and
// refuted (the real engine, as the review does it), the reveal. Off by default:
// REVIEW_Q_DIR=<dir of game.json> npx vitest run src/test/reviewQuestions.measure.test.ts
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { describe, it } from 'vitest';
import { reviewSegments } from './replayGame';
import type { FixtureGame } from './replaySources';
import { selectTurningPoints, turningReveal, NO_SECOND_READ } from '../services/turningPoints';
import { readWrongTry, type RefutationEngine } from '../services/wrongTryRefutation';
import type { AnalysisLine, StockfishAnalysis } from '../types';

function nodeEngine(): RefutationEngine & { quit: () => void } {
  const p = spawn('/usr/games/stockfish');
  let buf = ''; let waiter: ((l: string[]) => void) | null = null; let acc: string[] = [];
  p.stdout.on('data', (d: Buffer) => { buf += d.toString(); let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); acc.push(l); if (l.startsWith('bestmove') && waiter) { const w = waiter; waiter = null; const a = acc; acc = []; w(a); } } });
  const send = (s: string): void => { p.stdin.write(`${s}\n`); };
  send('uci');
  let chain: Promise<unknown> = Promise.resolve();
  const read = (fen: string, depth: number): Promise<StockfishAnalysis> => new Promise((res) => {
    acc = [];
    waiter = (lines) => {
      const white = fen.split(' ')[1] === 'w' ? 1 : -1;
      let top: AnalysisLine | null = null; let isMate = false; let best = '';
      for (const l of lines) {
        const m = l.match(/ depth (\d+) .*score (cp|mate) (-?\d+).* pv (.+)$/);
        if (m) { const v = Number(m[3]); isMate = m[2] === 'mate'; top = { rank: 1, evaluation: isMate ? (v * white > 0 ? 100000 : -100000) : v * white, moves: m[4].split(' '), mate: isMate ? v * white : null } as AnalysisLine; }
        if (l.startsWith('bestmove')) best = l.split(' ')[1];
      }
      res({ bestMove: best, evaluation: top?.evaluation ?? 0, isMate, mateIn: null, depth, topLines: top ? [top] : [], nodesPerSecond: 0 });
    };
    send(`position fen ${fen}`); send(`go depth ${depth}`);
  });
  return {
    analyzePosition: (fen, depth) => { const r = chain.then(() => read(fen, depth)); chain = r.catch(() => null); return r; },
    quit: () => { p.kill(); },
  };
}

const DIR = process.env.REVIEW_Q_DIR;
describe.skipIf(!DIR)("the review's questions on real games", () => {
  it('writes each question, the game move refuted, the reveal', async () => {
    const e = nodeEngine();
    const out: string[] = [];
    let asked = 0; let refuted = 0;
    for (const f of readdirSync(DIR as string).filter((x) => x.endsWith('.json') && x !== 'sel.json')) {
      const g = JSON.parse(readFileSync(`${DIR}/${f}`, 'utf8')) as FixtureGame & { side?: string };
      if (!g.sans) continue;
      const segs = reviewSegments(g, g.rating, undefined, true);
      const side = (g as { studentSide?: 'white' | 'black' }).studentSide ?? 'white';
      const plan = selectTurningPoints(segs.map((s) => ({ ...s, secondReads: NO_SECOND_READ })), side);
      out.push(`=== ${g.id} (${side}) — ${plan.size} questions`);
      for (const tp of [...plan.values()].sort((a, b) => a.ply - b.ply)) {
        asked++;
        const r = await readWrongTry(tp.fenBefore, tp.playedSan, e);
        // A second student try: the most natural other move a player reaches
        // for — the first legal capture or check, else the first developing
        // move — graded as the review grades it (holds / refuted / playable).
        const seg = segs.find((x) => x.ply === tp.ply);
        const moverSign = tp.fenBefore.split(' ')[1] === 'w' ? 1 : -1;
        const bestCp = seg?.evalBefore != null ? seg.evalBefore * moverSign : null;
        const { Chess } = await import('chess.js');
        const legal = new Chess(tp.fenBefore).moves({ verbose: true }).filter((m) => m.san !== tp.bestSan && m.san !== tp.playedSan);
        const other = legal.find((m) => m.captured || m.san.includes('+')) ?? legal.find((m) => m.piece === 'n' || m.piece === 'b') ?? legal[0];
        const r2 = other ? await readWrongTry(tp.fenBefore, other.san, e, bestCp) : null;
        if (r?.kind === 'refuted') refuted++;
        out.push(`--- ply ${tp.ply} (played ${tp.playedSan}, best ${tp.bestSan}, cost ${Math.round(tp.swing)}%)`);
        out.push(`ASK:     ${tp.question}`);
        out.push(`TRY ${tp.playedSan}: That is what you played in the game. ${r ? r.text : '(no refutation)'}${r?.kind === 'refuted' && r.line ? `  [board plays: ${r.line.plies.map((p) => p.san).join(' ')}]` : ''}`);
        if (other) out.push(`TRY ${other.san}: ${r2 ? `[${r2.kind}] ${r2.text}` : '(no refutation)'}${r2?.kind === 'refuted' && r2.line ? `  [board plays: ${r2.line.plies.map((p) => p.san).join(' ')}]` : ''}`);
        out.push(`FOUND:   ${turningReveal(tp, true)}`);
        out.push(`SHOWN:   ${turningReveal(tp, false)}`);
      }
    }
    e.quit();
    out.unshift(`asked ${asked}, game move refuted on the board ${refuted}`);
    mkdirSync('audit-reports', { recursive: true });
    writeFileSync('audit-reports/review-questions.txt', `${out.join('\n')}\n`);
  }, 1800000);
});
