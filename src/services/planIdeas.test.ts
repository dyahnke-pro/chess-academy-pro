// planIdeas on real boards from the transcript gold (five Naroditsky games),
// each read positive and negative. The engine lines are the saved reads
// (`planIdeas.reads.json`, Stockfish depth 14, MultiPV 5).
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { planIdeas, type PlanIdea } from './planIdeas';
import { knownAttack } from './attackLibrary';
import { renderPlanIdea } from './teachingSentence';
import { boardPlanFacts } from './boardPlanFacts';
import reads from './planIdeas.reads.json';

type Line = { moves: string[]; cp: number | null; mate: number | null };
const R = reads as Record<string, Line[]>;
const at = (fen: string, prior: { fenBefore: string; san: string } | null = null): PlanIdea[] => planIdeas({ fen, prior, lines: R[fen] ?? [] });
const kind = <K extends PlanIdea['kind']>(ps: PlanIdea[], k: K, side?: 'w' | 'b'): Extract<PlanIdea, { kind: K }> | undefined =>
  ps.find((p) => p.kind === k && (!side || p.side === side)) as Extract<PlanIdea, { kind: K }> | undefined;
const after = (fen: string, san: string): string => { const c = new Chess(fen); c.move(san); return c.fen(); };

// French Advance after 6…b5 (6si_sctYAS0): Black's chain b5-c4-d5.
const CHAIN = 'r1bqkbnr/p4ppp/2n1p3/1p1pP3/2pP4/5N2/PPP1BPPP/RNBQK2R w KQkq - 0 7';
// …after 11…dxc4: the c4 pawn is deep in White's half.
const DEEP = 'r3kbnr/p4ppp/1qn1p3/4P3/2pP4/5N2/2P2PPP/RNBQK2R w KQkq - 0 12';
// King's Indian Sämisch after 6…e5 (2Mys0GRUgM4).
const SAMISCH = 'rnbq1rk1/ppp2pbp/3p1np1/4p3/2PPP3/2N1BP2/PP4PP/R2QKBNR w KQ - 0 7';
// Caro Fantasy after 13…O-O-O (475QvJRimkI), White to move.
const OPPOSITE = '2kr1r2/ppqn1ppp/2pb1n2/4p1B1/3PP3/2PB1R2/PP1N2PP/R3Q1K1 w - - 5 14';

describe('chain-lever', () => {
  it('hits the front link first, b3 at c4, then a4 at b5', () => {
    const p = kind(at(CHAIN), 'chain-lever', 'w');
    expect(p?.levers.map((l) => [l.move, l.hits])).toEqual([['b3', 'c4'], ['a4', 'b5']]);
  });
  it('names the prep a lever square needs: …a6 before …b5 at c4 (KID, c4 hit by Nc3 too)', () => {
    const p = kind(at('rnbq1rk1/pp3pbp/2pp1np1/3Pp3/2P1P3/2N1BP2/PP1Q2PP/R3KBNR b KQ - 1 8'), 'chain-lever', 'b');
    expect(p?.levers).toContainEqual({ move: 'b5', hits: 'c4', prep: 'a6' });
  });
  it('is silent with no chain (the start board)', () => {
    expect(kind(at(new Chess().fen()), 'chain-lever')).toBeUndefined();
  });
});

describe('pawn-guard and pawn-target', () => {
  it('c3 guards d4 and the engine plays it; the c4 pawn is a target hit by Nd2 and Qe2', () => {
    const ps = at(DEEP);
    expect(kind(ps, 'pawn-guard', 'w')).toMatchObject({ pawn: 'd4', move: 'c3' });
    const t = kind(ps, 'pawn-target', 'w');
    expect(t?.pawn).toBe('c4');
    expect(t?.hitters.map((h) => h.move)).toEqual(expect.arrayContaining(['Nbd2', 'Qe2']));
    expect(t?.hitters.map((h) => h.move)).not.toContain('Nc3');
  });
  it('a knight standing on the guarding square steps aside first (26ZXZEiudhA, Nc3 then c3)', () => {
    const p = kind(at('r1br2k1/1pp1bppp/p1nqpn2/6B1/P1BP4/2N2N1P/1PP2PP1/R2Q1RK1 w - - 1 11'), 'pawn-guard', 'w');
    expect(p).toMatchObject({ pawn: 'd4', move: 'c3', blocker: { piece: 'n', square: 'c3' } });
  });
  it('no pawn target while a pawn of theirs can still guard it (b5 still guards c4)', () => {
    expect(kind(at(CHAIN), 'pawn-target', 'w')).toBeUndefined();
  });
  it('bxc4 leaves the c4 pawn without a pawn to guard it', () => {
    const p = kind(at('r3kbnr/p4ppp/1qn1p3/1b1pP3/2pP4/1P3N2/2P1BPPP/RNBQK2R w KQkq - 0 10'), 'capture-target', 'w');
    expect(p).toMatchObject({ capture: 'bxc4', recapture: 'dxc4', pawn: 'c4' });
  });
});

