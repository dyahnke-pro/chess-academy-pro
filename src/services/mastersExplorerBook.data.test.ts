// The explorer book (`public/data/masters-explorer-book.json`): every move is
// legal at its board (G3: the explorer's own moves), every count is a count,
// and no board repeats one the masters book file already holds.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { Chess } from 'chess.js';

const FILE = 'public/data/masters-explorer-book.json';
describe.runIf(existsSync(FILE))('masters-explorer-book.json', () => {
  const b = JSON.parse(readFileSync(FILE, 'utf8')) as { positions: Record<string, Array<{ san: string; games: number }>>; trend: Record<string, Record<string, [number, number]>> };
  const legal = (key: string, san: string): boolean => { try { new Chess(`${key} 0 1`).move(san); return true; } catch { return false; } };
  it('holds only legal moves with real counts', () => {
    for (const [k, moves] of Object.entries(b.positions)) {
      for (const m of moves) { expect(legal(k, m.san), `${m.san} on ${k}`).toBe(true); expect(m.games).toBeGreaterThan(0); }
    }
    for (const [k, rows] of Object.entries(b.trend)) {
      for (const [san, [old, recent]] of Object.entries(rows)) { expect(legal(k, san), `${san} on ${k}`).toBe(true); expect(old + recent).toBeGreaterThan(0); }
    }
  });
  it('adds boards past the book file rather than restating it', () => {
    const book = (JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')) as { positions: Record<string, unknown> }).positions;
    const dup = Object.keys(b.positions).filter((k) => k in book);
    expect(dup).toEqual([]);
  });
});
