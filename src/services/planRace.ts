import { Chess, type Move, type Square } from 'chess.js';
import { describeStructure } from './boardStructure';
import { legalSeeGainFor } from './positionReadingService';
import type { Proof } from './proof';
import { openSentence } from '../utils/openSentence';
import { countWord } from '../utils/andList';

type Color = 'w' | 'b';

/**
 * Rank distance to promotion (0 = about to queen). Lives HERE, not in
 * `boardPlan`, so the dependency runs one way: boardPlan → planRace →
 * boardStructure. It was boardPlan's private helper until the race needed the
 * same unit, and a second copy is exactly the drift this repo keeps paying for.
 */
export function stepsToPromote(square: string, color: Color): number {
  const rank = Number.parseInt(square[1] ?? '2', 10);
  return color === 'w' ? 8 - rank : rank - 1;
}

/**
 * THE REGISTER IS A REQUIRED PARAMETER, not a default (the identity-term rule —
 * same discipline as the seat on `describeThreatRecognition` and
 * `surfaceRegister` on `curatedBeatAt`). A race reads retrospectively in review
 * ("their pawn was a move faster") and present-tense in a live game ("their pawn
 * is a move faster"); a new caller must decide which, never inherit one.
 */
type RaceRegister = 'review' | 'live';

/**
 * WHY ONLY TWO KINDS RACE (2026-09-17). `deriveNextPlans` emits eight plan
 * kinds, and the obvious build — "count the tempi to each plan's key square" —
 * is WRONG. Only three kinds have a countable arrival at all (push the passer,
 * blockade the isolani, seize the file), and those three count in DIFFERENT
 * UNITS: pawn pushes, minor-piece hops, rook moves. Comparing them reports
 * "their plan is faster" when their plan is seizing a file, which is not a
 * terminal event at all — a confidently wrong number is worse than silence.
 *
 * A race is real only when both sides run the SAME plan kind toward the SAME
 * kind of terminal event:
 *  • both have a passed pawn      → a genuine race, unit = pushes to promotion;
 *  • both want the SAME open file → a collision, unit = rook moves to that file.
 * Everything else is silent (G4.5's "empty > generic" — silence is a computed
 * verdict here, not a cap).
 */
interface PasserRace {
  kind: 'passer-race';
  yourPawn: string;
  theirPawn: string;
  yourPushes: number;
  theirPushes: number;
  /** Whose move it is — half the arithmetic, and the half that decides a tie. */
  youMoveFirst: boolean;
  /** Who reaches the queening square first if nobody interferes. Moving first
   *  wins a tie, because your Nth move lands before their Nth. */
  youQueenFirst: boolean;
  /** Queens still on. A 3-vs-3 race is NOT what decides a sharp middlegame, so
   *  the race is a standing fact there and an instruction only once the board
   *  simplifies. `deriveNextPlans` gates its escort clause the same way — "the
   *  king joins the escort once the queens come off" — and phase-blind advice
   *  is the defect that rule was written for. */
  queensOn: boolean;
  /** Pure pawn ending only: the first new queen will cover the other pawn's
   *  queening square (Naroditsky, Pawn Races: "queen first, and if your queen
   *  covers their promotion square it never promotes"). Null when not read. */
  firstQueenCovers: boolean | null;
}

interface FileCollision {
  kind: 'file-collision';
  file: string;
  /** True when that side has a rook that can legally land on the file NOW. */
  yoursNow: boolean;
  theirsNow: boolean;
}

/**
 * THE ATTACK RACE ACROSS WINGS (batch 4). Kings castled on opposite wings, each
 * side storming the other's king with a pawn: the SAME plan kind (a pawn storm)
 * toward the SAME terminal event (the pawn touching the king's pawn cover, so a
 * file can open). Unit = pawn pushes until contact. Only RUNNING storm pawns
 * count (the square ahead is empty), and only pawns that have already left home
 * — a storm that has not started is not in the race.
 */
interface StormRace {
  kind: 'storm-race';
  yourPawn: string;
  theirPawn: string;
  /** Pushes until your storm pawn attacks a pawn of their king's cover. */
  yourPushes: number;
  theirPushes: number;
  youMoveFirst: boolean;
  /** You make contact first; moving first wins a tie. */
  youFirst: boolean;
  /** The wing YOUR storm runs on (their king's wing). */
  yourWing: 'kingside' | 'queenside';
  theirWing: 'kingside' | 'queenside';
}

type PlanRace = PasserRace | StormRace | FileCollision;

const STORM_FILES = 'abcdefgh';
/** The wing a king has castled to, read off the ONE king-wing fact
 *  (`describeStructure(fen).kings`), or null in the centre / off its back two
 *  ranks. Never a second definition of a king's wing. */
function castledWing(kings: { kingSquare: Record<Color, string>; kingWing: Record<Color, 'kingside' | 'queenside' | 'center'> }, color: Color): 'kingside' | 'queenside' | null {
  const wing = kings.kingWing[color];
  if (wing === 'center') return null;
  const rank = Number(kings.kingSquare[color][1]);
  return (color === 'w' ? rank <= 2 : rank >= 7) ? wing : null;
}

/** The fastest running storm pawn of `color` against a king on `wing`:
 *  pushes until it attacks one of the pawns that SHELTER that king (the king's
 *  file and its neighbours) — a pawn meeting the centre is not a storm on the
 *  king (OS-11 g2: White's f3 against Black's e5 read as "one push from your
 *  king's pawns"). Null when no advanced pawn can reach contact within four
 *  pushes. */