describe('fianchetto-attack', () => {
  it('Sämisch: close with d5, Qd2, castle long, Bh6, the h-pawn at g6', () => {
    const p = kind(at(SAMISCH), 'fianchetto-attack', 'w');
    expect(p).toMatchObject({ close: 'd5', develop: ['Qd2'], castleLong: true, trade: 'Bh6', hPawn: { to: 'h5', hits: 'g6' }, gPawn: { support: 'f3', kicks: 'f6' } });
    const text = renderPlanIdea(p as PlanIdea, 'w', 'k');
    expect(text).toMatch(/d5 closes the centre, Qd2 lines up on the dark squares and you castle long/);
  });
  it('is silent without a fianchetto (no pawn on g6)', () => {
    expect(kind(at('r1bq1rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQ - 0 6'), 'fianchetto-attack')).toBeUndefined();
  });
});

describe('storm-slow and the knownAttack veto', () => {
  it('the b-pawn storm is two moves off and no good engine move starts it: pieces instead', () => {
    const p = kind(at(OPPOSITE), 'storm-slow', 'w');
    expect(p).toMatchObject({ pawn: 'b2', contact: 'b5', pushes: 2, piece: 'Nc4' });
  });
  it('knownAttack no longer calls the storm the plan when the engine disagrees', () => {
    expect(knownAttack(OPPOSITE, 'w', 120, null)).not.toBeNull();
    expect(knownAttack(OPPOSITE, 'w', 120, R[OPPOSITE])).toBeNull();
  });
});

describe('majority, rooks, development, swing', () => {
  const B = 'r4rk1/ppp2ppp/2n1bq2/3p4/8/P1P2N2/5PPP/1R1QRBK1 b - - 5 16';
  it('two pawns up on the queenside: c5 and then d4', () => {
    expect(kind(at(B), 'majority-push', 'b')).toMatchObject({ pawn: 'd5', support: 'c5', push: 'd4' });
  });
  it('level pawns with queens on: no majority plan (the Sämisch board)', () => {
    expect(kind(at(SAMISCH), 'majority-push')).toBeUndefined();
  });
  it('the rooks to the open e-file and behind d5', () => {
    expect(kind(at(B), 'rooks-centre', 'b')).toMatchObject({ open: { file: 'e', move: 'Rae8' }, behind: { pawn: 'd5', move: 'Rad8' } });
  });
  it('no rooks-centre while a minor is at home', () => {
    expect(kind(at(DEEP), 'rooks-centre', 'w')).toBeUndefined();
  });
  it('stops at a move in between: Nc3 d4 Bg5 is "Nc3", never "Nc3 first, then Bg5" (Bg5 is not legal before d4)', () => {
    const fen = 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const lines = [{ moves: ['b1c3', 'd7d5', 'd2d4', 'g8f6', 'c1g5', 'd5e4'], cp: 32, mate: null }];
    expect(kind(planIdeas({ fen, prior: null, lines }), 'develop-next', 'w')?.moves).toEqual(['Nc3']);
  });
  it('a good line that develops: Bg5 first, then Nbd2', () => {
    expect(kind(at('r2qkb1r/pp1n1ppp/2p2n2/4p2b/2BPP3/2P2N2/PP4PP/RNBQ1RK1 w kq - 1 9'), 'develop-next', 'w')?.moves).toEqual(['Bg5', 'Nbd2']);
  });
});

