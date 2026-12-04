// THE STANDING BOARD READ REACHES REVIEW AND THE LESSONS (2026-12-04).
//
// 🔴 WHY. `positionRead` ("your king is still in the centre and castling is one
// move away", "they have three isolated pawns — long-term targets worth playing
// against", "the e file is open toward your king — that is the road an attack
// would come down") had three readers: the live composer, chat, and the tapped
// answer. Neither Review nor the lessons read it, so neither ever said any of
// it — measured absent from all 286 of his dumped notes, while the computer
// itself fires on 123 of those boards.
//
// A WIRE THAT DOES NOT FIRE IS NOT A WIRE (CLAUDE.md): it is not enough that
// the registry read works or that the import exists — a real fact has to come
// OUT of the pool on a real board. This holds that, and fails on the code
// before the wire.
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { moveThoughtFacts } from './moveThoughtFacts';
import { writerFor } from './writerRegister';
import { captureContextsAlong } from './pvPlayback';
import type { AnalysisLine } from '../types';

const L = (moves: string[], evaluation: number): AnalysisLine =>
  ({ rank: 1, evaluation, moves, mate: null, depth: 14 } as unknown as AnalysisLine);

/** One of his own boards (`vc-bFLEuc7G7YA`, move 11): Black's king is still on
 *  e8 with castling available and the centre about to open — the board the
 *  standing read speaks on. */
const SANS = ['e4', 'c5', 'Nf3', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd6', 'd4', 'cxd4', 'Nxd4', 'Nf6'];

function facts(surface: 'review' | 'lesson'): ReturnType<typeof moveThoughtFacts> {
  const c = new Chess();
  const fens: string[] = [];
  for (const s of SANS) { fens.push(c.fen()); c.move(s); }
  const w = writerFor(surface);
  return moveThoughtFacts({
    moveReads: w.moveReads, plainThreatsSeen: false, phrases: null,
    story: false, poolDepth: w.poolDepth, theory: true, tense: w.tense, namesPlayedMove: w.namesPlayedMove,
    fenBefore: fens[11], san: 'Nf6', prev: captureContextsAlong(fens[0], SANS)[11], moverIsStudent: true,
    line: ['Bg5', 'e6', 'Qd2'], history: SANS.slice(0, 11),
    theirLast: { fenBefore: fens[10], san: 'Nxd4' },
    reads: { before: [L(['g8f6', 'c1g5', 'e7e6'], 20)], after: [L(['c1g5', 'e7e6', 'd1d2'], 25)], passBefore: [], passAfter: [] },
    costCp: 0,
  });
}

describe('the standing board read reaches the move\'s fact pool', () => {
  it('hands Review a fact from `readPosition` on a real board of his', () => {
    const read = facts('review').filter((f) => f.computer === 'readPosition');
    expect(read.length).toBeGreaterThan(0);
    // Each carries its own idea, not one idea per key: this reader speaks
    // several (the king's shelter, a target, a file toward the king).
    for (const f of read) {
      expect(f.source).toBe('boardDepth');
      expect(f.text.trim().length).toBeGreaterThan(0);
      expect(f.claims.length).toBeGreaterThan(0);
    }
  });

  it('hands a lesson the same facts — its own writer, same pool', () => {
    expect(facts('lesson').some((f) => f.computer === 'readPosition')).toBe(true);
  });

  /** 🚨 NEVER READ TWICE. `WriterSettings.moveReads` says in so many words that
   *  Review reads some computers once a ply in its own facet builder and so
   *  must not take them from this pool as well. `conversion` was in the first
   *  cut of this wire and came out for exactly that: Review already reads it
   *  (`coachFeatureService`), as it does `principle` (`reviewFullData`) —
   *  `docs/computer-reach.json` lists both as `review: "no"` only because it
   *  follows a static call path over a dynamic registry. */
  it('does not also pool the reads Review already takes in its facet builder', () => {
    const pooled = new Set(facts('review').map((f) => f.computer));
    expect(pooled.has('readConversion')).toBe(false);
    expect(pooled.has('principleLine')).toBe(false);
  });
});