function stormRunner(chess: Chess, color: Color, wing: 'kingside' | 'queenside', enemyKingSq: string): { sq: string; pushes: number } | null {
  const kf = STORM_FILES.indexOf(enemyKingSq[0]);
  const shelter = (ff: number): boolean => Math.abs(ff - kf) <= 1;
  const files = wing === 'kingside' ? 'fgh' : 'abc';
  const d = color === 'w' ? 1 : -1;
  const home = color === 'w' ? 2 : 7;
  const enemy: Color = color === 'w' ? 'b' : 'w';
  let best: { sq: string; pushes: number } | null = null;
  for (const cell of chess.board().flat()) {
    if (!cell || cell.type !== 'p' || cell.color !== color || !files.includes(cell.square[0])) continue;
    const f = STORM_FILES.indexOf(cell.square[0]);
    const r0 = Number(cell.square[1]);
    if (r0 === home) continue;   // the storm has not started with this pawn
    for (let n = 0; n <= 4; n += 1) {
      const r = r0 + n * d;
      if (r < 1 || r > 8) break;
      if (n > 0 && chess.get(`${cell.square[0]}${r}` as Square)) break;   // blocked: not running
      const hits = [f - 1, f + 1].some((ff) => {
        if (ff < 0 || ff > 7 || !shelter(ff)) return false;
        const p = chess.get(`${STORM_FILES[ff]}${r + d}` as Square);
        return !!p && p.type === 'p' && p.color === enemy;
      });
      if (hits) {
        if (!best || n < best.pushes) best = { sq: cell.square, pushes: n };
        break;
      }
    }
  }
  return best;
}

function detectStormRace(chess: Chess, studentColor: Color): StormRace | null {
  const opp: Color = studentColor === 'w' ? 'b' : 'w';
  const s = describeStructure(chess.fen());
  if (!s) return null;
  const myKing = castledWing(s.kings, studentColor);
  const theirKing = castledWing(s.kings, opp);
  if (!myKing || !theirKing || myKing === theirKing) return null;
  if (chess.inCheck()) return null;
  // A storm is an attack on a king; with the queens off the kings walk into
  // play instead (Alekhine walk 2026-10-19: "both kings face a pawn storm" in a
  // queenless ending).
  if (!chess.board().flat().some((p) => p?.type === 'q')) return null;
  const mine = stormRunner(chess, studentColor, theirKing, s.kings.kingSquare[opp]);
  const theirs = stormRunner(chess, opp, myKing, s.kings.kingSquare[studentColor]);
  if (!mine || !theirs) return null;
  const youMoveFirst = chess.turn() === studentColor;
  return {
    kind: 'storm-race',
    yourPawn: mine.sq,
    theirPawn: theirs.sq,
    yourPushes: mine.pushes,
    theirPushes: theirs.pushes,
    youMoveFirst,
    youFirst: youMoveFirst ? mine.pushes <= theirs.pushes : mine.pushes < theirs.pushes,
    yourWing: theirKing,
    theirWing: myKing,
  };
}

/**
 * Pushes (not ranks) to the promotion square. A pawn still on its start rank
 * with two empty squares ahead saves a tempo with the double step — counting
 * ranks there would hand the student a race they are actually winning.
 */
export function pushesToPromote(chess: Chess, square: string, color: Color): number {
  const steps = stepsToPromote(square, color);
  const file = square[0];
  const rank = Number.parseInt(square[1] ?? '2', 10);
  const onStart = color === 'w' ? rank === 2 : rank === 7;
  if (!onStart) return steps;
  const d = color === 'w' ? 1 : -1;
  const one = `${file}${rank + d}`;
  const two = `${file}${rank + 2 * d}`;
  const clear = !chess.get(one as Square) && !chess.get(two as Square);
  return clear ? steps - 1 : steps;
}

/**
 * The fastest RUNNING passer of a side — the one that actually sets the pace.
 *
 * "Running" means the square in front is empty. A blockaded passer is NOT in a
 * race, it is stuck, and counting its rank distance produces the exact lie this
 * computer exists to kill: the first draft reported a pawn on a2 with an enemy
 * knight on a3 as "6 pushes from queening" when it could not legally move at
 * all. A side whose only passer is blockaded has no runner here, and the
 * teaching for it already exists — `structurePlan` says dislodge the blockader.
 */
/**
 * THE RULE OF THE SQUARE, said as captures: does the enemy king take this
 * passer (or its new queen) before it is safe? After the pawn's j-th push it
 * stands on s_j; the king has had j moves (j+1 when it moves first), so it
 * catches the pawn when it is within that many king steps of some s_j that
 * the pawn's own king does not guard. A pawn ending's arithmetic — with other
 * pieces on, they can interfere either way, so it answers only with none.
 * (Danya, beginner chess strategy #6: "Black's king is too far away to stop
 * the d-pawn"; the race said Black's own c3 runner won, with White's king
 * taking it on c2.)
 */
