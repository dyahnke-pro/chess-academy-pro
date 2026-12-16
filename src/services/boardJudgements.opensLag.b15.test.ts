// Mirror build 15, 6si_sctYAS0 #51/#53: …f6 opens the centre while their king
// is on e8 with pieces at home against a castled king — the engine agrees.
import { describe, it, expect } from 'vitest';
import { developmentLag } from './boardJudgements';
import { renderDevelopmentLag } from './teachingSentence';
import type { AnalysisLine } from '../types';

const FEN = 'r3kbnr/p4ppp/1qn1p3/4P3/2pP4/5N2/2P2PPP/RNBQ1RK1 b kq - 1 12';
// The engine's depth-12 read after …f6 (White's view).
const AFTER: AnalysisLine = { rank: 1, evaluation: 391, mate: null, moves: ['b1d2', 'a7a5', 'd2c4', 'b6a6', 'd1d3', 'f8e7', 'f1e1'] };

describe('developmentLag — the centre opened by the side behind', () => {
  it('…f6: opens the centre with the king on e8 and the bishop and knight home', () => {
    const d = developmentLag(FEN, 'f6', AFTER);
    expect(d?.kind).toBe('opens');
    const text = renderDevelopmentLag({ mine: false, kind: d!.kind, king: d!.king, home: d!.home, homeTypes: d!.home.map((s) => ({ a8: 'r', h8: 'r', f8: 'b', g8: 'n' } as Record<string, string>)[s]), heavy: null, edgePawns: d!.edgePawns, breakSan: d!.breakSan }, 'k');
    expect(text).toMatch(/^…f6 opens the centre while their king is still on e8 and their .* have not moved\. An open centre helps the side that is ahead in development with its king castled — you — and the engine has you over three pawns ahead\.$/);
  });
  it('control: the engine has it level after the break — not said', () => {
    expect(developmentLag(FEN, 'f6', { ...AFTER, evaluation: 40 })?.kind).not.toBe('opens');
  });
  it('control: your king still on e1 — not said', () => {
    const fen = 'r3kbnr/p4ppp/1qn1p3/4P3/2pP4/5N2/2P2PPP/RNBQK2R b KQkq - 1 12';
    expect(developmentLag(fen, 'f6', AFTER)?.kind).not.toBe('opens');
  });
});
