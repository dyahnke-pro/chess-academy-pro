import { describe, expect, it } from 'vitest';
import { processCue, PROCESS_CUES } from './processCue';
import { ASK_SPACING_PLIES } from './focusRunner';

// The ladder's worked example: after White's Ng5 (queen b1 + knight against
// h7), Black to move. …g6 holds a big edge; …Re4 throws four pawns away.
const FEN = 'r3r1k1/p4ppp/1pp5/n2p2N1/P7/2q5/5PPP/1Q2RBK1 b - - 2 23';
const CRITICAL = [
  { moves: ['g7g6'], evaluation: -556, mate: null },
  { moves: ['e8e4'], evaluation: -154, mate: null },
];
const QUIET = [
  { moves: ['g7g6'], evaluation: -556, mate: null },
  { moves: ['c3e1'], evaluation: -550, mate: null },
];
const base = { fen: FEN, student: 'b' as const, ply: 45, lastAskPly: null, askedHere: false, spacing: ASK_SPACING_PLIES };

describe('the process cue before the move', () => {
  it('asks on a grey record at a critical board, in fixed words that name nothing', () => {
    const c = processCue({ ...base, lines: CRITICAL, threatState: 'grey' });
    expect(c).not.toBeNull();
    expect(PROCESS_CUES).toContain(c!.text);
    expect(c!.text).not.toMatch(/[a-h][1-8]|queen|knight|bishop|rook|pawn|king|mate/i);
    expect(processCue({ ...base, lines: CRITICAL, threatState: 'red' })).not.toBeNull();
  });
  it('fades: silent on amber and green', () => {
    expect(processCue({ ...base, lines: CRITICAL, threatState: 'green' })).toBeNull();
    expect(processCue({ ...base, lines: CRITICAL, threatState: 'short' })).toBeNull();
  });
  it('is silent on a quiet board', () => {
    expect(processCue({ ...base, lines: QUIET, threatState: 'grey' })).toBeNull();
  });
  it('keeps the spacing, and never asks on a board the focus asked on', () => {
    expect(processCue({ ...base, lines: CRITICAL, threatState: 'grey', lastAskPly: 45 - ASK_SPACING_PLIES + 2 })).toBeNull();
    expect(processCue({ ...base, lines: CRITICAL, threatState: 'grey', lastAskPly: 45 - ASK_SPACING_PLIES })).not.toBeNull();
    expect(processCue({ ...base, lines: CRITICAL, threatState: 'grey', askedHere: true })).toBeNull();
  });
  it('rotates its two lines from one student move to the next', () => {
    const a = processCue({ ...base, lines: CRITICAL, threatState: 'grey', ply: 45 })!.text;
    const b = processCue({ ...base, lines: CRITICAL, threatState: 'grey', ply: 47 })!.text;
    expect(a).not.toBe(b);
  });
});
