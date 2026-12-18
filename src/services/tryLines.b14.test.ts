// Builder 14 (video 6si_sctYAS0): the try computer says what a new guard is FOR.
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

type Read = { evaluation: number; mate: null; moves: string[]; earlier: null };
const r = (evaluation: number, moves: string): Read => ({ evaluation, mate: null, moves: moves.split(' '), earlier: null });
const said = (fen: string, reads: Read[], uci: string): string[] => tryLines({ fen, reads, rating: DEFAULT_STUDENT_RATING, played: null })
  .filter((t) => t.uci === uci).map((t) => renderTryLine(t, 'w', 'k') ?? '').filter(Boolean);

describe('new-guard names the take-back trick it shuts', () => {
  // After …b5 b3: a4 against b5 wins the a8 rook through …a6 axb5 …axb5 Rxa8.
  const FEN = 'r1bqkbnr/p4ppp/2n1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R b KQkq - 0 7';
  const READS = [r(38, 'a7a6 c2c3 c8d7 h2h4'), r(38, 'c8d7 e1g1 g8e7 c2c3 a7a6'), r(42, 'g8e7 c2c3 c8d7 e1g1'), r(71, 'c8b7 e1g1 g8e7 c2c3 a7a6')];
  it('…Bd7: the queen guards a8, so …a6 can back b5 against a4', () => {
    const s = said(FEN, READS, 'c8d7').join(' ');
    expect(s).toContain('…Bd7 clears the line, so their queen on d8 now guards their rook on a8. That is what lets …a6 back their pawn on b5 against a4: after axb5 …axb5, Rxa8 is taken back.');
  });
  it('…Bb7: the bishop guards a8 itself', () => {
    const s = said(FEN, READS, 'c8b7').join(' ');
    expect(s).toContain('…Bb7 guards their rook on a8, which nothing guarded before. That is what lets …a6 back their pawn on b5 against a4');
  });
  it('control: with no a-pawn of yours there is no trick to shut', () => {
    const fen = 'r1bqkbnr/p4ppp/2n1p3/1p1pP3/2pP4/1P3N2/2P1BPPP/RNBQK2R b KQkq - 0 7';
    const s = said(fen, READS, 'c8d7').join(' ');
    expect(s).toContain('their queen on d8 now guards their rook on a8');
    expect(s).not.toContain('That is what lets');
  });
});

// Engine reads of the video's boards (the bench's all-move reads), as the app
// takes them.
import { readFileSync } from 'node:fs';
import { linesOf } from '../test/replayGame';
import { readBoardAll } from './boardComputers';
type Fan = { uci: string[]; cp: number | null; mate: number | null }[];
const FANS = JSON.parse(readFileSync('src/test/fixtures/b14-try-reads.json', 'utf8')) as Record<string, Fan>;
const readsOf = (fen: string, key = fen) => {
  const white = fen.split(' ')[1] === 'w';
  return linesOf(FANS[key].filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci })))
    .sort((a, b) => (white ? 1 : -1) * ((b.evaluation ?? 0) - (a.evaluation ?? 0)))
    .map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null }));
};
const PLY8 = 'r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/5N2/PPP2PPP/RNBQKB1R w KQkq - 2 5';
// The top three reads and the try's own (the probe's cut).
const cut = (fen: string, uci: string) => { const all = readsOf(fen); return [...all.slice(0, 3), ...all.slice(3).filter((l) => l.moves[0] === uci)]; };

describe('Bb5 against the Nimzowitsch knight on c6', () => {
  it('does not hang the bishop: …Qa5+ is met by Nc3, which blocks and guards it', () => {
    const r = cut(PLY8, 'f1b5');
    const s = tryLines({ fen: PLY8, reads: r, rating: DEFAULT_STUDENT_RATING, played: null }).filter((t) => t.uci === 'f1b5').map((t) => renderTryLine(t, 'w', 'k'));
    expect(s).toContain('Bb5 does not hang your bishop on b5: …Qa5+ hits it with check, but Nc3 blocks the check and guards the bishop.');
  });
  it('control: Bd3 leaves no piece a check can hit', () => {
    const r = cut(PLY8, 'f1d3');
    const s = tryLines({ fen: PLY8, reads: r, rating: DEFAULT_STUDENT_RATING, played: null }).filter((t) => t.uci === 'f1d3').map((t) => renderTryLine(t, 'w', 'k'));
    expect(s.join(' ')).not.toContain('does not hang');
  });
  it('the pin is no threat: b7 guards c6 and …Bd7 blocks it', () => {
    const t = readBoardAll('whyNotMove', { fen: PLY8, student: 'w', rating: 1500, reads: readsOf(PLY8, `root:${PLY8}`), played: null, priorMove: null, next: null }).map((f) => f.text);
    expect(t.join(' ')).toContain('Bb5 pins their knight on c6 to their king, but that is no threat: the pawn on b7 guards it, and …Bd7 can step in to block the pin');
  });
});

