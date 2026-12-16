// THINK ALOUD — the speed-run depth (David 2026-10-05: "We mirror the speed
// runs"). Measured on his narration (video -4hTQEnwa7s): ~50 words a move,
// 20-47 on a routine move, 90-133 at a decision; every spoken idea joined by a
// reason. He does not know more facts than our computers — he CHAINS them:
//   what their move changed → what I still owe → on one hand / on the other →
//   the line, their reply in words, ending on what it achieves → "not yet,
//   first this" → what they keep doing wrong.
// Every computer here is a pure board read (G0); the composer only orders and
// joins. Lines are returned as WalkableLine so every spoken line is arrowed.
import { seatCp } from './winChance';
import { DECIDED_EVAL_CP } from './engineConstants';
import { rotateStem } from '../utils/rotateStem';
import { inBookCachedSync } from './masterPlayLookup';
import { MIN_BOOK_GAMES } from './bookDeparture';
import { openSentence } from '../utils/openSentence';
import { Chess, type Square } from 'chess.js';
import type { WalkableLine } from '../types';
import { settledNetForLine } from './exchangeLedger';
import { sayMoveClause } from './spokenMove';
import { countWords } from '../utils/countWords';
import { pvSans, holeAccess } from './moveInsight';
import { walkableLine, isProof, NO_PROOF, type FactProof } from './proof';
import { kingAttackReads, type KingRead } from './kingAttackReads';
import { homeMinorCount } from './development';
import { forcedMateFor } from './kingWalk';
import { legalSeeGainFor } from './positionReadingService';
import type { Stakes } from './factStakes';
import type { GamePromise } from './learnBoardTeaching';
import { speedRunReads, SPEED_RUN_KIND } from './speedRunReads';
import { namesMoves, type NamesStudentMove } from './studentMoveNaming';
import { readBoard, readBoardAll, readKey } from './boardComputers';
import type { TacticType } from '../types';
import { orderReads } from './orderReads';

const cap = (s: string): string => openSentence(s);
const NUM = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const num = (n: number): string => NUM[n] ?? String(n);

function pawnOnFile(board: Chess, file: string, color: 'w' | 'b'): boolean {
  for (let r = 1; r <= 8; r += 1) {
    const p = board.get(`${file}${r}` as Square);
    if (p && p.type === 'p' && p.color === color) return true;
  }
  return false;
}
function heavyOn(board: Chess, file: string, c: 'w' | 'b'): boolean {
  for (let r = 1; r <= 8; r += 1) {
    const p = board.get(`${file}${r}` as Square);
    if (p && p.color === c && (p.type === 'r' || p.type === 'q')) return true;
  }
  return false;
}
function kingSq(board: Chess, c: 'w' | 'b'): string | null {
  for (const row of board.board()) for (const cell of row) if (cell && cell.type === 'k' && cell.color === c) return cell.square;
  return null;
}
/** Pawns of `c` directly in front of its king (the shelter rank). */
function shield(board: Chess, c: 'w' | 'b'): number {
  const k = kingSq(board, c);
  if (!k) return 0;
  const f = k.charCodeAt(0); const r = Number(k[1]); const d = c === 'w' ? 1 : -1;
  let n = 0;
  for (const df of [-1, 0, 1]) for (const dr of [1]) {
    const ff = f + df; const rr = r + d * dr;
    if (ff < 97 || ff > 104 || rr < 1 || rr > 8) continue;
    const p = board.get(`${String.fromCharCode(ff)}${rr}` as Square);
    if (p && p.type === 'p' && p.color === c) n += 1;
  }
  return n;
}

interface LineOutcome {
  /** What the line achieves, as a clause ("the h-file opens", "you come out a knight up"). */
  text: string;
  kind: 'mate' | 'material' | 'file' | 'king' | 'promotion' | 'pawn-ending' | 'none';
}

/**
 * WHAT A LINE ACHIEVES, read where the line ENDS (his "…opening the h-file,
 * which is exactly what I wanted"). In order of weight: mate, promotion,
 * material, a file opened toward their king, their king's pawn cover gone.
 */
