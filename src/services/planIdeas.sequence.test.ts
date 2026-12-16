// The sequence plans (transcript gold, plans group 2026-12-07): line-plan,
// cannot-stop, target-gone, develop-lag, ending-plan, clear-queening and the
// swing read off a good line. Real gold boards with their saved engine reads;
// a board-truth sweep over every fixture board.
import { describe, it, expect } from 'vitest';
import { Chess, type Square } from 'chess.js';
import { planIdeas, type PlanIdea } from './planIdeas';
import { renderPlanIdea } from './teachingSentence';
import reads from './planIdeas.reads.json';

type Line = { moves: string[]; cp: number | null; mate: number | null };
const READS = reads as Record<string, Line[]>;
const read = (fen: string, prior: { fenBefore: string; san: string } | null = null): PlanIdea[] => planIdeas({ fen, prior, lines: READS[fen] ?? [] });
const said = (fen: string, student: 'w' | 'b', prior: { fenBefore: string; san: string } | null = null): string[] => read(fen, prior).map((p) => renderPlanIdea(p, student, 'k'));
const of = <K extends PlanIdea['kind']>(ps: PlanIdea[], k: K): Array<Extract<PlanIdea, { kind: K }>> => ps.filter((p): p is Extract<PlanIdea, { kind: K }> => p.kind === k);

