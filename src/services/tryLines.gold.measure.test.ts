// THE TRY GOLD (Danya transcript gold, about = "try"): for each of his ideas
// about a move nobody played, on a real board, the line `tryLines` produces
// for the same claim, or MISS with the reason. Our words only — the gold
// stores his ideas in our words (data/danya-gold-transcript); the boards per
// idea are in src/test/fixtures/try-gold-ideas.json (the idea's board and the
// note's boards before and after its move). Engine reads: Stockfish depth 12,
// every legal move of each board (scripts/danya-gold/try-reads.py →
// src/test/fixtures/try-gold-reads.json).
// Spec (scripts/danya-gold/tries-spec.json): per idea, `subject` (the move
// the line is about, any of), `keys` (every group needs one token in the SAME
// line), optional `fens` (more boards of the same game the try sits on), or
// `exclude` with why.
// Run: TRY_GOLD=1 npx vitest run src/services/tryLines.gold.measure.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import type { WeighRead } from './weighedMoves';
import { setOpeningPositions } from './openingPositions';

const RUN = process.env.TRY_GOLD === '1';
const key4 = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const RAW = RUN ? JSON.parse(readFileSync('src/test/fixtures/try-gold-reads.json', 'utf8')) as Record<string, WeighRead[]> : {};
const BY4 = new Map(Object.entries(RAW).map(([f, r]) => [key4(f), r] as const));
const IDEAS = RUN ? JSON.parse(readFileSync('src/test/fixtures/try-gold-ideas.json', 'utf8')) as Record<string, { idea: string; fen: string; boards: string[] }> : {};
const SPEC = RUN ? JSON.parse(readFileSync('scripts/danya-gold/tries-spec.json', 'utf8')) as Record<string, { subject?: string[]; keys?: string[][]; fens?: string[]; exclude?: string; first?: boolean }> : {};
const norm = (s: string): string => s.replace(/^…/, '').replace(/[+#]$/, '');

const CACHE = new Map<string, string[]>();
function linesOn(fen: string): string[] {
  const hit = CACHE.get(fen);
  if (hit) return hit;
  const reads = RAW[fen] ?? BY4.get(key4(fen));
  if (!reads) return [];
  // The board is read from both seats' view: the student is the side the
  // gold talks to on that board — either seat, both said.
  const out: string[] = [];
  const all = tryLines({ fen, reads, rating: 1500, played: null });
  for (const student of ['w', 'b'] as const) {
    for (const t of all) out.push(`${t.path.map(norm).join(' ')} || ${renderTryLine(t, student, 0)}`);
  }
  CACHE.set(fen, out);
  return out;
}

describe.skipIf(!RUN)('try gold', () => {
  if (RUN) setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')) as Record<string, [string, number]>);
  it('prints every idea with the produced line or MISS', () => {
    let total = 0; let covered = 0; let excluded = 0; const rows: string[] = [];
    for (const [id, idea] of Object.entries(IDEAS)) {
      const spec = SPEC[id];
      if (spec?.exclude) { excluded += 1; rows.push(`EXCL ${id} ${idea.idea} — ${spec.exclude}`); continue; }
      total += 1;
      if (!spec?.subject) { rows.push(`MISS ${id} ${idea.idea} — no spec`); continue; }
      const texts = [...new Set([...idea.boards, ...(spec.fens ?? [])].flatMap(linesOn))];
      const hit = texts.find((t) => {
        const [path, text] = t.split(' || ');
        return spec.subject!.some((s) => (spec.first ? path.split(' ')[0] === norm(s) : path.split(' ').includes(norm(s)))) && (spec.keys ?? []).every((g) => g.some((k) => text.includes(k)));
      });
      if (hit) { covered += 1; rows.push(`HIT  ${id} ${idea.idea} — ${hit.split(' || ')[1]}`); }
      else {
        const near = texts.filter((t) => spec.subject!.some((s) => t.split(' || ')[0].split(' ').includes(norm(s))));
        rows.push(`MISS ${id} ${idea.idea} — ${near.length ? `names it but not the claim: ${near.slice(0, 3).map((x) => x.split(' || ')[1]).join(' / ')}` : 'no line names the move'}`);
      }
    }
    console.log(rows.join('\n'));
    console.log(`TOTAL on boards ${total} (+${excluded} excluded), covered ${covered} = ${Math.round((covered / Math.max(1, total)) * 100)}%`);
    expect(total).toBeGreaterThan(0);
  }, 900_000);
});