export function lineAchieves(startFen: string, sans: readonly string[], me: 'w' | 'b'): LineOutcome {
  let start: Chess; let end: Chess;
  try { start = new Chess(startFen); end = new Chess(startFen); } catch { return { text: '', kind: 'none' }; }
  let promoted = false;
  for (const s of sans) {
    try { const m = end.move(s); if (m.promotion && m.color === me) promoted = true; } catch { break; }
  }
  const them = me === 'w' ? 'b' : 'w';
  if (end.isCheckmate() && end.turn() === them) return { text: 'it is mate', kind: 'mate' };
  if (promoted) return { text: 'your pawn queens', kind: 'promotion' };
  // TRANSFORMING THE ADVANTAGE (game 2, 36.Rxc7+ — "we sacrifice back our
  // exchange in order to get a pawn endgame"): the line ends with only kings
  // and pawns, from a board that had pieces, and you have the extra pawn.
  const piecesOf = (b: Chess): number => b.board().flat().filter((x) => x && x.type !== 'k' && x.type !== 'p').length;
  const pawnsOf = (b: Chess, c: 'w' | 'b'): number => b.board().flat().filter((x) => x && x.type === 'p' && x.color === c).length;
  if (piecesOf(start) > 0 && piecesOf(end) === 0 && pawnsOf(end, me) > pawnsOf(end, them)) {
    return { text: `it becomes a pawn ending and ${pawnsOf(end, me) - pawnsOf(end, them) === 1 ? 'an extra pawn' : `${num(pawnsOf(end, me) - pawnsOf(end, them))} extra pawns`} for you — the advantage changes shape and stays yours`, kind: 'pawn-ending' };
  }
  const net = settledNetForLine(startFen, sans, me);
  if (net !== null && net >= 1) return { text: `you come out ${countWords(net)} up`, kind: 'material' };
  // A sacrifice's compensation is `reviewSacrifice.sacrificeCompensation`'s to
  // say — not a second copy here.
  if (net !== null && net <= -1) return { text: `you come out ${countWords(-net)} down`, kind: 'material' };
  const theirKing = kingSq(end, them);
  if (theirKing) {
    const kf = theirKing.charCodeAt(0);
    for (const df of [0, -1, 1]) {
      const file = String.fromCharCode(kf + df);
      if (file < 'a' || file > 'h') continue;
      // OUR pawn left the file — it is now open (or half-open) for our rooks.
      if (pawnOnFile(start, file, me) && !pawnOnFile(end, file, me) && heavyOn(end, file, me)) return { text: `the ${file}-file opens toward their king`, kind: 'file' };
    }
    // THE SAME KING, SHELTERED ON A WING, with fewer of its own pawns in front
    // of it at the end of the line. A king that walked in the line (…Kf8) had
    // no cover to lose there, and an uncastled king in the middle loses no
    // cover when its own centre pawn moves out ("…e5, Nf3, …Nc6, then d4, and
    // their king loses its pawn cover" — measured 2026-11-05: this clause fired
    // on 26% of his moves where he walks no line). And only with your queen
    // still on: in an ending the king WANTS to walk out ("…then their pawn to
    // a3, and their king loses its pawn cover" in a rook ending, measured the
    // same day) — a bare shelter is nothing to attack.
    const startKing = kingSq(start, them);
    const myQueen = end.board().flat().some((x) => x?.type === 'q' && x.color === me);
    if (myQueen && startKing === theirKing && !'de'.includes(theirKing[0]) && shield(end, them) < shield(start, them)) return { text: 'their king loses its pawn cover', kind: 'king' };
  }
  return { text: '', kind: 'none' };
}

/**
 * WHEN THE BEST LINE IS WALKED OUT LOUD (H-CALC, round 5) — where the moment
 * calls for calculation: the best line is forcing (three of its first four
 * moves check or capture) or the best move stands a pawn or more clear of the
 * next, and the line ends on something it achieves. Material and mate
 * included: at such a moment the walk owns the best line, and the weighing
 * leaves it to the walk (`positionFacts`). Measured on his tagged games
 * (Stockfish 16, depth 12, MultiPV 3, the board before the move): this fires
 * on 19.9% of the moves where he calculates out loud and on 6.2% of the
 * others, on both halves of his videos — the walk it replaces (a file or a
 * king's cover, any moment) fired on 7.7% and 5.7%.
 */