export function kingCatchesPasser(chess: Chess, square: string, color: Color, reach: 'square' | 'now' = 'square'): boolean | null {
  if (chess.board().flat().some((c) => !!c && c.type !== 'k' && c.type !== 'p')) return null;
  const enemy: Color = color === 'w' ? 'b' : 'w';
  const kingSq = (c: Color): string | null => chess.board().flat().find((x) => !!x && x.type === 'k' && x.color === c)?.square ?? null;
  const theirKing = kingSq(enemy);
  const ownKing = kingSq(color);
  if (!theirKing) return false;
  const dist = (a: string, b: string): number => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b[1])));
  const pushes = pushesToPromote(chess, square, color);
  const kingFirst = chess.turn() === enemy;
  const step = color === 'w' ? 1 : -1;
  const promoRank = color === 'w' ? 8 : 1;
  // 'now': the king takes it on its very next move — the pawn is lost, and
  // no tempo spent elsewhere changes that. 'square': the whole rule.
  const last = reach === 'now' ? (kingFirst ? 0 : 1) : pushes;
  for (let j = 0; j <= Math.min(last, pushes); j += 1) {
    if (j === 0 && !kingFirst) continue;
    // A double step skips its first square; the count is in pushes, so read
    // the rank from the promotion square back.
    const rank = j === pushes ? promoRank : promoRank - step * (pushes - j);
    const sj = `${square[0]}${rank}`;
    if (ownKing && dist(ownKing, sj) <= 1) continue;
    if (dist(theirKing, sj) <= (reach === 'now' ? 1 : j + (kingFirst ? 1 : 0))) return true;
  }
  return false;
}

function fastestRunner(chess: Chess, squares: readonly string[], color: Color): { sq: string; pushes: number } | null {
  let best: { sq: string; pushes: number } | null = null;
  const d = color === 'w' ? 1 : -1;
  for (const sq of squares) {
    const front = `${sq[0]}${Number.parseInt(sq[1] ?? '2', 10) + d}`;
    if (chess.get(front as Square)) continue; // blockaded — not running
    if (kingCatchesPasser(chess, sq, color, 'now') === true) continue; // the king takes it — not running
    const pushes = pushesToPromote(chess, sq, color);
    if (!best || pushes < best.pushes) best = { sq, pushes };
  }
  return best;
}

/** Can this side put a rook on that file with one legal move? */
function rookReachesFileNow(fen: string, file: string, color: Color): boolean {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return false; }
  // Ask the board from that side's perspective, whoever is actually to move.
  const parts = fen.split(' ');
  if (parts[1] !== color) {
    parts[1] = color;
    parts[3] = '-'; // an en-passant square belongs to the other side's last move
    try { chess = new Chess(parts.join(' ')); } catch { return false; }
  }
  for (const mv of chess.moves({ verbose: true })) {
    if (mv.piece === 'r' && mv.to[0] === file) return true;
  }
  return false;
}

/**
 * Would a rook on this open file have a job for `color`? "Open" here counts
 * PAWNS only, so a file can be open and still be blocked by the side's own
 * piece — on 7…Bg4 the c-file was open and his own knight stood on c6, so a
 * rook on c8 would have seen nothing. The file is worth taking when the side's
 * own pieces are off it AND it then bears on something: an enemy unit along
 * it, or a clear run into their camp (their back rank or the rank in front of
 * it empty, so the rook lands behind their position).
 */
function fileIsWorthTaking(board: Chess, file: string, color: Color): boolean {
  const enemy: Color = color === 'w' ? 'b' : 'w';
  let target = false;
  for (let r = 1; r <= 8; r += 1) {
    const at = board.get(`${file}${r}` as Square);
    if (!at) continue;
    if (at.color === color) return false; // its own piece is in the way
    target = true;
  }
  if (target) return true;
  const back = enemy === 'w' ? [1, 2] : [8, 7];
  return back.some((r) => !board.get(`${file}${r}` as Square));
}

/**
 * THE RACE, or null. Computed from the board (G0) for BOTH seats, and stated
 * only when the two sides are genuinely running the same kind of plan.
 */
/** Does a queen on `from` see `to` along an open file, rank or diagonal? */
function queenSees(b: Chess, from: string, to: string): boolean {
  const df = to.charCodeAt(0) - from.charCodeAt(0);
  const dr = Number(to[1]) - Number(from[1]);
  if (!(df === 0 || dr === 0 || Math.abs(df) === Math.abs(dr)) || (df === 0 && dr === 0)) return false;
  const sf = Math.sign(df); const sr = Math.sign(dr);
  for (let f = from.charCodeAt(0) + sf, r = Number(from[1]) + sr; f !== to.charCodeAt(0) || r !== Number(to[1]); f += sf, r += sr) {
    if (b.get(`${String.fromCharCode(f)}${r}` as Square)) return false;
  }
  return true;
}

/** THE FIRST QUEEN, ON ARRIVAL — in a pure pawn ending, does the new queen
 *  cover the slower pawn's queening square (with that pawn where it will be
 *  when the queen lands)? Kings and pawns only; anything else returns null. */
function queenCovers(chess: Chess, race: PasserRace, studentColor: Color): boolean | null {
  if (chess.board().flat().some((c) => !!c && c.type !== 'k' && c.type !== 'p')) return null;
  const winner: Color = race.youQueenFirst ? studentColor : (studentColor === 'w' ? 'b' : 'w');
  const loser: Color = winner === 'w' ? 'b' : 'w';
  const wPawn = race.youQueenFirst ? race.yourPawn : race.theirPawn;
  const lPawn = race.youQueenFirst ? race.theirPawn : race.yourPawn;
  const wPushes = race.youQueenFirst ? race.yourPushes : race.theirPushes;
  const winnerFirst = chess.turn() === winner;
  const lDone = winnerFirst ? wPushes - 1 : wPushes;
  const dir = loser === 'w' ? 1 : -1;
  const lPromoRank = loser === 'w' ? 8 : 1;
  // Where the slower pawn stands when the queen lands (single steps; a start-
  // rank double step only brings it closer, so this never overstates cover).
  const lRank = Math.min(8, Math.max(1, Number(lPawn[1]) + dir * Math.max(0, lDone)));
  if (lRank === lPromoRank) return false;
  const promo = `${wPawn[0]}${winner === 'w' ? 8 : 1}`;
  const target = `${lPawn[0]}${lPromoRank}`;
  try {
    const b = new Chess(chess.fen());
    b.remove(wPawn as Square); b.remove(lPawn as Square);
    b.put({ type: 'p', color: loser }, `${lPawn[0]}${lRank}` as Square);
    b.put({ type: 'q', color: winner }, promo as Square);
    // THE QUEEN's line, not "attacked by anything": a king beside the square
    // is not the new queen covering it (pass-3 drills: "covers a8" with the
    // queen on g1 and only the king touching a8).
    return queenSees(b, promo, target);
  } catch { return null; }
}

