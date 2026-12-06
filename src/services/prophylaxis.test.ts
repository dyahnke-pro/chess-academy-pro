import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { findProphylaxis, prophylaxisLine, prophylaxisProof, theirWantedMoves } from './prophylaxis';

const after = (sans: string[]): string => { const c = new Chess(); for (const s of sans) c.move(s); return c.fen(); };

describe('prophylaxis — the quiet move that stops their next move', () => {
  it('h3 before …Bg4 pins the knight on f3 to the queen on d1', () => {
    // 1.e4 e5 2.Nf3 d6 3.d4 Nf6 4.Nc3 Nc6 — White to move; …Bg4 would pin the f3 knight to the queen.
    const fenW = after(['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nc6']);
    const p = findProphylaxis(fenW);
    expect(p).not.toBeNull();
    expect(p?.kind).toBe('pin');
    expect(p?.intent.san).toBe('Bg4');
    expect(p?.victim.square).toBe('f3');
    expect(p?.prevention.san).toBe('h3');
    const line = prophylaxisLine(p!);
    // The pin once, then what stops it (OS-1 g2 ply 12).
    expect(line).toBe('h3 first — Bg4 would pin your knight on f3, and after h3 the pawn covers g4.');
    expect(prophylaxisProof(p!).full).toBe('Bg4 would pin your knight on f3, and after h3 the pawn covers g4');
    expect(prophylaxisProof(p!).exact).toBe(true);
  });

  it('quiet when nothing of theirs pins or kicks', () => {
    expect(findProphylaxis(new Chess().fen())).toBeNull();
  });

  it('a fork square is taken away: …Ne5 would fork both rooks, and d4 covers e5', () => {
    const fen = 'k7/5n2/8/8/2R3R1/3P4/8/7K w - - 0 1';
    const p = findProphylaxis(fen);
    expect(p?.kind).toBe('fork');
    expect(p?.intent.san).toBe('Ne5');
    expect(p?.prevention.san).toBe('d4');
    expect(prophylaxisLine(p!)).toBe('d4 first — Ne5 would fork your rook on c4, and after d4 the pawn covers e5.');
  });
});

// A-plan P2 (2026-10-16): Learn holds the stopping move, so the board read
// carries THEIR idea and their move to draw — and the idea never names h3.
describe('prevent, one move early, with the move held', () => {
  it('the held idea names their move and the victim, never the stopping move', async () => {
    const { readBoard } = await import('./boardComputers');
    const fenW = after(['e4', 'e5', 'Nf3', 'd6', 'd4', 'Nf6', 'Nc3', 'Nc6']);
    const r = readBoard('prophylaxis', { fen: fenW, engineFirstMoves: ['h2h3'] });
    expect(r?.heldForm?.text).toMatch(/^(What do they want here\?|What's their next move\?|What are they after\?) Bg4, to pin your knight on f3\. Find the move that stops it\.$/);
    expect(r?.heldForm?.text).not.toMatch(/h3/);
    expect(r?.heldForm?.squares).not.toContain('h3');
    expect(r?.marks?.theirs).toEqual({ from: 'c8', to: 'g4' });
  }, 60000);
  it('Learn speaks the held idea where the move cannot be named (wiring)', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync('src/components/Coach/CoachTeachPage.tsx', 'utf8');
    expect(src).toMatch(/if \(phRead && !\(moveAdviceHere\?\.speak && !held\) && phRead\.heldForm\) \{/);
    expect(src).toMatch(/queueSpokenHint\(probe\.fen\(\), \{ computer: phRead\.computer, text: phRead\.heldForm\.text, lane: 'prophylaxis', proof: phRead\.heldForm\.proof/);
  });
});

describe('a pawn that stands on their square takes it first (Danya BGTB: "after c4 the pawn covers c4")', () => {
  it('never says a pawn covers its own square', () => {
    const p = { kind: 'kick', intent: { san: 'c4', from: 'c5', to: 'c4', piece: 'p' }, victim: { square: 'd3', piece: 'q' },
      prevention: { san: 'c4', from: 'c3', to: 'c4', piece: 'p' }, squares: ['c4', 'd3'] } as unknown as Parameters<typeof prophylaxisProof>[0];
    expect(prophylaxisProof(p).full).toBe('their pawn to c4 would hit your queen on d3, and your pawn gets there first');
  });
  // Danya narration test 2026-11-19, weak squares who cares #7: one bare
  // "e4" for your move and theirs. Theirs is named as theirs.
  it('names their move as theirs when it has the same SAN as yours', () => {
    const p = { kind: 'kick', intent: { san: 'e4', from: 'e5', to: 'e4', piece: 'p' }, victim: { square: 'f3', piece: 'n' },
      prevention: { san: 'e4', from: 'e3', to: 'e4', piece: 'p' }, squares: ['e4', 'f3'] } as unknown as Parameters<typeof prophylaxisProof>[0];
    expect(prophylaxisLine(p)).toBe('e4 first — their pawn to e4 would hit your knight on f3, and your pawn gets there first.');
  });
  it('a different move keeps its SAN (control)', () => {
    const p = { kind: 'pin', intent: { san: 'Bg4', from: 'c8', to: 'g4', piece: 'b' }, victim: { square: 'f3', piece: 'n' },
      prevention: { san: 'h3', from: 'h2', to: 'h3', piece: 'p' }, squares: ['g4', 'f3'] } as unknown as Parameters<typeof prophylaxisProof>[0];
    expect(prophylaxisProof(p).full).toBe('Bg4 would pin your knight on f3, and after h3 the pawn covers g4');
  });
});

describe('a want that drops more than it wins is no plan (2026-11-17)', () => {
  it('Najdorf …e5 at once: Bg5 would pin the knight, but …exd4 wins the knight on d4', () => {
    const c = new Chess();
    for (const s of ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5']) c.move(s);
    const wants = theirWantedMoves(c.fen(), 'b');
    expect(wants.some((w) => w.san === 'Bg5')).toBe(false);
  });
});