describe('what the move changed', () => {
  it('…Rf8 gives up short castling: the king goes long', () => {
    const before = 'r3k2r/ppqn1ppp/2pb1n2/4p1B1/2BPP3/2P2R2/PP1N2PP/R3Q1K1 b kq - 2 12';
    expect(kind(at(after(before, 'Rf8'), { fenBefore: before, san: 'Rf8' }), 'castle-signal')).toMatchObject({ side: 'b', move: 'Rf8' });
  });
  it('…Ng8 frees the f-pawn for …f6 or …f5', () => {
    const before = '2k1rr2/ppqn1ppp/2pb1n2/4p1B1/2NPP3/2PB1RQ1/PP4PP/R5K1 b - - 8 15';
    const p = kind(at(after(before, 'Ng8'), { fenBefore: before, san: 'Ng8' }), 'pawn-freed');
    expect(p).toMatchObject({ side: 'b', pawn: 'f7', pushes: ['f6', 'f5'], hits: 'e4' });
  });
  it('…f6 leaves e6 with no pawn to guard it: a new target beside c4, in front of the king', () => {
    const before = 'r3kbnr/p4ppp/1qn1p3/4P3/2pP4/5N2/2P2PPP/RNBQ1RK1 b kq - 1 12';
    const p = kind(at(after(before, 'f6'), { fenBefore: before, san: 'f6' }), 'target-shift');
    expect(p).toMatchObject({ side: 'w', pawn: 'e6', was: ['c4'], shieldsKing: 'e8' });
  });
  it('a developing move changes no target', () => {
    const before = 'r3kbnr/p4ppp/1qn1p3/4P3/2pP4/5N2/2P2PPP/RNBQ1RK1 b kq - 1 12';
    expect(kind(at(after(before, 'Nge7'), { fenBefore: before, san: 'Nge7' }), 'target-shift')).toBeUndefined();
  });
});

describe('greek-gift-setup, outpost-trade, if-kicked', () => {
  it('Bd3 aimed at h7, Nf3 a jump from g5, their king still on e8: the Greek gift setup', () => {
    expect(kind(at('r1bqkbnr/pp3ppp/2n1p3/3pP3/2pP4/3B1N2/PPP2PPP/RNBQK2R w KQkq - 0 6'), 'greek-gift-setup', 'w')).toMatchObject({ bishop: 'd3', knight: 'f3', king: 'e8' });
  });
  it('no setup once a knight of theirs guards h7 from f6', () => {
    expect(kind(at('r1bqkb1r/pp3ppp/2n1pn2/3p4/2pP4/3B1N2/PPP2PPP/RNBQK2R w KQkq - 0 6'), 'greek-gift-setup', 'w')).toBeUndefined();
  });
  it('Ba3 offers to trade the f8 bishop, the only guard of d6', () => {
    expect(kind(at(DEEP), 'outpost-trade', 'w')).toMatchObject({ move: 'Ba3', bishop: 'f8', hole: 'd6' });
  });
  it('no outpost trade on the start board', () => {
    expect(kind(at(new Chess().fen()), 'outpost-trade')).toBeUndefined();
  });
  it('if …Na5 hits the c4 bishop, it drops back to d3 aimed at the king on g8 (a good engine line plays it)', () => {
    expect(kind(at('r1br2k1/1pp1bppp/p1n1pn2/6B1/PqBP4/1P3N1P/2P1NPP1/R2Q1RK1 b - - 0 12'), 'if-kicked', 'w')).toMatchObject({ their: 'Na5', from: 'c4', to: 'd3', king: 'g8' });
  });
  it('no if-kicked without engine lines', () => {
    expect(planIdeas({ fen: 'r1br2k1/1pp1bppp/p1n1pn2/6B1/PqBP4/1P3N1P/2P1NPP1/R2Q1RK1 b - - 0 12', prior: null, lines: [] }).some((p) => p.kind === 'if-kicked')).toBe(false);
  });
});