export function detectPlanRace(fen: string, studentColor: Color): PlanRace | null {
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  const s = describeStructure(fen);
  if (!s) return null;
  const opp: Color = studentColor === 'w' ? 'b' : 'w';

  // 1. BOTH sides have a passed pawn — the classic race.
  const mine = fastestRunner(chess, s.pawns.passedPawns[studentColor], studentColor);
  const theirs = fastestRunner(chess, s.pawns.passedPawns[opp], opp);
  // A RACE COUNTS ONLY WHEN NO PIECE CAN STOP THE PAWNS (puzzle reads
  // 2026-11-20: "they get there first, so the endgame favours them" with a
  // queen, a rook and a bishop each on the board and the student winning):
  // kings and pawns, or — said as the race the queen trade would start —
  // queens alone beside them.
  const pieceCanStop = chess.board().flat().some((c) => !!c && c.type !== 'k' && c.type !== 'p' && c.type !== 'q');
  if (mine && theirs && !pieceCanStop) {
    const youMoveFirst = chess.turn() === studentColor;
    const queensOn = chess.board().flat().some((c) => !!c && c.type === 'q');
    const race: PasserRace = {
      kind: 'passer-race',
      queensOn,
      yourPawn: mine.sq,
      theirPawn: theirs.sq,
      yourPushes: mine.pushes,
      theirPushes: theirs.pushes,
      youMoveFirst,
      youQueenFirst: youMoveFirst
        ? mine.pushes <= theirs.pushes
        : mine.pushes < theirs.pushes,
      firstQueenCovers: null,
    };
    race.firstQueenCovers = queenCovers(chess, race, studentColor);
    return race;
  }

  // 2. Opposite-side castling, both storms running — the attack race.
  const storm = detectStormRace(chess, studentColor);
  if (storm) return storm;

  // 3. BOTH sides want the same open file — a collision, not a speed contest.
  //    Only a file NEITHER side's heavy pieces already hold is contested.
  const heavyFiles: Record<Color, Set<string>> = { w: new Set(), b: new Set() };
  const rookCount: Record<Color, number> = { w: 0, b: 0 };
  for (const cell of chess.board().flat()) {
    if (!cell) continue;
    if (cell.type === 'r' || cell.type === 'q') heavyFiles[cell.color].add(cell.square[0]);
    if (cell.type === 'r') rookCount[cell.color] += 1;
  }
  const myHeavy = heavyFiles[studentColor];
  const theirHeavy = heavyFiles[opp];
  // A side in CHECK has only its check answers to choose from, so "only their
  // rook could take it" is the check talking, not the file (review walk
  // 2026-10-01, game 2 ply 67: after Rb7+ the black rook on d8 could not go to
  // e8 only because the king had to move).
  if (rookCount[studentColor] > 0 && rookCount[opp] > 0 && !chess.inCheck()) {
    for (const file of s.pawns.openFiles) {
      if (myHeavy.has(file) || theirHeavy.has(file)) continue;
      const yoursNow = rookReachesFileNow(fen, file, studentColor);
      const theirsNow = rookReachesFileNow(fen, file, opp);
      // 🔒 A FILE IS CONTESTED ONLY WHEN A ROOK ON IT WOULD HAVE A JOB (review
      // walk of his own speedrun game, 2026-12-02, 7…Bg4 — a move that pins
      // the knight and is worth 0 cp). The turn ended "You both wanted the
      // open c-file and only your rook could take it — that was the moment to
      // claim it", on move seven, with both kings uncastled and the c-file
      // holding nothing but his own knight on c6. Every clause of it was
      // board-true and the PREMISE was invented: "both sides want it" was
      // asserted from nothing but an empty file both sides own a rook near,
      // so the instruction that follows was handed out untested (G4.5.3).
      // Seizing a file is a plan because the rook ARRIVES somewhere: it hits
      // something along the file, or it lands in their camp. So the side the
      // clause credits must have one of those; otherwise this is scenery and
      // the race is silent.
      const credited = yoursNow === theirsNow ? null : (yoursNow ? studentColor : opp);
      if (credited && !fileIsWorthTaking(chess, file, credited)) continue;
      return { kind: 'file-collision', file, yoursNow, theirsNow };
    }
  }

  return null;
}

/**
 * The spoken clause, or null. States the COUNTS and the consequence for the
 * slower side — never a verdict like "you lose that race": a middlegame piece
 * can still blockade, and overstating the why is its own defect (David
 * 2026-07-19: "be careful not to overstate the why").
 */
