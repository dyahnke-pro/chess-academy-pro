import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { mateNetAtLineEnd, decisiveAttackAtLineEnd, lineEndReads } from './lineEnds';
import { renderLineEnd, renderLineEndClause } from './teachingSentence';

// WHAT A LINE ENDS IN WHEN IT ENDS IN NEITHER MATERIAL NOR MATE (David
// 2026-12-02: "Build the mate net and decisive attack reads"). Every board
// here is one of his own speedrun game's, with the engine's stored line.
const uci = (fen: string, sans: readonly string[]): string[] => {
  const c = new Chess(fen);
  return sans.map((s) => { const m = c.move(s); return `${m.from}${m.to}${m.promotion ?? ''}`; });
};

// Ply 29 of his game, White to move, the line Bxb4 Rxb7 Bxf8 Kxf8 Nc3 Rxb2
// O-O-O Nxc3 Kxb2 Qb6+ Ka1 Nxd1 — White's king walks to a1 into a net.
const PLY29 = '1r1q1rk1/pQ3ppp/4p3/3np3/1b1nB3/5P2/PP1B1P1P/RN2K1R1 w Q - 2 15';
const NET_LINE = ['Bxb4', 'Rxb7', 'Bxf8', 'Kxf8', 'Nc3', 'Rxb2', 'O-O-O', 'Nxc3', 'Kxb2', 'Qb6+', 'Ka1', 'Nxd1'];

describe('the mating net at a line\'s end', () => {
  it('is read on the END board, with its own proof', () => {
    const line = uci(PLY29, NET_LINE);
    const r = mateNetAtLineEnd(PLY29, line, 'w');
    expect(r?.kind).toBe('net');
    // The student is White and it is White's king in the net, so it is theirs.
    expect(r?.mine).toBe(false);
    expect(r?.king).toBe('a1');
    expect(r?.proof.kind).toBe('line');
    // The stamp is the line's end, never the board on screen.
    expect(r?.endFen).not.toBe(PLY29);
    expect(new Chess(r!.endFen).get('a1')).toMatchObject({ color: 'w', type: 'k' });
  });

  it('says a mate against the student as a THREAT, never as a move on offer', () => {
    // 🔴 The first wording said "and Qb2 mates" on a board where it was
    // WHITE's turn, so Qb2 was not black's to play — `matingNet` reads the
    // mate through `mateThreatsAgainst` (the mate it has if handed the move).
    const line = uci(PLY29, NET_LINE);
    const r = mateNetAtLineEnd(PLY29, line, 'w')!;
    const said = renderLineEnd(r)!;
    expect(said).toMatch(/^After that line your king on a1 is in a mating net/);
    expect(said).toMatch(/they threaten \w+.*, checkmate\.$/);
    expect(said).not.toMatch(/\bmates\b/);
    // It is a mate once the attacker has the move, and not before.
    const parts = r.endFen.split(' ');
    expect(parts[1]).toBe('w');
    parts[1] = 'b'; parts[3] = '-';
    const threat = said.match(/they threaten (\S+), checkmate/)![1];
    expect(new Chess(parts.join(' ')).move(threat).san.endsWith('#')).toBe(true);
  });

  it('never names the mate when it is the STUDENT\'s to find', () => {
    const r = mateNetAtLineEnd(PLY29, uci(PLY29, NET_LINE), 'b')!;
    expect(r.mine).toBe(true);
    const said = renderLineEnd(r)!;
    expect(said).toMatch(/mate is one move away\.$/);
    expect(said).not.toMatch(/threaten/);
    expect(said).toMatch(/their king on a1/);
  });

  it('says nothing about a line too short to have a point of its own', () => {
    expect(mateNetAtLineEnd(PLY29, uci(PLY29, ['Bxb4', 'Rxb7']), 'w')).toBeNull();
  });
});

// Ply 23, White to move: Ke2 Nxd4+ Bxd4 exd4 Bb5+ Kf8 Bc4 Rb8 Qxa7 Nf4+ Kf1 g6
// — the king ends on f1 with two of Black's pieces on it.
const PLY23 = 'r2qk2r/pQ3ppp/2n1p3/3np3/1b1P4/3BBP2/PP3P1P/RN2K2R w KQkq - 1 12';

