/**
 * THE STUDENT'S PLAN ON THIS BOARD, AS FACTS (one coach, 2026-10-09: "We need
 * the chat to think and calculate like the coach").
 *
 * These computers used to live only inside chat's "what's my plan?" answer, so
 * the narration — the coach's own read of the board — never had them, and a
 * quiet position read as nothing at all. Extracted here, ONE producer, read by
 * both: the plan answer renders from it, and `computePositionFacts` adds it to
 * the one read. Board-true (chess.js + the position-reading computers); the
 * engine is not consulted.
 */
import { openSentence } from '../utils/openSentence';
import { Chess, type Square } from 'chess.js';
import { deriveNextPlanFacts, worstPieceNote, worstPieceRoute, nextPlanClaim } from './nextPlans';
import { methodRead, methodPlanSentence, whyThisPlan } from './planChoice';
import { stripThink } from '../utils/thinkPause';
import { structurePlanFact } from './nextPlans';
import { findPawnBreaks, findOpenFiles, breakContacts } from './positionReadingService';
import { holeTargets, holesClaim } from './positionReadingService';
import { isUndevelopedInOpening } from '../utils/undeveloped';
import { flipSideToMove } from './threatOut';
import { andList, orList } from '../utils/andList';
import { pieceRef } from './pieceRef';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';

const PIECE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const cap = (s: string): string => openSentence(s);

type LeverKind = 'develop' | 'break' | 'file' | 'outpost' | 'worst';

interface PlanLever {
  kind: LeverKind;
  /** Phrased to follow "the plan is to …". */
  phrase: string;
  /** 🔴 THE SAME LEVER WITH THE MOVE REPLACED BY ITS GOAL (David 2026-12-03:
   *  "instead of naming the move, we get creative and name the outcome or
   *  goal. Like a teacher would give hints to the answer by naming concepts
   *  general ideas"). Learn names no move unasked, and holding the lever
   *  outright is a mute button — the teaching is the goal, so the goal is what
   *  Learn says: "a pawn break gets at their pawn on d6" instead of "break
   *  with e5 to hit their pawn on d6". Absent: the phrase names no move of the
   *  student's and is said as it is on every surface. */
  held?: string;
  /** The squares the lever is about, coupled at emission (never read back from prose). */
  squares: string[];
  /** The idea's claim key, when another computer can say the same idea. */
  claim?: string;
}

/** A plan sentence and the squares it is about — the board lights every one
 *  while it is said (David 2026-11-05: "If a single square is being named it
 *  must also be highlighted"). */
interface PlanSentence {
  text: string;
  squares: string[];
  /** The plan's claim: its kind and the file it works on — one plan, one claim. */
  claim: string;
  /** The same plan with its moves replaced by their goals, for a surface that
   *  names no student move (Learn). Absent: the plan names none. */
  held?: string;
  /** The squares the held reading is about — fewer, where a move's own square
   *  was the answer. */
  heldSquares?: string[];
}

interface BoardPlanFacts {
  /** The structural trump (a passed pawn, an isolani), or null. A sentence. */
  trump: string | null;
  /** The squares the trump is about. */
  trumpSquares: string[];
  /** Every plan the structure earns, each with its method. */
  plans: PlanSentence[];
  /** The concrete levers, most to least decisive. */
  levers: PlanLever[];
  /** Why the first plan comes first (planChoice), or null. A clause. */
  why: string | null;
  /** More than one plan of different kinds — the why is an order, not a lone reason. */
  ordered: boolean;
  /** How the plan is found — the three questions, their answers, and the plan
   *  those answers make, with why that order (planChoice). Null when the answers
   *  make no plan or a bigger plan (a passer, a piece to convert) outranks them. */
  method: string | null;
  /** The squares the method's plan already names — a lever on only these
   *  squares says the same thing again. */
  methodSquares: string[];
}

const STEMS = ['Alongside that, aim to ', 'On top of that, work to ', 'And the third piece of it: '];

/**
 * `side` is whose plan; `voice` is who hears it — 'you' when it is the
 * student's own plan, 'they' when the student asked about the opponent's
 * ("what is black trying to do?"). The 'they' voice carries the levers only:
 * the structure and plan sentences are written to the student.
 */