export function planRaceClause(
  fen: string,
  studentColor: Color,
  register: RaceRegister,
): string | null {
  const race = detectPlanRace(fen, studentColor);
  if (!race) return null;
  const past = register === 'review';

  if (race.kind === 'passer-race') {
    // Counts said as words (a person says "five pushes", never "5 pushes").
    const pushes = (n: number): string => `${countWord(n)} push${n === 1 ? '' : 'es'}`;
    const counts = past
      ? `both sides had a runner: yours on ${race.yourPawn} was ${pushes(race.yourPushes)} from queening, theirs on ${race.theirPawn} was ${countWord(race.theirPushes)}`
      : `both sides have a runner: yours on ${race.yourPawn} is ${pushes(race.yourPushes)} from queening, theirs on ${race.theirPawn} is ${countWord(race.theirPushes)}`;

    // A dead-level count is still a race — the MOVE decides it, and saying so
    // is the whole teaching. The first draft returned null here and threw away
    // the clearest case there is.
    const level = race.yourPushes === race.theirPushes;
    const tempoNote = level
      ? (race.youMoveFirst
        ? (past ? ', and the move was yours' : ", and the move is yours")
        : (past ? ', and the move was theirs' : ', and the move is theirs'))
      : '';

    // Never a verdict — "if nobody interferes". A middlegame piece can still
    // blockade or capture, so the arithmetic is a guide to the PLAN, not a
    // promise about the result (David 2026-07-19: don't overstate the why).
    // WITH QUEENS ON, the race is a standing fact, not a marching order. Read
    // at Fischer–Spassky move 27: both runners three away and the move White's,
    // but with queens and rooks on, "push, and make them be the one who stops to
    // defend" is an instruction into a sharp middlegame. The honest form names
    // what the race is WORTH and what unlocks it — which also teaches why you
    // would want the trade.
    const lesson = race.youQueenFirst
      ? (past
        ? (race.queensOn
          ? 'you would get there first once the queens came off — that race was the reason to trade into the endgame'
          : 'you would get there first if nobody interfered, so the race was yours to take — pushing beat stopping to defend')
        : (race.queensOn
          ? 'you get there first once the queens come off — that race is your reason to trade into the endgame, not to go pushing into the middlegame'
          : "you get there first if nobody interferes, so the race is yours — push, and make them be the one who stops to defend"))
      : (past
        ? (race.queensOn
          ? 'they would get there first, so the endgame was theirs — that race was the reason to keep the queens on and play for something else'
          : 'they would get there first, so racing lost it — theirs had to be stopped before yours could decide anything')
        : (race.queensOn
          ? 'they get there first, so the endgame favours them — keep the queens on and play for something else, or stop theirs before you trade'
          : "they get there first, so you can't just race — stop theirs before yours can decide anything"));
    // THE FIRST QUEEN, ON ARRIVAL (pure pawn ending): covering the other
    // queening square ends the race outright.
    const cover = race.firstQueenCovers
      ? (race.youQueenFirst
        ? (past ? ' — and your new queen would have covered their queening square, so theirs could never promote' : ' — and your new queen covers their queening square, so theirs never promotes')
        : (past ? ' — and their new queen would have covered your queening square' : ' — and their new queen covers your queening square, so yours never promotes'))
      : '';
    return `${counts}${tempoNote}. ${openSentence(lesson)}${cover}`;
  }

  if (race.kind === 'storm-race') {
    const w = ['no', 'one', 'two', 'three', 'four'];
    const n = (k: number): string => (k === 0 ? 'already touching' : `${w[k] ?? k} push${k === 1 ? '' : 'es'} from`);
    const counts = past
      ? `both kings faced a pawn storm: your pawn on ${race.yourPawn} was ${n(race.yourPushes)} their king's pawns, theirs on ${race.theirPawn} was ${n(race.theirPushes)} yours`
      : `both kings face a pawn storm: your pawn on ${race.yourPawn} is ${n(race.yourPushes)} their king's pawns, theirs on ${race.theirPawn} is ${n(race.theirPushes)} yours`;
    const tie = race.yourPushes === race.theirPushes
      ? (race.youMoveFirst ? (past ? ', and the move was yours' : ', and the move is yours') : (past ? ', and the move was theirs' : ', and the move is theirs'))
      : '';
    const lesson = race.youFirst
      ? (past
        ? `their ${race.theirWing} play was too slow — keeping your storm going was the plan`
        : `their ${race.theirWing} play is too slow — keep pushing on the ${race.yourWing}`)
      : (past
        ? `their storm arrived first — slowing it down came before pushing yours`
        : `their storm arrives first — slow it down before you push yours`);
    return `${counts}${tie}. ${openSentence(lesson)}`;
  }

  // File collision — silent unless exactly one side can take it this move,
  // because "you both want it" with neither able to move there teaches nothing.
  if (race.yoursNow === race.theirsNow) return null;
  // 🔒 NO UNTESTED REPROACH IN THE PAST FORM (review walk 2026-12-02, ply 26
  // — 13…Nxd4, which wins a pawn and threatens a fork). "that was the moment
  // to claim it" told him he should have played a rook move instead of the
  // best move on the board, and nothing here has the engine's answer to test
  // that against (G4.5.3: never hand out an instruction you have not tested).
  // The past form states the standing fact; the plan facet carries the
  // instruction, where it is ranked against everything else.
  return race.yoursNow
    ? (past
      ? `you both wanted the open ${race.file}-file, and only your rook could take it`
      : `you both want the open ${race.file}-file and only your rook can take it right now — claim it before they contest it`)
    : (past
      ? `you both wanted the open ${race.file}-file, but only their rook could take it — it was theirs first`
      : `you both want the open ${race.file}-file, but only their rook can take it right now — contest it or they own it`);
}

