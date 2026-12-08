// The deep-tactic and threat reads added for the Danya gold (row 5 / row 8):
// the x-ray answered, the double check, the trapped and hunted piece, the
// standing x-ray, the guarded capture and the king's mating routes. Real
// boards from his games; each case checked against chess.js.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { strikesInLine, newXrays, guardedCapture, dropsShifted, forkAnswered } from './lineTactics';
import { renderGuardedCapture, renderXray, renderDropShift, renderForkAnswered } from './teachingSentence';

const uci = (fen: string, sans: string[]): string[] => { const c = new Chess(fen); return sans.map((s) => { const m = c.move(s); return `${m.from}${m.to}${m.promotion ?? ''}`; }); };

describe('deep tactics in a line', () => {
  it('reads the queen trade forced by a discovered check ready on the e-file', () => {
    const fen = 'r1bq3r/pppp1kpp/8/8/1n1Pn3/5N2/PP3PPP/RN1QK2R w KQ - 0 10';
    const s = strikesInLine(fen, uci(fen, ['Qb3+', 'Kf8', 'Qxb4+', 'Qe7', 'Qxe7+', 'Kxe7']));
    const x = s.find((t) => t.motif === 'xray-answer');
    expect(x?.seat).toBe('w');
    expect(x?.targets[0]).toMatchObject({ piece: 'q', square: 'e7' });
    expect(x?.uncovered?.square).toBe('e4');
  });
  it('reads a double check: the pawn takes and uncovers the queen on the d-file', () => {
    const fen = '2r2b1r/p2k2pp/1qn1Rn2/3P2N1/2p5/8/2P2PPP/RNBQ2K1 w - - 1 18';
    const d = strikesInLine(fen, uci(fen, ['dxc6+', 'Kc7']));
    expect(d.find((t) => t.motif === 'double-check')).toMatchObject({ at: 0, uncovered: { square: 'd1', piece: 'q' }, targets: [{ piece: 'k', square: 'd7' }] });
  });
  it('reads a queen hit with two safe squares left as hunted', () => {
    const fen = 'r2rb1k1/2p1n1pp/pp2pp1q/3nN3/P2P4/1P1B1N1P/2P2PP1/R2QR1K1 w - - 0 21';
    const h = strikesInLine(fen, uci(fen, ['Ng4'])).find((t) => t.motif === 'hunted');
    expect(h).toMatchObject({ targets: [{ piece: 'q', square: 'h6' }] });
    expect([...(h?.safe ?? [])].sort()).toEqual(['f4', 'h5']);
  });
  it('a check is a fork, never a trap', () => {
    const fen = 'r1bq3r/pppp1kpp/8/8/1n1Pn3/5N2/PP3PPP/RN1QK2R w KQ - 0 10';
    expect(strikesInLine(fen, uci(fen, ['Qb3+', 'Kf8', 'Qxb4+'])).some((t) => t.motif === 'trapped')).toBe(false);
  });
  it('mates in two whichever way the king goes', () => {
    const fen = '1r3k2/3q4/8/3BP3/p1Pp4/Pr2b3/KPQ1N3/1R5R w - - 5 36';
    const m = strikesInLine(fen, uci(fen, ['Rh8+', 'Kg7', 'Qh7#'])).find((t) => t.motif === 'mate');
    expect(m?.routes?.map((r) => r.reply).sort()).toEqual(['Ke7', 'Kg7']);
    expect(new Set(m?.routes?.map((r) => r.mate))).toEqual(new Set(['Qh7#']));
  });
});

describe('standing reads', () => {
  it('names the queen behind the knight aimed at a loose knight', () => {
    const before = 'r1bq1rk1/pppp1ppp/8/8/1bBP4/2N5/PP1N1PPP/R2Q1RK1 b - - 0 10';
    const after = 'r1bq1rk1/pppp1ppp/8/8/1bBn4/2N5/PP1N1PPP/R2Q1RK1 w - - 0 11';
    const x = newXrays(after, before).find((r) => r.slider.square === 'd1');
    expect(x).toMatchObject({ mask: { square: 'd2' }, target: { square: 'd4', piece: 'n' } });
    expect(renderXray(x!, 'b')).toBe('Their queen on d1 lines up on your knight on d4 behind their knight on d2: when the knight moves, the queen hits your knight on d4.');
  });
  it('a capture works because a guard stops the king taking back', () => {
    const g = guardedCapture('r4b1r/p3k1pp/1qn1pn2/6N1/2pP4/8/2P2PPP/RNBQR1K1 w - - 4 16', 'Rxe6+');
    expect(g?.guards[0]).toMatchObject({ piece: 'n', square: 'g5' });
    expect(renderGuardedCapture(g!, 'w')).toBe('Rxe6+ works because the knight on g5 guards e6: their king cannot take back on e6.');
  });
  it('an even trade or a bigger capture needs no guard to work', () => {
    expect(guardedCapture('r1bqkbnr/pppp1ppp/2n5/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3', 'exd4')).toBeNull();
  });
});

