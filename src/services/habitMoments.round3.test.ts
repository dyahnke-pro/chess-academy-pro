// habitMoments, round 3 (habits3, 2026-12-07): every new trigger on the real
// board of his gold where it belongs, quiet where it does not, and its claim
// checked against its own board on every fixture board (saved Stockfish
// reads, depth 14, MultiPV 5).
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess, type Square } from 'chess.js';
import { habitMoments, STUDY_SHELF, type HabitMoment } from './habitMoments';
import { renderHabitMoment } from './teachingSentence';
import { __setLocalDbForTests, mastersMovesSync } from './masterPlayLookup';
import { legalSeeGainFor } from './positionReadingService';
import CHARACTER from '../data/opening-character.json';
import type { AnalysisLine } from '../types';

interface Fx { fenBefore: string; san: string; history: string[]; before: Omit<AnalysisLine, 'rank'>[]; after: Omit<AnalysisLine, 'rank'>[] }
const fx = JSON.parse(readFileSync('src/services/__fixtures__/danyaHabits.reads.json', 'utf8')) as Record<string, Fx>;
const SEAT: Record<string, 'w' | 'b'> = { '1671': 'b', '26ZX': 'w', '2Mys': 'w', '475Q': 'w', '6si_': 'w', 'Y-a6': 'b', 'lLkq': 'b' };
const lines = (ls: Fx['before']): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }) as AnalysisLine);
const run = (key: string, student: 'w' | 'b' = SEAT[key.slice(0, 4)]): HabitMoment[] => {
  const f = fx[key];
  return habitMoments({ fenBefore: f.fenBefore, san: f.san, history: f.history, student, before: lines(f.before), after: lines(f.after) });
};
const find = <K extends HabitMoment['kind']>(key: string, kind: K, student?: 'w' | 'b'): Extract<HabitMoment, { kind: K }> | undefined =>
  run(key, student).find((m) => m.kind === kind) as Extract<HabitMoment, { kind: K }> | undefined;
const kinds = (key: string, student?: 'w' | 'b'): string[] => run(key, student).map((m) => m.kind);
const say = (key: string, kind: HabitMoment['kind']): string => renderHabitMoment(run(key).find((m) => m.kind === kind)!, fx[key].san, key);

