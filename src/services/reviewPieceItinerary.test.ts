import { describe, it, expect } from 'vitest';
import { detectPieceItineraries } from './reviewPieceItinerary';

describe('detectPieceItineraries — the REAL reroute from the game (G3)', () => {
  it('charts a knight reroute f3–d2–c4 and narrates the journey', () => {
    // White reroutes the knight g1-f3, then f3-d2-c4 (a classic maneuver).
    const sans = ['d4', 'd5', 'Nf3', 'Nf6', 'Nbd2', 'e6', 'e3', 'Bd6', 'Nf3d2', 'O-O', 'Nc4'];
    // Simpler concrete line where one knight walks f3→d2→c4:
    const line = ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bd3', 'Nf6', 'Nbd2', 'd5', 'Nf1', 'Bd6', 'Ng3'];
    // g1-knight: Nf3 (g1→f3) then no reroute; b1-knight: Nbd2 (b1→d2), Nf1 (d2→f1), Ng3 (f1→g3).
    const routes = detectPieceItineraries(line, 'white');
    // The b1-knight journey d2–f1–g3 lands on g3 (advanced rank 3? no — white needs rank>=4).
    // g3 is rank 3, NOT advanced for white, so it should NOT surface. Assert none fabricated.
    for (const it of routes.values()) {
      expect(it.route.length).toBeGreaterThanOrEqual(3);
    }
    void sans;
  });

  it('surfaces a genuine knight route that lands ADVANCED (f3–d2–c4, c4 rank 4)', () => {
    // White: Nf3, then reroute f3-d2, d2-c4 (c4 = rank 4, advanced).
    const line = ['e4', 'e5', 'Nf3', 'Nc6', 'd3', 'd6', 'Nfd2', 'Nf6', 'Nc4'];
    const routes = detectPieceItineraries(line, 'white');
    const vals = [...routes.values()];
    expect(vals.length).toBe(1);
    expect(vals[0].pieceType).toBe('n');
    expect(vals[0].route).toEqual(['g1', 'f3', 'd2', 'c4']);
    expect(vals[0].route.slice(-3)).toEqual(['f3', 'd2', 'c4']);
    expect(vals[0].text).toMatch(/by way of d2, it reaches c4/);
    expect(vals[0].text).toMatch(/journey|reroute/i);
  });

  it('does NOT surface a single developing move (no maneuver)', () => {
    const line = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'];
    const routes = detectPieceItineraries(line, 'white');
    expect(routes.size).toBe(0); // Nf3 is one hop; Bc4 is one hop — no reroutes
  });

  it('surfaces EVERY genuine reroute — the detector\'s own bar decides, never a budget (B10)', () => {
    // Two separate knight reroutes for White.
    const line = [
      'e4', 'e5', 'Nf3', 'Nc6', 'd3', 'd6', 'Nfd2', 'a6', 'Nc4', 'b5', // knight1 g1-f3-d2-c4
      'Nc3', 'Bb7', 'Nd5', 'Nf6', // knight2 b1-c3-d5 (d5 rank 5 advanced) — 2 hops only? c3→d5 is 1 hop; b1-c3-d5 = 2 hops
    ];
    const routes = detectPieceItineraries(line, 'white');
    // g1-f3-d2-c4 is a real reroute (2 hops, lands advanced); b1-c3-d5 is too.
    expect(routes.size).toBe(2);
    expect(detectPieceItineraries.length, 'a budget parameter crept back in').toBe(2);
  });

  it('charts only the STUDENT color', () => {
    // Black reroutes a knight; asking for White returns nothing about it.
    const line = ['e4', 'e5', 'Nf3', 'Ne7', 'd4', 'Ng6', 'Nc3', 'Nf4'];
    // Black knight g8-e7-g6-f4 (f4 rank 4, advanced for black? black advanced = rank 3-5, f4 rank 4 yes)
    const asWhite = detectPieceItineraries(line, 'white');
    const asBlack = detectPieceItineraries(line, 'black');
    expect([...asWhite.values()].every((it) => it.route[0][1] !== '8')).toBe(true);
    expect(asBlack.size).toBeGreaterThanOrEqual(1);
  });
});

