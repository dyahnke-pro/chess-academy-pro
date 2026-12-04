// THE MOVES A PLAYER WEIGHS, READ, for the Danya bench — the fixture half the
// bench never had.
//
// WHY THIS EXISTS. `danya-reads.mjs` reads the board before the move at
// MultiPV 5 and its header calls that "the moves a player would weigh beside
// it". It is not: it is the ENGINE's top five. Review's weighing
// (`weighedMoves`) reads ONE engine line per candidate THE HUMAN MODEL names,
// which is a different and usually wider set — measured on his game, the model
// at 1500 names …Be6 (p 0.059) and …Nb6 (0.024), neither of them anywhere near
// the engine's top five, and those are the alternatives he actually discusses.
// So the bench measured Review's `choices` step at 0% while production review
// had the reads in hand: a harness floor, not a product one.
//
// It follows `gameAnalysisService.weighedReads` move for move, so the fixture
// is the same shape the record stores (`MoveAnnotation.weighed`):
//   1. ONE wide read at the depth the human model was fitted on — every legal
//      move, depth 10 — folded to the mover's view;
//   2. the candidates the model names at a club eye, a stronger one and a
//      beginner's (1000 / 1500 / 2000), the played move among them;
//   3. ONE fan at review depth over exactly those moves (`searchmoves`).
//
//   npx tsx scripts/bench/danya-weigh-reads.ts <outDir> <i/n> [notesFile]
//
// Writes <outDir>/weigh-<i>.jsonl — { id, weighed: { depth, reads } } or
// { id, skip } — note by note, resumable: a killed run loses one note.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { candidateMoves, temptingByShape } from '../../src/services/weighedMoves';
import { foldScore } from '../../src/services/humanReply';

/** The depth the human model was fitted on (`WEIGH_WIDE_DEPTH`). */
const WIDE_DEPTH = 10;
/** Review's own read depth (`REVIEW_READ_DEPTH`). */
const DEEP_DEPTH = 16;
/** The eyes the record serves (`WEIGH_RATINGS`), so it answers any rating. */
const RATINGS = [1000, 1500, 2000] as const;

const [OUT, SHARD = '0/1', NOTES_FILE] = process.argv.slice(2);
if (!OUT) { console.error('usage: danya-weigh-reads.ts <outDir> <i/n> [notesFile]'); process.exit(2); }
const [I, N] = SHARD.split('/').map(Number);
const ENGINE = existsSync('/usr/games/stockfish') ? '/usr/games/stockfish' : 'stockfish';
mkdirSync(OUT, { recursive: true });
const outFile = `${OUT}/weigh-${I}.jsonl`;
const doneIds = new Set<string>(existsSync(outFile)
  ? readFileSync(outFile, 'utf8').split('\n').filter(Boolean).map((l) => (JSON.parse(l) as { id: string }).id)
  : []);
interface Note { id: string; lineSan?: string[] }
const notes = (JSON.parse(readFileSync(NOTES_FILE ?? 'public/data/voiced-teachings.json', 'utf8')) as { notes: Note[] })
  .notes.filter((_, k) => k % N === I);

const sf = spawn(ENGINE);
let buf = '';
const waiters: Array<(l: string) => void> = [];
sf.stdout.on('data', (d: Buffer) => {
  buf += d.toString();
  let k: number;
  while ((k = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, k).trim();
    buf = buf.slice(k + 1);
    for (const w of [...waiters]) w(line);
  }
});
const send = (c: string): void => { sf.stdin.write(`${c}\n`); };
const until = (pred: (l: string) => boolean): Promise<string[]> => new Promise((res) => {
  const lines: string[] = [];
  const w = (l: string): void => { lines.push(l); if (pred(l)) { waiters.splice(waiters.indexOf(w), 1); res(lines); } };
  waiters.push(w);
});

send('uci'); await until((l) => l === 'uciok');
send('setoption name Threads value 1');
send('setoption name Hash value 32');
send('isready'); await until((l) => l === 'readyok');

interface Line { moves: string[]; evaluation: number; mate: number | null; depth: number }

/** One fan over `searchmoves` (or every move), White's view — the convention
 *  every stored line in this app uses. A bounded line is dropped, exactly as
 *  `weighedReads` drops `bound !== null`: a lower/upper bound is not a score. */