describe('control: a guarded line-up that is no pin to the king', () => {
  it('Bg5 on the knight on f6 (queen behind, not the king) names no block', async () => {
    const { whyNotMove } = await import('./whyNotMove');
    const R = JSON.parse(readFileSync('src/test/fixtures/whynot-gold-reads.json', 'utf8')) as Record<string, never>;
    const FEN = 'r2qk2r/pp1n1ppp/2pb1n2/4p3/2BPP3/2P2R2/PP4PP/RNB1Q1K1 w kq - 1 11';
    const w = whyNotMove({ fen: FEN, student: 'w', rating: 1500, reads: R[FEN], played: 'Bg5', priorMove: null }).find((x) => x.played);
    expect(w?.reason).toMatchObject({ kind: 'guarded', targetSq: 'f6', pinBlock: null });
  });
});

describe('a pin to the king names the take-back it cuts', async () => {
  const { strikesInLine } = await import('./lineTactics');
  const { renderLineTactic } = await import('./teachingSentence');
  // After …f6 in the Nimzowitsch line: Bb5 pins the c6 knight, so …fxe5 Nxe5
  // leaves the knight unable to take back (d18: …fxe5 Nxe5 is +1.7 for you).
  const F6 = 'r1bqkbnr/pp4pp/2n1pp2/3pP3/3p4/3B1N2/PPP2PPP/RNBQ1RK1 w kq - 0 7';
  it('Bb5: after …fxe5 Nxe5 the knight cannot take back on e5', () => {
    const s = strikesInLine(F6, ['d3b5', 'd8c7', 'd1d4']).find((x) => x.motif === 'pin');
    expect(s?.cutTakeBack).toEqual({ capture: 'fxe5', recapture: 'Nxe5', square: 'e5' });
    const text = renderLineTactic({ role: 'line', strike: s!, fen: F6, tryFirst: null, played: null, candidateWhy: null }, 'w');
    expect(text).toContain('pins their knight on c6 to their king on e8, so after …fxe5 Nxe5 the knight cannot take back on e5');
  });
  it('control: before …f6 there is no exchange on e5 to cut', () => {
    const fen = 'r1bqkbnr/pp3ppp/2n1p3/3pP3/3p4/3B1N2/PPP2PPP/RNBQ1RK1 w kq - 0 7';
    const s = strikesInLine(fen, ['d3b5', 'c8d7']).find((x) => x.motif === 'pin');
    expect(s).toBeTruthy();
    expect(s?.cutTakeBack).toBeUndefined();
  });
});

describe('a pawn that kicks a piece names the forward squares covered', () => {
  // …Bd7 h4 …Nge7 h5 …Nf5: with the pawn on h5, g4 sends the knight back
  // (d18: g4 …Nh6 +0.20; …Nh4 Rxh4 +3.7).
  const FEN = 'r2qkb1r/p2b1ppp/2n1p3/1p1pPn1P/2pP4/1P3N2/P1P1BPP1/RNBQK2R w KQkq - 1 10';
  const reads = [r(21, 'c2c3 a7a6 c1f4 f7f6'), r(18, 'g2g4 f5h6 h1g1 a7a6 a2a4'), r(14, 'e1f1 a7a6 a2a4 c4b3')];
  it('g4: the rook on h1 covers h4, so the knight goes back to h6', () => {
    const s = said(FEN, reads, 'g2g4').join(' ');
    expect(s).toContain('g4 hits their knight on f5 and drives it back to h6 (…Nh6): your knight on f3 and your rook on h1 cover h4, so the knight cannot use it.');
  });
  it('control: with the h-pawn still on h2 the rook covers nothing', () => {
    const fen = 'r2qkb1r/p2b1ppp/2n1p3/1p1pPn2/2pP4/1P3N2/P1P1BPPP/RNBQK2R w KQkq - 1 10';
    const s = said(fen, [r(21, 'c2c3 a7a6'), r(10, 'g2g4 f5h4 f3h4 d8h4'), r(5, 'e1f1 a7a6')], 'g2g4').join(' ');
    expect(s).not.toContain('covers h4');
  });
});