export function walksBestLine(
  fen: string,
  topLines: ReadonlyArray<{ moves: readonly string[]; evaluation: number; mate: number | null }>,
  me: 'w' | 'b',
): boolean {
  const top = topLines[0];
  if (!top?.moves?.length) return false;
  const sans = pvSans(fen, [...top.moves], 6);
  if (lineAchieves(fen, sans.slice(0, 4), me).kind === 'none') return false;
  const forcing = sans.slice(0, 4).filter((s) => /[x+#]/.test(s)).length >= 3;
  const second = topLines[1];
  const clear = !!second && top.mate === null && second.mate === null && Math.abs(top.evaluation - second.evaluation) >= 100;
  return forcing || clear;
}

/**
 * THE LINE IN WORDS — "if I check on g4, he takes my knight, and I take back
 * with the pawn, opening the h-file". Each ply spoken as a clause, their reply
 * named as theirs, ending on what the line achieves. The WalkableLine draws
 * every ply's arrow (David: "When we speak lines we also draw arrows!").
 */
export function sayLine(startFen: string, sans: readonly string[], me: 'w' | 'b', maxPlies = 4): { text: string; line: WalkableLine } | null {
  const used = sans.slice(0, maxPlies);
  const line = walkableLine(startFen, used, used[0] ?? '');
  if (!line || line.plies.length === 0) return null;
  const clauses: string[] = [];
  for (const [i, p] of line.plies.entries()) {
    const said = sayMoveClause(p.san, p.fenBefore);
    const check = p.san.includes('#') ? ', mate' : p.san.includes('+') ? ', check' : '';
    const mover = new Chess(p.fenBefore).turn();
    if (i === 0) clauses.push(`${said}${check}`);
    else {
      // "the f-pawn takes g5" → "their f-pawn takes g5"; "castle short" → "they castle short".
      const owner = mover === me ? 'your' : 'their';
      const subject = mover === me ? 'you' : 'they';
      clauses.push(said.startsWith('the ') ? `${owner} ${said.slice(4)}${check}` : `${subject} ${said}${check}`);
    }
  }
  const out = lineAchieves(startFen, line.plies.map((p) => p.san), me);
  // The promotion is already said in the line ("your pawn to c8, promoting to
  // a queen"): its outcome is not said again (F5, the Saavedra).
  const promotionSaid = out.kind === 'promotion' && line.plies.some((p) => /=/.test(p.san));
  const tail = out.text && !promotionSaid ? `, and ${out.text}` : '';
  const body = clauses.length === 1 ? clauses[0] : `${clauses.slice(0, -1).join(', ')}, then ${clauses[clauses.length - 1]}`;
  return { text: `${cap(body)}${tail}.`, line };
}

interface Habit { kind: 'tempo' | 'undeveloped' | 'loose' | 'king-pawns'; text: string }

/**
 * WHAT THEY KEEP DOING (his "he keeps moving the same piece in the opening —
 * you punish that by obeying the principles yourself"). The piece-moved-again
 * count is THE tempo computer (`tempoCount`, census P2 #7), which the
 * registry's `theirHabit` read says beside these — never a second copy here;
 * the queen out early is `ruleException`'s.
 */
export function opponentHabits(sans: readonly string[], opp: 'w' | 'b', sound: ReadonlySet<number> | null): Habit[] {
  return habitsOf(sans, opp, 'their', sound);
}

/** ONE HABIT COMPUTER, BOTH SEATS (A-plan P4, 2026-10-16: the opponent in
 *  Learn is the coach's engine and had NO habits in either audit game, while
 *  the student left pieces loose two and five times and nothing was said).
 *  The same counts, read for whichever side, worded from the student's seat:
 *  "they keep…" for the opponent, "you keep…" for the student — the habit
 *  that finds it next time is the same lesson in both directions. */
export function habitsOf(
  sans: readonly string[], side: 'w' | 'b', seat: 'their' | 'your',
  /** REQUIRED: the plies (1-based) the grader called sound — a sound move is
   *  never a habit's evidence (prod Review 2026-10-29: "Your Nf5 was a
   *  brilliant move — a sacrifice … That was two times now you've left a
   *  piece loose"). NULL where the game's moves carry no grades: then no move
   *  is a loose piece's evidence, since a sound sacrifice and a loose piece
   *  look the same on the board (learn-mistakes-only bug 1: Learn and the
   *  lessons passed an empty set and called a sound sacrifice "loose again"). */
  sound: ReadonlySet<number> | null,
): Habit[] {
  const out: Habit[] = [];
  // THE SAME MISTAKE TWICE IS A HABIT, AND A HABIT IS A PLAN AGAINST THEM
  // (step 5 of the teaching order: "what the opponent keeps doing wrong —
  // closing on the habit that finds it next time"; Learn audit 2026-10-15
  // never heard it). Both read off the moves alone, so every surface that
  // holds the game speaks them.
  const reads = habitReads(sans, side, sound);
  if (reads.looseMoves >= 2) {
    out.push({ kind: 'loose', text: seat === 'their'
      ? `That's ${num(reads.looseMoves)} times now they've left a piece loose under your attack — they don't check what their move leaves behind. After every move of theirs, look first for what they left loose.`
      : `That's ${num(reads.looseMoves)} times now you've left a piece loose under their attack. Before every move, check what it leaves without a guard — that one question saves most pieces.` });
  }
  if (reads.kingPawnPushes >= 2) {
    out.push({ kind: 'king-pawns', text: seat === 'their'
      ? `They keep pushing the pawns in front of their own king — ${num(reads.kingPawnPushes)} so far, and every push leaves a hole beside it. Aim your pieces at those squares.`
      : `You keep pushing the pawns in front of your own king — ${num(reads.kingPawnPushes)} so far, and every push leaves a hole beside it for their pieces. Leave those pawns at home unless the push wins something.` });
  }
  // The board NOW: the count is about the pieces still at home, never about
  // the board at move 24 (David's Alapin, 2026-12-04: "Two of your minor
  // pieces are still at home" at ply 45, both long developed).
  const c = new Chess();
  for (const s of sans) { try { c.move(s); } catch { break; } }
  const home = homeMinorCount(c, side);
  // Not while the side mates by force: "before anything else" is false with
  // the win on the board (mirror 6si #8).
  if (sans.length >= 16 && home >= 2 && !forcedMateFor(c.fen(), side, 3)) {
    out.push({ kind: 'undeveloped', text: seat === 'their'
      ? `They still have ${num(home)} minor pieces at home — the more they wait, the more you attack.`
      : rotateStem([`You still have ${num(home)} minor pieces at home. Bring them out before anything else: a piece at home can't join the fight.`, `${openSentence(num(home))} of your minor pieces are still at home. Get them out first — a piece at home can't join the fight.`], sans.length) });
  }
  return out;
}

/** THE ENGINE HAS THE SIDE WINNING BY ANOTHER PLAN (mirror 6si v2 #3: "bring
 *  them out before anything else" beside d5 at nearly +7): on the board the
 *  moves reach, the read has `side` decisively ahead (`DECIDED_EVAL_CP`, or a
 *  mate) and — when `side` is to move — its best move develops no minor from
 *  home. Then development is not the first job. Null or empty read: unknown,
 *  false. */
export function winsByAnotherPlan(fen: string, side: 'w' | 'b', lines: ReadonlyArray<{ evaluation: number; mate: number | null; moves: readonly string[] }> | null): boolean {
  const top = lines?.[0];
  if (!top || seatCp(top, side) < DECIDED_EVAL_CP) return false;
  let c: Chess;
  try { c = new Chess(fen); } catch { return false; }
  if (c.turn() !== side) return true;
  const u = top.moves[0];
  if (!u) return false;
  const home = homeMinorCount(c, side);
  try { c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; }
  return homeMinorCount(c, side) >= home;
}

/** Counted off the moves: how many of their moves left a piece of theirs
 *  winnable by exchange (a capture in progress is a trade, not a habit; a move
 *  the grader called sound — a sacrifice that holds — is not one either), and
 *  how many pawn pushes they made in front of their own castled king. */
export function habitReads(sans: readonly string[], opp: 'w' | 'b', sound: ReadonlySet<number> | null): { looseMoves: number; kingPawnPushes: number } {
  const me: 'w' | 'b' = opp === 'w' ? 'b' : 'w';
  let looseMoves = 0;
  let kingPawnPushes = 0;
  const c = new Chess();
  for (const [i, san] of sans.entries()) {
    let m;
    try { m = c.move(san); } catch { break; }
    if (m.color !== opp) continue;
    if (sound && !m.captured && !c.inCheck() && !sound.has(i + 1)) {
      const fen = c.fen();
      const left = c.board().flat().some((x) => !!x && x.color === opp && x.type !== 'k' && x.type !== 'p'
        && legalSeeGainFor(fen, x.square, me) >= 2);
      if (left) looseMoves += 1;
    }
    if (m.piece === 'p' && !m.captured) {
      const king = c.board().flat().find((x) => x?.type === 'k' && x.color === opp);
      const homeRank = opp === 'w' ? '1' : '8';
      const castled = !!king && king.square[1] === homeRank && 'abcgh'.includes(king.square[0]);
      // A WEAKENING ONLY WHILE THERE IS SOMETHING TO WEAKEN IT FOR: with the
      // other side's queen gone, a pawn in front of the king is an endgame pawn
      // — often a passer to push (Danya, -Am8glebGwQ 32.h4: "find the passed
      // pawn and push it", heard as "every push leaves a hole beside it").
      const attackerQueen = c.board().flat().some((x) => x?.type === 'q' && x.color === me);
      if (castled && king && attackerQueen && Math.abs(m.from.charCodeAt(0) - king.square.charCodeAt(0)) <= 1) kingPawnPushes += 1;
    }
  }
  return { looseMoves, kingPawnPushes };
}

export interface DepthClause {
  kind: 'not-yet' | 'line' | 'their-habit' | 'your-habit' | 'stop-flaw' | 'hole-access' | 'speedrun-read' | 'tactic' | 'king-read'
    | 'equivalence' | 'timing' | 'refuted' | 'capture-choice' | 'plan-race' | 'kick'
    | 'their-read' | 'prevent-test' | 'attack-pattern'
    // The teaching moves' own kinds, round 2 (`SPEED_RUN_KIND`, `READ_FACT_KIND`).
    | 'provoke' | 'tension' | 'trigger' | 'their-trigger';
  /** The motif, in the one tactic vocabulary — the weakness join. */
  motif?: TacticType;
  text: string;
  /** The proof the clause rests on (a played line or the squares), or why it
   *  waits — an idea said in place of a held move withholds its proof too. */
  proof?: FactProof;
  /** The line the clause says, from the board it starts on (arrows). */
  lines?: Array<{ fen: string; sans: string[] }>;
  squares?: string[];
  /** What rides on it — handed to the ranker (factStakes). */
  stakes?: Stakes;
  /** The student's moves the clause names unasked, for the door's hold (OS-10). */
  namesStudentMove?: NamesStudentMove;
  /** A once-per-game claim. */
  claim?: string;
  /** What pays the idea off later (the thread across moves). */
  promise?: GamePromise;
}

/**
 * THE ONE PRODUCER (David 2026-10-05: "Should be from one place"). Every
 * surface gets the speed-run depth from here, as typed facts the one deciding
 * door ranks: what they keep doing, and — only where the surface may NAME the
 * move — "not yet, first this" and the line in words, ending on what it
 * achieves. `nameMove: false` (a held verdict, a withheld puzzle answer)
 * returns the habit alone.
 */
/** The side to move's own previous move, read off the history — only when
 *  replaying it reproduces this board (a history from another start is never
 *  guessed at). */
function ownLastMove(history: readonly string[], fen: string): { fenBefore: string; san: string } | null {
  if (history.length < 2) return null;
  try {
    const c = new Chess();
    let before = '';
    history.forEach((m, i) => { if (i === history.length - 2) before = c.fen(); c.move(m); });
    return c.fen().split(' ')[0] === fen.split(' ')[0] ? { fenBefore: before, san: history[history.length - 2] } : null;
  } catch { return null; }
}

export function depthClauses(args: {
  fen: string;
  history: readonly string[];
  topLines: ReadonlyArray<{ moves: readonly string[]; evaluation: number; mate: number | null }>;
  studentColor: 'w' | 'b';
  nameMove: boolean;
  /** The student's own last move — what it gave up. */
  lastStudentMove?: { fenBefore: string; san: string };
  /** The opponent's last move — what it opened. */
  lastOpponentMove?: { fenBefore: string; san: string };
  /** REQUIRED: may this surface speak opening THEORY (the named opening this
   *  board equals, the book move)? Only where the student asked for it —
   *  Review's Theory button, chat, a lesson (David 2026-11-06: "Keep the
   *  theory part for review only. It belongs in the button"). */
  theory: boolean;
  /** REQUIRED: the plies (1-based) the grader called sound — the habit's
   *  evidence rule (`habitsOf`); null where the game's moves are ungraded. */
  sound: ReadonlySet<number> | null;
  /** The move already played from `fen`, when the surface reads the board
   *  BEFORE the move it narrates (a lesson, Review's walk). Absent: the move
   *  in front of the side to move (Learn, positionFacts). The speed-run reads
   *  that speak of "your next move" speak of THIS move instead. */
  played?: string;
}): DepthClause[] {
  const out: DepthClause[] = [];
  try {
    // The game's graded sound plies: a sound sacrifice is never a habit.
    const habit = readBoardAll('theirHabit', { history: args.history, student: args.studentColor, sound: args.sound })[0];
    // A HABIT IS SAID ONCE A GAME (Black walk 2026-10-19: "you keep pushing the
    // pawns in front of your own king — two… three… four so far" on every
    // move). The claim is keyed by the habit, never by its count, so the
    // rising number cannot slip a repeat past the say-once ledger.
    if (habit) out.push({ kind: 'their-habit', text: habit.text, claim: habit.claims[0] });
    // …and the student's own, read by the same computer (A-plan P4).
    const mine = readBoardAll('yourHabit', { history: args.history, student: args.studentColor, sound: args.sound, lines: args.topLines.length ? args.topLines : null })[0];
    if (mine) out.push({ kind: 'your-habit', text: mine.text, claim: mine.claims[0] });
    if (args.lastStudentMove) {
      // Counted on the board as it stands now, after their reply.
      const h = holeAccess(args.lastStudentMove.fenBefore, args.lastStudentMove.san, args.fen);
      if (h) out.push({ kind: 'hole-access', text: h.text, squares: [h.hole, ...(h.from ? [h.from] : [])] });
    }
    const toMove = new Chess(args.fen).turn();
    const topUci = args.topLines[0]?.moves?.[0];
    const engineBest = (() => { try { return topUci ? new Chess(args.fen).move({ from: topUci.slice(0, 2), to: topUci.slice(2, 4), promotion: topUci[4] }).san : null; } catch { return null; } })();
    // READ FOR A MOVE ALREADY PLAYED THAT WAS NOT THE ENGINE'S (transcript gold
    // 2026-12-06): every read below that names the engine's move as the move
    // to play would advise, on the played move's turn, a move other than the
    // one on the board. Those reads speak only when the move played is the
    // engine's own (`speedRunReads` holds its own the same way).
    const cleanSan = (x: string): string => x.replace(/[+#!?]/g, '');
    const playedOther = !!args.played && !!engineBest && cleanSan(args.played) !== cleanSan(engineBest);
    if (toMove === args.studentColor) {
      // Never argue with the engine: the verdict on the stop is its own
      // (game 2, 10.Ng5 — the engine prefers h3, so h3 is the answer, not a flaw).
      const flaw = readBoard('obviousStop', { fen: args.fen, student: args.studentColor, lines: args.topLines });
      if (flaw) out.push({ kind: 'stop-flaw', text: flaw.text, proof: flaw.proof, squares: [...flaw.squares], lines: (flaw.lines ?? []).map((l) => ({ fen: l.fen, sans: [...l.sans] })), ...(flaw.motif ? { motif: flaw.motif } : {}), claim: readKey(flaw) });
    }
    // READING THEIR MOVE (computers batch 2) — on the student's turn, what
    // their last move threatened quietly, needs, lifted, wrongly expected, or
    // handed you. A read that names your move waits for `nameMove` like the
    // speed-run reads below.
    if (toMove === args.studentColor && args.lastOpponentMove) {
      const own = ownLastMove(args.history, args.fen);
      const prev = own && args.history.length >= 2 ? { fenBefore: own.fenBefore, san: own.san } : null;
      // Learn does not grade their move here: a criticism of it stays silent.
      const readCtx = { fenBefore: args.lastOpponentMove.fenBefore, san: args.lastOpponentMove.san, student: args.studentColor, lines: args.topLines, prev, flagged: null };
      for (const r of [...readBoardAll('theirRead', readCtx), ...readBoardAll('theirPreventTest', readCtx), ...readBoardAll('theirTrigger', readCtx)]) {
        if (r.namesStudentMove && !args.nameMove) continue;
        if (!isProof(r.proof)) continue;
        out.push({ kind: r.kind, text: r.text, proof: r.proof, squares: [...r.squares], ...(r.stakes ? { stakes: r.stakes } : {}), claim: r.claims[0] });
      }
      // "CAN YOU PLAY IT ANYWAY?" — their move stopped your threat on paper;
      // the engine says the move still works.
      if (args.nameMove && prev) {
        try {
          const mid = new Chess(prev.fenBefore); mid.move(prev.san);
          const any = readBoard('playItAnyway', { studentFenBefore: prev.fenBefore, studentFenAfter: mid.fen(), reply: args.lastOpponentMove.san, fenNow: args.fen, lines: args.topLines, student: args.studentColor });
          if (any && isProof(any.proof)) out.push({ kind: 'prevent-test', text: any.text, proof: any.proof, squares: [...any.squares], lines: (any.lines ?? []).map((l) => ({ fen: l.fen, sans: [...l.sans] })), claim: readKey(any) });
        } catch { /* a bonus */ }
      }
    }
    // A KNOWN ATTACKING STRUCTURE, by its conditions (never "it feels right").
    if (toMove === args.studentColor) {
      const top = args.topLines[0];
      const cp = top ? seatCp(top, args.studentColor === 'w' ? 'w' : 'b') : null;
      const ka = readBoard('knownAttack', { fen: args.fen, student: args.studentColor, studentCp: cp, lines: args.topLines.map((l) => ({ moves: l.moves, cp: l.evaluation, mate: l.mate })) });
      if (ka && isProof(ka.proof)) out.push({ kind: 'attack-pattern', text: ka.text, proof: ka.proof, squares: [...ka.squares], claim: readKey(ka) });
    }
    // His habits of thought that name no move: keep the tension, which side to
    // castle, "any move is fine". The ones that name the engine's move (the
    // ugly move, the provoked commitment) wait for nameMove below.
    const reads = toMove === args.studentColor ? speedRunReads({ fen: args.fen, me: args.studentColor, lines: args.topLines, inTheory: inBookCachedSync(args.fen, MIN_BOOK_GAMES), played: args.played ?? null, ...(args.lastOpponentMove ? { lastMove: args.lastOpponentMove } : {}), ...((): { lastOwnMove?: { fenBefore: string; san: string } } => { const o = ownLastMove(args.history, args.fen); return o ? { lastOwnMove: o } : {}; })() }) : [];
    const push = (r: (typeof reads)[number], text: string): void => { out.push({ kind: SPEED_RUN_KIND[r.id], text, ...(r.ideaNames && text === r.idea ? { namesStudentMove: namesMoves(args.studentColor, args.fen, r.ideaNames) } : {}), ...(text === r.text ? (r.squares ? { squares: r.squares } : {}) : (r.ideaSquares ? { squares: r.ideaSquares } : {})), ...(r.stakes ? { stakes: r.stakes } : {}), ...(r.claim ? { claim: r.claim } : {}), ...(r.promise ? { promise: r.promise } : {}) }); };
    // ATTACK, SACRIFICES AND KINGS (batch 4) — each read carries its proof.
    const kings = toMove === args.studentColor ? kingAttackReads({ fen: args.fen, me: args.studentColor, lines: args.topLines }) : [];
    const pushKing = (r: KingRead, text: string): void => { out.push({ kind: 'king-read', text, squares: r.squares, proof: text === r.text ? r.proof : NO_PROOF.withheld, ...(r.stakes ? { stakes: r.stakes } : {}), ...(r.claim ? { claim: r.claim } : {}), ...(r.lines && text === r.text ? { lines: r.lines } : {}) }); };
    for (const r of kings.filter((x) => !x.namesMove)) pushKing(r, r.text);
    for (const r of reads.filter((x) => !x.namesMove)) push(r, r.text);
    // THE LINE TACTICS (tacticGeometry, via the one registry): each read
    // carries its proof. One that names the engine's move speaks it only where
    // the move is earned; elsewhere its idea, as a habit of thought.
    if (toMove === args.studentColor) {
      const geo = readBoardAll('tacticGeometry', { fen: args.fen, me: args.studentColor, pv: args.topLines[0]?.moves ?? [], register: 'live', ...(args.lastOpponentMove ? { lastOpponentMove: args.lastOpponentMove } : {}) });
      for (const g of geo) {
        if (g.namesStudentMove && playedOther) continue;
        if (g.namesStudentMove && !args.nameMove) {
          if (g.heldForm) out.push({ kind: 'speedrun-read', text: g.heldForm.text, proof: g.heldForm.proof, ...(g.heldForm.squares.length ? { squares: [...g.heldForm.squares] } : {}), claim: readKey(g) });
          continue;
        }
        out.push({ kind: 'tactic', text: g.text, squares: [...g.squares], claim: readKey(g), ...('kind' in g.proof ? { proof: g.proof } : {}), ...(g.stakes ? { stakes: g.stakes } : {}), ...(g.motif ? { motif: g.motif } : {}), ...(g.lines ? { lines: g.lines.map((l) => ({ fen: l.fen, sans: [...l.sans] })) } : {}) });
      }
    }
    // BATCH 1 — opening equivalence, order and timing (`orderReads`), each
    // with its proof. The ones that name the student's move wait for nameMove.
    const order = orderReads({ fen: args.fen, history: args.history, student: args.studentColor, topLines: args.topLines, engineBest, theory: args.theory });
    const pushOrder = (o: (typeof order)[number]): void => { out.push({ kind: o.kind, text: o.text, proof: o.proof, squares: o.squares, claim: o.claim, ...(o.lines ? { lines: o.lines } : {}), ...(o.stakes ? { stakes: o.stakes } : {}) }); };
    for (const o of order.filter((x) => !x.namesMove)) pushOrder(o);
    // A read that names the move speaks it only where the move is earned;
    // elsewhere it speaks its IDEA — the habit of thought without the answer.
    if (playedOther) return out;
    if (!args.nameMove || toMove !== args.studentColor) {
      for (const r of reads.filter((x) => x.namesMove && x.idea)) push(r, r.idea as string);
      for (const r of kings.filter((x) => x.namesMove && x.idea)) pushKing(r, r.idea as string);
      return out;
    }
    for (const r of reads.filter((x) => x.namesMove)) push(r, r.text);
    for (const r of kings.filter((x) => x.namesMove)) pushKing(r, r.text);
    for (const o of order.filter((x) => x.namesMove)) pushOrder(o);
    const top = args.topLines[0];
    const uci = top?.moves?.[0];
    if (!top || !uci) return out;
    let bestSan: string;
    try { bestSan = new Chess(args.fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san; } catch { return out; }
    const ny = readBoard('notYet', { fen: args.fen, bestSan, pv: top.moves, student: args.studentColor });
    if (ny) out.push({ kind: 'not-yet', text: ny.text, lines: (ny.lines ?? []).map((l) => ({ fen: l.fen, sans: [...l.sans] })), squares: [...ny.squares], proof: ny.proof });
    const sans = pvSans(args.fen, [...top.moves], 6);
    // Walked where the moment calls for calculation (`walksBestLine`); there
    // the walk owns the best line, material and mate included, and the
    // weighing leaves its own copy of it out (`positionFacts`).
    const said = walksBestLine(args.fen, args.topLines, args.studentColor) ? sayLine(args.fen, sans, args.studentColor) : null;
    if (said) {
      out.push({
        kind: 'line',
        text: said.text,
        lines: [{ fen: args.fen, sans: said.line.plies.map((p) => p.san) }],
        squares: said.line.plies.flatMap((p) => [p.uci.slice(0, 2), p.uci.slice(2, 4)]),
      });
    }
  } catch { /* depth is a bonus, never a blocker */ }
  return out;
}