export function boardPlanFacts(fen: string, side: 'white' | 'black', voice: 'you' | 'they' = 'you'): BoardPlanFacts | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const myC: 'w' | 'b' = side === 'white' ? 'w' : 'b';
  const your = voice === 'you' ? 'your' : 'their';
  const trumpFact = voice === 'you' ? structurePlanFact(fen, myC) : null;
  const trump = trumpFact?.text ?? null;
  // Stacked plans vary the stem after the first (question walk 2026-09-27).
  const facts = voice === 'you' ? deriveNextPlanFacts(fen, myC, { namesStudentMoves: true }) : [];
  // 🔴 THE SAME PLANS WITH THEIR MOVES REPLACED BY THEIR GOALS (David
  // 2026-12-03). `deriveNextPlanFacts` already words a plan either way, so the
  // held reading is its own answer to the same board, not a second wording
  // written here — one computer, one plan, two registers. Learn says this one;
  // Review and the lessons say the one above. Paired by index: the same board
  // yields the same plans in the same order, and a plan whose two readings are
  // identical names no move and needs no held form.
  const heldFacts = voice === 'you' ? deriveNextPlanFacts(fen, myC, { namesStudentMoves: false }) : [];
  const sentence = (f: { text: string; squares: readonly string[] }, i: number): string => {
    const c = cap(f.text);
    const t = (i === 0 ? c : c.replace(/^The plan from here is to /, STEMS[(i - 1) % STEMS.length])).trim();
    return /[.!?]$/.test(t) ? t : `${t}.`;
  };
  const plans: PlanSentence[] = facts.map((f, i) => {
    const heldText = heldFacts[i] ? sentence(heldFacts[i], i) : null;
    const text = sentence(f, i);
    return { text, squares: [...f.squares], claim: nextPlanClaim(f),
      ...(heldText && heldText !== text ? { held: heldText, heldSquares: [...heldFacts[i].squares] } : {}) };
  });
  const levers: PlanLever[] = [];
  // A pawn break to open the position (findPawnBreaks reads the side to move).
  const asSide = chess.turn() === myC ? fen : voice === 'they' ? flipSideToMove(fen) : null;
  if (asSide) {
    // THE BREAK NAMES WHAT IT HITS (Danya have-check 2026-11-19: "break with
    // f5, b4 or c4 to open the position" named squares and no target). A
    // break with no pawn to name is not offered.
    const breakMover = new Chess(asSide).turn();
    const hits = findPawnBreaks(asSide).map((b) => ({ b, hit: breakContacts(asSide, b, breakMover)[0] })).filter((x) => !!x.hit);
    if (hits.length) {
      const owner = breakMover === myC ? (voice === 'you' ? 'their' : 'your') : (voice === 'you' ? 'your' : 'their');
      // One break and its target, the way a player says it ("break with c4 to
      // hit their pawn on d5") — never a list of every lever and every pawn.
      const lead = hits[0];
      levers.push({ kind: 'break', phrase: `break with ${lead.b} to hit ${owner} pawn on ${lead.hit}`,
        // The goal, not the move: the pawn to get at, and the concept that
        // does it. The break square is the answer and stays unsaid.
        held: `find a pawn break to get at ${owner} pawn on ${lead.hit}`,
        squares: [lead.b, lead.hit as string] });
    }
  }
  // A rook belongs on an open / half-open file — said for what it reaches
  // there (Danya have-check 2026-11-19: "put a rook on the a, b, c, d, e, f, g
  // or h file" on a bare board): a pawn of theirs at the end of a half-open
  // file, or an open file's entry square nothing of theirs covers.
  const files = findOpenFiles(fen);
  const foeC: 'w' | 'b' = myC === 'w' ? 'b' : 'w';
  const theirSemi = myC === 'w' ? files.whiteSemiOpen : files.blackSemiOpen;
  const reach = (f: string): string | null => {
    const ranks = myC === 'w' ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
    for (const r of ranks) {
      const sq = `${f}${r}`;
      const p = chess.get(sq as Square);
      // A pawn one of ours already hits is the tension's subject, not the file's.
      if (p && p.color === foeC && p.type === 'p') return chess.attackers(sq as Square, myC).some((a) => chess.get(a)?.type === 'p') ? null : sq;
    }
    if (!files.open.includes(f)) return null;
    const entry = `${f}${myC === 'w' ? 7 : 2}` as Square;
    return chess.attackers(entry, foeC).length === 0 && !chess.get(entry) ? entry : null;
  };
  // A target the break already names is not said again by the file (one
  // square, one mention — the human-voice rule).
  // The plans above already name their targets and their files ("win their
  // weak pawn on d3", "seize the open e-file"): the lever does not again.
  const brokeAt = new Set([...levers.filter((l) => l.kind === 'break').flatMap((l) => l.squares), ...facts.flatMap((f) => f.squares)]);
  const planFiles = new Set(facts.map((f) => f.file).filter((f): f is string => !!f));
  // …and never a file a rook of the side already stands on: "put a rook on
  // the f file" with the rook on f8 is the board read back.
  const rookOn = new Set(chess.board().flat().flatMap((p) => (p && p.color === myC && p.type === 'r' ? [p.square[0]] : [])));
  const rookFiles = [...new Set([...files.open, ...theirSemi])].filter((f) => !rookOn.has(f) && !planFiles.has(f)).map((f) => ({ f, at: reach(f) })).filter((x) => !!x.at && !brokeAt.has(x.at));
  // …only for a side that HAS a rook (Danya's opposite-coloured-bishop boards,
  // 2026-11-18: "put a rook on the e or a file" on a board of bishops,
  // knights and pawns).
  const hasRook = chess.board().flat().some((p) => p && p.color === myC && p.type === 'r');
  if (rookFiles.length && hasRook) {
    const pawnsHit = rookFiles.filter((x) => chess.get(x.at as Square)?.type === 'p').map((x) => x.at as string);
    const entries = rookFiles.filter((x) => !chess.get(x.at as Square)).map((x) => x.at as string);
    const owner = voice === 'you' ? 'their' : 'your';
    const why = [
      pawnsHit.length ? `hit ${owner} pawn${pawnsHit.length > 1 ? 's' : ''} on ${andList(pawnsHit)}` : null,
      entries.length ? `get into ${owner} camp on ${orList(entries)}` : null,
    ].filter(Boolean).join(' or ');
    levers.push({ kind: 'file', phrase: `put a rook on the ${orList(rookFiles.map((x) => x.f))} file to ${why}`, squares: [...pawnsHit, ...entries] });
  }
  // An outpost — a hole in THEIR camp a minor of yours can get to and hold
  // (the one bar, `holeTargets`), named for the piece that gets there: "plant
  // a knight" only where a knight arrives.
  const theirC = myC === 'w' ? 'b' : 'w';
  const knightHoles = holeTargets(fen, theirC, myC, 'n');
  const bishopHoles = knightHoles.length ? [] : holeTargets(fen, theirC, myC, 'b');
  // One or two holes are named; three or more are "the holes in their camp", lit on the
  // board (a list of squares read out is the robot, David 2026-11-05).
  const holeWords = (holes: readonly string[]): string => (holes.length <= 2 ? `on ${orList(holes)}` : 'in one of the holes in their camp');
  // AND WHY THAT SQUARE (2026-12-04): every other lever here says its point —
  // "to hit their pawns on …", "to get into their camp on …", "since
  // development comes first" — and the outpost said only WHERE. It was the
  // last genuinely whyless fact in the pool (60 of the 464 the why-counter
  // flagged; the other 404 were the counter's own blind spots). The reason is
  // what `holeTargets` already proved to pick the square: it is a hole, so no
  // pawn of theirs can ever challenge a piece standing there.
  const holeWhy = voice === 'you' ? 'no pawn of theirs can ever challenge it' : 'no pawn of yours can ever challenge it';
  if (knightHoles.length) levers.push({ kind: 'outpost', phrase: `plant a knight ${holeWords(knightHoles)}, where ${holeWhy}`, squares: [...knightHoles], claim: holesClaim(theirC) });
  else if (bishopHoles.length) levers.push({ kind: 'outpost', phrase: `post a bishop ${holeWords(bishopHoles)}, where ${holeWhy}`, squares: [...bishopHoles], claim: holesClaim(theirC) });
  // In the opening the plan IS development: name the minors still home (walk 5,
  // 2026-09-23). Leads the levers.
  const home: Array<{ type: string; square: string }> = [];
  for (const row of chess.board()) for (const p of row) {
    if (p && p.color === myC && (p.type === 'n' || p.type === 'b') && isUndevelopedInOpening(fen, myC, p.type, p.square)) home.push({ type: p.type, square: p.square });
  }
  if (home.length) {
    levers.unshift({
      kind: 'develop',
      phrase: `bring ${homeWords(chess, home, myC, your)} into the game, since development comes first`,
      squares: home.map((h) => h.square),
      // 🔒 "DEVELOPS INTO THE GAME" AND "DEVELOPMENT COMES FIRST" ARE ONE CLAIM
      // (2026-12-04). On a turn whose own move developed a piece, the move's
      // job already said it and the plan said it again in the same breath:
      // "You go Nc6, which develops into the game, fighting for the center on
      // d4 … The plan from here: bring your other knight and both bishops into
      // the game, since development comes first." The development fundamental
      // claims `phrase:develop` (`STOCK_PHRASE`); this lever claimed nothing,
      // so the say-once could not see them as one. Same join an earlier
      // session made for the outpost and `safe-route:<sq>`.
      claim: 'phrase:develop',
    });
  }
  // Improve the worst-placed piece — a BAR, not a cap (G4.5): only once it is
  // genuinely misplaced, never an undeveloped piece on its home rank.
  const worst = worstPieceNote(fen, myC);
  const homeRank = myC === 'w' ? '1' : '8';
  const pastOpening = (Number.parseInt(fen.split(' ')[5] ?? '1', 10) || 1) >= 10;
  const viewer = voice === 'you' ? myC : theirC;
  // The rook with no file is the open-file lever's (said above), never a
  // second "better square" for the same rook.
  // No road, no plan (WO-DEPTH-01, 2026-11-08): "find a better square for
  // your knight" names no square and no job — the read says what is wrong
  // with the piece ("stuck on the rim"); the plan says where it goes, or
  // nothing (the Colle board: the h5 knight has no safe road).
  const road = worst && worst.kind !== 'no-file-rook' && (worst.misplaced || pastOpening || worst.square[1] !== homeRank)
    ? worstPieceRoute(fen, worst.square)
    : null;
  // A rook's road ends on a file — the open-file lever's idea, said above
  // ("put a rook on the b, d or e file"), never a second line for it.
  const fileSaid = levers.some((l) => l.kind === 'file');
  if (worst && road && !(worst.piece === 'r' && fileSaid)) {
    const ref = pieceRef(fen, worst.square, viewer);
    levers.push({ kind: 'worst', phrase: `bring ${ref ? ref.words : `${your} ${PIECE[worst.piece]} on ${worst.square}`} to ${road.target}, ${road.aim}`, squares: [worst.square, ...road.route] });
  }
  // Chat was ASKED: the method is said as a question and its answers at once.
  // The answers ARE the plan (planChoice.methodPlan) — unless a passed pawn or
  // an extra piece to convert outranks all three questions.
  const methodOwns = facts[0] && facts[0].kind !== 'passer' && facts[0].kind !== 'convert';
  const read = voice === 'you' && methodOwns ? methodRead(fen, myC) : null;
  const mp = read ? methodPlanSentence(read, fen) : null;
  return {
    trump, trumpSquares: trumpFact?.squares ?? [], plans, levers,
    why: whyThisPlan(facts),
    ordered: facts.some((p) => p.kind !== facts[0]?.kind),
    methodSquares: mp ? mp.squares : [],
    method: mp ? stripThink(mp.text) : null,
  };
}