describe('line-plan', () => {
  it('…h5 drives the knight off g4, then …f5 (QGD, after …f6)', () => {
    const t = said('r5k1/1p4pp/2pqrp2/p2n4/3Pp1N1/P3P2P/1PRQ1PP1/R5K1 w - - 0 21', 'w');
    expect(t.some((x) => /…h5 hits your knight on g4, …f5 backs their pawn on e4/.test(x))).toBe(true);
  });
  it('…Qg6 aims at g2, then the knight heads back via f6 to d5', () => {
    const t = said('r3r1k1/pp1n1ppp/2pq4/5b2/3Pp3/4P2P/PP1QBPPN/R3R1K1 b - - 1 15', 'w');
    expect(t.some((x) => /…Qg6 aims at your pawn on g2 in front of your king, …Nf6 heads for d5, then …Nd5/.test(x))).toBe(true);
  });
  it('a unit hit that is not on the board read names the reply that put it there', () => {
    // Every "hits" whose unit stands elsewhere on the board read carries its reply.
    let checked = 0;
    for (const [fen, lines] of Object.entries(READS)) {
      const c = new Chess(fen);
      for (const p of of(planIdeas({ fen, prior: null, lines }), 'line-plan')) {
        for (const st of p.steps) for (const d of st.does) {
          if (d.k !== 'hits') continue;
          const u = c.get(d.square as Square);
          if (!u || u.type !== d.piece || u.color === p.side) { checked += 1; expect(st.after, `${fen} ${st.move}`).not.toBeNull(); }
        }
      }
    }
    expect(checked).toBeGreaterThan(0);
  }, 120_000);
  it('the start board (no plan worth a line) says nothing', () => {
    expect(of(read('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 'line-plan')).toEqual([]);
  });
});

describe('cannot-stop', () => {
  it('…O-O-O comes in every good line (Caro Fantasy, move 13)', () => {
    const p = of(read('r3kr2/ppqn1ppp/2pb1n2/4p1B1/2BPP3/2P2R2/PP1N2PP/R3Q1K1 w q - 3 13'), 'cannot-stop')[0];
    expect(p).toMatchObject({ side: 'b', move: 'O-O-O' });
    expect(renderPlanIdea(p, 'w', 'k')).toBe('…O-O-O comes in every good line for them: you cannot stop it, only get ready for it.');
  });
});

describe('target-gone', () => {
  it('Bd3 leaves f7 alone once their king can only castle long', () => {
    const fen = 'r3kr2/ppqn1ppp/2pb1n2/4p1B1/3PP3/2PB1R2/PP1N2PP/R3Q1K1 b q - 4 13';
    const p = of(read(fen, { fenBefore: 'r3kr2/ppqn1ppp/2pb1n2/4p1B1/2BPP3/2P2R2/PP1N2PP/R3Q1K1 w q - 3 13', san: 'Bd3' }), 'target-gone')[0];
    expect(p).toMatchObject({ side: 'w', pawn: 'f7', king: 'e8' });
  });
  it('not while short castling is still there', () => {
    const fen = 'r3k2r/ppqn1ppp/2pb1n2/4p1B1/3PP3/2PB1R2/PP1N2PP/R3Q1K1 b kq - 4 13';
    expect(of(read(fen, { fenBefore: 'r3k2r/ppqn1ppp/2pb1n2/4p1B1/2BPP3/2P2R2/PP1N2PP/R3Q1K1 w kq - 3 13', san: 'Bd3' }), 'target-gone')).toEqual([]);
  });
});

describe('develop-lag', () => {
  it('the French: three minors at home, development is the priority', () => {
    const t = said('r1bqkbnr/pp3ppp/2n1p3/3pP3/3p4/3B1N2/PPP2PPP/RNBQ1RK1 b kq - 3 6', 'b');
    expect(t).toContain('Your knight on g8, bishop on c8 and bishop on f8 are still at home and your rooks are not connected: development is the priority.');
  });
  it('engine veto: no good line develops first (Scotch, e5 is the move)', () => {
    expect(of(read('r1bq1k1r/pp1pbBpp/2p2n2/n4Q2/4P3/2Pp1N2/PP3PPP/RNB1K2R w KQ - 2 10'), 'develop-lag')).toEqual([]);
  });
});

describe('ending-plan', () => {
  it('queens off: …Kd6 and a rook to the open e-file', () => {
    const t = said('r6r/pp2k1p1/2p2b2/3p4/6N1/2P5/PP4PP/5RK1 w - - 1 27', 'b');
    expect(t).toContain('With the queens off, the plan is activity: …Kd6 brings your king toward the centre and …Rae8 puts a rook on the open e-file.');
  });
  it('not with queens on', () => {
    expect(of(read('r3r1k1/pp1n1ppp/2pq4/5b2/3Pp3/4P2P/PP1QBPPN/R3R1K1 b - - 1 15'), 'ending-plan')).toEqual([]);
  });
});

describe('clear-queening', () => {
  it('the knight on h1 clears the queening square of the pawn on h2', () => {
    const p = of(read('8/8/8/1K4p1/p3pkP1/P7/1P5p/7n w - - 0 49'), 'clear-queening')[0];
    expect(p).toMatchObject({ side: 'b', square: 'h1', pawn: 'h2', move: 'Nf2' });
  });
});

describe('regain-later', () => {
  it('the French gambit pawn on d4: Nxd4 now loses a piece; Nbd2 and Nb3 first', () => {
    const p = of(read('r1bqk1nr/pp3ppp/2n1p3/2bpP3/3p4/3B1N2/PPP2PPP/RNBQ1RK1 w kq - 4 7'), 'regain-later')[0];
    expect(p).toMatchObject({ side: 'w', pawn: 'd4', capture: 'Nxd4', prep: ['Nbd2', 'Nb3'] });
  });
  it('not when the side is not behind', () => {
    expect(of(read('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 'regain-later')).toEqual([]);
  });
});

describe('unguardable pawn: a pawn blocked by an enemy pawn never comes to guard', () => {
  it('d4 with their e-pawn stuck behind your e5', async () => {
    const { unguardablePawn } = await import('./planIdeas');
    expect(unguardablePawn(new Chess('r1bqk1nr/pp3ppp/2n1p3/2bpP3/3p4/3B1N2/PPP2PPP/RNBQ1RK1 w kq - 4 7'), 'd4', 'b')).toBe(true);
    expect(unguardablePawn(new Chess('r1bqk1nr/pp3ppp/2n1p3/2bp4/3p4/3B1N2/PPP2PPP/RNBQ1RK1 w kq - 4 7'), 'd4', 'b')).toBe(false);
  });
});

describe('knight-starved', () => {
  it('the knight on h2: h5 takes g4 and e4 takes f3', () => {
    const p = of(read('5rk1/1p4p1/2pqr3/3n3p/p2Ppp2/P3P2P/1PRQ1PPN/5RK1 w - - 0 26'), 'knight-starved')[0];
    expect(p).toMatchObject({ side: 'b', knight: 'h2' });
    expect(p.takes.map((t) => t.square).sort()).toEqual(['f3', 'g4']);
  });
  it('not on the start board', () => {
    expect(of(read('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 'knight-starved')).toEqual([]);
  });
});

describe('material-open: ahead by the capture itself', () => {
  it('dxc6 wins a pawn and opens the d-file', () => {
    const p = of(read('rn1q1rk1/p2b1pbp/2Pp1np1/1p2p3/2P1P3/2N1BP2/PP1Q2PP/2KR1BNR b - - 0 10', { fenBefore: 'rn1q1rk1/p2b1pbp/2pp1np1/1p1Pp3/2P1P3/2N1BP2/PP1Q2PP/2KR1BNR w - - 0 10', san: 'dxc6' }), 'material-open')[0];
    expect(p).toMatchObject({ side: 'w', move: 'dxc6', file: 'd' });
  });
});

const pr = (fenBefore: string, san: string): { fen: string; prior: { fenBefore: string; san: string } } => { const c = new Chess(fenBefore); c.move(san); return { fen: c.fen(), prior: { fenBefore, san } }; };
const withPrior = (fenBefore: string, san: string): PlanIdea[] => { const { fen, prior } = pr(fenBefore, san); return planIdeas({ fen, prior, lines: READS[fen] ?? [], priorLines: READS[fenBefore] ?? [] }); };

describe('practical-move', () => {
  it('h4 then h5 takes g6 from the knight; the engine prefers a4 (41cp)', () => {
    const p = of(withPrior('r1b1kbnr/p4ppp/1qn1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R w KQkq - 1 8', 'h4'), 'practical-move')[0];
    expect(p).toMatchObject({ side: 'w', move: 'h4', best: 'a4', then: { move: 'h5' } });
    expect(p.costCp).toBeLessThanOrEqual(50);
  });
  it('…Re6 lifts the rook; the engine prefers …a5', () => {
    const c = new Chess('r3r1k1/pp3ppp/2pq1n2/5b2/3Pp3/4P2P/PP1QBPPN/R3R1K1 w - - 2 16'); c.move('Nf1');
    expect(of(withPrior(c.fen(), 'Re6'), 'practical-move')[0]).toMatchObject({ move: 'Re6', best: 'a5', does: [{ k: 'lift' }] });
  });
  it('not the engine\'s own move, and not a move outside half a pawn', () => {
    expect(of(withPrior('r1b1kbnr/p4ppp/1qn1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R w KQkq - 1 8', 'a4'), 'practical-move')).toEqual([]);
  });
});

describe('step purposes: faces and offers-trade', () => {
  it('a rook onto the file of their king with a pawn between faces it', async () => {
    const { stepDoes } = await import('./planIdeas');
    const before = '6k1/5ppp/8/8/8/8/5PP1/R6K w - - 0 1';
    const c = new Chess(before); const m = c.move('Rg1');
    expect(stepDoes(before, m, c.fen(), 'w')).toContainEqual({ k: 'faces', piece: 'k', square: 'g8' });
  });
  it('a guarded bishop hitting theirs offers the trade (and is not also called a hit)', async () => {
    const { stepDoes } = await import('./planIdeas');
    const before = 'rnbqk1nr/pp2bppp/2p5/3p4/3P1B2/2N2N2/PP2PPPP/R2QKB1R b KQkq - 1 6';
    const c = new Chess(before); const m = c.move('Bd6');
    const d = stepDoes(before, m, c.fen(), 'b');
    expect(d).toContainEqual({ k: 'offers-trade', piece: 'b', square: 'f4' });
    expect(d.some((x) => x.k === 'hits')).toBe(false);
  });
});

describe('recapture-choice', () => {
  it('…dxe4 takes back with the pawn and clears d5; …Bxe4 is worse', () => {
    const p = of(read('r4rk1/pp1n1ppp/2pq4/3p1b2/3PN3/4PN1P/PP1QBPP1/R4RK1 b - - 0 13'), 'recapture-choice')[0];
    expect(p).toMatchObject({ side: 'b', pawn: 'dxe4', piece: 'Bxe4', clears: 'd5' });
  });
});

describe('keep-pressure', () => {
  it('clearly better, four quiet good moves, no tactic yet', () => {
    const p = of(read('2k1rrn1/ppqn3p/2pb1pp1/4p3/2NPP3/2PBBRQ1/PP4PP/5RK1 w - - 0 18'), 'keep-pressure')[0];
    expect(p).toMatchObject({ side: 'w', first: 'b4' });
  });
  it('not on a level board', () => {
    expect(of(read('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 'keep-pressure')).toEqual([]);
  });
});

describe('best-retreat', () => {
  it('Be3 pulls the bishop off g5, Raf1 close behind', () => {
    const p = of(read('2k1rrn1/ppqn1ppp/2pb4/4p1B1/2NPP3/2PB1RQ1/PP4PP/R5K1 w - - 9 16'), 'best-retreat')[0];
    expect(p).toMatchObject({ side: 'w', move: 'Be3', from: 'g5', next: 'Raf1' });
  });
});

describe('develop-race', () => {
  it('one move each to finish; Black on move strikes first with …h6', () => {
    const p = of(read('r2qk2r/pp1n1ppp/2pb1n2/4p1B1/2BPP3/2P2R2/PP4PP/RN2Q1K1 b kq - 0 11'), 'develop-race')[0];
    expect(p).toMatchObject({ side: 'b', need: 1, theirNeed: 1, strike: 'h6' });
  });
  it('not on the start board (nobody can strike yet)', () => {
    expect(of(read('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 'develop-race')).toEqual([]);
  });
});

describe('swing on a good line', () => {
  it('…Rg6 as a good option, not the best line', () => {
    const t = said('5rk1/1p4p1/2pqr3/7p/p2Ppn2/P6P/1PRQ1PPN/5RK1 w - - 0 27', 'w');
    expect(t).toContain('A good option: …Rg6 swings their rook to the kingside, toward your king.');
  });
});

// BOARD TRUTH: on every fixture board, every new read is true on its board.
describe('board truth on every fixture board', () => {
  it('line-plan steps are played on the board in order; every named unit stands where it is said', () => {
    let n = 0;
    for (const [fen, lines] of Object.entries(READS)) {
      for (const p of planIdeas({ fen, prior: null, lines })) {
        if (p.kind === 'line-plan') {
          n += 1;
          // The plan is a good line of the engine's: some line holds the side's
          // moves in order, each named reply before its step, and every unit a
          // step hits or takes stands on its square when the step is played.
          const found = lines.some((l) => {
            const c = new Chess(fen);
            const played: Array<{ san: string; color: string; before: string }> = [];
            for (const u of l.moves.slice(0, 8)) { const before = c.fen(); try { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); played.push({ san: m.san, color: m.color, before }); } catch { break; } }
            const mine = played.map((x, i) => ({ ...x, i })).filter((x) => x.color === p.side);
            const k0 = mine.findIndex((x) => x.san === p.steps[0].move);
            if (k0 < 0) return false;
            return p.steps.every((st, j) => {
              const at = mine[k0 + j];
              if (!at || at.san !== st.move) return false;
              if (st.after && !played.slice(0, at.i).some((x) => x.color !== p.side && x.san === st.after)) return false;
              const b = new Chess(at.before);
              return st.does.every((d) => (d.k === 'hits' || d.k === 'takes' ? b.get(d.square as Square)?.type === d.piece : true));
            });
          });
          expect(found, `${fen} ${p.steps.map((x) => x.move).join(' ')}`).toBe(true);
        }
        if (p.kind === 'clear-queening') {
          const c = new Chess(fen);
          expect(c.get(p.square as Square)?.color).toBe(p.side);
          expect(c.get(p.pawn as Square)?.type).toBe('p');
        }
        if (p.kind === 'develop-lag') {
          const c = new Chess(fen);
          for (const h of p.home) expect(c.get(h.slice(1) as Square)?.type).toBe(h[0].toLowerCase());
        }
        if (p.kind === 'ending-plan') {
          const c = new Chess(fen);
          expect(c.findPiece({ type: 'q', color: 'w' }).length + c.findPiece({ type: 'q', color: 'b' }).length).toBe(0);
        }
      }
    }
    expect(n).toBeGreaterThan(50);
  }, 120_000);
});

// THE PRICE TWO READS AGREE ON (1671V8LrEwk ply 44, depth 18): …Rfe8 is 9cp
// below …Rae8 in the search before the move and 29cp across the two boards —
// the engine's preference is said at the price both grant.
describe('practical-move — the price both reads grant', () => {
  const fenBefore = 'r4rk1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 b - - 0 22';
  const before = [{"moves": ["a8e8", "e1c1", "c3f6", "h2h4", "h7h6", "f1d3", "a5c4", "h4h5"], "cp": -571, "mate": null}, {"moves": ["f8e8", "e1c1", "c3f6", "h2h4", "e8e7", "f1d3", "g7g6", "h4h5"], "cp": -562, "mate": null}, {"moves": ["c3f6", "e1e5", "g7g6", "b1e1", "a5b7", "e5e3", "d5d4", "e3e5"], "cp": -536, "mate": null}, {"moves": ["a5c4", "f1d3", "f8e8", "d3h7", "g8h8", "e1d1", "c3f6", "h7f5"], "cp": -512, "mate": null}, {"moves": ["g7g6", "f3e5", "a8e8", "e1e3", "c3e3", "f2e3", "e8e5", "h2h4"], "cp": -459, "mate": null}];
  const after = [{"moves": ["f3g5", "g7g6", "e1d1", "c3f6", "h2h4", "e8e7", "d1d3", "a5c4"], "cp": -535, "mate": null}, {"moves": ["e1d1", "a5c4", "f3d4", "c4d2", "b1d3", "c3d3", "f1d3", "d2e4"], "cp": -544, "mate": null}, {"moves": ["e1c1", "c3f6", "h2h4", "h7h6", "c1d1", "a5b7", "f1d3", "b7d6"], "cp": -545, "mate": null}, {"moves": ["h2h4", "e8e1", "f3e1", "a8e8", "e1f3", "g7g6", "h4h5", "a5b3"], "cp": -556, "mate": null}, {"moves": ["e1e8", "a8e8", "h2h4", "c3f6", "f1d3", "g7g6", "h4h5", "a5b7"], "cp": -558, "mate": null}];
  const run = (priorLines: typeof before): PlanIdea[] => { const c = new Chess(fenBefore); c.move('Rfe8'); return planIdeas({ fen: c.fen(), prior: { fenBefore, san: 'Rfe8' }, lines: after, priorLines }); };
  it('…Rfe8: as good as the engine\'s …Rae8 (9cp in one search)', () => {
    const p = of(run(before), 'practical-move')[0];
    expect(p).toMatchObject({ move: 'Rfe8', best: 'Rae8' });
    expect(p.costCp).toBe(9);
  });
  it('control: a read before the move without …Rfe8 keeps the price across the boards', () => {
    const p = of(run(before.filter((l) => l.moves[0] !== 'f8e8')), 'practical-move')[0];
    expect(p?.costCp ?? 0).toBeGreaterThan(9);
  });
});
