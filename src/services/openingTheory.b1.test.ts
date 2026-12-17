// Opening theory read off the masters' tree and the engine (b1, 2026-12-08).
import { it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { __setLocalDbForTests } from './masterPlayLookup';
import { openingTheoryFacts, soundMasterRoads, forcingReplyOf } from './openingTheory';

beforeAll(() => { __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8'))); });
const fenAfter = (s: string): string => { const c = new Chess(); for (const m of s.split(' ')) c.move(m); return c.fen(); };

it('1671 3…Bc5: fewer tricky lines — …Nf6 lets them answer Ng5 hitting f7 twice', () => {
  const fen = fenAfter('e4 e5 Nf3 Nc6 Bc4');
  expect(forcingReplyOf(fen, 'Nf6')).toMatchObject({ reply: 'Ng5', target: 'f7', hits: 2 });
  expect(forcingReplyOf(fen, 'Bc5')).toBeNull();
  const s = openingTheoryFacts(fen, 'Bc5', true).map((f) => f.sentence).join(' ');
  expect(s).toMatch(/After …Nf6, masters often answer Ng5, hitting your pawn on f7 twice/);
  expect(s).toMatch(/…Bc5 gives them no forcing answer like that\./);
  expect(s).not.toMatch(/tricky|sharp line/);
});

it('2Mys 5…: the masters\' moves the engine keeps within half a pawn are all sound', () => {
  const fen = fenAfter('d4 Nf6 c4 g6 Nc3 Bg7 e4 O-O f3');
  const L = (rows: Array<[number, string]>) => rows.map(([cp, u]) => ({ evaluation: cp, mate: null, moves: [u] }));
  const r = soundMasterRoads(fen, L([[32, 'd7d6'], [55, 'b7b6'], [58, 'a7a6'], [63, 'b8c6'], [75, 'c7c6']]));
  expect(r?.moves).toEqual(['d6', 'c6', 'Nc6']);
  // A popular move the engine marks down is not in the set.
  expect(soundMasterRoads(fen, L([[32, 'd7d6'], [55, 'b7b6'], [150, 'c7c6'], [160, 'b8c6']]))).toBeNull();
});

it('475 …Bg4: the masters have no games, the club games name the next real decision', () => {
  const fen = fenAfter('e4 c6 d4 d5 f3 dxe4 fxe4 e5 Nf3');
  const s = openingTheoryFacts(fen, 'Bg4', false).map((f) => f.sentence).join(' ');
  expect(s).toMatch(/Your first real decision comes next: Bc4, which .*, or c3, which /);
});

it('475 before 5.Nf3: after the usual …Bg4, the club games name the decision', () => {
  const fen = fenAfter('e4 c6 d4 d5 f3 dxe4 fxe4 e5');
  const s = openingTheoryFacts(fen, 'Nf3', true).map((f) => f.sentence).join(' ');
  expect(s).toMatch(/After …Bg4, your first real decision comes: Bc4, which .*, or c3, which /);
});
