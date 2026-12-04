// WHICH UNWIRED COMPUTERS WOULD COVER HIS UNPOOLED IDEAS (2026-12-04).
//
// 🔴 WHY. The benchmark standard (CLAUDE.md) asks two questions per idea he
// states: do we CALCULATE it, and do we SAY it — and for every "no", which of
// the five reasons. On the nine Sicilian dumps, 669 of his 1,271 distinct
// ideas (53%) reach the move's fact pool; the rest are the wiring question.
// `docs/computer-reach.json` names 63 computers that teach on another surface
// and never reach Review, so the candidates are known BY NAME — but a name is
// not a yield. Wiring a computer that fires on no real board costs a read per
// move and buys nothing, and wiring one that only restates a fact the pool
// already has buys nothing either (the composer holds it `same-idea`).
//
// So this measures, per candidate key, on his own boards: how many of his
// ideas the key covers that the pool does NOT already cover. That number is
// the build order. It needs no engine read — every key here takes only the
// board, the move and the seat, which is why it can run over the dumps.
//
// MEASURE, not a gate: `REVIEW_POOL_WIRING=1 npx vitest run
// src/services/reviewPoolWiring.measure.test.ts`.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { Chess } from 'chess.js';
import { readBoardAll, type ComputerId } from './boardComputers';
import { thoughtKey } from './thoughtReads';
// 🔴 THE ONE VOCABULARY (`danyaIdeaKinds`). Scoring a candidate's facts by
// `thoughtKey(f).idea` ALONE reads zero on every key: that is an `IdeaKind`
// (`threat`, `pressure`, `route`) and his kinds are these (`attack`,
// `activity`), so nothing can match. A fact is scored the way the bench scores
// coach output — its producer's declared idea through `IDEA_AS_KINDS`, UNION
// what its words say through the lexicon.
import { type Kind, type Idea, LEXICON, ALL_KINDS, TARGETED, IDEA_AS_KINDS, covers } from './danyaIdeaKinds';

const RUN = process.env.REVIEW_POOL_WIRING === '1';
const DUMPS = 'audit-reports/danya-bench';

/** His tagged ideas and the pool's, as the dump saved them. */
interface DumpFact { computer?: string; idea?: string; squares?: string[]; ideas?: Array<{ kind: string; squares: string[] }> }
interface DumpNote { id: string; san: string; own?: boolean; fenBefore: string; danya?: Array<{ kind: string; squares: string[] }>; facts?: DumpFact[] }

/** A pooled fact's ideas, as the dump saved them: the bench's own tagged
 *  kinds, plus its producer's declared idea read through the one bridge. */
function pooledIdeas(f: DumpFact): Idea[] {
  const out: Idea[] = (f.ideas ?? []).map((i) => ({ kind: i.kind as Kind, squares: new Set(i.squares ?? []) }));
  if (f.idea) {
    const sq = new Set(f.squares ?? []);
    for (const k of IDEA_AS_KINDS[f.idea as keyof typeof IDEA_AS_KINDS] ?? []) out.push({ kind: k, squares: sq });
  }
  return out;
}

/** A CANDIDATE'S fact, scored the way the bench scores coach output: its
 *  producer's declared idea through the bridge, UNION what its words say. */
function factIdeas(f: { squares?: readonly string[]; text?: string; kind?: string }): Idea[] {
  const sq = new Set(f.squares ?? []);
  const out: Idea[] = [];
  const declared = thoughtKey(f as never).idea as unknown as keyof typeof IDEA_AS_KINDS;
  for (const k of IDEA_AS_KINDS[declared] ?? []) out.push({ kind: k, squares: sq });
  const low = (f.text ?? '').toLowerCase();
  if (low) {
    const named = new Set(low.match(/\b[a-h][1-8]\b/g) ?? []);
    const where = named.size > 0 ? named : sq;
    for (const k of ALL_KINDS) if (LEXICON[k].test(low)) out.push({ kind: k, squares: where });
  }
  return out;
}

/** Each candidate, with the inputs it takes off the board the move made. A key
 *  whose args the pool cannot answer is not a candidate — it is a build. */
type Shape = 'fen' | 'fenStudent' | 'moveStudent' | 'moveCost' | 'fenStudentBest';
const CANDIDATES: ReadonlyArray<{ key: ComputerId; shape: Shape }> = [
  { key: 'structureState', shape: 'fen' },
  { key: 'conversion', shape: 'fenStudent' },
  { key: 'countWarning', shape: 'fenStudent' },
  { key: 'kingCourse', shape: 'fenStudent' },
  { key: 'kingHuntCue', shape: 'fenStudent' },
  { key: 'passerDecoy', shape: 'fenStudent' },
  { key: 'positionRead', shape: 'fenStudent' },
  { key: 'shelterCracked', shape: 'fenStudent' },
  { key: 'stalemateWatch', shape: 'fenStudent' },
  { key: 'wingsRace', shape: 'fenStudent' },
  { key: 'opponentMoveTeaching', shape: 'moveStudent' },
  { key: 'opponentTarget', shape: 'moveStudent' },
  { key: 'outsidePasserDecoy', shape: 'moveStudent' },
  { key: 'sacKingShield', shape: 'moveStudent' },
  { key: 'sacShield', shape: 'moveStudent' },
  { key: 'fileClaimed', shape: 'moveCost' },
  { key: 'pawnSquareTaken', shape: 'moveCost' },
  { key: 'checkMethod', shape: 'fenStudentBest' },
];