/**
 * THE FILE, TAKEN — the live half of the file collision, said AFTER the move
 * (never "claim it now", which would name the student's next move unearned).
 * Both sides wanted the same open file and the student's rook got there. Null
 * unless the move itself is the rook landing on the contested file.
 */
export function fileClaimed(fenBefore: string, san: string): { file: string; contested: boolean; text: string } | null {
  let chess: Chess;
  try { chess = new Chess(fenBefore); } catch { return null; }
  const mover = chess.turn();
  const race = detectPlanRace(fenBefore, mover);
  if (!race || race.kind !== 'file-collision' || !race.yoursNow) return null;
  let mv;
  try { mv = chess.move(san); } catch { return null; }
  if (mv.piece !== 'r' || mv.to[0] !== race.file) return null;
  const file = race.file;
  return {
    file,
    contested: race.theirsNow,
    text: race.theirsNow
      ? `You took the open ${file}-file first — their rook could have reached it too, so now they have to contest it.`
      : `You took the open ${file}-file before either of their rooks could reach it.`,
  };
}

/** THE RACE'S PROOF — the counts it rests on, read off the board (exact).
 *  The same `detectPlanRace` the clause speaks from; null when no race. */
export function planRaceProof(fen: string, studentColor: Color): Proof | null {
  const race = detectPlanRace(fen, studentColor);
  if (!race) return null;
  if (race.kind === 'passer-race') {
    const p = (n: number): string => `${n} push${n === 1 ? '' : 'es'}`;
    const counts = `your pawn on ${race.yourPawn} is ${p(race.yourPushes)} from queening, theirs on ${race.theirPawn} is ${p(race.theirPushes)}, and the move is ${race.youMoveFirst ? 'yours' : 'theirs'}`;
    return { kind: 'count', exact: true, short: `${race.yourPushes} pushes against ${race.theirPushes}`, full: counts, squares: [race.yourPawn, race.theirPawn] };
  }
  if (race.kind === 'storm-race') {
    const w = ['no', 'one', 'two', 'three', 'four'];
    const p = (n: number): string => `${w[n] ?? n} push${n === 1 ? '' : 'es'}`;
    return { kind: 'count', exact: true, short: `${p(race.yourPushes)} against ${p(race.theirPushes)}`, full: `your storm pawn on ${race.yourPawn} needs ${p(race.yourPushes)} to touch their king's pawns, theirs on ${race.theirPawn} needs ${p(race.theirPushes)}, and the move is ${race.youMoveFirst ? 'yours' : 'theirs'}`, squares: [race.yourPawn, race.theirPawn] };
  }
  const file = `the ${race.file}-file`;
  return { kind: 'squares', exact: true, short: file, full: `both sides want ${file}`, squares: [`${race.file}1`, `${race.file}8`] };
}

// ── THE OPPOSITE-WINGS RACE: THE ONE OWNER (OS-11 item 6a, 2026-10-20) ──────
// "The kings are on opposite wings, so it is a race" was SAID by four producers
// (openingStory's character beat, splitPosition, this file's storm clause and
// the review orientation) off three DEFINITIONS of the fact — g2 heard three of
// them in four moves. One claim now, keyed once a game: the character sentence
// IS the claim; the storm count, when both storms are running, is its proof,
// said with it and never as a second sentence later.

export const OPPOSITE_WINGS_CLAIM = 'race:opposite-wings';

export interface OppositeWingsRace {
  myWing: 'kingside' | 'queenside';
  theirWing: 'kingside' | 'queenside';
  storm: StormRace | null;
  text: string;
  squares: string[];
  proof: Proof;
}

/** How many pawns `color` owns on `wing` (the a–c files, or f–h). */
function stormPawns(chess: Chess, color: Color, wing: 'kingside' | 'queenside'): number {
  const files = wing === 'kingside' ? 'fgh' : 'abc';
  return chess.board().flat().filter((p) => p?.type === 'p' && p.color === color && files.includes(p.square[0])).length;
}

/** How many files `color` has pawns on, on `wing`. */
function stormFiles(chess: Chess, color: Color, wing: 'kingside' | 'queenside'): number {
  const files = wing === 'kingside' ? 'fgh' : 'abc';
  const on = new Set<string>();
  for (const p of chess.board().flat()) if (p?.type === 'p' && p.color === color && files.includes(p.square[0])) on.add(p.square[0]);
  return on.size;
}

/** Has a pawn of `color` on `wing` already reached the other side's third
 *  rank (the storm landed at the king)? */
function stormLanded(chess: Chess, color: Color, wing: 'kingside' | 'queenside'): boolean {
  const files = wing === 'kingside' ? 'fgh' : 'abc';
  const rank = color === 'w' ? '6' : '3';
  return chess.board().flat().some((p) => p?.type === 'p' && p.color === color && files.includes(p.square[0]) && p.square[1] === rank);
}

