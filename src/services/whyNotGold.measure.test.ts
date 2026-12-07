// THE WHY-NOT GOLD (Danya transcript gold, kinds why-not-move and
// threat-answered): for each of his ideas on a real board, the line our
// computers produce for the same claim, or MISS with the reason. Our words
// only — the gold stores his ideas in our words (data/danya-gold-transcript).
// Engine reads: Stockfish depth 12, every legal move of each board read once
// (src/test/fixtures/whynot-gold-reads.json, scripts/danya-gold/whynot-reads.py).
// Run: WHYNOT_GOLD=1 npx vitest run src/services/whyNotGold.measure.test.ts
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { Chess } from 'chess.js';
import { moveThoughtFacts } from './moveThoughtFacts';
import { readBoardAll } from './boardComputers';
import { writerFor } from './writerRegister';
import { NO_PREV_CAPTURE } from './captureRun';
import { nullMoveFen } from './moveIntent';
import type { AnalysisLine } from '../types';
import type { WeighRead } from './weighedMoves';

const RUN = process.env.WHYNOT_GOLD === '1';
const GOLD = 'data/danya-gold-transcript';
const RAW = JSON.parse(readFileSync('src/test/fixtures/whynot-gold-reads.json', 'utf8')) as Record<string, WeighRead[]>;
/** Reads by board (pieces, side, castling, en passant): the move counters
 *  are not the board. */