describe('base-choice, line-regain, the lever order, both seats', () => {
  it('c3 holds d4; Bd3 develops and lets …cxd4 take the base, priced by the engine', () => {
    expect(kind(at('r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/5N2/PPP2PPP/RNBQKB1R w KQkq - 2 5'), 'base-choice', 'w')).toMatchObject({ base: 'd4', hold: 'c3', develop: 'Bd3', capture: 'cxd4', played: false });
  });
  it('after Nf3 the base is left to …cxd4, where c3 would have held it', () => {
    const before = 'rnbqkbnr/pp3ppp/4p3/2ppP3/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 0 4';
    expect(kind(at(after(before, 'Nf3'), { fenBefore: before, san: 'Nf3' }), 'base-choice', 'w')).toMatchObject({ hold: 'c3', capture: 'cxd4', played: true });
  });
  it('no base-choice after c3 itself', () => {
    const before = 'rnbqkbnr/pp3ppp/4p3/2ppP3/3P4/8/PPP2PPP/RNBQKBNR w KQkq - 0 4';
    expect(kind(at(after(before, 'c3'), { fenBefore: before, san: 'c3' }), 'base-choice')).toBeUndefined();
  });
  it('after …fxg6, Nbxd4 wins the pawn back', () => {
    expect(kind(at('r1bqk2r/pp3ppp/1bn1p1B1/3pP3/3p4/1N3N2/PPP2PPP/R1BQR1K1 b kq - 0 12'), 'line-regain', 'w')).toMatchObject({ after: 'fxg6', regain: 'Nbxd4' });
  });
  it('b3 before a4: after a4 the b5 pawn steps on to b4 and the lever hits nothing', () => {
    expect(kind(at(CHAIN), 'chain-lever', 'w')?.order).toEqual({ first: 'b3', later: 'a4', link: 'b5', step: 'b4' });
  });
  it('the side not to move gets its plan from the mover\'s best line (Black\'s Bd6 on White\'s turn)', () => {
    const p = kind(at('r2qkb1r/pp1n1ppp/2p2n2/4p2b/2BPP3/2P2N2/PP4PP/RNBQ1RK1 w kq - 1 9'), 'develop-next', 'b');
    expect(p?.moves[0]).toBe('Bd6');
  });
});

describe('minority attack, rook behind, open file, route, grab or develop', () => {
  const CARLSBAD = 'r3k2r/pp1n1ppp/2pq1n2/3p1b2/3P4/2N1PN1P/PP2BPP1/R2Q1RK1 b kq - 0 11';
  it('the Carlsbad minority attack: b4 and b5 at c6', () => {
    expect(kind(at(CARLSBAD), 'minority-attack', 'w')).toMatchObject({ pawns: ['b4', 'b5'], target: 'c6' });
  });
  it('no minority attack with a white c-pawn on the board (the start board)', () => {
    expect(kind(at(new Chess().fen()), 'minority-attack')).toBeUndefined();
  });
  it('…Rf8 puts the rook behind f5, backing …f4 (the best line plays it)', () => {
    expect(kind(at('r5k1/1p4pp/2pqr3/p2n1p2/3Pp3/P3P2P/1PRQ1PP1/R4NK1 b - - 1 22'), 'rook-behind', 'b')).toMatchObject({ move: 'Rf8', pawn: 'f5', push: 'f4' });
  });
  it('the h-file half-open toward the white king, a black rook on h8', () => {
    expect(kind(at('r1b2k1r/pp2q1p1/2p2bn1/3p2p1/8/2PQB3/PP3PPP/RN3RK1 b - - 0 18'), 'open-file-king', 'b')).toMatchObject({ file: 'h', rook: 'h8', king: 'g1', half: true });
  });
  it('a knight route from a good line: …Nf6 and …Nd5', () => {
    expect(at('r3r1k1/pp1n1ppp/2pq4/5b2/3Pp3/4P2P/PP1QBPPN/R3R1K1 b - - 1 15').filter((p) => p.kind === 'route' && p.side === 'b').map((p) => (p as { moves: string[] }).moves)).toContainEqual(['Nf6', 'Nd5']);
  });
  it('a single jump out of a passive post: Ng3 from f1', () => {
    expect(at('r5k1/1p4pp/2pqr3/3n1p2/p2Pp3/P3P2P/1PRQ1PP1/R4NK1 w - - 0 23').some((p) => p.kind === 'route' && p.side === 'w' && p.moves[0] === 'Ng3' && p.from === 'f1')).toBe(true);
  });
  it('a gambit pawn: ignore it, take it, or push past it, each priced', () => {
    expect(kind(at('r1bqk1nr/ppppbppp/2n5/8/2BpP3/2P2N2/PP3PPP/RNBQK2R b KQkq - 0 5'), 'pawn-offer', 'b')).toMatchObject({ offer: 'c3', take: 'dxc3', push: 'd3', best: 'Na5' });
  });
  it('d5, freeing the c8 bishop, beats grabbing b2 (engine depth 16 on the board before)', () => {
    const before = 'r1b2k1r/pp1pq1p1/2p2bB1/6p1/2n5/2PQB3/PP3PPP/RN2K2R b KQ - 0 16';
    const p = planIdeas({ fen: after(before, 'Nxb2'), prior: { fenBefore: before, san: 'Nxb2' }, lines: R[after(before, 'Nxb2')] ?? [], priorLines: R[before] });
    expect(kind(p, 'grab-or-develop', 'b')).toMatchObject({ grab: 'Nxb2', develop: 'd5', frees: 'c8', played: 'Nxb2' });
  });
});