/** Kings castled on opposite wings with queens on: the race, and its count. */
export function oppositeWingsRace(fen: string, studentColor: Color, register: RaceRegister): OppositeWingsRace | null {
  const s = describeStructure(fen);
  if (!s || !s.material.queensOn) return null;
  const opp: Color = studentColor === 'w' ? 'b' : 'w';
  const myWing = castledWing(s.kings, studentColor);
  const theirWing = castledWing(s.kings, opp);
  if (!myWing || !theirWing || myWing === theirWing) return null;
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  // A RACE NEEDS PAWNS TO RACE WITH (readers' flags 2026-11-19, 14 boards:
  // "your pawns go after their king" with one pawn, or none, on that wing —
  // a piece attack, a mate). The claim says both sides' pawns go after the
  // other king, so each side owns two pawns on the other king's wing.
  if (stormPawns(chess, studentColor, theirWing) < 2 || stormPawns(chess, opp, myWing) < 2) return null;
  // A STORM IS PAWNS ON TWO FILES, NOT YET LANDED (Danya: "push the h- and
  // g-pawns"; the positional threat #0, where Black's only queenside pawns are
  // the doubled c-pawns of a "crippled pawn structure"; queen the supporting
  // actress #3, where the f6 pawn already sits at the king and "the queen and
  // pawn tandem" is an attack with pieces, not a race): each side's pawns on
  // the other king's wing stand on two files or more, and none of them is on
  // the other side's third rank already.
  if (stormFiles(chess, studentColor, theirWing) < 2 || stormFiles(chess, opp, myWing) < 2) return null;
  if (stormLanded(chess, studentColor, theirWing) || stormLanded(chess, opp, myWing)) return null;
  const storm = detectStormRace(chess, studentColor);
  const past = register === 'review';
  const kings = [s.kings.kingSquare[studentColor], s.kings.kingSquare[opp]];
  const base = past
    ? `The kings were on opposite wings, so it was a race: your pawns went after their king on the ${theirWing}, theirs came at yours on the ${myWing}, and a tempo mattered more than a pawn`
    : `The kings are on opposite wings, so it is a race: your pawns go after their king on the ${theirWing}, theirs come at yours on the ${myWing}, and a tempo matters more than a pawn`;
  // The count speaks only when the storm IS the race this board reads (a passer
  // race outranks it in `detectPlanRace`, and then this clause would be that).
  const counted = !!storm && detectPlanRace(fen, studentColor)?.kind === 'storm-race';
  const clause = counted ? planRaceClause(fen, studentColor, register) : null;
  const text = clause ? `${base}. ${openSentence(clause)}.` : `${base}.`;
  const proof: Proof = (counted ? planRaceProof(fen, studentColor) : null)
    ?? { kind: 'squares', exact: true, short: `kings on ${kings[0]} and ${kings[1]}`, full: `your king on ${kings[0]} and theirs on ${kings[1]}, on opposite wings`, squares: kings };
  return { myWing, theirWing, storm, text, squares: storm && counted ? [...kings, storm.yourPawn, storm.theirPawn] : kings, proof };
}

// ── THE MIRROR-STRUCTURE RACE: TWO PAWNS, ONE SQUARE (batch 1) ───────────────
// His "in this reversed King's Indian they never get time for …e5, so e5 is
// yours". The same rule as the races above: it is a race only when both sides
// run the SAME plan toward the SAME terminal event. Here the event is one
// square on one file that BOTH sides' pawns can step onto in one move — the
// first pawn there blocks the other for good, because a pawn cannot pass a
// pawn in front of it. Counted in one unit (moves until the push is safe), the
// side to move winning a tie. Anything not countable in that unit is silent.

interface PawnSquareRace {
  /** The contested square. */
  square: string;
  /** The student's push onto it and their push, SAN on each side's turn. */
  yourPush: string;
  theirPush: string;
  /** The student's supporting move, when one move is needed first; null when
   *  the push is safe now. */
  yourSupport: string | null;
  /** Moves before the push is safe: 0 now, 1 after one supporting move. */
  yourReady: 0 | 1;
  /** Their count; null = not within one move. */
  theirReady: 0 | 1 | null;
}

/** `fen` with `color` to move, or null when that board cannot exist (the other
 *  king would stand in check). */
function turnTo(fen: string, color: Color): Chess | null {
  const parts = fen.split(' ');
  parts[1] = color;
  parts[3] = '-';
  try {
    const c = new Chess(parts.join(' '));
    const other: Color = color === 'w' ? 'b' : 'w';
    const king = c.board().flat().find((x) => x && x.type === 'k' && x.color === other);
    if (king && c.attackers(king.square, color).length > 0) return null;
    return c;
  } catch { return null; }
}

/** The pushed pawn survives: the opponent wins nothing by the pin-aware
 *  exchange count on its square. */
function pawnSafeOn(board: Chess, square: string, owner: Color): boolean {
  return legalSeeGainFor(board.fen(), square as Square, owner === 'w' ? 'b' : 'w') <= 0;
}

/** Moves before `side`'s push onto `square` is safe: 0, 1 (with the support),
 *  or null. `board` must have `side` to move. */
function readyIn(board: Chess, side: Color, square: string, legal: readonly Move[]): { ready: 0 | 1; push: string; support: string | null } | null {
  const pushNow = legal.find((m) => m.piece === 'p' && m.to === square && !m.captured);
  if (!pushNow) return null;
  const after = new Chess(board.fen());
  after.move(pushNow.san);
  if (pawnSafeOn(after, square, side)) return { ready: 0, push: pushNow.san, support: null };
  const guards = board.attackers(square as Square, side).length;
  const scratch = new Chess(board.fen());
  for (const m of legal) {
    if (m.captured || m.piece === 'k' || m.san === pushNow.san || m.to === square) continue;
    // Cheap first (lift and place, no move generation): a support adds a guard.
    const piece = scratch.get(m.from);
    if (!piece || m.isEnPassant() || m.isKingsideCastle() || m.isQueensideCastle()) continue;
    scratch.remove(m.from);
    scratch.put(piece, m.to);
    const adds = scratch.attackers(square as Square, side).length > guards;
    scratch.remove(m.to);
    scratch.put(piece, m.from);
    if (!adds) continue;
    const b1 = new Chess(board.fen());
    b1.move(m.san);
    const again = turnTo(b1.fen(), side);
    if (!again) continue;
    const push = again.moves({ verbose: true }).find((x) => x.piece === 'p' && x.to === square && !x.captured);
    if (!push) continue;
    again.move(push.san);
    if (pawnSafeOn(again, square, side)) return { ready: 1, push: pushNow.san, support: m.san };
  }
  return null;
}