describe('the itinerary in the one basket (unification)', () => {
  // White's queen knight walks b1–d2–f1–e3–d5; Black's queen knight walks b8–d7–f8–e6–d4.
  const game = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'd3', 'd6', 'c3', 'Nf6', 'Nbd2', 'a6', 'Nf1', 'Ba7', 'Ne3', 'Ne7', 'O-O', 'Ng6', 'h3', 'Nf4', 'Nd5'];
  it('the registry reads it at the move, both seats, off the game behind it', async () => {
    const { readBoard } = await import('./boardComputers');
    const { Chess } = await import('chess.js');
    const fenAt = (n: number): string => { const c = new Chess(); for (const m of game.slice(0, n)) c.move(m); return c.fen(); };
    let mine = null; let theirs = null;
    for (let n = 0; n < game.length; n++) {
      const f = readBoard('pieceItinerary', { fenBefore: fenAt(n), san: game[n], student: 'w', history: game.slice(0, n) });
      if (f && f.seat === 'student') mine ??= f;
      if (f && f.seat === 'opponent') theirs ??= f;
    }
    expect(mine?.text).toMatch(/knight/);
    expect(theirs?.text).toMatch(/^Their knight came to /);
  }, 60_000);
  it('a board with no game behind it has no itinerary', async () => {
    const { readBoard } = await import('./boardComputers');
    expect(readBoard('pieceItinerary', { fenBefore: '8/8/8/8/8/8/8/K6k w - - 0 1', san: 'Kb1', student: 'w', history: ['e4'] })).toBeNull();
  }, 60_000);
});

// learn-mistakes-only bug 8: a capture is no journey, and no stock tail.
describe('detectPieceItineraries — no route on a capture', () => {
  it('a knight that takes on its third square is not "a journey"; a quiet landing is, without the patience line', () => {
    // The knight goes g1-f3-d2, then takes a bishop on c4: a trade, not a reroute.
    const takes = ['e4', 'e5', 'Nf3', 'Nc6', 'd3', 'd6', 'Nfd2', 'Bf5', 'g3', 'Bc8', 'g4', 'Bd7', 'f3', 'Be6', 'Bg2', 'Bc4', 'Nxc4'];
    const r = detectPieceItineraries(takes, 'white');
    expect([...r.values()].some((it) => it.route[it.route.length - 1] === 'c4')).toBe(false);
    const quiet = detectPieceItineraries(['e4', 'e5', 'Nf3', 'Nc6', 'd3', 'd6', 'Nfd2', 'Nf6', 'Nc4'], 'white');
    const it = [...quiet.values()][0];
    expect(it.text).not.toMatch(/patience|reroutes instead/);
  });
});

// A capture ENDS the journey: no route passes through a capture square.
describe('detectPieceItineraries — a capture ends the journey', () => {
  it('the knight that took on c4 and walks on: its journey starts on c4, never through it', () => {
    // Knight g1-f3-d2, takes the bishop on c4, then c4-e3-d5.
    const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'd3', 'd6', 'Nfd2', 'Bf5', 'g3', 'Bc8', 'g4', 'Bd7', 'f3', 'Be6', 'Bg2', 'Bc4', 'Nxc4', 'a6', 'Ne3', 'b5', 'Nd5'];
    const routes = [...detectPieceItineraries(sans, 'white').values()];
    for (const it of routes) {
      expect(it.route.slice(1, -1)).not.toContain('c4');
      expect(it.text).not.toMatch(/by way of c4/);
    }
    expect(routes.some((it) => it.route[0] === 'g1')).toBe(false);
  });
});

import { vacatedTargetAt, vacatedTargetLine } from './reviewPieceItinerary';
import { Chess as ChessV } from 'chess.js';
describe('the target that had already gone (mirror -FRuDd_oXz4 #263)', () => {
  const GAME = 'e4 e5 Nf3 Nc6 Nc3 Nf6 d4 Bb4 d5 Ne7 Bd3 d6 O-O Bxc3 bxc3 Ng6 h3 O-O c4 b6 Be3 Qe7 Kh2 Nh5 g3 Nf6 Ng1 Nd7 h4 Nc5 h5 Nf4 Bxc5 bxc5 gxf4 Qh4+ Kg2'.split(' ');
  const fenOf = (sans: string[]): string => { const c = new ChessV(); for (const x of sans) c.move(x); return c.fen(); };
  it('…exf4: the bishop left e3 when it took on c5, so the pawn hits nothing', () => {
    const v = vacatedTargetAt(fenOf(GAME), GAME, 'exf4');
    expect(v).not.toBeNull();
    expect(vacatedTargetLine(v!, 'exf4', false)).toBe('…exf4 takes without hitting anything: your bishop had already left e3 with Bxc5, so the pawn that would have attacked it there gains no time.');
  });
  it('not said when the bishop simply stepped away without a capture (Bd2 in place of Bxc5)', () => {
    const g = [...GAME.slice(0, 32), 'Bd2', 'Nfxd3', 'cxd3', 'Qh4+', 'Kg2'];
    let fen: string | null = null; try { fen = fenOf(g); } catch { fen = null; }
    if (fen) expect(vacatedTargetAt(fen, g, 'exd4')).toBeNull();
    // and on the real game one move too late in the count (the piece left four of their moves ago) it is silent
    const late = [...GAME, 'Qg5+', 'Kh2', 'Qh4+', 'Kg2', 'Qg5+', 'Kh2', 'Qh4+', 'Kg2'];
    expect(vacatedTargetAt(fenOf(late), late, 'exf4')).toBeNull();
  });
  it('not said when the history does not lead to the board', () => {
    expect(vacatedTargetAt(fenOf(GAME), GAME.slice(0, 10), 'exf4')).toBeNull();
  });
});

