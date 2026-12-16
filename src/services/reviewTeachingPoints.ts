/**
 * reviewTeachingPoints — the missing Naroditsky TEACHING MESSAGES (David 2026-07-20,
 * "add the missing teaching points"). Each is a reusable chess LESSON he leans on,
 * computed from the board (G0 — chess.js only; the LLM voices, never decides):
 *
 * 🔒 THE COMPOSED-ADVICE DOCTRINE (David 2026-07-22, root-cause law — "CLEAN
 * FIXES THAT PREVENT HALLUCINATIONS FROM EVEN BEING POSSIBLE"): advice text is
 * COMPOSED FROM BOARD OBJECTS at runtime, never written ahead of the board.
 * Concretely: (1) every piece/square/phase/rights NOUN in an output sentence is
 * INTERPOLATED from a computed value (a piece found on the board, a counted
 * array, a parsed FEN field) — a hand-typed "knight"/"rook"/"castled king" that
 * assumes inventory or state is BANNED; (2) conditional phrases are keyed to
 * exhaustively-computed state, so a fragment claiming X is only selectable when
 * X was computed true; (3) fixed prose is allowed ONLY for pure principles that
 * reference nothing on the board ("a passed pawn's whole job is to run");
 * (4) durability adjectives ("lasting", "for good") attach only to fact classes
 * where permanence is provable (pawn structure, castling rights). This is G0's
 * inversion applied to AUTHORED templates: the template author decides nothing
 * the board didn't deliver. planPrescriptions.test.ts is the regression net —
 * the net is NOT the fix; this composition rule is.
 *
 *   M2  attacker/defender COUNT on a contested piece ("more attackers than
 *       defenders — it falls").
 *   M6  the King & Queen are the WORST defenders (a piece leaning only on the
 *       enemy K/Q — hit the guard, the piece drops).
 *   M20 a rook on the SEVENTH ("pigs on the seventh").
 *   M8/M32 a BAD enemy bishop hemmed in by its own pawns.
 *   M12 the WORST-PLACED friendly piece — improve it.
 *   M14/M23 push the passed pawn; knights are poor blockers.
 *
 * Every clause is emitted ONLY when the board actually shows it (empty > generic >
 * invented). Squares/pieces are always real, so the narration-accuracy gate holds.
 */
import { MATERIAL_VALUE } from './pieceValues';
import { openSentence } from '../utils/openSentence';
import { Chess, type Color, type Square } from 'chess.js';
import { describeStructure } from './boardStructure';
import { inFluxAfter } from './boardState';
import { legalSeeGainOn, bishopHemmedByOwnPawns, standsSafe } from './positionReadingService';
import { captureHasCounterTactic, detectNewThreat, forkAlignmentClause, type DetectedThreat } from './groundedAnswer';
import { cells, PIECE_NOUN, findWorstPlacedPiece, deriveNextPlans } from './nextPlans';
import { trappedAt, lineTakesPiece } from './trappedPiece';
import { detectPlanRace, kingCatchesPasser, pushesToPromote } from './planRace';
import { andList, withArticle, countWord } from '../utils/andList';
import { renderTally } from './teachingSentence';
import { withMover } from '../utils/sideToMove';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';
// Re-exported: eight callers and tests import these from here (2026-09-19 leaf move).
export { findWorstPlacedPiece, deriveNextPlans };

const PIECE_VAL = MATERIAL_VALUE;

function isLight(sq: string): boolean { return ((sq.charCodeAt(0) - 97) + (Number(sq[1]) - 1)) % 2 === 1; }

/**
 * M2 — COUNT the attackers and defenders on the most contested piece. Reports the
 * single most valuable target where one side has MORE attackers than defenders:
 * an enemy piece the student can win, or a student piece under threat to shore up.
 */
/** The count with the piece it is about: its square, and whether it is a
 *  TEMPO (a piece that can step away, so the count says it has to move — the
 *  same claim as the move that kicked it, which the registry couples). */
export interface CountRead { text: string; square: Square; tempo: boolean; piece: string; attackers: number; defenders: number }

/** The count's verdict, written once for both readers of it. */
const FALLS = 'more attackers than defenders, so it falls', FALLS_AGAIN = 'it falls too';

export function attackerDefenderCount(fen: string, studentColorWB: Color): CountRead[] {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return []; }
  const enemy: Color = studentColorWB === 'w' ? 'b' : 'w';
  // EVERY outnumbered piece, most valuable first — never the biggest alone
  // (G4.5: two of their pieces falling is two facts).
  const found: (CountRead & { value: number })[] = [];
  // OFFENSIVE only — the M2 lesson is "more attackers than defenders → it falls".
  // We deliberately do NOT flag the student's own overloaded piece: it collides
  // with an intentional sacrifice (the sacked rook/queen is MEANT to be loose).
  //
  // "So it falls" is a strong claim — a raw HEAD-COUNT can't carry it (two
  // attackers worth Q+P vs one defender can still LOSE the exchange), and even
  // a SEE-positive capture can walk into a fork one move later (the e5
  // hallucination class, David 2026-07-21). Verify with the flipped-board
  // student-to-move scan: the capture must exist, net material by SEE, and
  // survive the opponent's immediate counter-tactics — or the claim is dropped.
  //
  // 🔒 WHEN IT IS ALREADY THE STUDENT'S TURN, DO NOT NULL-MOVE (David
  // 2026-09-15, reading his own review at the ply a check-fork landed). The
  // flip exists to ask "what could the student take if it were their move";
  // when it IS their move the flip is a no-op that only introduces an illegal
  // state, and the `inCheck` bail then DROPPED EVERY CLAIM — so the computer
  // went silent exactly where the board was most forcing. At ply 29 of his
  // Alapin the coach named the fork, the trapped rook and the trapped knight,
  // and never said the one thing that mattered: the knight on d7 falls, take
  // it. chess.js only generates legal replies, so in check the scan naturally
  // considers only moves that answer the check.
  let flipped: Chess | null = null;
  if ((fen.split(' ')[1] ?? '') === studentColorWB) {
    flipped = chess; // the real board — checks and all
  } else {
    const flippedFen = withMover(fen, studentColorWB);
    try {
      flipped = flippedFen ? new Chess(flippedFen) : null;
      if (flipped?.inCheck()) flipped = null; // illegal null-move state — no claim
    } catch { flipped = null; }
  }
  for (const c of cells(chess)) {
    if (c.color !== enemy || c.type === 'k' || c.type === 'p') continue;
    const sq = c.square as Square;
    const atk = chess.attackers(sq, studentColorWB).length;
    const def = chess.attackers(sq, enemy).length;
    if (atk === 0 || atk <= def) continue; // need a genuine numerical overload
    if (!flipped) continue;
    const cap = flipped.moves({ verbose: true }).find((m) => m.to === sq && m.captured);
    if (!cap) continue; // no legal capture (pinned attackers) — it does not fall
    const net = legalSeeGainOn(flipped, sq); // pin-aware: legal swap for the side to move
    if (net <= 0) continue; // the exchange sequence does not actually win material
    if (captureHasCounterTactic(flipped.fen(), cap.san, enemy, net)) continue; // refuted one move later
    // A PIECE THAT CAN STEP AWAY DOES NOT "FALL" (WO-STANDARD-01 D-3, prod
    // tape 2026-09-22: "1 attacker to 0 defenders — so it falls" on a queen
    // that simply moved). When it is the OPPONENT's move on the real board,
    // the count is a tempo they get to answer: only a piece with no safe
    // square falls; one with an escape is attacked and has to move.
    const theirMove = (fen.split(' ')[1] ?? '') !== studentColorWB;
    const escapes = theirMove && pieceHasSafeEscape(chess, sq, studentColorWB);
    const count = `count the attackers and defenders on their ${PIECE_NOUN[c.type]} on ${sq}: ${renderTally(atk, def)}`;
    const cand = { value: PIECE_VAL[c.type] ?? 0, square: sq, tempo: escapes, piece: PIECE_NOUN[c.type], attackers: atk, defenders: def,
      text: escapes
        ? `${count} — it's outnumbered, so it has to move, and that costs them the tempo`
        : `${count} — ${FALLS}` };
    found.push(cand);
  }
  return found.sort((a, b) => b.value - a.value).map(({ value: _v, ...f }) => f);
}