describe('a piece steps onto the diagonal aimed at the h-pawn', () => {
  const FEN = 'r1bqk2r/pp2nppp/1bn1p3/3pP3/3p4/1N1B1N2/PPP2PPP/R1BQR1K1 b kq - 9 9';
  const reads = [r(-21, 'h7h6 c2c3 d4c3'), r(-16, 'c8d7 a2a4 a7a6'), r(0, 'f7f6 a2a4 e8g8'), r(13, 'e7g6 d3g6 h7g6')];
  it('…Ng6 blocks the bishop on d3 from h7', () => {
    expect(said(FEN, reads, 'e7g6').join(' ')).toContain('…Ng6 steps into the diagonal of your bishop on d3, so it no longer hits their pawn on h7.');
  });
  it('control: …Bd7 blocks nothing', () => {
    expect(said(FEN, reads, 'c8d7').join(' ')).not.toContain('steps into the diagonal');
  });
});

describe('a try that keeps the king in the centre while castling runs into the Greek gift', () => {
  // d18: …O-O Bxh7+ is +3.5 for you.
  const FEN = 'r1bqk2r/pp2nppp/1bn1p3/3pP3/3p4/1N1B1N2/PPP2PPP/R1BQR1K1 b kq - 9 9';
  const reads = [r(-21, 'h7h6 c2c3 d4c3'), r(-16, 'c8d7 a2a4 a7a6'), r(0, 'f7f6 a2a4 e8g8'), r(13, 'e7g6 d3g6 h7g6'), r(227, 'e8g8 d3h7 g8h8 h7d3')];
  it('…Bd7 keeps the king in the centre: castling still runs into Bxh7+', () => {
    expect(said(FEN, reads, 'c8d7').join(' ')).toContain('…Bd7 keeps their king in the centre for now: castling would still run into Bxh7+.');
  });
  it('control: after …h6 there is no Bxh7+ to wait for', () => {
    expect(said(FEN, reads, 'h7h6').join(' ')).not.toContain('castling would still run');
  });
});

describe('the clamp pawn under fire is the one to hold', async () => {
  const { pawnClamp } = await import('./squareReads');
  const { renderPawnClamp } = await import('./teachingSentence');
  it('e5 is hit by the knight on c6 and held by the knight on f3 alone', () => {
    const FEN = 'r1bqkbnr/pp3ppp/2n1p3/3pP3/3p4/3B1N2/PPP2PPP/RNBQ1RK1 b kq - 3 6';
    const c = pawnClamp(FEN, 'w')!;
    expect(renderPawnClamp({ mine: true, pawn: c.pawn, taken: c.taken, hit: c.hit })).toBe('Your pawn on e5 takes d6 from their bishop on f8 and f6 from their knight on g8: it clamps their development. That makes it the pawn you have to hold: their knight on c6 hits it, and only your knight on f3 guards it.');
  });
  it('control: a clamp nothing hits says only the clamp', () => {
    const FEN = 'rnbqkbnr/pp3ppp/4p3/3pP3/3p4/5N2/PPP2PPP/RNBQKB1R b KQkq - 1 5';
    const c = pawnClamp(FEN, 'w');
    expect(c?.hit ?? null).toBeNull();
  });
});

describe('a line board with no game history is not named by its last move', async () => {
  const { historyReachesBoard, openingNameForBoard } = await import('./openingAnnouncement');
  const LINE = 'r1bqkbnr/p4ppp/2n1p3/3pP3/P1pP4/1pP2N2/1P2BPPP/RNBQK2R w KQkq - 0 9';
  it('"b3" alone does not reach the board, so no Nimzo-Larsen', () => {
    expect(historyReachesBoard(['b3'], LINE)).toBe(false);
    expect(openingNameForBoard(null, LINE, 1).det?.name ?? '').not.toMatch(/Nimzo-Larsen/);
  });
  it('control: a real game history still names its opening', () => {
    expect(historyReachesBoard(['e4', 'e6'], 'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2')).toBe(true);
  });
});

