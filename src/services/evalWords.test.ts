// Eval words on real boards from the transcript gold (saved Stockfish reads,
// depth 16 MultiPV 5) — positive and negative cases, and the "any move is
// fine" read said for the move a lesson has just played.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { moveVerdictOf, standingOf, decisionWeightOf } from './evalWords';
import { renderMoveVerdict, renderDecisionWeight, renderStandingWords } from './teachingSentence';
import { anyMoveFine } from './speedRunReads';
import { depthClauses } from './thinkAloud';
import { readBoardAll } from './boardComputers';
import type { AnalysisLine } from '../types';

interface Fx { fenBefore?: string; san?: string; before: AnalysisLine[]; after?: AnalysisLine[] }
const FX = JSON.parse(readFileSync('src/services/__fixtures__/danyaEvalWords.reads.json', 'utf8')) as Record<string, Fx>;
const at = (id: string): Fx & { fenBefore: string; san: string } => FX[id] as Fx & { fenBefore: string; san: string };
const ranked = (ls: AnalysisLine[]): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }));
const verdict = (id: string) => { const f = at(id); return moveVerdictOf(f.fenBefore, f.san, f.before, f.after ?? []); };

describe('moveVerdictOf — the move\'s worth in a player\'s words', () => {
  it('Nc3 throwing away the pawn is a mistake (1671, move 8)', () => {
    expect(verdict('vc-1671V8LrEwk-15')?.grade).toBe('mistake');
  });
  it('…f6 opening the centre undeveloped is a mistake (6si, move 12)', () => {
    expect(verdict('vc-6si_sctYAS0-24')?.grade).toBe('mistake');
  });
  it('exf6 at +4 is not the best but the simplest — never a "mistake" in a won game', () => {
    const v = verdict('vc-6si_sctYAS0-25');
    expect(v?.grade).toBe('simplest');
  });
  it('a4 is clearly the best, with the next best named', () => {
    const v = verdict('vc-6si_sctYAS0-15');
    expect(v?.grade).toBe('clear-best');
    expect(v?.runnerUp?.san).toBe('O-O');
  });
  it('Ne2 is a retreat that is still good; Be2 is the kicked bishop moved again', () => {
    expect(verdict('vc-26ZXZEiudhA-21')?.nature).toBe('retreat');
    expect(verdict('vc-6si_sctYAS0-11')?.nature).toBe('again');
  });
  it('his practical move and the engine\'s preference: Nxb5 keeps the band, cxb5 is better (David\'s rule)', () => {
    const v = verdict('vc-2Mys0GRUgM4-21');
    expect(v?.grade).toBe('practical');
    expect(v?.bestSan).toBe('cxb5');
  });
  it('a move that changes the band is still an inaccuracy, never "practical" (…Qb4)', () => {
    expect(verdict('vc-26ZXZEiudhA-22')?.grade).toBe('inaccuracy');
  });
  it('the main mistake so far is relative: …Qb6 cost more than every earlier Black move', () => {
    const f = at('vc-6si_sctYAS0-14') as Fx & { fenBefore: string; san: string; moverPriorCostsCp: number[] };
    const v = moveVerdictOf(f.fenBefore, f.san, f.before, f.after ?? [], f.moverPriorCostsCp);
    expect(v?.main).toBe(true);
    expect(moveVerdictOf(f.fenBefore, f.san, f.before, f.after ?? [], [...f.moverPriorCostsCp, 200])?.main).toBe(false);
    expect(moveVerdictOf(f.fenBefore, f.san, f.before, f.after ?? [], null)?.main).toBe(false);
  });
  it('a lost game lost faster: …Ke7 against …Kg8 (6si, after Ng5+)', () => {
    const v = verdict('bank-6si-Ke7');
    expect(v?.grade).toBe('hastens');
    expect(v?.bestSan).toBe('Kg8');
  });
  it('…Nc3 dropping the knight is a blunder; fxg4 held', () => {
    expect(verdict('bank-26ZX-Nc3')?.grade).toBe('blunder');
  });
  it('a plain good move with nothing to say about it stays silent (Ne4, 26ZX move 16)', () => {
    expect(verdict('vc-26ZXZEiudhA-31')).toBeNull();
  });
  it('renders the grade with the cost in pawns', () => {
    const v = verdict('vc-1671V8LrEwk-15');
    expect(v).not.toBeNull();
    if (!v) return;
    const t = renderMoveVerdict({ ...v, piece: 'n', costWords: 'about a pawn and a half', gapWords: null }, 'Nc3', 'their', 'k');
    expect(renderMoveVerdict({ ...v, main: true, piece: 'n', costWords: 'about a pawn', gapWords: null }, 'Nc3', 'their', 'k')).toMatch(/their main mistake of the game so far/);
    expect(t).toMatch(/^Nc3 is (a|a real) mistake/);
  });
});