/** Every such race on the board (one per contested square). */
export function pawnSquareRaces(fen: string, student: Color): PawnSquareRace[] {
  const races: PawnSquareRace[] = [];
  let board: Chess;
  try { board = new Chess(fen); } catch { return races; }
  if (board.turn() !== student || board.inCheck()) return races;
  const them: Color = student === 'w' ? 'b' : 'w';
  const theirBoard = turnTo(fen, them);
  if (!theirBoard) return races;
  const mineLegal = board.moves({ verbose: true });
  const theirLegal = theirBoard.moves({ verbose: true });
  // The key advances: the fourth and fifth ranks, files c–f.
  for (const f of 'cdef') {
    for (let r = 4; r <= 5; r += 1) {
      const sq = `${f}${r}`;
      if (board.get(sq as Square)) continue;
      const theirPushLegal = theirLegal.some((m) => m.piece === 'p' && m.to === sq && !m.captured);
      if (!theirPushLegal) continue;
      const mine = readyIn(board, student, sq, mineLegal);
      if (!mine) continue;
      const theirs = readyIn(theirBoard, them, sq, theirLegal);
      const theirReady = theirs ? theirs.ready : null;
      // A RACE THE STUDENT IS AHEAD IN: their push is not safe within the
      // same number of moves. A dead-level race on move one ("both of you want
      // e5" after 1.e4) is every game's first move, not a lesson.
      // A tie is still a race the MOVE decides — but not in the first moves,
      // where "you get e5 first" is every game's opening.
      const fullmove = Number(fen.split(' ')[5] ?? 1);
      if (theirReady !== null && (theirReady < mine.ready || (theirReady === mine.ready && fullmove < 6))) continue;
      const theirPush = theirLegal.find((m) => m.piece === 'p' && m.to === sq && !m.captured)?.san ?? '';
      races.push({ square: sq, yourPush: mine.push, theirPush, yourSupport: mine.support, yourReady: mine.ready, theirReady });
    }
  }
  return races;
}

/** The race said BEFORE the move — where the move may be named, and only when
 *  the engine's move is the push or its support (never argue with the engine). */
export function pawnSquareRaceRead(fen: string, student: Color, bestSan: string | null): { text: string; squares: string[]; race: PawnSquareRace } | null {
  if (!bestSan) return null;
  const strip = (x: string): string => x.replace(/[+#]$/, '');
  const race = pawnSquareRaces(fen, student).find((r) => strip(bestSan) === strip(r.yourSupport ?? r.yourPush));
  if (!race) return null;
  const tp = student === 'w' ? `…${race.theirPush}` : race.theirPush;
  const theirs = race.theirReady === race.yourReady ? `their ${tp} is ready too, but the move is yours` : `their ${tp} isn't ready yet`;
  const text = race.yourSupport
    ? `Both of you want a pawn on ${race.square}, and the first one there keeps it. ${race.yourSupport} makes ${race.yourPush} safe. ${openSentence(theirs)}, so ${race.square} is yours.`
    : `Both of you want a pawn on ${race.square}, and the first one there keeps it. ${race.yourPush} is safe now. ${openSentence(theirs)}, so ${race.square} is yours.`;
  return { text, squares: [race.square], race };
}

/** The race WON — said after the student's pawn landed on the contested
 *  square first. Their pawn on that file can never reach it now. */
export function pawnSquareTaken(fenBefore: string, san: string, cpLoss: number): { text: string; squares: string[]; race: PawnSquareRace } | null {
  // Cheap first: only a quiet pawn push onto ranks four or five can win it.
  if (cpLoss >= 30 || !/^[c-f][45]$/.test(san.replace(/[+#]$/, ''))) return null;
  let board: Chess;
  try { board = new Chess(fenBefore); } catch { return null; }
  const race = pawnSquareRaces(fenBefore, board.turn()).find((r) => r.yourReady === 0 && r.yourPush.replace(/[+#]$/, '') === san.replace(/[+#]$/, ''));
  if (!race) return null;
  // The square is the move's own, named by the move already ("You go e5 …
  // Your pawn got to e5 first", the robotic counter 2026-11-17): said as
  // "there" (the human register: full name once, then "it").
  return {
    text: `Your pawn got there first, so their ${race.square[0]}-pawn can never reach it now: the square is yours.`,
    squares: [race.square],
    race,
  };
}

/** The race's proof — the contested square and the two pawns (exact). */
export function pawnSquareRaceProof(fen: string, race: PawnSquareRace): Proof | null {
  let board: Chess;
  try { board = new Chess(fen); } catch { return null; }
  const file = race.square[0];
  const pawns: string[] = [];
  for (let r = 1; r <= 8; r += 1) { const p = board.get(`${file}${r}` as Square); if (p && p.type === 'p') pawns.push(`${file}${r}`); }
  const full = race.yourSupport
    ? `${race.yourSupport} guards ${race.square}, then ${race.yourPush} lands safely. Their pawn cannot pass yours once it stands there`
    : `${race.yourPush} lands on ${race.square} safely now. Their pawn cannot pass yours once it stands there`;
  return { kind: 'squares', exact: true, short: `${race.square}, first`, full, squares: [race.square, ...pawns] };
}