describe('a developing try that leaves the pawn: the gambit', () => {
  // After …cxd4 (d18: Nxd4 -0.02, Bd3 -0.14, Qxd4 -0.22).
  const FEN = 'rnbqkbnr/pp3ppp/4p3/3pP3/3p4/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 5';
  const reads = [r(-2, 'f3d4 g8e7 f2f4 b8c6'), r(-14, 'f1d3 g8e7 e1g1 e7c6 f1e1 b8d7 a2a3 a7a5'), r(-22, 'd1d4 b8c6 d4f4 g8e7')];
  it('Bd3 gives the pawn for development; Nxd4 takes it back and is best', () => {
    expect(said(FEN, reads, 'f1d3').join(' ')).toContain('Bd3 develops instead of taking back on d4: the line leaves you a pawn down for quicker development, and the engine still has the game about level. Nxd4 takes the pawn back at once and gives up that idea; the engine rates it the best move.');
  });
  it('control: Bd3 in a line that wins the pawn back is no gambit', () => {
    const rr = [r(-2, 'f3d4 g8e7'), r(-14, 'f1d3 g8e7 f3d4 e7c6 d4c6 b7c6')];
    expect(said(FEN, rr, 'f1d3').join(' ')).not.toContain('develops instead of taking back');
  });
});

describe('the bishop square behind the pawn chain', async () => {
  const { buildReviewMoveTeachingFact } = await import('./reviewMoveTeaching');
  const PLY8 = 'r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/5N2/PPP2PPP/RNBQKB1R w KQkq - 2 5';
  it('Bd3: the chain on dark squares never blocks the light-squared bishop', () => {
    const f = buildReviewMoveTeachingFact(PLY8, 'Bd3', true, null);
    expect(f?.text).toBe('Your bishop aims at their pawn on h7. Your centre pawns on d4 and e5 stand on dark squares, so they never block this light-squared bishop: d3 is its square in this structure, behind your pawn on d4.');
  });
  it('control: Be2 stands behind no pawn of the chain', () => {
    const f = buildReviewMoveTeachingFact(PLY8, 'Be2', true, null);
    expect(f?.text ?? '').not.toContain('its square in this structure');
  });
});

describe('development comes next because the chain needs nothing', async () => {
  const { planIdeas } = await import('./planIdeas');
  const { renderPlanIdea } = await import('./teachingSentence');
  const L = (cp: number, m: string) => ({ moves: m.split(' '), cp, mate: null });
  it('after …b5: d4 and e5 are held, so O-O comes', () => {
    const FEN = 'r1bqkbnr/p4ppp/2n1p3/1p1pP3/2pP4/5N2/PPP1BPPP/RNBQK2R w KQkq - 0 7';
    const ps = planIdeas({ fen: FEN, prior: null, lines: [L(30, 'e1g1 g8e7 b2b3 a7a6')] } as never).filter((p) => p.side === 'w' && (p.kind === 'develop-next' || p.kind === 'chain-held'));
    // Two ideas, two sentences: the held chain, then the development it frees.
    const s = ps.map((p) => renderPlanIdea(p, 'w', 'k'));
    expect(s).toContain('Your pawn chain on d4 and e5 needs nothing now: no pawn of theirs hits it, and each pawn is guarded at least as often as it is hit.');
    expect(s.some((x) => x.startsWith('Next comes development: O-O'))).toBe(true);
    expect(s.join(' ')).not.toContain('So next comes');
  });
  it('control: with …f6 hitting e5 the chain is not held', () => {
    const FEN = 'r1bqkbnr/p5pp/2n1pp2/1p1pP3/2pP4/5N2/PPP1BPPP/RNBQK2R w KQkq - 0 8';
    const ps = planIdeas({ fen: FEN, prior: null, lines: [L(30, 'e1g1 g8e7 b2b3 a7a6')] } as never).filter((p) => p.side === 'w' && (p.kind === 'develop-next' || p.kind === 'chain-held'));
    expect(ps.some((p) => p.kind === 'develop-next')).toBe(true);
    expect(ps.map((p) => renderPlanIdea(p, 'w', 'k')).join(' ')).not.toContain('needs nothing now');
  });
});