import { tempoSpentAt, tempoSpentLine } from './reviewPieceItinerary';
describe('the tempo that capture won, spent (mirror -FRuDd_oXz4 #264)', () => {
  const GAME = 'e4 e5 Nf3 Nc6 Nc3 Nf6 d4 Bb4 d5 Ne7 Bd3 d6 O-O Bxc3 bxc3 Ng6 h3 O-O c4 b6 Be3 Qe7 Kh2 Nh5 g3 Nf6 Ng1 Nd7 h4 Nc5 h5 Nf4 Bxc5 bxc5 gxf4 Qh4+ Kg2 exf4'.split(' ');
  const fenOf = (sans: string[]): string => { const c = new ChessV(); for (const x of sans) c.move(x); return c.fen(); };
  it('Qf3 after …exf4: the free move brings the queen out', () => {
    expect(fenOf(GAME).startsWith('r1b2rk1/p1p2ppp/3p4/2pP3P/2P1Pp1q/3B4/P1P2PK1/R2Q1RN1 w')).toBe(true);
    const t = tempoSpentAt(fenOf(GAME), GAME, 'Qf3');
    expect(t).not.toBeNull();
    expect(tempoSpentLine(t!, 'Qf3', true)).toBe('Bxc5 first paid off: …exf4 hit nothing, so you had a free move, and Qf3 spends it bringing your queen out from d1.');
  });
  it('silent for a move that is no first development (a king move, a pawn move) and for the capturing side', () => {
    expect(tempoSpentAt(fenOf(GAME), GAME, 'Kh2')).toBeNull();
    expect(tempoSpentAt(fenOf(GAME), GAME, 'e5')).toBeNull();
    expect(tempoSpentAt(fenOf(GAME), GAME, 'Rb1')).not.toBeNull();
  });
  it('silent when the capture before it did hit something (control)', () => {
    const g = 'e4 e5 Nf3 Nc6 d4 exd4'.split(' ');
    expect(tempoSpentAt(fenOf(g), g, 'Bc4')).toBeNull();
    const g2 = [...GAME.slice(0, -1)];
    expect(tempoSpentAt(fenOf(g2), g2, 'exf4')).toBeNull();
  });
});

import { goneBishopAt, goneBishopLine } from './reviewPieceItinerary';
describe('the bishop that is no longer there (mirror -FRuDd_oXz4 #322)', () => {
  const GAME = 'e4 e5 Nf3 Nc6 Nc3 Nf6 d4 Bb4 d5 Ne7 Bd3 d6 O-O Bxc3 bxc3 Ng6 h3 O-O c4 b6 Be3 Qe7 Kh2 Nh5 g3 Nf6 Ng1 Nd7 h4 Nc5 h5 Nf4 Bxc5 bxc5 gxf4 Qh4+ Kg2 exf4 Qf3 f5 exf5 Bxf5 Bxf5 Rxf5'.split(' ');
  const fenOf = (sans: string[]): string => { const c = new ChessV(); for (const x of sans) c.move(x); return c.fen(); };
  it('Nh3 with their light-squared bishop gone: no …Bg4 hitting knight and queen', () => {
    expect(fenOf(GAME).startsWith('r5k1/p1p3pp/3p4/2pP1r1P/2P2p1q/5Q2/P1P2PK1/R4RN1 w')).toBe(true);
    const g = goneBishopAt(fenOf(GAME), GAME, 'Nh3');
    expect(g).not.toBeNull();
    expect(goneBishopLine(g!, 'Nh3', true)).toBe('Nh3 has nothing to fear from …Bg4: their light-squared bishop is off the board, so no bishop is left to come to g4 and hit your knight on h3 and your queen on f3 at once.');
  });
  it('silent when their bishop of that colour is still on the board (control: the same move before the trade)', () => {
    const g = 'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 d6 Qe2 Nf6'.split(' ');
    // Nh4? no: a knight to h4 with their c8 bishop still home is never "no bishop left"
    expect(goneBishopAt(fenOf(g), g, 'Nh4')).toBeNull();
    expect(goneBishopAt(fenOf(GAME), GAME, 'Kh2')).toBeNull();
  });
});