/** The minors still at home, named as a person names them: "both knights",
 *  "your dark-squared bishop", "your other knight" — the squares are lit on the
 *  board, never read out as a list (David 2026-11-05). */
function homeWords(chess: Chess, home: ReadonlyArray<{ type: string; square: string }>, myC: 'w' | 'b', your: string): string {
  const total = (t: string): number => chess.board().flat().filter((p) => p && p.color === myC && p.type === t).length;
  const parts: string[] = [];
  for (const t of ['n', 'b'] as const) {
    const at = home.filter((h) => h.type === t);
    if (at.length === 0) continue;
    if (at.length >= 2) { parts.push(`${at.length === 2 ? 'both' : 'all your'} ${PIECE[t]}s`); continue; }
    if (t === 'b' && total('b') === 2) {
      const sq = at[0].square;
      const light = (sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 0;
      parts.push(`${your} ${light ? 'light' : 'dark'}-squared bishop`);
    } else parts.push(`${your} ${total(t) > 1 ? 'other ' : ''}${PIECE[t]}`);
  }
  return andList(parts);
}

/** The levers as sentences, for the narration's read: one step a sentence,
 *  so no sentence lists a run of squares (David 2026-11-05) and none chains
 *  steps with semicolons (2026-11-08). Null when none. */
/** Does any of these levers name a move of the student's (so Learn must say the
 *  held wording instead)? One answer from the DATA, never a scan of the prose. */
export function leversNameAMove(levers: readonly PlanLever[]): boolean {
  return levers.some((l) => !!l.held);
}

export function leverSentence(levers: readonly PlanLever[], held = false): string | null {
  if (levers.length === 0) return null;
  // ONE STEP A SENTENCE, SAID LIKE A PERSON (David 2026-11-08: "I want all
  // narrations to follow this pattern" — "The plan is to break with a4 to
  // open the position; put a rook on the d or e files; improve your rook on
  // a1" was heard 50 times in the four baseline games). The opener rotates
  // on the plan itself, so one board always reads the same.
  // The stem is keyed on the FULL phrases either way, so the held form opens
  // with the same words the full one would — one board, one reading.
  const key = stemKeyOf(levers.map((l) => l.phrase).join('|'));
  const lead = rotateStem(['The plan: ', "Here's the plan: ", 'The plan from here: '], key);
  const say = (l: PlanLever): string => (held ? l.held ?? l.phrase : l.phrase);
  return levers.map((l, i) => {
    if (i === 0) return `${lead}${say(l)}.`;
    const join = i === levers.length - 1 && i > 1 ? 'And ' : 'Then ';
    return `${join}${say(l)}.`;
  }).join(' ');
}