describe('standingOf — who stands better, and the count when it is the reason', () => {
  it('two pawns up at -2.2 (1671 after …Nc6)', () => {
    const f = at('vc-1671V8LrEwk-24');
    const fenAfter = 'r1bq1rk1/pppp1ppp/2n5/8/2B5/P1P5/3N1PPP/R2Q1RK1 w - - 1 13';
    const s = standingOf(fenAfter, f.after ?? []);
    expect(s?.materialEdge).toBe(2);
    expect(renderStandingWords({ band: s!.band, favoursStudent: true, materialEdge: s!.materialEdge, endgame: s!.endgame, mate: s!.mate }, 'k')).toBe('You are clearly better — you are two pawns up.');
  });
  it('a pawn up at +6.9 is winning for another reason: the count is not said', () => {
    const fen = 'r4b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 b - - 0 17';
    const s = standingOf(fen, FX[fen].before);
    expect(s?.band).toBe('decisive');
    expect(s?.materialEdge).toBe(0);
  });
  it('a queenless level board is a level endgame', () => {
    const fen = 'r1b4r/ppppk1pp/8/8/3Pn3/5N2/PP3PPP/RN2K2R w KQ - 0 13';
    const s = standingOf(fen, FX[fen].before);
    expect(s?.band).toBe('level');
    expect(s?.endgame).toBe(true);
  });
});

describe('decisionWeightOf — whether the choice mattered', () => {
  it('Nc6 was one of several equal retreats (1671 move 12)', () => {
    const f = at('vc-1671V8LrEwk-24');
    const d = decisionWeightOf(f.fenBefore, f.before, 'Nc6');
    expect(d?.moves).toEqual(expect.arrayContaining(['Ne6', 'Nc6', 'd5']));
  });
  it('never both "clearly the best" and "any of these" on one board (Be2, 6si move 6)', () => {
    const f = at('vc-6si_sctYAS0-11');
    expect(verdict('vc-6si_sctYAS0-11')?.grade).toBe('clear-best');
    expect(decisionWeightOf(f.fenBefore, f.before, 'Be2')).toBeNull();
  });
  it('a move worse than the equal set is not "one of them" (…Qb4, 26ZX)', () => {
    const f = at('vc-26ZXZEiudhA-22');
    expect(decisionWeightOf(f.fenBefore, f.before, 'Qb4', -74)).toBeNull();
  });
  it('the played form names the move played and the others', () => {
    const t = renderDecisionWeight({ moves: ['Nc6', 'Ne6', 'd5'], played: 'Nc6', mine: true, mover: 'w' }, 'x');
    expect(t).toMatch(/Nc6/);
    expect(t).not.toMatch(/next move/);
  });
});

describe('"any move is fine" read for the move a lesson just played (root-cause fix)', () => {
  const f = at('vc-26ZXZEiudhA-33'); // a5, c3, Rc1 within a pawn; Nc5 was played
  const top = ranked(f.before);
  it('the next-move form still speaks of the next move (Learn, live boards)', () => {
    expect(anyMoveFine(f.fenBefore, top)?.text).toMatch(/your next move/);
  });
  it('read for a played move outside the equal set, it says nothing', () => {
    expect(anyMoveFine(f.fenBefore, top, 'Nc5')).toBeNull();
  });
  it('read for a played move inside the set, it speaks of THAT move, never "your next move"', () => {
    const r = anyMoveFine(f.fenBefore, top, 'c3');
    expect(r?.text).toMatch(/c3/);
    expect(r?.text).not.toMatch(/next move/);
    expect(r?.idea).not.toMatch(/next move/);
  });
  it('depthClauses with the played move never says "your next move"', () => {
    const out = depthClauses({ theory: true, sound: null, fen: f.fenBefore, history: [], topLines: top, studentColor: 'w', nameMove: true, played: 'Nc5' });
    expect(out.some((c) => /next move/.test(c.text))).toBe(false);
    const live = depthClauses({ theory: true, sound: null, fen: f.fenBefore, history: [], topLines: top, studentColor: 'w', nameMove: true });
    expect(live.some((c) => /next move/.test(c.text))).toBe(true);
  });
});