const key4 = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const BY4 = new Map<string, WeighRead[]>();
for (const [f, r] of Object.entries(RAW)) if (!BY4.has(key4(f))) BY4.set(key4(f), r);
// The board's own read first; the same board reached with other move counters next.
const READS = new Proxy({} as Record<string, WeighRead[]>, { get: (_t, f: string) => RAW[f] ?? BY4.get(key4(f)) });
const SPEC = JSON.parse(readFileSync('scripts/danya-gold/whynot-spec.json', 'utf8')) as Record<string, { subject?: string[]; keys?: string[][]; board?: string; exclude?: string; handoff?: string; why?: string }>;
const KINDS = new Set(['why-not-move', 'threat-answered']);
/** A SAN token without its "…", check or mate mark. */
const norm = (s: string): string => s.replace(/^…/, '').replace(/[+#]$/, '');
const SAN_RE = /(?:O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?)[+#]?/;
/** The first move named in a line: the try it is about. */
const firstSan = (t: string): string | null => { const m = SAN_RE.exec(t.replace(/\b(?:a|an|the|on|to|from|of|in)\s+[a-h][1-8]\b/g, '')); return m ? norm(m[0]) : null; };
const place = (fen: string): string => fen.split(' ').slice(0, 2).join(' ');

interface Note { id: string; san: string; fenBefore: string; fenAfter: string }
function notesOf(video: string): Note[] {
  // The note boards come from the gold's own idea rows (fen + san + noteId) —
  // the gold input files stay out of the repo.
  const f = `src/test/fixtures/whynot-gold-notes.json`;
  const all = JSON.parse(readFileSync(f, 'utf8')) as Record<string, Note[]>;
  return all[video] ?? [];
}
const lines = (fen: string): AnalysisLine[] => (READS[fen] ?? []).map((r, k) => ({ rank: k + 1, depth: 12, evaluation: r.evaluation, mate: r.mate, moves: [...r.moves], earlier: r.earlier ? { moves: [...r.earlier] } : undefined } as AnalysisLine));
const passFen = (fen: string): string | null => nullMoveFen(fen);

function lessonLines(n: Note, own: boolean): string[] {
  const before = lines(n.fenBefore);
  const after = lines(n.fenAfter);
  if (before.length === 0) return [];
  const pa = passFen(n.fenAfter);
  const pb = passFen(n.fenBefore);
  const facts = moveThoughtFacts({ studentRating: 400, soundPlies: new Set<number>(), unpricedCredit: 'refused', register: 'live', moveReads: writerFor('lesson').moveReads, namesPlayedMove: true, poolDepth: true, plainThreatsSeen: false, theory: true, story: true, namesOpening: true, tense: 'now',
    fenBefore: n.fenBefore, san: n.san, moverIsStudent: own, prev: NO_PREV_CAPTURE, line: (after[0]?.moves ?? []).slice(0, 6).map((u, k, a) => { void a; void k; return u; }).length ? sansOf(n.fenAfter, after[0].moves.slice(0, 6)) : [], history: [], theirLast: null, phrases: null,
    reads: { before, after, passBefore: pb ? lines(pb) : [], passAfter: pa ? lines(pa) : [] }, costCp: costOf(n) });
  return facts.map((f) => f.text);
}
function sansOf(fen: string, ucis: readonly string[]): string[] {
  const c = new Chess(fen); const out: string[] = [];
  for (const u of ucis) { try { out.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } }
  return out;
}
function costOf(n: Note): number | null {
  const b = READS[n.fenBefore]; if (!b?.length) return null;
  const mover = n.fenBefore.split(' ')[1] === 'w' ? 1 : -1;
  const m = new Chess(n.fenBefore).move(n.san); const u = `${m.from}${m.to}${m.promotion ?? ''}`;
  const played = b.find((r) => r.moves[0] === u); if (!played) return null;
  const v = (r: WeighRead): number => (r.mate !== null ? (r.mate > 0 ? 10000 : -10000) : r.evaluation) * mover;
  return Math.max(0, v(b[0]) - v(played));
}
function boardLines(fen: string): string[] {
  const reads = READS[fen]; if (!reads?.length) return [];
  const out: string[] = [];
  for (const student of ['w', 'b'] as const) {
    for (const id of ['temptingNow', 'whyNotMove'] as const) {
      for (const f of readBoardAll(id as 'temptingNow', { fen, student, rating: 1500, reads, priorMove: null, played: null } as never)) out.push(f.text);
    }
  }
  return out;
}

describe.skipIf(!RUN)('why-not gold', () => {
  it('prints every idea with the produced line or MISS', () => {
    let total = 0; let covered = 0; let excluded = 0; let handed = 0; const rows: string[] = [];
    for (const file of readdirSync(GOLD).filter((f) => f.endsWith('.json'))) {
      const video = file.slice(0, -5);
      const gold = JSON.parse(readFileSync(`${GOLD}/${file}`, 'utf8')) as { ideas: Array<{ fen: string | null; noteId: string | null; san: string | null; idea: string; kind: string; computedBy: string[] }> };
      const notes = notesOf(video);
      gold.ideas.forEach((idea, k) => {
        if (!KINDS.has(idea.kind) || !idea.fen) return;
        const id = `${video}:${k}`;
        const spec = SPEC[id];
        if (spec?.exclude) { excluded += 1; rows.push(`EXCL ${id} ${idea.idea} — ${spec.exclude}`); return; }
        if (spec?.handoff) { handed += 1; rows.push(`HAND ${id} ${idea.idea} — to ${spec.handoff}: ${spec.why}`); return; }
        total += 1;
        if (idea.computedBy.length > 0) { covered += 1; rows.push(`HIT  ${id} ${idea.idea} — already: ${idea.computedBy.join(',')}`); return; }
        if (!spec?.subject) { rows.push(`MISS ${id} ${idea.idea} — no spec`); return; }
        const note = notes.find((n) => n.id === idea.noteId) ?? null;
        let board = idea.fen;
        if (spec.board === 'before' && note) board = note.fenBefore;
        if (spec.board === 'pass-after' && note) board = passFen(note.fenAfter) ?? board;
        // A game board the gold's notes skip (the move before the note): named by its FEN.
        if (spec.board?.startsWith('fen:')) board = spec.board.slice(4);
        // A board a few moves down the line he plays out on screen.
        if (spec.board?.startsWith('line:')) { try { const c = new Chess(idea.fen); for (const mv of spec.board.slice(5).split(' ')) c.move(mv); board = c.fen(); } catch { /* keep */ } }
        if (spec.board?.startsWith('after-try:')) { try { const c = new Chess(idea.fen); c.move(spec.board.slice(10)); board = c.fen(); } catch { /* keep */ } }
        const texts: string[] = [];
        for (const n of notes.filter((x) => place(x.fenBefore) === place(board) || place(x.fenAfter) === place(board))) {
          texts.push(...lessonLines(n, true), ...lessonLines(n, false));
        }
        texts.push(...boardLines(board));
        const hit = texts.find((t) => spec.subject!.some((s) => firstSan(t) === norm(s)) && (spec.keys ?? []).every((g) => g.some((key) => t.includes(key))));
        if (hit) { covered += 1; rows.push(`HIT  ${id} ${idea.idea} — ${hit}`); }
        else {
          const near = texts.filter((t) => spec.subject!.some((s) => firstSan(t) === norm(s)));
          rows.push(`MISS ${id} ${idea.idea} — ${READS[board] ? (near.length ? `names it but not the claim: ${near[0]}` : 'no line names the move') : 'no reads for the board'}`);
        }
      });
    }
    console.log(rows.join('\n'));
    console.log(`TOTAL on boards ${total} (+${excluded} excluded, ${handed} handed to another kind's computer), covered ${covered} = ${Math.round((covered / Math.max(1, total)) * 100)}%`);
    expect(total).toBeGreaterThan(0);
  }, 900_000);
});
