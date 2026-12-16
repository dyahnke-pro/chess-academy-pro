// purposeIdeas — what a move is for, on real boards from the transcript gold
// (five Naroditsky games), with negative controls. Reads for the engine kinds
// are saved Stockfish reads (`danyaPurpose.reads.json`), never re-run.
import { describe, it, expect } from 'vitest';
import { purposeIdeas, type PurposeIdea } from './purposeIdeas';
import { renderPurposeIdea } from './teachingSentence';
import reads from './__fixtures__/danyaPurpose.reads.json';
import jobs from '../../scripts/danya-gold/purpose-jobs.json';
import type { AnalysisLine } from '../types';

type Raw = { evaluation: number; mate: number | null; moves: string[] };
const R = reads as unknown as Record<string, { before: Raw[]; after: Raw[]; passAfter: Raw[] }>;
const J = jobs as unknown as Record<string, { fenBefore: string; san: string; line: string[] | null }>;
const rk = (ls: Raw[]): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }));
const NONE = { before: [], after: [], passAfter: [] };

function ideas(fen: string, san: string, lines: string[][] = [], key?: string): PurposeIdea[] {
  const r = key ? { before: rk(R[key].before), after: rk(R[key].after), passAfter: rk(R[key].passAfter) } : NONE;
  return purposeIdeas({ fenBefore: fen, san, lines, ...r });
}
const kinds = (xs: PurposeIdea[]): string[] => xs.map((x) => x.kind);
const say = (x: PurposeIdea, san: string, fen: string): string => renderPurposeIdea(x, san, true, fen);

describe('room made for the next move in the line', () => {
  it('Ne2 clears c3 for the c-pawn, which then guards d4 (engine line …Nh5 c3)', () => {
    const j = J['26ZXZEiudhA:22'];
    const x = ideas(j.fenBefore, j.san, [['Nh5', 'c3', 'Bxg5', 'Nxg5']]).find((p) => p.kind === 'room');
    expect(x && say(x, j.san, j.fenBefore)).toMatch(/Ne2 clears c3 for your c-pawn.*guards your pawn on d4/);
  });
  it('Nde5 clears d3 for the bishop aimed at h7, beside the king', () => {
    const j = J['26ZXZEiudhA:47'];
    const x = ideas(j.fenBefore, j.san, [j.line ?? []]).find((p) => p.kind === 'room');
    expect(x && say(x, j.san, j.fenBefore)).toMatch(/clears d3 for your bishop.*h7, beside their king/);
  });
  it('no room when the line never uses the square (negative)', () => {
    const j = J['26ZXZEiudhA:22'];
    expect(kinds(ideas(j.fenBefore, j.san, [['Qb4', 'b3']]))).not.toContain('room');
  });
});

describe('the piece heads on', () => {
  it('Nd3 heads for e5, bearing on f7 beside the king', () => {
    const j = J['26ZXZEiudhA:42'];
    const x = ideas(j.fenBefore, j.san, [j.line ?? []]).find((p) => p.kind === 'heads');
    expect(x && say(x, j.san, j.fenBefore)).toMatch(/Nd3 heads for e5.*f7, beside their king/);
  });
});

describe('the x-ray', () => {
  it('Re1 lines up with the queen on e7 through the e2 knight and the e6 pawn', () => {
    const j = J['26ZXZEiudhA:32'];
    const x = ideas(j.fenBefore, j.san).find((p) => p.kind === 'lineUp');
    expect(x && say(x, j.san, j.fenBefore)).toBe('Re1 lines up with their queen on e7: only your knight and their pawn stand between.');
  });
  it('one piece of theirs between is a pin, and pawns alone are a wall (negatives)', () => {
    const bg5 = J['475QvJRimkI:36'];
    expect(kinds(ideas(bg5.fenBefore, bg5.san))).not.toContain('lineUp');
    // 9.Qe1 behind the locked e4/e5 pawns.
    expect(kinds(ideas('r2qkb1r/pp1n1ppp/2p2n2/4p2b/2BPP3/2P2N2/PP4PP/RNBQ1RK1 w kq - 1 9', 'Qe1'))).not.toContain('lineUp');
  });
});

describe('out of the pin', () => {
  it('Qe1 steps out of the Bh5 pin on the f3 knight', () => {
    const j = J['475QvJRimkI:16'];
    const x = ideas(j.fenBefore, j.san).find((p) => p.kind === 'unpin');
    expect(x && say(x, j.san, j.fenBefore)).toMatch(/steps your queen out of the pin: their bishop on h5 no longer pins your knight on f3/);
  });
  it('a move of the pinned piece itself is no unpin (negative)', () => {
    const j = J['475QvJRimkI:16'];
    expect(kinds(ideas(j.fenBefore, 'Nbd2'))).not.toContain('unpin');
  });
});