/**
 * The count SAID, every outnumbered piece in it. One piece: its own sentence.
 * Two or more: the habit once ("Count the attackers and defenders."), then one
 * sentence a piece, its stem rotated on the board so no stem repeats — never
 * "Count the attackers and defenders on their …" said again for each piece.
 */
export function countSaid(reads: readonly CountRead[], fen: string): string {
  if (reads.length === 0) return '';
  if (reads.length === 1) return `${openSentence(reads[0].text)}.`;
  // The verdict in full once; a piece after another with the same verdict says it short.
  const tail = (r: CountRead, i: number): string => {
    const again = i > 0 && reads[i - 1].tempo === r.tempo;
    if (r.tempo) return again ? 'it has to move too' : "it's outnumbered, so it has to move, and that costs them the tempo";
    return again ? FALLS_AGAIN : FALLS;
  };
  const tally = (r: CountRead): string => renderTally(r.attackers, r.defenders);
  const stems = (r: CountRead, i: number): string[] => [
    `Their ${r.piece} on ${r.square}: ${tally(r)} — ${tail(r, i)}.`,
    `On ${r.square}, their ${r.piece}: ${tally(r)} — ${tail(r, i)}.`,
    `Look at their ${r.piece} on ${r.square}: ${tally(r)} — ${tail(r, i)}.`,
  ];
  const base = stemKeyOf(fen);
  return ['Count the attackers and defenders.', ...reads.map((r, i) => rotateStem(stems(r, i), base + i))].join(' ');
}

/** The count in words, and only the count that decides: "two attack it and
 *  only one guards it", "one attacks it and nothing guards it" (prod Review
 *  2026-11-21: "1 attacker to 0 defenders" read like a scoreboard). */

/**
 * Can the piece on `sq` (its owner to move on `chess`) step to a square where
 * the student cannot win it back? Pin-aware SEE on the landing square with the
 * student to move there. Board-true; false when the piece has no legal move.
 */
export function pieceHasSafeEscape(chess: Chess, sq: Square, studentColorWB: Color): boolean {
  let moves: ReturnType<Chess['moves']>;
  try { moves = chess.moves({ square: sq, verbose: true }); } catch { return false; }
  for (const m of moves) {
    try {
      const after = new Chess(chess.fen());
      after.move(m);
      // The student is to move on `after` already (the opponent just moved).
      if (after.turn() !== studentColorWB) continue;
      if (standsSafe(after.fen(), m.to, after.turn())) return true;
    } catch { /* an illegal probe is not an escape */ }
  }
  return false;
}

/**
 * M6 — the King and Queen are the WORST defenders: a piece leaning ONLY on the
 * enemy king or queen to hold it is loose, because the moment the royal defender is
 * hit it must abandon the piece. Reports an enemy piece the student attacks whose
 * only defender is the enemy K or Q.
 */
export function royalDefenderTarget(fen: string, studentColorWB: Color): string | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const enemy: Color = studentColorWB === 'w' ? 'b' : 'w';
  // A pawn held only by the king is the same lesson while both queens are on
  // (the king as e6's lone guard, his "the king is a poor defender here"); in
  // an ending the king guarding its pawns is its job, not a weakness.
  const queensOn = cells(chess).filter((c) => c.type === 'q').length >= 2;
  for (const c of cells(chess)) {
    if (c.color !== enemy || c.type === 'k' || (c.type === 'p' && !queensOn)) continue;
    const sq = c.square as Square;
    const hitters = chess.attackers(sq, studentColorWB);
    if (hitters.length === 0) continue; // must be under attack
    // A pawn hit only by a pawn is a lever, not a piece bearing down on it.
    if (c.type === 'p' && hitters.every((h) => chess.get(h)?.type === 'p')) continue;
    // A pawn on its home rank by its king is the king's normal cover; the
    // lesson is a pawn that has left it and leans on the king alone.
    if (c.type === 'p' && (sq[1] === (enemy === 'w' ? '2' : '7') || chess.attackers(sq, enemy).some((d) => chess.get(d)?.type !== 'k'))) continue;
    const defenders = chess.attackers(sq, enemy);
    if (defenders.length === 0) continue; // that's just hanging — a different lesson
    const allRoyal = defenders.every((d) => { const t = chess.get(d)?.type; return t === 'k' || t === 'q'; });
    if (allRoyal) {
      // Name EVERY royal guard — the Opera d8 rook was guarded by king AND
      // queen, and "guarded only by the king" was a false board claim
      // (scrutiny 2026-07-21). One royal → name it; both → name both.
      const types = new Set(defenders.map((d) => chess.get(d)?.type));
      const guard = types.size === 2 ? 'king and queen' : types.has('q') ? 'queen' : 'king';
      return `their ${PIECE_NOUN[c.type]} on ${sq} is guarded only by the ${guard} — and the king and queen are the worst defenders, because the moment you hit the guard the ${c.type === 'p' ? 'pawn' : 'piece'} drops`;
    }
  }
  return null;
}