async function fan(fen: string, multiPv: number, depth: number, searchmoves: readonly string[] | null): Promise<Line[]> {
  const blackToMove = fen.split(' ')[1] === 'b';
  send('ucinewgame');
  send(`setoption name MultiPV value ${multiPv}`);
  send('isready'); await until((l) => l === 'readyok');
  send(`position fen ${fen}`);
  send(`go depth ${depth}${searchmoves && searchmoves.length ? ` searchmoves ${searchmoves.join(' ')}` : ''}`);
  const lines = await until((l) => l.startsWith('bestmove'));
  const byRank = new Map<number, Line>();
  for (const l of lines) {
    if (!l.startsWith('info ') || /\b(lowerbound|upperbound)\b/.test(l)) continue;
    const s = /score (cp|mate) (-?\d+)/.exec(l);
    const r = /multipv (\d+)/.exec(l);
    const p = / pv (.+)$/.exec(l);
    const d = / depth (\d+)/.exec(l);
    if (!s || !p || !d) continue;
    const rank = r ? Number(r[1]) : 1;
    const v = Number(s[2]) * (blackToMove ? -1 : 1);
    const pv = p[1].trim().split(/\s+/);
    byRank.set(rank, s[1] === 'cp'
      ? { moves: pv, evaluation: v, mate: null, depth: Number(d[1]) }
      : { moves: pv, evaluation: v > 0 ? 10000 : -10000, mate: v === 0 ? (blackToMove ? 1 : -1) : v, depth: Number(d[1]) });
  }
  return [...byRank.entries()].sort((a, b) => a[0] - b[0]).map(([, x]) => x);
}

const started = Date.now();
let count = 0;
for (const note of notes) {
  count += 1;
  if (doneIds.has(note.id)) continue;
  const sans = note.lineSan ?? [];
  if (sans.length === 0) { appendFileSync(outFile, `${JSON.stringify({ id: note.id, skip: 'no-line' })}\n`); continue; }
  const c = new Chess();
  let fenBefore: string | null = null;
  let playedSan: string | null = null;
  let ok = true;
  for (let k = 0; k < sans.length; k++) {
    if (k === sans.length - 1) { fenBefore = c.fen(); playedSan = sans[k]; }
    try { c.move(sans[k]); } catch { ok = false; break; }
  }
  if (!ok || !fenBefore || !playedSan) { appendFileSync(outFile, `${JSON.stringify({ id: note.id, skip: 'illegal' })}\n`); continue; }

  const board = new Chess(fenBefore);
  const legal = board.moves().length;
  if (legal < 2) { appendFileSync(outFile, `${JSON.stringify({ id: note.id, skip: 'forced' })}\n`); continue; }
  // 1. the wide read, folded to the MOVER's view — the model reads its own seat.
  const wide = await fan(fenBefore, legal, WIDE_DEPTH, null);
  const sign = board.turn() === 'w' ? 1 : -1;
  const scored = wide.filter((l) => !!l.moves[0]).map((l) => ({ uci: l.moves[0], cp: foldScore(sign * l.evaluation, l.mate === null ? null : sign * l.mate) }));
  // 2. the moves the model names, at every eye the record serves.
  const set = new Set<string>();
  for (const r of RATINGS) for (const cand of candidateMoves(fenBefore, r, { played: playedSan, scored })) set.add(cand.uci);
  // The tries a shape makes tempting, as production reads them (`weighedReads`).
  for (const uci of temptingByShape(fenBefore)) set.add(uci);
  if (scored.length < 2 || set.size < 2) { appendFileSync(outFile, `${JSON.stringify({ id: note.id, skip: `thin:${scored.length}/${set.size}` })}\n`); continue; }
  // 3. one fan at review depth over exactly those moves.
  const ucis = [...set];
  const deep = await fan(fenBefore, ucis.length, DEEP_DEPTH, ucis);
  const reads = deep.filter((l) => l.moves.length > 0).map((l) => ({ moves: l.moves, evaluation: l.evaluation, mate: l.mate }));
  const depth = deep.length ? Math.min(...deep.map((l) => l.depth)) : 0;
  if (reads.length < 2 || depth <= 0) { appendFileSync(outFile, `${JSON.stringify({ id: note.id, skip: `short:${reads.length}` })}\n`); continue; }
  appendFileSync(outFile, `${JSON.stringify({ id: note.id, weighed: { depth, reads }, asked: ucis.length })}\n`);
  if (count % 10 === 0 || count === notes.length) {
    appendFileSync(`${OUT}/weigh-progress.log`, `shard ${I}/${N}: ${count}/${notes.length} notes, ${Math.round((Date.now() - started) / 1000)}s\n`);
  }
}
appendFileSync(`${OUT}/weigh-progress.log`, `shard ${I}/${N}: DONE ${notes.length} notes, ${Math.round((Date.now() - started) / 1000)}s\n`);
send('quit');