describe('the queen comes out', () => {
  it('…Qf6 past the opening, minors out', () => {
    const j = J['1671V8LrEwk:40'];
    expect(kinds(ideas(j.fenBefore, j.san))).toContain('queenOut');
  });
  it('never in the opening with minors at home (negative)', () => {
    expect(kinds(ideas('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'Qh5'))).not.toContain('queenOut');
  });
});

describe('pressure', () => {
  it('…Nc6 hits d4 as often as it is guarded, and losing a guard drops it', () => {
    const j = J['26ZXZEiudhA:3'];
    const x = ideas(j.fenBefore, j.san).find((p) => p.kind === 'pressure');
    expect(x).toMatchObject({ target: { square: 'd4' }, attackers: 2 });
  });
  it('a guarded pawn hit once is no pressure (negative)', () => {
    expect(kinds(ideas('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'Nf3'))).not.toContain('pressure');
  });
});

describe('two threats at once (engine reads)', () => {
  it('Nxe5 threatens Nxc6 and Qh5+', () => {
    const j = J['6si_sctYAS0:108'];
    const x = ideas(j.fenBefore, j.san, [], '6si_sctYAS0:108').find((p) => p.kind === 'twoThreats');
    expect(x && say(x, j.san, j.fenBefore)).toBe('Nxe5 makes two threats at once: Nxc6 and Qh5+. One move cannot meet both.');
  });
  it('no reads, no claim (negative)', () => {
    const j = J['6si_sctYAS0:108'];
    expect(kinds(ideas(j.fenBefore, j.san))).not.toContain('twoThreats');
  });
});

describe('safe from the kick', () => {
  it('Be3 is safe from Ng4: f3 covers g4', () => {
    const j = J['2Mys0GRUgM4:13'];
    const x = ideas(j.fenBefore, j.san).find((p) => p.kind === 'kickSafe');
    expect(x && say(x, j.san, j.fenBefore)).toBe('On e3 your bishop is safe from Ng4: your pawn on f3 covers g4.');
  });
  it('a knight is not "kicked" by a knight (negative: 2…Nc6 against Nd4)', () => {
    expect(kinds(ideas('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'Nc6'))).not.toContain('kickSafe');
  });
});

describe('the guard handed over', () => {
  it('Bd3 guards e4 so the d2 knight can go to c4', () => {
    const j = J['475QvJRimkI:54'];
    const x = ideas(j.fenBefore, j.san, [j.line ?? []]).find((p) => p.kind === 'handover');
    expect(x && say(x, j.san, j.fenBefore)).toMatch(/Bd3 adds a guard to your pawn on e4.*knight is free to go to c4/);
  });
});

describe('the king off the line first (engine reads)', () => {
  it('after Bg5, …Qb6 pins d4 to g1, and Kh1 was as good', () => {
    const j = J['475QvJRimkI:36'];
    const x = ideas(j.fenBefore, j.san, [], '475QvJRimkI:36').find((p) => p.kind === 'kingOffLine');
    expect(x && say(x, j.san, j.fenBefore)).toBe('After Qb6, your pawn on d4 is pinned to your king on g1. Kh1 first takes the king off that diagonal.');
  });
});

describe('the alternative of the same worth', () => {
  it('gxf3 would also have guarded e4', () => {
    const j = J['475QvJRimkI:29'];
    const x = ideas(j.fenBefore, j.san, [], '475QvJRimkI:29').find((p) => p.kind === 'otherRecapture');
    expect(x && say(x, j.san, j.fenBefore)).toMatch(/^gxf3 was just as good, and it would also have guarded your pawn on e4/);
  });
  it('Re1 keeps the queen on d1 guarding d4 (Qe2 was as good and leaves it short)', () => {
    const j = J['6si_sctYAS0:61'];
    const x = ideas(j.fenBefore, j.san, [], '6si_sctYAS0:61').find((p) => p.kind === 'keepsGuard');
    expect(x && say(x, j.san, j.fenBefore)).toMatch(/^Re1 keeps your queen on d1, where it guards your pawn on d4/);
  });
});

// THE GUARD KEPT HOME is said only while the guard is still needed: a move that
// itself adds a guard took the duty over (1671V8LrEwk ply 36, …c6 beside the
// e6 bishop on d5 — the guard-handover read, never "keeps your bishop on e6").
describe('the guard kept home', () => {
  const fen = 'r4rk1/p1p2ppp/1p2bq2/nQ1p4/8/P1P2N2/5PPP/1R2RBK1 b - - 3 18';
  const line = (uci: string): AnalysisLine => ({ evaluation: -500, mate: null, moves: [uci], rank: 1 } as unknown as AnalysisLine);
  const run = (san: string, played: string): PurposeIdea[] => purposeIdeas({ fenBefore: fen, san, lines: [], before: [line(played), line('e6f5')], after: [], passAfter: [] });
  it('…c6 guards d5 itself: the bishop is not "kept" on e6', () => {
    expect(kinds(run('c6', 'c7c6'))).not.toContain('keepsGuard');
  });
  it('control: …h6 adds no guard, and …Bf5 (as good) would leave d5 hit — the bishop is kept home', () => {
    const x = run('h6', 'h7h6').find((p) => p.kind === 'keepsGuard');
    expect(x && say(x, 'h6', fen)).toMatch(/keeps your bishop on e6, where it guards your pawn on d5/);
  });
});