/** M20 — a student rook that has reached the SEVENTH rank ("pigs on the seventh"). */
export function rookOnSeventh(fen: string, studentColorWB: Color): string | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const rank = studentColorWB === 'w' ? '7' : '2';
  const rook = cells(chess).find((c) => c.type === 'r' && c.color === studentColorWB && c.square[1] === rank);
  if (!rook) return null;
  // What the rook does there, read off the board (Danya, rooks on the seventh
  // revisited #0: "chewing through the pawns" with no pawns on the board).
  const enemy: Color = studentColorWB === 'w' ? 'b' : 'w';
  const pawns = cells(chess).filter((c) => c.type === 'p' && c.color === enemy && c.square[1] === rank).map((c) => c.square);
  const king = cells(chess).find((c) => c.type === 'k' && c.color === enemy);
  const pinned = !!king && king.square[1] === (studentColorWB === 'w' ? '8' : '1');
  if (pawns.length > 0) return `your rook has reached the seventh on ${rook.square}, where it eats ${pawns.length === 1 ? `their pawn on ${pawns[0]}` : 'their pawns along the rank'}${pinned ? ' and shuts their king in' : ''}`;
  return pinned ? `your rook has reached the seventh on ${rook.square} — it keeps their king shut in on the back rank` : null;
}

/**
 * M8/M32 — a BAD enemy bishop: hemmed in by its OWN pawns fixed on its colour, so
 * it has little scope. Requires ≥4 enemy pawns on the bishop's colour AND the
 * bishop itself has ≤2 squares (genuinely bad, not just theoretically).
 */
export function badEnemyBishop(fen: string, studentColorWB: Color): string | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  // Past the opening only — an UNDEVELOPED starting bishop has 0 squares and 4
  // same-colour pawns too, but it isn't "bad", just not out yet (the false
  // positive the diagnostic caught at moves 2-9).
  const fullmove = Number(fen.split(' ')[5] ?? '0');
  if (fullmove < 12) return null;
  const enemy: Color = studentColorWB === 'w' ? 'b' : 'w';
  const all = cells(chess);
  for (const c of all) {
    if (c.type !== 'b' || c.color !== enemy) continue;
    // A bishop still on its home square is undeveloped, not bad.
    if ((enemy === 'w' && (c.square === 'c1' || c.square === 'f1')) || (enemy === 'b' && (c.square === 'c8' || c.square === 'f8'))) continue;
    const light = isLight(c.square);
    const ownPawnsSameColour = all.filter((p) => p.type === 'p' && p.color === enemy && isLight(p.square) === light).length;
    if (ownPawnsSameColour < 4) continue;
    // The forward rays, not the mobility count (D-1 — one bad-bishop computer).
    if (!bishopHemmedByOwnPawns(chess, c.square as Square, enemy)) continue;
    return `their bishop on ${c.square} is a bad piece — hemmed in behind its own pawns on the same colour, with almost nowhere to go`;
  }
  return null;
}



/** Is this piece pinned to its own king (so its immobility is the pin's doing)? */

/**
 * M14/M23 — a student PASSED pawn is a trump that must be pushed; and if the enemy
 * has a knight, remember knights are poor at stopping a runner. Reports the passer +
 * the push cue (+ the knight note when it applies).
 */
export function passedPawnPush(fen: string, studentColorWB: Color, passedSquare: string | null): string | null {
  if (!passedSquare) return null;
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const enemy: Color = studentColorWB === 'w' ? 'b' : 'w';
  // The note names THEIR knight as the blocker, so a knight must actually be
  // standing on the runner's path or guarding a square on it — owning a knight
  // somewhere else on the board is not blocking anything (walk 5, R11).
  const file = passedSquare[0];
  const rank = Number(passedSquare[1]);
  const step = studentColorWB === 'w' ? 1 : -1;
  const path: string[] = [];
  for (let r = rank + step; r >= 1 && r <= 8; r += step) path.push(`${file}${r}`);
  const knightOnPath = cells(chess).some((c) => {
    if (c.type !== 'n' || c.color !== enemy) return false;
    if (path.includes(c.square)) return true;
    const f = c.square.charCodeAt(0);
    const rk = Number(c.square[1]);
    return [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].some(([df, dr]) =>
      path.includes(`${String.fromCharCode(f + df)}${rk + dr}`));
  });
  const knightNote = knightOnPath ? ', and their knight is a poor blocker' : '';
  // A RUNNER THAT CANNOT RUN IS NOT TOLD TO RUN (Danya have-check 2026-11-19:
  // "passed pawns are meant to be pushed" beside a race the other side wins,
  // and on pawns a king collects). Their king taking it, a next square they
  // win, or their passer queening first: no push cue.
  if (kingCatchesPasser(chess, passedSquare, studentColorWB, 'now') === true) return null;
  const race = detectPlanRace(fen, studentColorWB);
  if (race?.kind === 'passer-race' && race.yourPawn === passedSquare && !race.youQueenFirst) return null;
  const front = path[0];
  if (front) {
    const turned = withMover(new Chess(fen).fen(), studentColorWB);
    if (!turned) return null;
    try {
      const b = new Chess(turned);
      b.move({ from: passedSquare as Square, to: front as Square, promotion: 'q' });
      if (legalSeeGainOn(b, front as Square) > 0) return null;
    } catch { return null; }
  }
  // The push said with its count: how far it has to go is why it matters now.
  const pushes = pushesToPromote(chess, passedSquare, studentColorWB);
  return `your passed pawn on ${passedSquare} is ${countWord(pushes)} push${pushes === 1 ? '' : 'es'} from queening — push it${knightNote}`;
}