describe('the registry reads it for the lesson fact set', () => {
  it('evalWords returns the grade and the standing for …f6', () => {
    const f = at('vc-6si_sctYAS0-24');
    const out = readBoardAll('evalWords', { words: { fenBefore: f.fenBefore, san: f.san, moverIsStudent: false, tense: 'past', namesPlayedMove: true }, student: 'w', before: ranked(f.before), after: ranked(f.after ?? []), priorCostsCp: null });
    expect(out.map((x) => x.text).join(' ')).toMatch(/f6 is (a|a real) mistake/);
    expect(out.some((x) => /You are winning/.test(x.text))).toBe(true);
  });
});

describe('the choice that hardly mattered, in a player\'s words (reviewer, 2026-12-06)', () => {
  const sixteen = ['Re3', 'Qa4', 'Rc1', 'Bb5', 'h3', 'h4', 'Nd4', 'Qd3', 'Qb1', 'Qc2', 'Qb3', 'Qd2', 'a4', 'Bd3', 'Qc1', 'Be2'];
  it('a long list is its count and the three closest, never sixteen SANs', () => {
    for (const k of ['a', 'b', 'c', 'd', 'e']) {
      const t = renderDecisionWeight({ moves: ['Rb1', ...sixteen], played: 'Rb1', mine: true, mover: 'w' }, k);
      expect(t).toMatch(/sixteen other moves/);
      expect(t).toContain('Re3, Qa4 and Rc1 the closest');
      expect(t).not.toContain('Be2');
    }
  });
  it('a Black move carries its "…"', () => {
    const t = renderDecisionWeight({ moves: ['b5', 'a6', 'Qa5+'], played: 'b5', mine: true, mover: 'b' }, 'x');
    expect(t).toMatch(/…b5/);
    expect(t).toMatch(/…a6/);
    expect(t).not.toMatch(/(^|[^…])\bb5\b/);
  });
  it('a short list is said in full', () => {
    expect(renderDecisionWeight({ moves: ['Nc6', 'Ne6', 'd5'], played: 'Nc6', mine: true, mover: 'w' }, 'x')).toMatch(/Ne6.*d5|d5.*Ne6/);
  });
});

describe('settledCountFen (mirror 1671V8LrEwk ply 22/46)', () => {
  it('counts the material after the take-back, not mid-trade', async () => {
    const { settledCountFen, standingOf } = await import('./evalWords');
    const { materialBalance } = await import('./pieceValues');
    const fen = 'r1bq1rk1/pppp1ppp/8/8/2Bn4/P1b5/1P1N1PPP/R2Q1RK1 w - - 0 12';
    const top = { evaluation: -250, mate: null, moves: ['b2c3', 'd4e6', 'd2e4'] };
    expect(materialBalance(fen)).toBe(-5);
    expect(materialBalance(settledCountFen(fen, top))).toBe(-2);
    const st = standingOf(fen, [top]);
    expect(st?.materialEdge).toBe(2);
    expect(st?.lead).toBe('two pawns');
  });
  it('leaves a board whose line grabs more (the gap widens) as it is', async () => {
    const { settledCountFen } = await import('./evalWords');
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2';
    expect(settledCountFen(fen, { evaluation: 0, mate: null, moves: ['e5d4', 'd1d4'] })).toBe(fen);
  });
});

describe('developOverGrab — the pawn can wait (mirror 1671V8LrEwk #21)', () => {
  it('castling a pawn up, with …Nxd4 just as good and the engine taking it after their reply', async () => {
    const { developOverGrab } = await import('./evalWords');
    const fen = 'r1bqk2r/pppp1ppp/2n5/8/1bBP4/2N5/PP1N1PPP/R2QK2R b KQkq - 0 9';
    const before = [['c6d4', -162], ['e8g8', -159], ['d7d5', -147], ['d7d6', -119], ['d8e7', -112]].map(([u, cp]) => ({ evaluation: cp as number, mate: null, moves: [u as string] }));
    const after = [{ evaluation: -165, mate: null, moves: ['e1g1', 'c6d4', 'c3d5', 'b4d2'] }];
    expect(developOverGrab(fen, 'O-O', before, after)).toMatchObject({ played: 'first', grabSan: 'Nxd4' });
    // the engine's line does not take it after their reply: nothing said
    expect(developOverGrab(fen, 'O-O', before, [{ evaluation: -165, mate: null, moves: ['e1g1', 'd7d5'] }])).toBeNull();
  });
});