describe('the decisive attack at a line\'s end', () => {
  const LINE = ['Ke2', 'Nxd4+', 'Bxd4', 'exd4', 'Bb5+', 'Kf8', 'Bc4', 'Rb8', 'Qxa7', 'Nf4+', 'Kf1', 'g6'];

  it('reads the siege on the END board, from the seat the eval is against', () => {
    // 🔴 THE SEAT IS THE EVAL'S SIGN, NEVER WHOSE TURN IT IS AT THE END. The
    // first version asked `kingSiege` about the side to move at the end board
    // and read ZERO sieges over all 125 of his stored lines, while 18 were
    // there for the other seat.
    const r = decisiveAttackAtLineEnd(PLY23, uci(PLY23, LINE), 'w', -370);
    expect(r?.kind).toBe('siege');
    expect(r?.mine).toBe(false);          // the student's own king is the one under siege
    expect(r?.king).toBe('f1');
    expect(renderLineEnd(r!)).toMatch(/^After that line, .*your king on f1/);
  });

  it('stays quiet with no engine number — "decisive" is not assertable', () => {
    expect(decisiveAttackAtLineEnd(PLY23, uci(PLY23, LINE), 'w', null)).toBeNull();
  });

  it('stays quiet when the attack is not what the line produced', () => {
    // Measured on his game: without this, 23 of 125 lines fired on 11 of 25
    // boards in near-identical wording, because the siege bar reads the line's
    // eval and in a decided game every line's end reads decided. A siege
    // already standing on the board in front of the student is the board
    // computers' to say (`kingSiegeNow`), not this one's.
    const start = new Chess(PLY23);
    for (const s of LINE) start.move(s);
    const fen = start.fen();   // the siege on White's king on f1 already holds here
    const rest = uci(fen, ['Qd7', 'Nd3', 'Qa4']);
    expect(decisiveAttackAtLineEnd(fen, rest, 'w', -400)).toBeNull();
  });

  it('yields to the net — an unstoppable mate makes "decisive" an understatement', () => {
    const line = uci(PLY29, NET_LINE);
    const both = lineEndReads(PLY29, line, 'w', -642);
    expect(both.map((r) => r.kind)).toEqual(['net']);
  });
});

describe('the say-once key', () => {
  it('names the KING, so one game says it once — not the line, not the pieces', () => {
    const a = decisiveAttackAtLineEnd(PLY23, uci(PLY23, ['Ke2', 'Nxd4+', 'Bxd4', 'exd4', 'Bb5+', 'Kf8', 'Bc4', 'Rb8', 'Qxa7', 'Nf4+', 'Kf1', 'g6']), 'w', -370);
    // 🔴 The pieces massed on the king are NOT in the key. They change every
    // ply, so a key carrying them changed every ply and the say-once ledger
    // never blocked a repeat — measured on the decision baseline, three
    // sieges in one game in near-identical words. One king, one claim.
    expect(a?.key).toBe('line-siege:f1');
    expect(a?.key).not.toMatch(/Ke2|Nxd4/);
  });
});

describe('the try\'s one-clause form', () => {
  const LINE = ['Ke2', 'Nxd4+', 'Bxd4', 'exd4', 'Bb5+', 'Kf8', 'Bc4', 'Rb8', 'Qxa7', 'Nf4+', 'Kf1', 'g6'];
  it('says WHOSE pieces, and is a sentence the try renderer can join', () => {
    // 🔴 A first version read "it ends with three pieces on your king on f1
    // and only two pieces defending it" — whose three is never said (the
    // ambiguity the we/our ban exists to stop), and with no leading "It" and
    // no period the try's cost ran straight into it: "…defending it Nxe4
    // throws the win."
    const r = decisiveAttackAtLineEnd(PLY23, uci(PLY23, LINE), 'w', -370)!;
    const c = renderLineEndClause(r)!;
    expect(c).toBe('It ends with three of their pieces aimed at your king on f1, and only two of yours defending it.');
  });
  it('the net\'s clause names the king and the net, nothing more', () => {
    const r = mateNetAtLineEnd(PLY29, uci(PLY29, NET_LINE), 'w')!;
    expect(renderLineEndClause(r)).toBe('It ends with your king on a1 in a mating net.');
  });
});
