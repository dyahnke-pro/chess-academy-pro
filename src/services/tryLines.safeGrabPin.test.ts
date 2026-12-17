// WHY NOTHING TAKES BACK (mirror -FRuDd_oXz4 #12). He fears Nxe5 …Nxe4 "with
// pressure on the knight on c3". The depth-20 read of that line: …Nxe4 is as
// good as anything and the game is level; the pawn is safe to take because the
// knight that guards e4 is pinned. (The fork Qg4 the key used to carry belongs
// to another board — on this one the engine rates Qg4 a clear step down.)
import '../test/trySecondReads';
import { describe, it, expect } from 'vitest';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

const said = (fen: string, lines: Array<[number, string[]]>): string[] =>
  tryLines({ fen, reads: lines.map(([evaluation, moves]) => ({ evaluation, mate: null, moves, earlier: null })), rating: DEFAULT_STUDENT_RATING, played: null })
    .map((t) => renderTryLine(t, 'w', 1)).filter((x): x is string => !!x);

const FEN = 'r1bqk2r/ppppnppp/5n2/3PN3/1b2P3/2N5/PPP2PPP/R1BQKB1R b KQkq - 0 6';
const D6: [number, string[]] = [12, ['d7d6', 'f1b5', 'e8f8', 'e5f3', 'f6e4', 'e1g1', 'b4c3', 'b2c3']];
const NXE4: [number, string[]] = [16, ['f6e4', 'd1d4', 'b4c3', 'b2c3', 'e4f6', 'd5d6', 'e7f5', 'd4f4']];
const BXC3: [number, string[]] = [50, ['b4c3', 'b2c3', 'd7d6', 'f1b5', 'e8f8', 'e5f3', 'f6e4', 'c1b2']];

describe('a safe grab, and the pinned guard that makes it safe', () => {
  it('…Nxe4 after Nxe5: the knight on c3 guards e4 but is pinned', () => {
    const t = said(FEN, [D6, NXE4, BXC3]);
    expect(t).toContain('…Nxe4 is a safe grab: nothing in the line wins the pawn on e4 back. Your knight on c3 guards e4 but is pinned to your king by their bishop on b4, so it cannot take.');
    expect(t).toContain('…Nxe4 is about as good as …d6, and the game stays about level.');
  });
  it('control: no pin (their bishop on c5) — if the grab is said at all, no pinned guard is named', () => {
    const fen = 'r1bqk2r/ppppnppp/5n2/2bPN3/4P3/8/PPP2PPP/RNBQKB1R b KQkq - 0 6';
    const t = said(fen, [[12, ['d7d6', 'e5f3', 'f6e4', 'f1d3']], [16, ['f6e4', 'd1f3', 'e4f6', 'f1c4', 'd7d6', 'e5d3']], [50, ['e8g8', 'f1d3', 'd7d6', 'e5f3']]]);
    expect(t.some((x) => /is pinned to your king/.test(x))).toBe(false);
  });
});