/**
 * REVIEW DEEPEST LOOK-AHEAD (David 2026-07-26 — the Review-register peer of the
 * live `speakDeepestLookahead`). The live narration surfaces speak the deepest
 * foresight present-tense ("you've got a fork coming"); Review is RETROSPECTIVE
 * and works from the engine's stored best move (it has no per-ply PV/topLines),
 * so this walks the best move ONE ply forward and names the COMBINATION it sets
 * up — the shot that was on the board — phrased in review's past-facing voice.
 *
 * Reuses the shared `detectNewThreat` null-move scanner (no engine, no PV): play
 * `bestMoveUci`, then ask what NEW threat that move creates for the mover. Gated
 * to FORK / MATE only — a plain winning capture is already covered by the
 * flagged-move better-move teaching (`explainBestMoveGrounded`), so restricting
 * to the multi-target combinations keeps this ADDITIVE, never a duplicate. G0:
 * every square/piece is computed; the voice only phrases it. Null when the best
 * move sets up nothing forcing (empty > generic).
 */
export function buildReviewDeepestLookahead(
  fenBefore: string,
  bestMoveUci: string | null,
  moverColorWB: 'w' | 'b',
  /** The move the student ACTUALLY played at this ply, in SAN. Required — a
   *  caller that cannot say what was played must pass `null` deliberately.
   *  See the found-it guard below for why this is not optional. */
  playedSan: string | null,
): string | null {
  const shot = scanBestMoveShot(fenBefore, bestMoveUci, moverColorWB, playedSan);
  if (!shot) return null;
  return shot.threat.kind === 'mate'
    ? `Look deeper — ${shot.san} was the shot: it forces mate. That's the kind of idea to hunt a move ahead.`
    : `Look deeper — ${shot.san} was the shot: it ${shot.threat.detail}. That's the fork to spot a move ahead.`;
}

/** The combination the engine's best move sets up, as the structured package —
 *  ONE scan serving BOTH registers.
 *
 *  Review says two different things about the same shot depending on whether the
 *  student found it: "that was the shot" when they played well and simply did not
 *  see the follow-up, and "here was the SIGNAL you could have read" when they
 *  erred. Those are two renderings of one computed fact, so they must not be two
 *  scans — a second detector is how the two registers drift into disagreeing
 *  about the same board. */
interface BestMoveShot {
  /** The best move in SAN, played from `fenBefore`. */
  san: string;
  /** The position AFTER the best move — the board the geometry describes. */
  fenAfter: string;
  threat: DetectedThreat;
}

function scanBestMoveShot(
  fenBefore: string,
  bestMoveUci: string | null,
  moverColorWB: 'w' | 'b',
  playedSan: string | null,
): BestMoveShot | null {
  if (!bestMoveUci || bestMoveUci.length < 4) return null;
  try {
    const chess = new Chess(fenBefore);
    const from = bestMoveUci.slice(0, 2);
    const to = bestMoveUci.slice(2, 4);
    const promotion = bestMoveUci.slice(4) || undefined;
    const mv = chess.move({ from, to, promotion });
    if (!mv) return null;
    // 🔒 THE STUDENT FOUND IT — SAY NOTHING (David 2026-09-16, read off the
    // shipped Alapin review at ply 32). The caller's gate is
    // classification ∈ {null, book, good}, and PLAYING THE ENGINE'S BEST MOVE
    // classifies as `good` — so this beat fired on moves the student had just
    // made and told them to hunt for it a move ahead. Worse, the played move's
    // own threat is already narrated present-tense one clause earlier, so the
    // student heard the same fork twice: once true, once as a miss they never
    // made. `playedSan` is a REQUIRED parameter rather than an optional so a
    // future caller fails to compile instead of silently reopening this.
    // Compared by COORDINATES, never by SAN string: the same move renders as
    // `Nxd4` or `Nexd4` depending on whether a second knight can reach the
    // square, so a string compare silently stops matching the moment a position
    // needs disambiguation — a guard that fails open is worse than none.
    if (playedSan !== null) {
      try {
        const probe = new Chess(fenBefore);
        const pm = probe.move(playedSan);
        if (pm && pm.from === mv.from && pm.to === mv.to
          && (pm.promotion ?? null) === (mv.promotion ?? null)) return null;
      } catch { /* an unparseable played SAN must never silence a real beat */ }
    }
    const fenAfter = chess.fen();
    const threat = detectNewThreat(fenBefore, fenAfter, moverColorWB);
    // Only the combinations — a bare capture is the better-move teaching's job.
    if (!threat || (threat.kind !== 'fork' && threat.kind !== 'mate')) return null;
    return { san: mv.san, fenAfter, threat };
  } catch {
    return null;
  }
}

/**
 * FORESIGHT AS A SKILL — "here was the signal" (David 2026-09-16, the teaching
 * audit's top gap: "Future moves, how to think, threat identification, that is
 * teaching").
 *
 * On a move the student got WRONG, review already says what the move was, why it
 * failed, what it conceded and what the better move was. Not one of those says
 * what was READABLE ON THE BOARD a move before the shot existed — and that is
 * the skill. Recovering from a mistake is not transferable; seeing the alignment
 * that makes the tactic possible is.
 *
 * The geometry computer for this already existed (`describeThreatRecognition`)
 * and had exactly one caller, the Learn spot-it drill, firing only on threats
 * AGAINST the student. This is the same computer at the other seat: the student
 * is the MOVER of the shot they missed, so every possessive flips (which is why
 * the seat is a required parameter there, not a default).
 *
 * The CALLER gates on whether this student actually needs the forcing-scan habit
 * — a student who reliably finds shots does not need to be told how to look for
 * them. Silence is a computed verdict, not an absence.
 */
export function buildMissedShotSignal(
  fenBefore: string,
  bestMoveUci: string | null,
  moverColorWB: 'w' | 'b',
  playedSan: string | null,
): string | null {
  const shot = scanBestMoveShot(fenBefore, bestMoveUci, moverColorWB, playedSan);
  if (!shot) return null;
  // ONLY THE ALIGNMENT, never the guard. The guard clause is usually CREATED by
  // the very move this sentence says predates it (see `forkAlignmentClause`), so
  // including it would make the beat contradict itself on the board it describes.
  // Mate keeps its silence for now: the honest mate signal is the king's flight
  // count at `fenBefore`, which is a computation that does not exist yet, and a
  // generic "a mating net was forming" teaches nothing (empty > generic).
  if (shot.threat.kind !== 'fork') return null;
  return `And the signal was there before ${shot.san} ever existed — ${forkAlignmentClause(shot.threat, 'their')}. Two pieces inside one attacker's reach is the shape to hunt.`;
}


/** Per-square legal-move counts for every piece of `color`, from ONE moves()
 *  enumeration (one Chess build) — far cheaper than a fresh Chess per piece. */

