/**
 * THE REVERSED MATRIX (David 2026-11-06: "help answer questions"): a move
 * question is answered by the one thought a lesson says on the move — the
 * ideas the question asks for, in the thought's order. Real positions from the
 * Learn replay games, with their stored Stockfish reads.
 */
import { describe, it, expect } from 'vitest';
import { introHead } from '../test/introPattern';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { answerQuestionThought } from './questionThought';
import { decisiveReason } from '../services/decisiveReason';
import { captureRunOfMoves } from '../services/captureRun';
import type { AnalysisLine } from '../types';

interface Read { uci: string; cp: number; mate: number | null; pv: string[] }
const data = JSON.parse(readFileSync('src/test/fixtures/learn-replay-games.json', 'utf8')) as {
  games: Array<{ id: string; studentSide: 'white' | 'black'; sans: string[]; reads: Array<{ ply: number; before: Read[]; after: Read[] }> }>;
};
const lines = (rs: Read[] = []): AnalysisLine[] => rs.map((x, i) => ({ rank: i + 1, evaluation: x.cp, mate: x.mate, moves: x.pv }) as unknown as AnalysisLine);

/** "Why is the best move best?" on the board after `k` moves of `id`. */
function whyBest(id: string, k: number): { san: string; text: string | null } {
  const g = data.games.find((x) => x.id === id)!;
  const r = g.reads.find((x) => x.ply === k + 1)!;
  const reads = { before: lines(r.before), after: lines(r.after), passBefore: [], passAfter: [] };
  const board = new Chess();
  for (const s of g.sans.slice(0, k)) board.move(s);
  const uci = r.before[0].uci;
  const san = new Chess(board.fen()).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  const seat = board.turn() === g.studentSide[0] ? 'student' : 'opponent';
  const reason = decisiveReason({ fenBefore: board.fen(), san, reads, seat, prevCapture: captureRunOfMoves(null, g.sans.slice(0, k)), asksToSee: false, namesStudentMoves: true });
  const a = answerQuestionThought('why-best-move', { fen: board.fen(), history: g.sans.slice(0, k), studentColor: g.studentSide, bestUci: uci, reads, reason });
  return { san, text: a?.text ?? null };
}

describe('"why is it best?" — what the move does, then the other moves', () => {
  // IMPORTANCE DECIDES WHAT IS SAID FIRST (David 2026-12-03, CLAUDE.md rule
  // 3): the move's job is required to be SAID, not to be said first — the
  // old "^You play Nbd2 — it develops" opener encoded the deleted "the move
  // and its jobs FIRST" shape. In chat the why unit names the move ahead of
  // this thought (8b91339f).
  it('a close call says the move\'s job, then the other plan and its job', () => {
    const { san, text } = whyBest('colle800', 10);
    expect(san).toBe('Nbd2');
    // The move's job here is the break it readies; "develops" only restates
    // the board behind it (the quiet-move rule) and is never said twice.
    expect(text).toMatch(/This gets the c4 break ready/);
    expect((text!.match(/develops into the game/g) ?? []).length).toBeLessThanOrEqual(1);
    expect(text).toMatch(/The other plan is O-O, about as good: it castles your king into safety/);
  });
  it('a real gap: what the move does, then what anything else gives up', () => {
    const { text } = whyBest('sicilian1200', 36);
    // Qxc5 takes back the bishop …Bxc5 took: the trade is what it does. It was
    // "played first, so that b4 comes next" — a take-back credited with a pawn
    // push (task 172). No single reason covers the gap, and the answer says so.
    expect(text).toMatch(/Qxc5 takes their bishop on c5 that pinned your pawn on f2/);
    expect(text).not.toMatch(/so that b4/);
    expect(text).toMatch(/Anything else, like Ng5, gives up about half a point — for reasons further down the line\./);
  }, 20000);
  it('a try says its price and why; a board down its line never answers on its own', () => {
    // "After Nxc5 …Nd4, the knight is on d4 …" carried the try's whole stake,
    // led the choices and held the try's own why and the gap reason as the
    // same idea (the answer opened on it and ran to ~25 sentences).
    const { text } = whyBest('sicilian1200', 36);
    expect(text).not.toMatch(/^After /);
    expect(text).not.toMatch(/After Nxc5 …Nd4, the knight is on d4/);
    expect(text).toMatch(/Nxc5 lets …Nd4 in/);
    // Two tries of one knight are two choices: Nd6 and Ng5 both start on e4.
    expect(text).toMatch(/If Nd6 …Bxd6 Rxd6/);
    expect(text).toMatch(/Anything else, like Ng5/);
  }, 20000);
  it('a choice the board refuses never silences the true one behind it', () => {
    // "h4 or dxc5 — both hold here" leads the choices step and is refused as
    // untrue on the board; the equal move the engine names is still said.
    const { san, text } = whyBest('colle800', 24);
    expect(san).toBe('h4');
    expect(text).toMatch(/Nh5 is about as good/);
    expect(text).not.toMatch(/both hold here/);
  });
});

describe('"why did they play that?"', () => {
  it('answers their move from their side, never the student\'s own move', () => {
    const g = data.games.find((x) => x.id === 'colle800')!;
    const board = new Chess();
    for (const s of g.sans.slice(0, 20)) board.move(s);
    const ctx = { fen: board.fen(), history: g.sans.slice(0, 20), studentColor: g.studentSide, bestUci: null, reads: null, reason: null };
    // Their move from their seat: its intro, or what it cost them, said as
    // theirs in the house form ("Their …b5 costs them a5").
    expect(answerQuestionThought('opponent-move', ctx)?.text).toMatch(new RegExp(`^(?:${introHead('opponent', 'b5', 'now')}|Their …b5 )`));
    // After the student's own move it is not their move to explain.
    const mine = new Chess(board.fen()); mine.move('Nf1');
    expect(answerQuestionThought('opponent-move', { ...ctx, fen: mine.fen(), history: [...ctx.history, 'Nf1'] })).toBeNull();
  });
  it('a board set up on its own has no last move to explain', () => {
    const fen = 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3';
    expect(answerQuestionThought('opponent-move', { fen, history: ['d4'], studentColor: 'black', bestUci: null, reads: null, reason: null})).toBeNull();
  });
});