function argsFor(shape: Shape, n: DumpNote, fenAfter: string, student: 'w' | 'b'): Record<string, unknown> {
  if (shape === 'fen') return { fen: fenAfter };
  if (shape === 'fenStudent') return { fen: fenAfter, student };
  if (shape === 'moveStudent') return { fenBefore: n.fenBefore, san: n.san, student };
  if (shape === 'moveCost') return { fenBefore: n.fenBefore, san: n.san, cpLoss: null, student };
  return { fen: fenAfter, student, bestUci: null };
}

describe('which unwired computers would cover his unpooled ideas', () => {
  it.runIf(RUN)('measures each candidate\'s yield on his own boards', () => {
    expect(existsSync(DUMPS)).toBe(true);
    // 🔴 NEWEST DUMP PER NOTE. The folder holds runs from several days, and the
    // same video's notes appear in more than one: the older `dump-rg-*` and
    // `dump-w-*` sets were written BEFORE the depth computers were pooled, so
    // their notes carry a smaller pool for the same board. Reading every file
    // averages a pre-wire pool with a post-wire one and reports a share that
    // belongs to neither build. One note, its newest dump.
    const byId = new Map<string, { note: DumpNote; at: number }>();
    for (const f of readdirSync(DUMPS).filter((f) => f.endsWith('.jsonl') && !f.includes('.partial'))) {
      const at = statSync(join(DUMPS, f)).mtimeMs;
      for (const l of readFileSync(join(DUMPS, f), 'utf8').split('\n')) {
        if (!l.trim()) continue;
        const note = JSON.parse(l) as DumpNote;
        const had = byId.get(note.id);
        if (!had || at > had.at) byId.set(note.id, { note, at });
      }
    }
    const notes = [...byId.values()].map((v) => v.note);
    expect(notes.length).toBeGreaterThan(100);

    let his = 0; let pooled = 0;
    const yieldOf = new Map<string, number>();
    const firedOn = new Map<string, number>();
    const threw = new Map<string, number>();
    const paidKind = new Map<string, number>();
    const samples: string[] = [];

    for (const n of notes) {
      let fenAfter: string;
      try { const c = new Chess(n.fenBefore); c.move(n.san); fenAfter = c.fen(); } catch { continue; }
      const mover = n.fenBefore.split(' ')[1] === 'w' ? 'w' : 'b';
      // The student's seat: the mover when the note is the student's move.
      const student: 'w' | 'b' = n.own === false ? (mover === 'w' ? 'b' : 'w') : mover;

      const pool: Idea[] = [];
      for (const f of n.facts ?? []) pool.push(...pooledIdeas(f));

      // His ideas this pool misses — the only ones a new wire can pay for.
      const seen = new Set<string>();
      const unpooled: Idea[] = [];
      for (const d of n.danya ?? []) {
        const kind = d.kind as Kind;
        const sq = new Set(d.squares ?? []);
        const key = TARGETED.has(kind) ? `${kind}:${[...sq].sort().join(',')}` : kind;
        if (seen.has(key)) continue;
        seen.add(key);
        his += 1;
        if (covers(pool, { kind, squares: sq })) pooled += 1; else unpooled.push({ kind, squares: sq });
      }
      if (unpooled.length === 0) continue;

      for (const { key, shape } of CANDIDATES) {
        let facts: ReadonlyArray<{ kind: string; squares: readonly string[]; text?: string }> = [];
        try {
          facts = readBoardAll(key, argsFor(shape, n, fenAfter, student) as never);
        } catch {
          threw.set(key, (threw.get(key) ?? 0) + 1);
          continue;
        }
        if (facts.length === 0) continue;
        firedOn.set(key, (firedOn.get(key) ?? 0) + 1);
        const made: Idea[] = [];
        for (const f of facts) made.push(...factIdeas(f));
        let paid = 0;
        for (const d of unpooled) {
          if (!covers(made, d)) continue;
          paid += 1;
          paidKind.set(`${key}/${d.kind}`, (paidKind.get(`${key}/${d.kind}`) ?? 0) + 1);
          if (samples.length < 8 && key === 'positionRead') samples.push(`${n.id} ${d.kind}: ${(facts[0]?.text ?? '').slice(0, 120)}`);
        }
        if (paid > 0) yieldOf.set(key, (yieldOf.get(key) ?? 0) + paid);
      }
    }

    const lines = [
      '',
      `REVIEW POOL WIRING — ${notes.length} notes, ${his} of his distinct ideas, ${pooled} pooled (${Math.round((pooled / his) * 100)}%)`,
      'key | fires on (notes) | his unpooled ideas it covers | threw',
    ];
    for (const { key } of [...CANDIDATES].sort((a, b) => (yieldOf.get(b.key) ?? 0) - (yieldOf.get(a.key) ?? 0))) {
      lines.push(`${key} | ${firedOn.get(key) ?? 0} | ${yieldOf.get(key) ?? 0} | ${threw.get(key) ?? 0}`);
    }
    lines.push('', 'WHAT EACH PAID FOR (key/kind):');
    for (const [k, v] of [...paidKind.entries()].sort((a, b) => b[1] - a[1])) lines.push(`  ${v} ${k}`);
    lines.push('', 'SAMPLES (the leader):', ...samples.map((s) => `  ${s}`));
    // eslint-disable-next-line no-console
    console.log(lines.join('\n'));
    expect(his).toBeGreaterThan(0);
  }, 300_000);
});