/**
 * THE "WHY NOT JUST TAKE?" TEACHER (David 2026-07-21, locked as the best-line
 * explanation standard: "The bishop on g5 is guarded by the h4-pawn. That's the
 * whole story… This needs to be the explanation on the best line moves!!").
 * When the line's chosen move IGNORES a tempting capture, explain concretely why
 * the grab fails — the student is staring at that capture, and the line makes no
 * sense to them until someone says why it's wrong. Fully computed (G0):
 *  • find the most tempting capture the mover DIDN'T play (victim worth >= 3);
 *  • SEE the exchange: a net loss >= 1 → "X falls to Y — you'd trade A for B";
 *  • an EVEN trade whose pawn-recapture rips open a file toward the mover's own
 *    king (the hxg5 pattern: recapturing pawn leaves file F, recapturer has a
 *    heavy piece on F, mover's king within a file of F) → say THAT.
 * Silence otherwise (empty > generic > invented) — a capture that simply wins is
 * not a temptation to warn about, and an even trade with no consequence is not
 * worth a clause.
 */
export function explainTemptingCapture(
  fen: string,
  chosenSan: string,
  /** WHO the mover is, for correct-seat speech (David 2026-07-21: "You realize
   *  it was white in this game..?" — the first version always said "your queen /
   *  your king", which reads from the WRONG SEAT whenever the line being walked
   *  is the opponent's; a review line's mover alternates every ply).
   *  'you' → the student is the mover (second person);
   *  'they' → the opponent is the mover (the student watches their reasoning);
   *  'neutral' → side names from the fen (theory dives — no seat at all). */
  perspective: 'you' | 'they' | 'neutral',
  /** The line being walked from `fen`, SAN, starting with `chosenSan`, or
   *  null. REQUIRED (WO-OUTCOME-01): "the line is picking the cheapest way to
   *  let the queen go" is an outcome, said only when this line takes it. */
  lineSans: readonly string[] | null,
  /** ONE CLAIM ONCE: the tempting captures already told in this lecture or
   *  line (by the capture itself, from-to and victim), or null for a one-off.
   *  REQUIRED, so a caller walking a line decides (review 2026-10-28: "Taking
   *  on h5 … trades your queen for a knight" on two steps in a row — the
   *  capture stayed on the board). */
  told: Set<string> | null,
): string | null {
  const key: { k: string | null } = { k: null };
  const text = temptingCaptureText(fen, chosenSan, perspective, lineSans, told, key);
  if (text && told && key.k) told.add(key.k);
  return text;
}

/** THE TEMPTING CAPTURE read once, no memory: its words and the capture it is
 *  about (from-to and victim), so the caller's own say-once ledger decides a
 *  repeat. The registry's `temptingCapture` reads this. */
export function temptingCaptureRead(
  fen: string,
  chosenSan: string,
  perspective: 'you' | 'they' | 'neutral',
  lineSans: readonly string[] | null,
): { text: string; key: string } | null {
  const key: { k: string | null } = { k: null };
  const text = temptingCaptureText(fen, chosenSan, perspective, lineSans, null, key);
  return text && key.k ? { text, key: key.k } : null;
}

