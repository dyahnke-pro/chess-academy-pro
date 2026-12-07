// Probe: print habitMoments and the lesson lines for fixture keys (HABIT_PROBE=key,key).
import { it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { habitMoments } from './habitMoments';
import { moveThoughtFacts } from './moveThoughtFacts';
import { BRIEFING_LINE_PLIES } from './reviewMoveBriefing';
import { captureContextsAlong } from './pvPlayback';
import { __setLocalDbForTests, mastersMovesSync } from './masterPlayLookup';
import { setOpeningPositions } from './openingPositions';
import type { AnalysisLine } from '../types';
const KEYS = (process.env.HABIT_PROBE ?? '').split(',').filter(Boolean);
it.skipIf(KEYS.length === 0)('probe', { timeout: 600_000 }, () => {
  __setLocalDbForTests(JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')));
  setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')));
  const spec = JSON.parse(readFileSync('scripts/danya-gold/habits-spec.json', 'utf8')) as { seats: Record<string, 'w' | 'b'> };
  const fx = JSON.parse(readFileSync('src/services/__fixtures__/danyaHabits.reads.json', 'utf8'));
  for (const key of KEYS) {
    const f = fx[key];
    const vid = Object.keys(spec.seats).find((v) => key.startsWith(v.slice(0, 5)))!;
    const seat = key.startsWith('lLkqj18') ? 'b' : spec.seats[vid];
    const lines = (ls: any[]): AnalysisLine[] => ls.map((l, i) => ({ ...l, rank: i + 1 }) as AnalysisLine);
    const hm = habitMoments({ fenBefore: f.fenBefore, san: f.san, history: f.history, student: seat, before: lines(f.before), after: lines(f.after) });
    console.log(`=== ${key} ${f.fenBefore} ${f.san} seat=${seat}\n  before: ${f.before.map((l: any) => `${l.moves[0]} ${l.mate != null ? '#' + l.mate : l.evaluation}`).join(', ')}\n  book: ${JSON.stringify(mastersMovesSync(f.fenBefore)?.slice(0, 6))}\n  habits: ${JSON.stringify(hm)}`);
    if (process.env.HABIT_PROBE_LESSON !== '1') continue;
    const ply = f.history.length;
    const runs = ply > 0 ? captureContextsAlong(new Chess().fen(), [...f.history, f.san]) : [];
    const prevFen = (() => { if (ply === 0) return null; const c = new Chess(); for (const m of f.history.slice(0, -1)) c.move(m); return c.fen(); })();
    const out = moveThoughtFacts({ register: 'live', namesPlayedMove: true, poolDepth: true, theory: true, story: true, moveReads: true, namesOpening: true,
      unpricedCredit: 'taught-line', soundPlies: null, plainThreatsSeen: false, tense: 'now', phrases: null,
      fenBefore: f.fenBefore, san: f.san, prev: runs[ply] ?? null, moverIsStudent: new Chess(f.fenBefore).turn() === seat,
      line: f.line.slice(0, BRIEFING_LINE_PLIES), history: f.history,
      theirLast: prevFen ? { fenBefore: prevFen, san: f.history[ply - 1] } : null,
      reads: { before: lines(f.before), after: lines(f.after), passBefore: [], passAfter: [] }, costCp: null } as any).map((x) => x.text);
    console.log('  lesson:\n    ' + out.join('\n    '));
  }
});
