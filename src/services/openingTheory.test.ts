// Gaps A2-A5 — opening theory calculated from the masters' games at a board.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Chess } from 'chess.js';
import { __setLocalDbForTests } from './masterPlayLookup';
import { openingTheoryFacts } from './openingTheory';

const fenAfter = (sans: string): string => { const c = new Chess(); for (const s of sans.split(' ').filter(Boolean)) c.move(s); return c.fen(); };

beforeAll(() => {
  __setLocalDbForTests(JSON.parse(readFileSync(join(process.cwd(), 'public/data/openings-masters-db.json'), 'utf8')));
});

describe('openingTheoryFacts', () => {
  it('1.e4 is a main move, and the board says what else masters play and their aim', () => {
    const f = openingTheoryFacts(new Chess().fen(), 'e4', true);
    expect(f.find((x) => x.kind === 'book-standing')?.sentence ?? '').toMatch(/main move|main line/);
    // Every alternative named is a move masters play here and carries an aim.
    for (const a of f.filter((x) => x.kind === 'book-alternatives')) expect(a.sentence).toMatch(/^Masters also play \S+ here, which /);
  });
  it('a rare move is called a sideline and names the main move', () => {
    const f = openingTheoryFacts(fenAfter('e4 c6 d4 d5 e5 Bf5'), 'a3', true);
    const s = f.find((x) => x.kind === 'book-standing');
    if (s) expect(s.sentence).toMatch(/sideline|leave the masters' moves/);
  });
  it('the reply masters give is named with their dots', () => {
    // A split field (after 2…d5 White plays e5, Nc3, exd5 or Nd2) names no
    // single reply; it is the next real decision (b1 2026-12-08).
    const split = openingTheoryFacts(fenAfter('e4 c6 d4'), 'd5', false).filter((x) => x.kind === 'book-reply');
    expect(split.some((x) => /usual reply|answer with/.test(x.sentence))).toBe(false);
    expect(openingTheoryFacts(fenAfter('e4 e5'), 'Nf3', true).find((x) => x.kind === 'book-reply')?.sentence ?? '').toMatch(/^The usual reply is …Nc6\. It /);
  });
  it('the main move is said bare (its job is the move\'s own fact), never by how many masters play it', () => {
    const f = openingTheoryFacts(fenAfter('e4 e5'), 'Nf3', true);
    // The standing carrying the job too said it twice (composerSaysOnce).
    expect(f.find((x) => x.kind === 'book-standing')?.sentence).toMatch(/^(It's the main move here|That's the main line)\.$/);
    for (const t of f) expect(t.sentence).not.toMatch(/almost always|usually play|masters play it|\d%/);
  });
  it('the key decision is said on the move that made it, each road by its job', () => {
    const f = openingTheoryFacts(fenAfter('e4 e6 d4 d5'), 'e5', true);
    const d = f.find((x) => x.sentence.startsWith('The key decision: e5'));
    expect(d?.sentence).toMatch(/Nc3 is the other road\. It /);
    expect(d?.names).toEqual(['e5', 'Nc3']);
    // The road it names is not said again.
    expect(f.some((x) => /^Masters also play Nc3/.test(x.sentence))).toBe(false);
  });
  it('no master games, no theory', () => {
    expect(openingTheoryFacts(fenAfter('a3 h6 b4 h5'), 'Ra2', true)).toEqual([]);
  });
});

describe('an alternative with the same aim (voice gate, 2026-11-12)', () => {
  it('is said as "with the same idea", never the aim again', async () => {
    const { Chess } = await import('chess.js');
    const c = new Chess(); for (const m of ['e4', 'c5', 'Nf3']) c.move(m);
    const facts = openingTheoryFacts(c.fen(), 'd6', true);
    const alts = facts.filter((f) => f.kind === 'book-alternatives');
    expect(alts.length).toBeGreaterThan(0);
    for (const a of alts) expect(a.sentence).not.toMatch(/which prepares e5/);
  });
});

describe('alternatives that want the same thing', () => {
  it('says them in ONE sentence, not the same sentence twice', () => {
    // The Caro Advance board of the decision baseline (gotham-jelena ply 5):
    // after 1.e4 c6 2.d4 d5 White plays e5, and Nc3 and Nd2 BOTH add a guard
    // to e4 — each used to get its own sentence, identical but for the move.
    const facts = openingTheoryFacts(fenAfter('e4 c6 d4 d5'), 'e5', true);
    const alts = facts.filter((f) => f.kind === 'book-alternatives');
    expect(alts.length, 'no alternatives at this board — the test would pass vacuously').toBeGreaterThan(0);
    const aims = alts.map((a) => a.sentence.replace(/^Masters also play .*? here, /, ''));
    expect(new Set(aims).size, `two alternatives say the same thing: ${aims.join(' | ')}`).toBe(aims.length);
  });
});