function temptingCaptureText(
  fen: string,
  chosenSan: string,
  perspective: 'you' | 'they' | 'neutral',
  lineSans: readonly string[] | null,
  told: Set<string> | null,
  key: { k: string | null },
): string | null {
  try {
    const c = new Chess(fen);
    const mover = c.turn();
    const lineUci: string[] | null = lineSans ? [] : null;
    if (lineSans && lineUci) {
      const r = new Chess(fen);
      for (const san of lineSans) {
        let mv;
        try { mv = r.move(san); } catch { break; }
        if (!mv) break;
        lineUci.push(`${mv.from}${mv.to}${mv.promotion ?? ''}`);
      }
    }
    const caps = c.moves({ verbose: true }).filter((m) => m.captured && PIECE_VAL[m.captured] >= 3);
    if (caps.length === 0) return null;
    // The most tempting = highest victim value; prefer the queen grabbing (the
    // student's eye goes to the biggest piece that looks takable).
    caps.sort((a, b) => PIECE_VAL[b.captured as string] - PIECE_VAL[a.captured as string]);
    const t = caps[0];
    key.k = `${t.from}${t.to}${t.captured ?? ''}`;
    if (told?.has(key.k)) return null;
    const chosen = new Chess(fen).move(chosenSan);
    if (!chosen) return null;
    // The line TAKES the tempting victim — nothing to explain. Bail whether it
    // captures with the SAME piece OR a different one: "that's why the line
    // leaves it alone" while the line grabs that very square (with another
    // piece) was self-contradicting (board-awareness sweep, 2026-07-22).
    if (chosen.to === t.to && chosen.captured) return null;
    if (chosen.from === t.from && chosen.to === t.to) return null;
    const victimVal = PIECE_VAL[t.captured as string];
    const after = new Chess(fen);
    after.move(t.san);
    // Opponent's best exchange net on the landing square (their POV, pin-aware).
    const oppNet = legalSeeGainOn(after, t.to);
    const capturerNoun = PIECE_NOUN[t.piece];
    const victimNoun = PIECE_NOUN[t.captured as string];
    // THE TRAPPED-CAPTURER CASE (David 2026-07-21: "the trapped piece was the
    // queen!!!" — in his game Black's Qf6 was attacked by Bg5 with EVERY flight
    // square covered). When the piece that could take is itself TRAPPED, "the
    // line leaves it alone" is FALSE teaching: the exchange happens anyway, and
    // the line is just picking the cheapest version of losing the piece. Tell
    // the trapped-piece truth instead.
    if (t.piece === 'q' || t.piece === 'r') {
      // The trapped story is said only when the line really loses the piece;
      // a trapped capturer the line cannot prove lost makes this explanation
      // silent rather than false (WO-OUTCOME-01).
      const trapped = findTrappedPiece(fen, mover, lineUci);
      if (trapped && trapped.square === t.from) {
        const trapPoss = perspective === 'you' ? 'your' : perspective === 'they' ? 'their' : `${mover === 'w' ? 'White' : 'Black'}'s`;
        return `The real story: ${trapPoss} ${trapped.piece} on ${trapped.square} is trapped — attacked by the ${trapped.attackerPiece} on ${trapped.attackerSquare}, and every escape square is covered. The line isn't declining the ${victimNoun}. It's picking the cheapest way to let the ${trapped.piece} go.`;
      }
      if (trappedOnBoard(fen, mover)?.square === t.from) return null;
    }
    // Identify the cheapest recapturer for the prose ("the h-pawn takes back").
    const enemy: Color = mover === 'w' ? 'b' : 'w';
    const recapSquares = after.attackers(t.to, enemy);
    let recapNoun: string | null = null;
    let recapFrom: string | null = null;
    let best = Infinity;
    for (const s of recapSquares) {
      const p = after.get(s);
      if (p && PIECE_VAL[p.type] < best) { best = PIECE_VAL[p.type]; recapNoun = PIECE_NOUN[p.type]; recapFrom = s as string; }
    }
    // Seat-correct pronouns: the mover's possessive ("your"/"their"/"White's"),
    // and who the line belongs to in the closing clause.
    const moverName = mover === 'w' ? 'White' : 'Black';
    const moverPoss = perspective === 'you' ? 'your' : perspective === 'they' ? 'their' : `${moverName}'s`;
    const lineWhose = perspective === 'you' ? 'the line' : perspective === 'they' ? 'their line' : `${moverName}'s line`;
    if (oppNet - victimVal >= 1 && recapNoun && recapFrom) {
      // The grab LOSES material: guarded piece, bad trade.
      const notFree = perspective === 'they' ? 'is NOT free for them' : 'is NOT free';
      // ROTATED, never repeated (review audit 2026-10-28: the same frame three
      // times in one game) — keyed on the board, so a re-run says the same.
      return rotateStem([
        `Notice the ${victimNoun} on ${t.to} ${notFree} — it's guarded by the ${recapNoun} on ${recapFrom}, so ${t.san} just trades ${moverPoss} ${capturerNoun} for ${withArticle(victimNoun)}. That's why ${lineWhose} leaves it alone.`,
        `The ${victimNoun} on ${t.to} ${notFree}: the ${recapNoun} on ${recapFrom} guards it, and ${t.san} just trades ${moverPoss} ${capturerNoun} for ${withArticle(victimNoun)} — so ${lineWhose} passes it by.`,
        `Taking on ${t.to} only looks tempting: the ${recapNoun} on ${recapFrom} guards the ${victimNoun}, so it ${notFree}, and ${t.san} just trades ${moverPoss} ${capturerNoun} for ${withArticle(victimNoun)}.`,
      ], stemKeyOf(fen));
    }
    if (oppNet - victimVal === 0 && recapNoun === 'pawn' && recapFrom) {
      // EVEN trade — but does the pawn-recapture open a file at the mover's king?
      const sim = new Chess(after.fen());
      const recapMove = sim.moves({ verbose: true }).find((m) => m.from === recapFrom && m.to === t.to);
      if (recapMove) {
        sim.move(recapMove.san);
        const file = recapFrom[0];
        const board = sim.board().flat().filter((p): p is NonNullable<typeof p> => p !== null);
        const fileHasEnemyPawn = board.some((p) => p.type === 'p' && p.color === enemy && p.square[0] === file);
        const enemyHeavyOnFile = board.some((p) => (p.type === 'r' || p.type === 'q') && p.color === enemy && p.square[0] === file);
        const myKing = board.find((p) => p.type === 'k' && p.color === mover);
        const kingNear = myKing ? Math.abs(myKing.square.charCodeAt(0) - file.charCodeAt(0)) <= 1 : false;
        if (!fileHasEnemyPawn && enemyHeavyOnFile && kingNear) {
          const kingPoss = perspective === 'you' ? 'your king' : perspective === 'they' ? 'their own king' : `${moverName}'s own king`;
          const opener = perspective === 'you' ? 'their heavy piece' : 'a heavy piece';
          return `The trade ${t.san} looks natural, but after the ${recapNoun} takes back, the ${file}-file rips open — straight at ${kingPoss}, with ${opener} already sitting on it. ${openSentence(lineWhose)} keeps the tension instead.`;
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * NOTABLE-MOVE TEACHER (David 2026-07-21, IMG_4570: "Still too many moves passing
 * without narration, for both sides. I feel like Danya would have said something
 * about this ambitious pawn push"). Fires on moves that CHANGE THE GAME'S SHAPE
 * yet would otherwise pass silently — for EITHER side. Fully computed:
 *  • an AMBITIOUS WING PUSH — a flank pawn crossing into rank 4+ (mover's POV):
 *    names the space gained, the exact squares it no longer guards, and whether
 *    it's committal (own king uncastled or on that wing) or a storm (enemy king
 *    on that wing);
 *  • a CENTRAL BREAK — a d/e-pawn move that creates direct pawn contact.
 * Null on ordinary moves (empty > generic).
 */
export function describeNotableMove(fenBefore: string, san: string, moverIsStudent: boolean): string | null {
  try {
    const before = new Chess(fenBefore);
    const mv = before.move(san);
    if (!mv) return null;
    const mover = mv.color;
    const enemy: Color = mover === 'w' ? 'b' : 'w';
    const subj = moverIsStudent ? 'you' : 'your opponent';
    const poss = moverIsStudent ? 'your' : 'their';
    if (mv.piece !== 'p' || mv.captured) return null;
    const file = mv.to[0];
    const toRank = Number(mv.to[1]);
    const rankFromMoverPov = mover === 'w' ? toRank : 9 - toRank;
    const after = new Chess(fenBefore); after.move(san);
    const board = after.board().flat().filter((p): p is NonNullable<typeof p> => p !== null);

    // CENTRAL BREAK: d/e-pawn move that lands in direct contact with an enemy pawn.
    if ((file === 'd' || file === 'e') && rankFromMoverPov >= 4) {
      const dir = mover === 'w' ? 1 : -1;
      const contact = ['-1', '1'].some((df) => {
        const f = String.fromCharCode(file.charCodeAt(0) + Number(df));
        const sq = `${f}${toRank + dir}`;
        const p = board.find((x) => x.square === sq);
        return !!p && p.type === 'p' && p.color === enemy;
      });
      if (contact) {
        return `${subj === 'you' ? 'You strike' : 'Your opponent strikes'} in the centre with ${san} — the pawns are touching now, and every exchange here opens lines. Breaks like this are how the position's character gets decided.`;
      }
      return null;
    }

    // AMBITIOUS WING PUSH: flank pawn (a-c or f-h) reaching rank 4+ from the
    // mover's POV. Compute the squares the pawn used to guard and no longer does.
    const isWing = 'abc'.includes(file) || 'fgh'.includes(file);
    if (!isWing || rankFromMoverPov < 4) return null;
    const travelled = Math.abs(Number(mv.to[1]) - Number(mv.from[1]));
    if (travelled < 2 && rankFromMoverPov < 5) return null; // one quiet step, not yet ambitious
    const dir = mover === 'w' ? 1 : -1;
    const fromRank = Number(mv.from[1]);
    const weakened: string[] = [];
    for (const df of [-1, 1]) {
      const f = String.fromCharCode(file.charCodeAt(0) + df);
      if (f < 'a' || f > 'h') continue;
      const sq = `${f}${fromRank + dir}`;
      // Weakened if no other own pawn can still guard that square.
      const stillGuarded = board.some((p) => p.type === 'p' && p.color === mover
        && Math.abs(p.square.charCodeAt(0) - sq.charCodeAt(0)) === 1
        && Number(p.square[1]) + dir === Number(sq[1]));
      if (!stillGuarded) weakened.push(sq);
    }
    const wing = 'abc'.includes(file) ? 'queenside' : 'kingside';
    const myKing = board.find((p) => p.type === 'k' && p.color === mover);
    const theirKing = board.find((p) => p.type === 'k' && p.color === enemy);
    const kingWingOf = (sq: string | undefined): string | null => !sq ? null : ('abc'.includes(sq[0]) ? 'queenside' : 'fgh'.includes(sq[0]) ? 'kingside' : 'centre');
    const myWing = kingWingOf(myKing?.square);
    const theirWing = kingWingOf(theirKing?.square);
    const parts: string[] = [];
    parts.push(`${subj === 'you' ? 'You throw' : 'Your opponent throws'} the ${file}-pawn forward — an ambitious ${wing} push that grabs space`);
    if (theirWing === wing) parts.push(` and points a pawn storm at ${subj === 'you' ? 'their' : 'your'} king`);
    if (weakened.length) parts.push(`. The price: ${weakened.join(' and ')} ${weakened.length === 1 ? 'is' : 'are'} no longer guarded by a pawn — ${poss} own camp is looser behind it`);
    if (myWing === 'centre') parts.push(`, and ${poss} king is still in the middle, so it's a real commitment`);
    else if (myWing === wing) parts.push(`, and it's the wing ${poss} own king lives on — pushing those pawns thins the king's cover`);
    return `${parts.join('')}.`;
  } catch {
    return null;
  }
}

/**
 * SIMPLIFY-WHEN-AHEAD (David 2026-07-24, fABTn305 side-by-side — Danya on
 * 22…Qd4: "such a nice move… you're offering a queen trade"). When the student
 * is clearly AHEAD and their QUEEN move attacks the enemy queen (offering a
 * trade the opponent can take), name the strategic idea — trading down is how a
 * winning game gets finished. Board-verified (G0): the moved piece must be a
 * queen that, from its destination, actually attacks the enemy queen; fires
 * only when the eval says the student is ahead, so it never mislabels a
 * desperate trade as a simplification. Returns null otherwise.
 */
export function describeSimplifyingTrade(
  fenBefore: string,
  san: string,
  moverIsStudent: boolean,
  studentPovCp: number | null,
): string | null {
  if (!moverIsStudent || studentPovCp === null || studentPovCp < 150) return null;
  try {
    const before = new Chess(fenBefore);
    const mv = before.move(san.replace(/[?!]+$/, ''));
    if (!mv || mv.piece !== 'q') return null;
    const after = new Chess(fenBefore);
    after.move(san.replace(/[?!]+$/, ''));
    const enemy: Color = mv.color === 'w' ? 'b' : 'w';
    const enemyQueen = after.board().flat().find(
      (p): p is NonNullable<typeof p> => !!p && p.color === enemy && p.type === 'q',
    );
    if (!enemyQueen) return null;
    // The moved queen (now on mv.to) must attack the enemy queen's square.
    if (!after.attackers(enemyQueen.square, mv.color).includes(mv.to)) return null;
    return "You're offering a queen trade — and when you're ahead, every trade takes you a step closer to the win";
  } catch {
    return null;
  }
}

/**
 * TRADE-CONSEQUENCE (David 2026-07-24, "complete the package"): a bare capture
 * that's an even TRADE handed the warmer nothing but "captures the bishop", so
 * it padded the vacuum with fluff. Give it the real idea instead: when the
 * student is clearly AHEAD, every trade is progress (simplify the won game);
 * board-verified it's actually a roughly-even trade (SEE ~ 0), not a win or a
 * sac, and the eval confirms the student is ahead. Meant to fire ONCE or twice
 * per game (the caller dedups), the way a coach notes the plan, not every swap.
 */
export function describeTradeConsequence(
  fenBefore: string,
  san: string,
  moverIsStudent: boolean,
  studentPovCp: number | null,
): string | null {
  if (studentPovCp === null || studentPovCp < 150) return null;
  try {
    const before = new Chess(fenBefore);
    const mv = before.move(san.replace(/[?!]+$/, ''));
    if (!mv || !mv.captured) return null;
    // Signed, pin-aware net for the mover: what they grabbed minus the
    // opponent's LEGAL recapture (geometric seeGain counted pinned recapturers,
    // mislabelling a real swing as an even trade or vice-versa — 2026-09-13).
    let gain = 0;
    try { gain = (PIECE_VAL[mv.captured] ?? 0) - legalSeeGainOn(before, mv.to); } catch { gain = 0; }
    if (Math.abs(gain) >= 2) return null; // a real material swing isn't a "trade"
    return moverIsStudent
      ? 'another pair comes off — and with your extra material, every trade is one step closer to the win'
      : "they simplify, but each trade only sharpens your extra-material edge — that's exactly what you want when you're ahead";
  } catch {
    return null;
  }
}

/**
 * CONCESSION TEACHER (David 2026-07-21, IMG_4571: "What serious positional
 * concessions have been made? What are the ramifications of this move?"). For a
 * flagged move, name the LASTING damage it caused — computed by diffing the
 * position before/after from the mover's side:
 *  • king-shield pawns lost or advanced (the king's cover thinned);
 *  • a new enemy PASSED pawn granted;
 *  • the mover's pawn islands increasing (structure splintered);
 *  • squares the moved pawn used to guard, now permanently unguardable.
 * Returns a compact clause or null when no structural concession shows.
 */
export function describeConcessions(fenBefore: string, san: string, moverIsStudent: boolean): string | null {
  const parts = concessionParts(fenBefore, san, moverIsStudent);
  return parts ? `The lasting concession: ${andList(parts)}.` : null;
}

/** THE CONCESSIONS, one clause each (the king's cover thinned, a passed pawn
 *  handed over, the structure splintered) — the claims a caller may filter
 *  before saying them, never re-read off the sentence. Null when none shows. */
export function concessionParts(fenBefore: string, san: string, moverIsStudent: boolean): string[] | null {
  // NEVER MID-EXCHANGE (Learn walk g9, 2026-09-27): after …cxd5 the new pawn
  // on d5 looked isolated — then exd5 took it and the isolani was White's. A
  // capture they can take back leaves a structure that is still changing, so
  // there is no lasting concession to name yet.
  if (inFluxAfter(fenBefore, san)) return null;
  try {
    const b = new Chess(fenBefore);
    const mv = b.move(san);
    if (!mv) return null;
    const mover = mv.color;
    const enemy: Color = mover === 'w' ? 'b' : 'w';
    const poss = moverIsStudent ? 'your' : 'their';
    const before = new Chess(fenBefore);
    const after = new Chess(fenBefore); after.move(san);
    const sB = describeStructure(fenBefore);
    const sA = describeStructure(after.fen());
    const out: string[] = [];
    // King shield: pawns on the 3 files around the king, within 2 ranks in front.
    const shield = (chess: Chess, color: Color): number => {
      const all = chess.board().flat().filter((p): p is NonNullable<typeof p> => p !== null);
      const king = all.find((p) => p.type === 'k' && p.color === color);
      if (!king) return 0;
      const kf = king.square.charCodeAt(0); const kr = Number(king.square[1]);
      const dir = color === 'w' ? 1 : -1;
      return all.filter((p) => p.type === 'p' && p.color === color
        && Math.abs(p.square.charCodeAt(0) - kf) <= 1
        && (Number(p.square[1]) - kr) * dir >= 1 && (Number(p.square[1]) - kr) * dir <= 2).length;
    };
    const shieldB = shield(before, mover); const shieldA = shield(after, mover);
    // The shield only matters while their queen can use the gap (a rook
    // endgame king is meant to walk out — hand walk 2026-09-27).
    const foeQueen = after.board().flat().some((p) => p?.type === 'q' && p.color === enemy);
    // SAID LIKE A PERSON (prod Learn audit 2026-11-13: "your king's pawn cover
    // thinned (1 shield pawns down to 0)" was a count in brackets).
    if (foeQueen && shieldA < shieldB) out.push(shieldA === 0 ? `${poss} king has no pawn left in front of it` : `${poss} king has ${shieldB - shieldA === 1 ? 'one pawn' : `${shieldB - shieldA} pawns`} fewer in front of it`);
    if (sB && sA) {
      const passB = sB.pawns.passedPawns[enemy].length; const passA = sA.pawns.passedPawns[enemy].length;
      // FROM THE STUDENT'S SEAT (Learn walk 2026-10-01: "Their …f4: it hands
      // the opponent a passed pawn" — said to the student, who IS the opponent).
      if (passA > passB) out.push(`it hands ${moverIsStudent ? 'them' : 'you'} a passed pawn on ${sA.pawns.passedPawns[enemy].find((p) => !sB.pawns.passedPawns[enemy].includes(p)) ?? sA.pawns.passedPawns[enemy][0]}`);
      const isoB = sB.pawns.isolatedPawns[mover].length; const isoA = sA.pawns.isolatedPawns[mover].length;
      if (isoA > isoB) out.push(`${poss} pawn structure splinters — a new isolated pawn on ${sA.pawns.isolatedPawns[mover].find((p) => !sB.pawns.isolatedPawns[mover].includes(p)) ?? sA.pawns.isolatedPawns[mover][0]}`);
    }
    return out.length ? out : null;
  } catch {
    return null;
  }
}

/**
 * TRAPPED-PIECE DETECTOR (David 2026-07-21: "the trapped piece was the queen!!!"
 * — his position had Black's queen on f6 attacked by Bg5 with EVERY flight
 * square covered; the review talked about the bishop instead). Conservative,
 * fully computed: a rook or queen of `side` is TRAPPED when it is attacked AND
 * every legal move of that piece loses it:
 *  • a non-capture flight is unsafe if the destination is attacked by a CHEAPER
 *    enemy piece, or attacked at all while undefended;
 *  • a capture-flight is unsafe if the exchange loses material (SEE);
 * staying put must also lose (attacked by a cheaper piece, or attacked while
 * undefended). Equal-trade escapes (queen takes queen on a defended square)
 * count as ESCAPES — that's a trade, not a trap. Returns the trapped piece or
 * null. Minors are skipped (a trapped minor is usually just "wins a piece" —
 * the tactics layer covers it; R/Q traps are the story-level events).
 */

export function findTrappedPiece(
  fen: string,
  side: Color,
  /** The engine's line from `fen`, UCI, or null. REQUIRED (WO-OUTCOME-01):
   *  "trapped — it's coming off the board" is an outcome, so the piece is
   *  named only when this line takes it. No line, no claim. */
  lineUci: readonly string[] | null,
): { square: string; piece: string; attackerSquare: string; attackerPiece: string } | null {
  const t = trappedOnBoard(fen, side);
  return t && lineUci && lineTakesPiece(fen, t.square, lineUci) ? t : null;
}

/** The board fact behind "trapped": a rook or queen attacked with no safe
 *  square. Not an outcome — callers that cannot prove the capture use it only
 *  to stay SILENT, never to say the piece is lost. */
export function trappedOnBoard(
  fen: string,
  side: Color,
): { square: string; piece: string; attackerSquare: string; attackerPiece: string } | null {
  // The rook or queen of `side` that is trapped — the one trapped-piece
  // computer (`trappedPiece.trappedAt`) asked about each in turn.
  try {
    const chess = new Chess(fen);
    for (const c of cells(chess)) {
      if (c.color !== side || (c.type !== 'q' && c.type !== 'r')) continue;
      const t = trappedAt(fen, c.square);
      if (!t) continue;
      return { square: c.square, piece: PIECE_NOUN[c.type], attackerSquare: t.attackerSquare, attackerPiece: PIECE_NOUN[chess.get(t.attackerSquare as Square)?.type ?? 'p'] };
    }
    return null;
  } catch {
    return null;
  }
}
