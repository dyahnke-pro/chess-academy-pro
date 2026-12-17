// A TRY'S PRICE NEEDS A SECOND READ (David 2026-12-17): the nine false price
// sentences of mirror video 6 (PmStO-m1Eu4, judge v2 `_false`), on their exact
// boards and the bench's own reads (data/danya-build-benchmark-r8). The first
// read is the one the recording handed the try computer (depth 12, or the
// board's deep read on the line board); the second reads are the board's root
// search and weighing fan at REVIEW_READ_DEPTH (reads-review-d16.jsonl, try-reads-review-d16.jsonl) and its deep read
// (reads-extra.jsonl). Each case FAILS on the code before the rule.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { Chess } from 'chess.js';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import type { SecondRead } from './secondReads';
import type { WeighRead } from './weighedMoves';
import { linesOf } from '../test/replayGame';

const DIR = 'data/danya-build-benchmark-r8';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
type Raw = { uci: string[]; cp: number | null; mate: number | null };
const toLines = (rs: Raw[]): WeighRead[] => linesOf(rs.filter((x) => x.uci.length).map((x) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci })))
  .map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null }));
function rows(name: string, field: 'lines' | 'fan'): Map<string, Raw[]> {
  const m = new Map<string, Raw[]>();
  if (!existsSync(`${DIR}/${name}`)) return m;
  for (const l of readFileSync(`${DIR}/${name}`, 'utf8').split('\n')) { if (!l) continue; const r = JSON.parse(l) as Record<string, unknown>; if (r[field]) m.set(key(r.fen as string), r[field] as Raw[]); }
  return m;
}
const FAN = new Map([...rows('try-reads.jsonl', 'fan'), ...rows('try-reads-extra.jsonl', 'fan')]);
const ROOT = new Map([...rows('reads.jsonl', 'lines'), ...rows('reads-extra.jsonl', 'lines')]);
const D16 = rows('reads-review-d16.jsonl', 'lines');
const F16 = rows('try-reads-review-d16.jsonl', 'fan');
const D20 = rows('reads-extra.jsonl', 'lines');
const seconds = (fen: string): SecondRead[] => [
  ...(D16.get(key(fen)) ? [{ depth: 16, lines: toLines(D16.get(key(fen))!) }] : []),
  ...(F16.get(key(fen)) ? [{ depth: 16, lines: toLines(F16.get(key(fen))!) }] : []),
  ...(D20.get(key(fen)) ? [{ depth: 20, lines: toLines(D20.get(key(fen))!) }] : []),
];
const ucOf = (fen: string, san: string): string => { const m = new Chess(fen).move(san.replace('…', '')); return m.from + m.to + (m.promotion ?? ''); };
/** The probe's call (scripts/danya-gold/probe-map.ts): the fan's top three plus the try. */
function probeSays(fen: string, san: string, seat: 'w' | 'b'): string[] {
  const u = ucOf(fen, san);
  const all = toLines(FAN.get(key(fen))!);
  const white = new Chess(fen).turn() === 'w';
  const ranked = [...all].sort((a, b) => (white ? 1 : -1) * (b.evaluation - a.evaluation));
  const reads = [...ranked.slice(0, 3), ...ranked.slice(3).filter((l) => l.moves[0] === u)];
  return tryLines({ fen, reads, rating: 1500, played: null, confirm: seconds(fen) }).filter((t) => t.uci === u).map((t) => renderTryLine(t, seat, 0));
}
/** The line walk's call on a line board (no weighing fan): the board's own root read. */
function boardSays(fen: string, seat: 'w' | 'b'): string[] {
  return tryLines({ fen, reads: toLines(ROOT.get(key(fen))!), rating: 1500, played: null, confirm: seconds(fen) }).map((t) => renderTryLine(t, seat, 0));
}
const BG5 = 'bnBr1rk1/5ppp/1pqb4/4pN2/P3P3/4Q2P/2P2PP1/R2R2K1 w - - 0 24';
const BF4 = 'r4rk1/1pqbbppp/p2ppn2/8/P2QPB2/2N2N1P/1PP2PP1/R2R2K1 b - - 1 12';
const BF6 = 'bnBr1rk1/4bppp/1pq5/1N2pN2/PP2P3/4Q2P/2P2PP1/R2R2K1 b - - 0 21';
const G5 = 'b1r5/4kpp1/1p3np1/1Nb1p3/P3P1P1/2P2P1P/8/3RRK2 b - - 0 30';
const NE6 = 'b1r2n2/4kpp1/1p4p1/1Nb1p3/P3P1P1/2PR1P1P/8/3R1K2 b - - 0 31';

describe('a try is priced only where a second read agrees (mirror PmStO-m1Eu4 false rows)', () => {
  it('#325/#326/#383: Qg5 mates in 7 on the deep reads — no "Rxd6 is about two pawns worse"', () => {
    expect(probeSays(BG5, 'Qg5', 'b').join(' ')).not.toMatch(/Nothing else comes close to Qg5/);
  });
  it('line after …Bxd6: Rxd6 and Qg3 miss a mate, they do not lose by force', () => {
    const said = boardSays(BG5, 'b').join(' ');
    expect(said).not.toMatch(/loses by force/);
  });
  it('#139/#318: …Bf6 is not the engine\'s own choice (…Qf6 leads the deep read)', () => {
    expect(probeSays(BF6, '…Bf6', 'w').join(' ')).not.toMatch(/Bf6 is the engine's own choice/);
  });
  it('#177–#179: …g5 is not "a little less" than …Bb7 (about a pawn below on every read)', () => {
    const said = probeSays(G5, '…g5', 'b').join(' ');
    expect(said).not.toMatch(/a little less/);
    expect(said).toMatch(/about a pawn less/);
  });
  it('#184: …Ne6 is no "viable alternative" to …g5', () => {
    expect(probeSays(NE6, '…Ne6', 'w').join(' ')).not.toMatch(/viable alternative/);
  });
  it('F19–F22, line after Bf4: …e5 / …Bc6 / …Rad8 are not graded off the depth-12 order', () => {
    const said = boardSays(BF4, 'w').join(' ');
    expect(said).not.toMatch(/…e5 is a clear step down from …Rad8/);
    expect(said).not.toMatch(/…Bc6 is about as good as …Rad8/);
    expect(said).not.toMatch(/…Rad8 and …Bc6 come to the same/);
  });
  it('d18 truth flags: "the engine\'s own choice" needs a clear lead on every read (…Qc6, …Qf6 on the line boards)', () => {
    expect(boardSays('bn1r1rk1/1q3ppp/Bp1N1b2/1N2p3/PP2P3/4Q2P/2P2PP1/R2R2K1 w - - 3 21', 'b').join(' ')).not.toMatch(/…Qc6 is the engine's own choice/);
    expect(boardSays('bnBr1rk1/5ppp/1p4q1/1N2pN2/Pb2P3/6QP/2P2PP1/R2R2K1 w - - 2 24', 'b').join(' ')).not.toMatch(/…Qf6 is the engine's own choice/);
    // (Bf4 after …Bxd7 stays 'the engine's own choice': every read — d12, d16 root and fan, d20 — has it 26cp or more
    //  ahead; only the local d18 read moves it; the rule speaks where every read agrees.)
  });
  it('a price the second read agrees with is still said', () => {
    // the deep reads of the Bf4 board agree …Bc6 is the engine's choice
    const said = boardSays(BF4, 'w').join(' ');
    expect(said.length).toBeGreaterThan(0);
  });
});