describe('the weak-pawn plan hits a pawn deep in your half (boardPlanFacts)', () => {
  it('names Nd2, never "plant your knight on c3"', () => {
    const text = boardPlanFacts(DEEP, 'white')?.plans.map((p) => p.text).join(' ') ?? '';
    expect(text).toMatch(/bring your knight on f3 to d2, where it hits it/);
    expect(text).not.toMatch(/knight on c3, in front of it/);
    expect(text).not.toMatch(/stack your rooks/);
  });
});

describe('fianchetto-attack, reviewer finds (2026-12-06)', () => {
  it('ends on an h-pawn already past h5 (the walk to h5 looped forever)', () => {
    const fen = 'rnbq1rk1/ppp1ppb1/3p1npP/8/3PP3/2N1B3/PPPQ1PP1/2KR1BNR b - - 0 9';
    const p = kind(at(fen), 'fianchetto-attack', 'w');
    expect(p?.hPawn ?? null).toBeNull();
  });
  it('says g4, not g5, when Black is the side pushing the g-pawn', () => {
    const p: PlanIdea = { kind: 'fianchetto-attack', side: 'b', king: 'g1', bishop: 'g2', close: null, develop: [], castleLong: false, trade: 'Bh3', hPawn: null, gPawn: { support: 'f6', kicks: 'f3' } };
    const t = renderPlanIdea(p, 'b', 'k');
    expect(t).toContain('g4 would kick their knight off f3');
    expect(t).not.toContain('g5');
  });
});

describe('the opponent\'s plan is never an order to the student (reviewer, 2026-12-06)', () => {
  it('their chain lever: no "Take your pawn chain apart"', () => {
    const p = kind(at(CHAIN), 'chain-lever', 'w');
    expect(p).toBeDefined();
    for (const k of ['a', 'b', 'c', 'd']) {
      const t = renderPlanIdea(p!, 'b', k);
      expect(t).not.toMatch(/^Take your/);
    }
  });
  it('their slow storm: no "Attack with pieces instead" to the student', () => {
    const p = kind(at(OPPOSITE), 'storm-slow', 'w');
    expect(p).toBeDefined();
    const t = renderPlanIdea(p!, 'b', 'k');
    expect(t).not.toContain('Attack with pieces instead');
    expect(t).toContain('among their best moves');
  });
});

describe('a Black move in a plan carries its "…" (reviewer, 2026-12-06)', () => {
  it('Black\'s develop-next and chain levers are dotted; White\'s are not', () => {
    const b: PlanIdea = { kind: 'develop-next', side: 'b', moves: ['Bd7', 'Nge7'] };
    expect(renderPlanIdea(b, 'w', 'k')).toBe('Their development plan: …Bd7 first, then …Nge7.');
    const w: PlanIdea = { kind: 'develop-next', side: 'w', moves: ['O-O'] };
    expect(renderPlanIdea(w, 'w', 'k')).toBe('Next comes development: O-O, the king to safety and a rook toward the centre.');
    const bc: PlanIdea = { kind: 'develop-next', side: 'b', moves: ['O-O'] };
    expect(renderPlanIdea(bc, 'b', 'k')).toContain('…O-O, the king to safety');
  });
  it('a capture by one side and the take-back by the other are marked each by its own mover', () => {
    const p: PlanIdea = { kind: 'capture-target', side: 'w', capture: 'bxc4', recapture: 'dxc4', pawn: 'c4' };
    expect(renderPlanIdea(p, 'w', 'k')).toMatch(/^bxc4 changes the structure: after …dxc4 takes back/);
  });
});