describe('what a move does to the take-back trick', () => {
  const fen = 'r1bqkbnr/p4ppp/2n1p3/1p1pP3/2pP4/1P3N2/P1P1BPPP/RNBQK2R b KQkq - 0 7';
  it('…Bd7 lets the queen guard the a8 rook, so a4 no longer wins it', () => {
    const x = dropsShifted(fen, 'Bd7');
    expect(x?.closed[0]).toMatchObject({ lever: 'a4', drop: 'Rxa8', guard: { piece: 'q', square: 'd8' } });
    expect(renderDropShift(x!, 'b')[0]).toBe('After …Bd7, your queen on d8 guards your rook on a8, so a4 no longer wins it: after …a6 axb5 …axb5, Rxa8 is taken back.');
  });
  it('…Qb6 leaves the trick as it was: nothing new to say', () => {
    expect(dropsShifted(fen, 'Qb6')).toBeNull();
  });
});

describe('a check that only looks like a fork', () => {
  const fen = 'r1bqkbnr/pp3ppp/2n1p3/2ppP3/3P4/5N2/PPP2PPP/RNBQKB1R w KQkq - 2 5';
  it('Bb5 does not hang the bishop: …Qa5+ is met by Nc3', () => {
    const f = forkAnswered(fen, 'Bb5');
    expect(f).toMatchObject({ check: 'Qa5+', reply: 'Nc3', piece: { piece: 'b', square: 'b5' } });
    expect(renderForkAnswered(f!, 'w')).toBe('Bb5 does not hang your bishop on b5: …Qa5+ hits it with check, but Nc3 answers the check and keeps the bishop safe.');
  });
  it('a move with no loose piece to fork says nothing', () => {
    expect(forkAnswered(fen, 'Bd3')).toBeNull();
  });
});

describe('two pieces for a rook in a try', () => {
  it('Bf4 runs into …Rxf4 Nxf4 …Qxf4', () => {
    const fen = 'r1b3k1/ppp1prb1/2nq2pp/3p4/3P4/2PN1N1P/PP3PP1/R1BQK2R w KQ - 4 12';
    const s = strikesInLine(fen, ['c1f4', 'f7f4', 'd3f4', 'd6f4', 'e1g1']);
    expect(s[0]).toMatchObject({ motif: 'two-for-rook', at: 1, seat: 'b' });
    expect(s[0].targets.map((u) => u.piece).sort()).toEqual(['b', 'n']);
  });
});

describe('a try that walks into a pin', () => {
  it('Nd6 lands where the rook on d8 pins it to the queen on d2', async () => {
    const { lineTactics } = await import('./lineTactics');
    const { renderLineTactic } = await import('./teachingSentence');
    const fen = '2rr2k1/5p1p/1qn2bp1/pN2p3/2P1P3/P4P2/1P1Q2PP/2KR1BNR w - - 3 18';
    const s = strikesInLine(fen, ['b5d6', 'c6d4']);
    expect(s[0]).toMatchObject({ motif: 'self-pin', at: 0, seat: 'b', striker: { square: 'd8' }, behind: { square: 'd2', piece: 'q' } });
    const r = lineTactics({ fen, prior: null, priorLines: null, lines: [{ moves: ['f1e2', 'c6d4'], cp: 300, mate: null }], tries: [{ moves: ['b5d6', 'c6d4'], cp: -6, mate: null }] })
      .find((x) => x.role === 'try' && x.strike.motif === 'self-pin');
    expect(renderLineTactic(r!, 'w')).toBe('Nd6 walks into a pin: their rook on d8 pins your knight on d6 to your queen on d2.');
  });
});

describe('the shot a move stops', () => {
  it('h3 stops …Bg4, which would pin the knight on f3 to the queen', async () => {
    const { shotsStopped } = await import('./lineTactics');
    const { renderShotStopped } = await import('./teachingSentence');
    const fen = 'r1b1kb1r/ppp1pppp/2nq1n2/8/3P4/2N2N2/PPP2PPP/R1BQKB1R w KQkq - 3 6';
    // The engine's first move for Black where White passes.
    const pass = [{ moves: ['c8g4', 'f1e2'], cp: 0, mate: null }, { moves: ['g7g6', 'f1e2'], cp: 0, mate: null }];
    const x = shotsStopped(fen, 'h3', pass);
    expect(x).toHaveLength(1);
    expect(x[0]).toMatchObject({ shot: 'Bg4', kind: 'pin', how: 'covered', by: { piece: 'p', square: 'h3' } });
    expect(renderShotStopped(x[0], 'w')).toBe('h3 stops …Bg4, which would pin your knight on f3 to your queen on d1: the pawn on h3 would take the piece that lands there.');
    expect(shotsStopped(fen, 'a3', pass)).toEqual([]);
  });
});

describe('a try with tempo', () => {
  it('b4 hits the bishop on c5, which has to move', async () => {
    const { lineTactics } = await import('./lineTactics');
    const { renderLineTactic } = await import('./teachingSentence');
    const fen = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2P2N2/PP1P1PPP/RNBQK2R w KQkq - 1 5';
    const r = lineTactics({ fen, prior: null, priorLines: null, lines: [{ moves: ['d2d4', 'e5d4'], cp: 40, mate: null }], tries: [{ moves: ['b2b4', 'c5e7', 'a2a4'], cp: 20, mate: null }] })
      .find((x) => x.strike.motif === 'tempo');
    expect(r?.tryFirst).toBe('b2b4');
    expect(renderLineTactic(r!, 'b')).toBe('b4 hits your bishop on c5 with tempo: the bishop has to move (…Be7), and they gain a move.');
  });
});