beforeAll(() => { __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8'))); });

describe('habitMoments round 3 — on his boards', () => {
  it('Bd2 blocks the check and develops: two jobs; a plain developing move is one job', () => {
    expect(find('1671V8LrEwk:12', 'two-jobs')?.jobs.map((j) => j.job)).toEqual(['blocks-check', 'develops']);
    expect(say('1671V8LrEwk:12', 'two-jobs')).toMatch(/Bd2 does two jobs at once: it blocks the check and develops their bishop/);
    expect(kinds('lLkqjBOGgek:16')).not.toContain('two-jobs');
  });
  it('g3 hits the queen whose d6 square Rxe6 had taken: one logic', () => {
    expect(find('26ZXZEiudhA:46', 'same-target')).toMatchObject({ prev: 'Rxe6', target: { square: 'f4', piece: 'q' }, took: ['d6'], safeLeft: [] });
  });
  it('…Nc6 goes after d4: ask what they want next', () => {
    expect(find('26ZXZEiudhA:9', 'their-next')).toMatchObject({ attacked: [{ square: 'd4', piece: 'p' }] });
    expect(kinds('26ZXZEiudhA:10')).not.toContain('their-next');
  });
  it('past the master book, Bc4 is the sound developing move', () => {
    expect(find('475QvJRimkI:10', 'past-book')).toMatchObject({ theirs: 'Bg4' });
  });
  it('…d3 left the main road and Qb3 is the engine\'s first choice', () => {
    expect(find('Y-a6cV08zDM:10', 'sideline-met')).toMatchObject({ yours: 'd3', yourPct: 15 });
  });
  it('the board decides how much thought: many equal moves, or only one', () => {
    // 17.Raf1: five moves hold, but seven captures are on the board — worked out, not quick (b1 2026-12-08).
    expect(find('475QvJRimkI:32', 'think-budget')).toMatchObject({ band: 'complex' });
    expect(find('Y-a6cV08zDM:27', 'think-budget')).toMatchObject({ band: 'only', moves: ['Nc4', 'd5'] });
    expect(kinds('475QvJRimkI:4')).not.toContain('think-budget'); // the opening's book owns the choice
  });
  it('Qg3: the captures on the board make it dynamic; a quiet QGD board is quiet', () => {
    expect(find('475QvJRimkI:28', 'dynamic')?.contacts.length).toBeGreaterThanOrEqual(8);
    expect(kinds('lLkqjBOGgek:16')).toContain('quiet');
    expect(kinds('475QvJRimkI:28')).not.toContain('quiet');
  });
  it('move 18 and lost: the damage came early', () => {
    expect(find('6si_sctYAS0:34', 'lost-early')).toMatchObject({ move: 18 });
    expect(kinds('6si_sctYAS0:34', 'b')).not.toContain('lost-early');
  });
  it('Rxe6+: one clean way, in order', () => {
    expect(find('6si_sctYAS0:30', 'punish-order')).toMatchObject({ order: ['Rxe6+', 'Kd7', 'd5', 'Bc5', 'dxc6+'], next: 'Ba3+' });
  });
  it('a pawn down from Bxf7+: don\'t panic, name their idea', () => {
    expect(find('Y-a6cV08zDM:17', 'key-issue')).toMatchObject({ lost: 1, band: 'level', watch: 'e5' });
    // a recapture that restores the count is no loss
    expect(kinds('475QvJRimkI:18')).not.toContain('key-issue');
    expect(kinds('lLkqjBOGgek:27')).not.toContain('key-issue');
  });
  it('…Nh6 drops the knight: keep going; a sound move is no slip', () => {
    expect(find('Y-a6h6', 'keep-going')).toMatchObject({ reply: 'Bxh6' });
    expect(kinds('Y-a6cV08zDM:17')).not.toContain('keep-going');
  });
  it('e3 is no mistake in a level game; a move that keeps an edge is not this', () => {
    expect(find('lLkqjBOGgek:14', 'level-not-mistake')).toMatchObject({ best: 'e4' });
    expect(kinds('Y-a6cV08zDM:10')).not.toContain('level-not-mistake');
  });
  it('Qd2 is a toothless stock move: the small edge is gone', () => {
    expect(find('lLkqjBOGgek:22', 'toothless')).toMatchObject({ best: 'Nh4' });
  });
  it('…dxe4 squeezes: only Nh2 keeps their score', () => {
    expect(find('lLkqjBOGgek:27', 'squeeze')).toMatchObject({ only: 'Nh2', next: 'Nh4' });
    expect(kinds('Y-a6cV08zDM:27')).not.toContain('squeeze'); // a threat is not patience
  });
  it('…Nd5 centralises where no pawn can chase it; Nxe4 grabs, it does not centralise', () => {
    expect(find('lLkqjBOGgek:31', 'centre-piece')).toMatchObject({ square: 'd5', eyes: ['f4', 'e3', 'c3', 'b4'] });
    expect(kinds('1671V8LrEwk:13')).not.toContain('centre-piece');
  });
  it('…a4 saves the pawn Rf8 would leave; …a4 is not the best move', () => {
    expect(find('lLkqjBOGgek:43', 'save-or-play')).toMatchObject({ pawn: 'a5', best: 'Rf8' });
  });
  it('…Ne2+ cashes in two pawns; …Rxf1+ trades when the queen is already won', () => {
    expect(find('lLkqjBOGgek:59', 'cash-in')).toMatchObject({ lead: 2 });
    expect(find('lLkqjBOGgek:65', 'ahead-trade')).toMatchObject({ lead: 2 });
  });
  it('short castling with the c-pawn gone from c7', () => {
    expect(find('lLkqjBOGgek:21', 'castle-side')).toMatchObject({ wing: 'queenside', gap: 'c7' });
  });
  it('the opening\'s character on the move that makes it', () => {
    expect(find('475QvJRimkI:4', 'opening-character')).toMatchObject({ classes: ['attacking'] });
    expect(say('475QvJRimkI:4', 'opening-character')).toMatch(/Fantasy Variation of the Caro-Kann/);
    expect(find('lLkqjBOGgek:3', 'opening-character')?.classes).toEqual(['positional', 'solid']);
    expect(kinds('lLkqjBOGgek:11')).not.toContain('opening-character');
  });
  it('Nf3 takes the QGD out of the book', () => {
    expect(find('lLkqjBOGgek:8', 'out-of-book')).toMatchObject({ games: 87 });
  });
  it('Rec1 turns to the queenside after Nh2 went to the king\'s wing', () => {
    expect(find('lLkqjBOGgek:30', 'attack-stalled')).toMatchObject({ went: 'Nh2', wing: 'kingside' });
  });
  it('the early French chain is a school for closed play; 1.e4 e5 is not a locked centre', () => {
    expect(find('6si_sctYAS0:4', 'centre-locked')).toMatchObject({ early: true });
    expect(kinds('Y-a6cV08zDM:1')).not.toContain('centre-locked');
    expect(kinds('26ZXwin')).not.toContain('centre-locked');
  });
});

describe('habitMoments round 3 — every claim true on its own board (every fixture board, both seats)', () => {
  it('holds', { timeout: 60_000 }, () => {
    let checked = 0;
    for (const key of Object.keys(fx)) for (const student of ['w', 'b'] as const) {
      const f = fx[key];
      const before = new Chess(f.fenBefore); const c = new Chess(f.fenBefore); const mv = c.move(f.san); const fenAfter = c.fen();
      for (const m of run(key, student)) {
        checked++;
        const text = renderHabitMoment(m, f.san, key);
        expect(text.length, `${key} ${m.kind}`).toBeGreaterThan(0);
        switch (m.kind) {
          case 'two-jobs':
            for (const j of m.jobs) {
              if (j.job === 'blocks-check') expect(before.inCheck()).toBe(true);
              if (j.job === 'defends') { expect(legalSeeGainFor(f.fenBefore, j.unit.square as Square, mv.color === 'w' ? 'b' : 'w')).toBeGreaterThan(0); expect(legalSeeGainFor(fenAfter, j.unit.square as Square, mv.color === 'w' ? 'b' : 'w')).toBeLessThanOrEqual(0); }
            }
            break;
          case 'same-target': case 'their-next': break;
          case 'quiet': for (const side of ['w', 'b'] as const) { const p = fenAfter.split(' '); p[1] = side; p[3] = '-'; for (const x of new Chess(p.join(' ')).moves({ verbose: true })) if (x.captured) expect(legalSeeGainFor(fenAfter, x.to as Square, side), `${key} quiet ${x.san}`).toBeLessThanOrEqual(0); } break;
          case 'castle-side': expect(c.get(m.gap as Square)?.type === 'p').toBe(false); break;
          case 'out-of-book': { const game = mastersMovesSync(f.fenBefore)?.find((x) => x.san === f.san)?.games ?? 0; const next = mastersMovesSync(fenAfter); expect(game === 0 || !next || next.length === 0).toBe(true); break; }
          case 'opening-character': expect((CHARACTER as Record<string, unknown>)[fenAfter.split(' ').slice(0, 4).join(' ')]).toBeTruthy(); break;
          case 'centre-piece': {
            // no enemy pawn hits the square now
            const enemy = mv.color === 'w' ? 'b' : 'w';
            const hitters = c.attackers(m.square as Square, enemy).filter((s) => c.get(s)?.type === 'p');
            expect(hitters).toEqual([]);
            break;
          }
          case 'save-or-play': expect(c.get(m.pawn as Square)).toBeUndefined(); break;
          default: break;
        }
      }
    }
    expect(checked).toBeGreaterThan(50);
  });
});

describe('habitMoments round 3 — a centre piece a pawn can still chase is no outpost', () => {
  it('Ne5 with their knight on f6 and pawn on f7: …f6 can come once the knight moves', () => {
    // White plays Nc4-e5; Black's f7 pawn sits behind the f6 knight.
    const fen = 'r1b1kb1r/pp1q1ppp/2n1pn2/2p5/2NP4/2P2N2/PP3PPP/R1BQKB1R w KQkq - 0 8';
    const lines = (cp: number, ucis: string[]): AnalysisLine[] => ucis.map((u, k) => ({ rank: k + 1, evaluation: cp - k * 30, mate: null, moves: [u] }) as AnalysisLine);
    const ms = habitMoments({ fenBefore: fen, san: 'Nce5', history: [], student: 'w', before: lines(60, ['c4e5', 'd4c5', 'c1g5']), after: lines(60, ['c6e5', 'd7c7', 'f8e7']) });
    expect(ms.map((m) => m.kind)).not.toContain('centre-piece');
  });
});

describe('habitMoments — where to study it (1671#85)', () => {
  it('two pawns up against isolated a3 and c3: the library chapter on the isolani in the ending', () => {
    const m = find('1671V8LrEwk:31', 'study-pointer');
    expect(m).toMatchObject({ theme: 'isolated-pawns', squares: ['a3', 'c3'] });
    expect(renderHabitMoment(m!, 'b6', 'k')).toMatch(/Nimzowitsch's My System teaches it in "The isolani as an end game weakness"/);
    expect(kinds('1671V8LrEwk:31', 'w')).not.toContain('study-pointer');
  });
  it('every shelf heading is a page of the app\'s library', () => {
    for (const s of Object.values(STUDY_SHELF)) {
      const book = JSON.parse(readFileSync(`src/data/library/${s.book}.json`, 'utf8')) as { bookTitle: string; pages: Array<{ heading?: string }> };
      expect(book.bookTitle).toBe(s.title);
      expect(book.pages.some((p) => p.heading === s.heading), s.heading).toBe(true);
    }
  });
});

describe('habitMoments — how findable their best reply is (the model of real players, every reply read)', () => {
  it('after …O-O, Nh4 is a natural move at club level: the model-true answer to "beyond 1400 players"', () => {
    const f = fx['lLkqjBOGgek:21'] as Fx & { every?: Array<{ uci: string; cp: number }> };
    const m = habitMoments({ fenBefore: f.fenBefore, san: f.san, history: f.history, student: 'b', before: lines(f.before), after: lines(f.after), every: f.every ?? null })
      .find((x) => x.kind === 'reply-findable');
    expect(m).toMatchObject({ best: 'Nh4', band: 'natural' });
    expect(kinds('lLkqjBOGgek:21')).not.toContain('reply-findable'); // no every-reply read, no claim
  });
});

describe('habitMoments — what club players play here, and how it scores (shipped club data)', () => {
  it('after 1.e4, …e5 is the club players\' most common answer', () => {
    expect(find('Y-a6cV08zDM:1', 'club-practice')).toMatchObject({ band: 'most-played', pct: 36 });
  });
  it('5.e5 against the King\'s Indian: most played, scores like the rest, the engine a little behind', () => {
    expect(find('clubSamisch', 'club-practice', 'w')).toMatchObject({ band: 'dubious-scores', best: 'Bg5', score: 52 });
  });
  it('the Greek gift scores 80% for club players here', () => {
    expect(find('clubGreek', 'club-practice', 'w')).toMatchObject({ band: 'scores-well', motif: 'greek-gift', score: 80 });
  });
  it('a board the club data does not hold says nothing', () => {
    expect(kinds('lLkqjBOGgek:43')).not.toContain('club-practice');
  });
});
