/**
 * reviewMoveTeaching — grounded per-move "why" for the post-game review WALK.
 *
 * The review walk used to say NOTHING on the student's good/book moves — only
 * a "Good" badge (David 2026-07-19 audit: "there is no coach narration"). This
 * fills that gap for the student's opening/early moves with a CONCRETE,
 * board-true note: what the move CONTROLS or the plan it serves — never a
 * restatement of the move ("develops the knight to f3" is banned; the student
 * saw the move — narration rules #2/#3/#6). Every claim is computed from
 * chess.js + boardStructure (G0/G3); nothing is LLM-invented, nothing is
 * overstated (David 2026-07-19: "don't state non-applicable reasons"). Returns
 * null when the position deserves silence (a quiet move with no nameable idea).
 *
 * REVIEW register (retrospective, the student's own game) — NOT the present-
 * tense Watch/Learn teaching voice. It states the idea the move served.
 */
import type { IdeaKind } from './ideaKind';
import { centreDistance, centreOffsets } from '../utils/centreDistance';
import { hasRook } from '../utils/hasRook';
import { Chess } from 'chess.js';
import { pawnHit } from './trappedPiece';
import { CENTRAL_SQUARES, CORE_CENTER, keyTargetSquares, kingZoneAmong, kingZoneClause } from './keySquares';
import type { Move } from 'chess.js';
import { describeStructure, newPawnWeaknesses, lockedPawnPairs } from './boardStructure';
import { sayIdea, type PhraseMemory } from '../utils/phraseMemory';
import { namedSquares, namedSquareParts } from './squareRole';
import { outpostKey } from './conceptKey';
import { kickBreaksPin, pawnKickNext, pinsAgainst } from './pawnKickNext';
import { computeMoveFundamentals } from './moveFundamentals';
import { andList, countWord } from '../utils/andList';
import { pieceRef } from './pieceRef';
import { actsFromItsSquare, exchangeEnd } from './material';
import { withMover } from '../utils/sideToMove';

// Q1 — OCCUPATION. A pawn reaching one of these has staked the centre.
const CENTER = new Set(CORE_CENTER);
const BROAD_CENTER = new Set(CENTRAL_SQUARES);
const FIANCHETTO = new Set(['b2', 'g2', 'b7', 'g7']);

type Sq = Parameters<Chess['get']>[0];

/** THE MOVE GOES AFTER THE ONLY GUARD of something the mover already hits —
 *  the fundamentals' `attack-defender` (squares: the move's square, the guard,
 *  what it guards), said once in full a lesson and referred to after. */
function guardPressure(
  fenBefore: string, mv: Move, after: Chess, moverIsStudent: boolean, phrases: PhraseMemory | null,
): { text: string; squares: string[] } | null {
  const job = computeMoveFundamentals(fenBefore, mv.san, mv.color === 'w' ? 'white' : 'black').find((f) => f.id === 'attack-defender');
  const [, guardSq, targetSq] = job?.squares ?? [];
  const guard = guardSq ? after.get(guardSq as Sq) : null;
  const target = targetSq ? after.get(targetSq as Sq) : null;
  if (!guard || !target) return null;
  const theirs = moverIsStudent ? 'their' : 'your';
  const piece = PIECE_NOUN[mv.piece];
  const g = `${theirs} ${PIECE_NOUN[guard.type]} on ${guardSq}`;
  const t = `${theirs} ${PIECE_NOUN[target.type]} on ${targetSq}`;
  return {
    text: sayIdea(phrases, `pressure-${guardSq}-${targetSq}`, [
      `${moverIsStudent ? 'Your' : 'Their'} ${piece} goes after ${g}, the only guard of ${t}.`,
      `${moverIsStudent ? 'Your' : 'Their'} ${piece} keeps going after ${g}, the guard of ${targetSq}.`,
      `${moverIsStudent ? 'Your' : 'Their'} ${piece} keeps the pressure on ${g}.`,
    ]),
    squares: [guardSq, targetSq],
  };
}

/** THE CENTRAL BREAK (P4: the Ruy's d4 — the written note says "after nine
 *  moves of preparation the central break lands … d4 and e5 collide"; the
 *  computed line said "it takes its share of the center"). A quiet central
 *  push that hits a pawn of theirs is the break, and the board says what the
 *  preparation bought: when they take, a pawn of yours takes back and two of
 *  your pawns stand in the center. Both halves are played out with chess.js. */
function centralBreak(chess: Chess, mv: Move, moverIsStudent: boolean): { text: string; squares: string[] } | null {
  const dir = mv.color === 'w' ? 1 : -1;
  const f = mv.to.charCodeAt(0);
  const r = Number(mv.to[1]) + dir;
  const hit = [f - 1, f + 1]
    .filter((c) => c >= 97 && c <= 104 && r >= 1 && r <= 8)
    .map((c) => `${String.fromCharCode(c)}${r}`)
    .find((sq) => { const p = chess.get(sq as Sq); return !!p && p.type === 'p' && p.color !== mv.color; });
  if (!hit) return null;
  const whose = moverIsStudent ? 'their' : 'your';
  const text = `Strikes at ${whose} pawn on ${hit} — the break in the center.`;
  // When they take: a pawn of the mover's takes back, and two of its pawns
  // stand in the center after.
  const board = new Chess(chess.fen());
  let take: Move | null = null;
  try { take = board.move({ from: hit as Sq, to: mv.to }); } catch { take = null; }
  if (!take) return { text, squares: [hit] };
  const back = board.moves({ verbose: true }).find((m) => m.piece === 'p' && m.to === mv.to && !!m.captured);
  if (!back) return { text, squares: [hit] };
  board.move(back.san);
  const center = [...CENTER].filter((sq) => { const p = board.get(sq as Sq); return !!p && p.type === 'p' && p.color === mv.color; });
  if (center.length < 2) return { text, squares: [hit] };
  const they = moverIsStudent ? 'they take' : 'you take';
  const own = moverIsStudent ? 'your' : 'their';
  const keep = moverIsStudent ? 'you keep' : 'they keep';
  return {
    text: `${text.slice(0, -1)}: if ${they}, ${own} ${back.from[0]}-pawn takes back and ${keep} two pawns in the center.`,
    squares: [hit, back.from],
  };
}

/** WHAT A FIANCHETTOED BISHOP AIMS AT (P4: the Ruy's …Bb7 — the written note
 *  says "bearing straight at e4 and the heart of White's center", the computed
 *  line only "takes aim along the long diagonal"). Walked down the long
 *  diagonal toward the other side: the first piece of theirs is the aim, past
 *  at most one piece of its own (the Dragon's …Bg7, behind the knight on f6,
 *  at the knight on d4). A pawn of its own in the way shuts the diagonal, and
 *  then the bishop is waiting for it to open (the Glek's Bg2, behind the knight
 *  on f3 and the pawn on e4). An empty diagonal names nothing. */
function longDiagonalRead(chess: Chess, from: string, color: 'w' | 'b', moverIsStudent: boolean): { text: string; squares: string[] } | null {
  const df = from[0] === 'b' ? 1 : -1;
  const dr = color === 'w' ? 1 : -1;
  const owner = moverIsStudent ? 'their' : 'your';
  const mine = moverIsStudent ? 'your' : 'their';
  /** Its own units in the way, in order from the bishop. */
  const own: Array<{ words: string; square: string }> = [];
  const waits = (): { text: string; squares: string[] } => ({
    // "they" is the opponent's word (the one perspective), never two pieces.
    text: `The bishop waits behind ${andList(own.map((o) => o.words))} — the long diagonal opens when ${own.length > 1 ? 'those two move' : 'it moves'}.`,
    squares: own.map((o) => o.square),
  });
  let f = from.charCodeAt(0) - 97 + df;
  let r = Number(from[1]) + dr;
  while (f >= 0 && f <= 7 && r >= 1 && r <= 8) {
    const sq = `${String.fromCharCode(97 + f)}${r}`;
    const p = chess.get(sq as Sq);
    if (p && p.color === color) {
      own.push({ words: `${mine} ${PIECE_NOUN[p.type]} on ${sq}`, square: sq });
      if (p.type === 'p' || own.length === 2) return waits();
    } else if (p) {
      const target = `${owner} ${PIECE_NOUN[p.type]} on ${sq}`;
      const behind = own[0];
      return {
        text: `The bishop takes aim along the long diagonal at ${behind ? `${target}, behind ${behind.words}` : target}.`,
        squares: behind ? [sq, behind.square] : [sq],
      };
    }
    f += df;
    r += dr;
  }
  return own.length ? waits() : null;
}
/** A central square the piece genuinely CONTROLS = empty or enemy-occupied.
 *  A square held by the mover's OWN pawn is defense, not "bearing down on" —
 *  excluding it avoids overstating (David 2026-07-19: no non-applicable
 *  reasons — don't say a blocked bishop "rakes toward" its own pawn). */
function controlsCentral(chess: Chess, s: string, mover: 'w' | 'b'): boolean {
  // Q2 — the centre, the standing holes AND the squares beside their king.
  // This read `CENTER` (four squares), which is why a knight hopping to g5 in
  // the Two Knights could not be said to bear down on f7.
  if (!keyTargetSquares(chess, mover === 'w' ? 'white' : 'black').includes(s)) return false;
  const occ = chess.get(s as Sq);
  return !occ || occ.color !== mover;
}

/** Central squares a knight on `sq` attacks (geometry) and genuinely controls
 *  (empty or enemy — not a square held by its own pawn). Board-true. */
function knightCentralTargets(chess: Chess, sq: string, mover: 'w' | 'b'): string[] {
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  const deltas = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  const out: string[] = [];
  for (const [df, dr] of deltas) {
    const nf = f + df;
    const nr = r + dr;
    if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
    const s = `${String.fromCharCode(97 + nf)}${nr + 1}`;
    if (controlsCentral(chess, s, mover)) out.push(s);
  }
  return out.sort();
}

/** Central squares a bishop on `sq` bears on, walking each diagonal until a
 *  piece blocks — only squares it genuinely controls (empty/enemy), and the
 *  ray stops at the first piece of either color. */
function bishopCentralTargets(chess: Chess, sq: string, mover: 'w' | 'b'): string[] {
  const f0 = sq.charCodeAt(0) - 97;
  const r0 = Number(sq[1]) - 1;
  const out: string[] = [];
  for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    let f = f0 + df;
    let r = r0 + dr;
    while (f >= 0 && f <= 7 && r >= 0 && r <= 7) {
      const s = `${String.fromCharCode(97 + f)}${r + 1}`;
      if (controlsCentral(chess, s, mover)) out.push(s);
      if (chess.get(s as Sq)) break; // blocked — the ray stops at the first piece
      f += df;
      r += dr;
    }
  }
  return out.sort();
}

type Struct = NonNullable<ReturnType<typeof describeStructure>>;

/**
 * §1 TARGET clause — a named OPPONENT weakness the move CREATED, computed from
 * the before→after structure delta (G0; only weaknesses the detector actually
 * finds, never guessed). Returns the "because" tail (no leading punctuation),
 * or null. Said from the STUDENT's seat whoever moved (Learn reads their moves
 * through this too): "their" pawn on a student move, "your" pawn on theirs —
 * never "the opponent" (prod Learn audit 2026-10-29: "Their c5 gains space and
 * cramps the opponent").
 */
function createdEnemyWeakness(before: Struct, after: Struct, mover: 'w' | 'b', moverIsStudent: boolean): string | null {
  const enemy: 'w' | 'b' = mover === 'w' ? 'b' : 'w';
  // The one read of a weakness a move made (`newPawnWeaknesses`): a NEW
  // isolated enemy pawn is a lasting, board-true target; then NEW doubled
  // enemy pawns on a file.
  const w = newPawnWeaknesses(before.pawns, after.pawns, enemy)[0];
  if (!w) return null;
  return w.kind === 'isolated'
    ? `${moverIsStudent ? 'their' : 'your'} ${w.file}-pawn is isolated now — a target with no neighbor to defend it`
    : `${moverIsStudent ? 'they are' : 'you are'} left with doubled pawns on the ${w.file}-file`;
}

const PIECE_NOUN: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

/** Where a king move went: forward (toward the other side), closer to the
 *  centre, or further from it — read off the two squares, so the words for a
 *  king move can never claim a march it did not make. */
export function kingWay(from: string, to: string, color: 'w' | 'b'): { forward: boolean; central: boolean; awayFromCentre: boolean } {
  // King steps to the centre first; on a tie, the file and rank steps together
  // (Kg1-h1 is no further in king steps, but it is into the corner).
  const outward = (a: string, b: string): number => {
    const d = centreDistance(b) - centreDistance(a);
    if (d !== 0) return d;
    const [af, ar] = centreOffsets(a); const [bf, br] = centreOffsets(b);
    return (bf + br) - (af + ar);
  };
  const step = Number(to[1]) - Number(from[1]);
  const out = outward(from, to);
  return { forward: color === 'w' ? step > 0 : step < 0, central: out < 0, awayFromCentre: out > 0 };
}
const PIECE_VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const STEP_DELTAS: Record<string, number[][]> = {
  n: [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]],
  k: [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]],
};
const RAY_DELTAS: Record<string, number[][]> = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
  q: [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]],
};
/** Squares the piece on `sq` bears on (board-true; rays stop at the first
 *  piece). `enemies` = opponent pieces it attacks; `controlled` = empty squares
 *  it covers. Pawns use capture geometry. Powers the UNIVERSAL TEACHER so every
 *  move can say something concrete and true. */
function pieceEyes(chess: Chess, sq: string, type: string, mover: 'w' | 'b'): { enemies: { sq: string; type: string }[]; controlled: string[] } {
  const f0 = sq.charCodeAt(0) - 97;
  const r0 = Number(sq[1]) - 1;
  const enemies: { sq: string; type: string }[] = [];
  const controlled: string[] = [];
  const look = (f: number, r: number): 'stop' | 'go' => {
    if (f < 0 || f > 7 || r < 0 || r > 7) return 'stop';
    const s = `${String.fromCharCode(97 + f)}${r + 1}`;
    const occ = chess.get(s as Sq);
    if (occ) { if (occ.color !== mover) enemies.push({ sq: s, type: occ.type }); return 'stop'; }
    controlled.push(s);
    return 'go';
  };
  if (type === 'p') {
    const dir = mover === 'w' ? 1 : -1;
    for (const df of [-1, 1]) look(f0 + df, r0 + dir);
  } else if (STEP_DELTAS[type]) {
    for (const [df, dr] of STEP_DELTAS[type]) look(f0 + df, r0 + dr);
  } else if (RAY_DELTAS[type]) {
    for (const [df, dr] of RAY_DELTAS[type]) {
      let f = f0 + df;
      let r = r0 + dr;
      while (look(f, r) === 'go') { f += df; r += dr; }
    }
  }
  return { enemies, controlled };
}

/** Squares of `color` pieces PINNED by an enemy slider (`pawnKickNext.pinsAgainst`,
 *  the one pin walker). Used to detect an UNPIN — a developing move whose real
 *  point is freeing a pinned friend (David 2026-09-14: the review said Be7
 *  "covers f8, getting into the game" and missed that it unpinned the knight). */
function pinnedSquares(fen: string, color: 'w' | 'b'): Set<string> {
  return new Set(pinsAgainst(fen, color).map((p) => p.pinned));
}

/** UNPIN — a friendly piece pinned before the move and free after it (still on
 *  its square). The sentence names what was freed, and what the moved piece now
 *  eyes. Shared by the review walk and Learn's own-move point. */
function unpinPoint(fenBefore: string, chessAfter: Chess, mv: Move, moverIsStudent: boolean): string | null {
  const pinsBefore = pinsAgainst(fenBefore, mv.color);
  if (!pinsBefore.length) return null;
  const pinnedAfter = pinnedSquares(chessAfter.fen(), mv.color);
  // THE PIECE THAT MATTERS IS NAMED (Learn prod audit 2026-11-09, 10.Bd2 in
  // the Scandinavian: it freed the knight on c3 from a pin to the king AND the
  // pawn on a3 from one to an unguarded rook — and the walk named the pawn,
  // the first square in a Set). A pin to the king outranks a pin to a piece;
  // then the bigger piece freed.
  let before: Chess | null = null;
  try { before = new Chess(fenBefore); } catch { before = null; }
  const freed = pinsBefore
    .filter((p) => p.pinned !== mv.from && !pinnedAfter.has(p.pinned))
    .map((p) => ({ sq: p.pinned, piece: chessAfter.get(p.pinned as Sq), toKing: before?.get(p.behind as Sq)?.type === 'k' }))
    .filter((x): x is { sq: string; piece: NonNullable<ReturnType<Chess['get']>>; toKing: boolean } => !!x.piece)
    .sort((a, b) => Number(b.toKing) - Number(a.toKing) || (PIECE_VAL[b.piece.type] ?? 0) - (PIECE_VAL[a.piece.type] ?? 0));
  const top = freed[0];
  if (!top) return null;
  const base = `Unpins ${moverIsStudent ? 'your' : 'their'} ${PIECE_NOUN[top.piece.type]} on ${top.sq}`;
  const eyed = pieceEyes(chessAfter, mv.to, mv.piece, mv.color).enemies.find((e) => e.type !== 'k');
  return eyed
    ? `${base} — and the ${PIECE_NOUN[mv.piece]} aims at ${moverIsStudent ? 'their' : 'your'} ${PIECE_NOUN[eyed.type]} on ${eyed.sq}.`
    : `${base}, freeing it to join the game.`;
}

/** A PAWN THAT KICKS a minor or major piece (Learn walk 2026-10-01: …h6
 *  against Bg5 was called "luft"; its point was the bishop). */
/** THE PAWN IT FIXES (mirror 26ZXZEiudhA #190): a quiet pawn move after which
 *  an isolated pawn of theirs that could move or capture before can do
 *  neither — it is frozen where it stands, a target that cannot run or be
 *  helped by a neighbouring pawn. */
function pawnFixPoint(fenBefore: string, chessAfter: Chess, mv: Move, moverIsStudent: boolean): { text: string; square: string } | null {
  if (mv.piece !== 'p' || mv.captured) return null;
  const enemy = mv.color === 'w' ? 'b' : 'w';
  const before = new Chess(fenBefore);
  const dir = enemy === 'w' ? 1 : -1;
  const at = (b: Chess, f: number, r: number): ReturnType<Chess['get']> | null => (f < 0 || f > 7 || r < 1 || r > 8 ? null : b.get(`${String.fromCharCode(97 + f)}${r}` as Sq));
  const mobile = (b: Chess, sq: string): boolean => {
    const f = sq.charCodeAt(0) - 97; const r = Number(sq[1]);
    const ahead = at(b, f, r + dir);
    if (r + dir >= 1 && r + dir <= 8 && !ahead) return true;
    return [f - 1, f + 1].some((x) => { const q = at(b, x, r + dir); return !!q && q.color !== enemy; });
  };
  for (const row of chessAfter.board()) for (const p of row) {
    if (!p || p.type !== 'p' || p.color !== enemy) continue;
    const f = p.square.charCodeAt(0) - 97;
    // isolated: no pawn of theirs on a neighbouring file
    const neighbour = chessAfter.board().flat().some((q) => q && q.type === 'p' && q.color === enemy && Math.abs(q.square.charCodeAt(0) - 97 - f) === 1);
    if (neighbour) continue;
    const was = before.get(p.square);
    if (!was || was.type !== 'p' || was.color !== enemy) continue;
    if (!mobile(before, p.square) || mobile(chessAfter, p.square)) continue;
    const whose = moverIsStudent ? 'their' : 'your';
    return { text: `Fixes ${whose} pawn on ${p.square}: it can no longer move or capture, and no pawn can come to guard it, so it stands there as a target.`, square: p.square };
  }
  return null;
}

function pawnKickPoint(chessAfter: Chess, mv: Move, moverIsStudent: boolean): { text: string; square: string } | null {
  if (mv.captured) return null;
  // KICK OR TRAP — the one trapped-piece computer decides.
  const hit = pawnHit(chessAfter.fen(), mv);
  if (!hit) return null;
  const whose = moverIsStudent ? 'their' : 'your';
  // The square it kicks rides with the words, so the composer knows "kicks
  // their bishop off f5" and "attacks their bishop on f5" are one claim.
  return {
    square: hit.square,
    text: hit.trapped
      ? `Hits ${whose} ${PIECE_NOUN[hit.type]} on ${hit.square}, and it has no safe square to run to.`
      : `Kicks ${whose} ${PIECE_NOUN[hit.type]} off ${hit.square}, gaining time.`,
  };
}

/** A KICK PREPARED — a quiet pawn step whose NEXT step would attack an enemy
 *  piece (review walk 2026-10-01: 9.h4, heading for h5 against the knight on
 *  g6, was explained as "keeps your bishop on c1 defended"). Only when that
 *  next square is safe for the pawn: no enemy pawn covers it and it is
 *  defended at least as often as it is attacked. */
function pawnKickNextPoint(chessAfter: Chess, mv: Move, moverIsStudent: boolean): string | null {
  const kick = pawnKickNext(chessAfter, mv);
  if (!kick) return null;
  // The kicked piece by what it is; its square said only when two of a kind
  // need it, lit either way (David 2026-11-05: three squares in a breath).
  const ref = pieceRef(chessAfter.fen(), kick.target.sq, moverIsStudent ? mv.color : (mv.color === 'w' ? 'b' : 'w'));
  // THE PUSH NAMES WHICH ONE (marks sweep 2026-11-12: "e4 prepares e5, which
  // would kick their knight on f6" — three squares in a breath): when the
  // pushed pawn would hit only one enemy piece of that kind, "their knight"
  // says which; its square stays lit on the board.
  const whose = moverIsStudent ? 'their' : 'your';
  const dir = mv.color === 'w' ? 1 : -1;
  const hitRank = Number(kick.next[1]) + dir;
  const sameKindHit = [-1, 1].filter((df) => {
    const f = String.fromCharCode(kick.next.charCodeAt(0) + df);
    if (f < 'a' || f > 'h') return false;
    const c = chessAfter.get(`${f}${hitRank}` as Sq);
    return !!c && c.color !== mv.color && c.type === kick.target.type;
  }).length;
  const words = ref && !ref.saysSquare ? ref.words
    : sameKindHit === 1 ? `${whose} ${PIECE_NOUN[kick.target.type]}`
      : ref ? ref.words : `${whose} ${PIECE_NOUN[kick.target.type]} off ${kick.target.sq}`;
  const base = `Prepares ${kick.next}, which would kick ${words}`;
  // THE KICK THAT BREAKS A PIN (David's 13th move, 2026-10-20: a4 prepared
  // a5 against the queen on b6 that pinned his d4 pawn to his king).
  const pin = kickBreaksPin(chessAfter, kick, mv.color);
  const pinned = pin ? chessAfter.get(pin.pinned as Sq) : null;
  // The pinned piece by what it is too ("your d-pawn"), its square lit.
  const pinnedWords = pin && pinned
    ? pieceRef(chessAfter.fen(), pin.pinned, mv.color === 'w' ? (moverIsStudent ? 'w' : 'b') : (moverIsStudent ? 'b' : 'w'))?.words ?? `${moverIsStudent ? 'your' : 'their'} ${PIECE_NOUN[pinned.type]} on ${pin.pinned}`
    : null;
  return pinnedWords ? `${base}, the piece pinning ${pinnedWords}.` : `${base}.`;
}

/** THE QUEEN STOPS GUARDING A PIECE THE ENEMY CAN TAKE, SO A PAWN TAKES BACK
 *  THERE AND OPENS ITS FILE (10.Qd2: f3 is now recaptured by the g-pawn, and
 *  the g-file opens toward your king). Board-true: the queen guarded the square
 *  before and not after, an enemy piece attacks it, and a mover's pawn from the
 *  next file is the guard left. */
function recaptureShiftPoint(fenBefore: string, after: Chess, mv: Move, moverIsStudent: boolean): { text: string; squares: string[] } | null {
  if (mv.piece !== 'q' || mv.captured) return null;
  const before = new Chess(fenBefore);
  const enemy: 'w' | 'b' = mv.color === 'w' ? 'b' : 'w';
  for (const c of after.board().flat()) {
    if (!c || c.color !== mv.color || c.type === 'k' || c.type === 'p') continue;
    // The queen that moved is not a piece it stopped guarding (v6b F15: …Qg6
    // read as "stops guarding the queen on g6" — its old square saw g6).
    if (c.square === mv.to) continue;
    if (!before.attackers(c.square, mv.color).includes(mv.from)) continue;
    if (after.attackers(c.square, mv.color).includes(mv.to)) continue;
    if (after.attackers(c.square, enemy).length === 0) continue;
    const pawn = after.attackers(c.square, mv.color).find((s) => after.get(s)?.type === 'p' && s[0] !== c.square[0]);
    if (!pawn) continue;
    const file = pawn[0];
    const enemyKing = after.board().flat().find((k) => k && k.type === 'k' && k.color === enemy);
    const toward = enemyKing && Math.abs(enemyKing.square.charCodeAt(0) - file.charCodeAt(0)) <= 1 ? ` toward ${moverIsStudent ? 'their' : 'your'} king` : '';
    return { text: `Stops guarding the ${PIECE_NOUN[c.type]} on ${c.square}: after a trade there, they take back with the ${file}-pawn and open the ${file}-file${toward}.`.replace('they take back', moverIsStudent ? 'you take back' : 'they take back'), squares: [c.square, pawn] };
  }
  return null;
}

/** The first enemy piece up the file from `from`, toward the enemy's side. */
function firstEnemyUpFile(chess: Chess, from: string, mover: 'w' | 'b'): { sq: string; type: string } | null {
  const dir = mover === 'w' ? 1 : -1;
  for (let r = Number(from[1]) + dir; r >= 1 && r <= 8; r += dir) {
    const c = chess.get(`${from[0]}${r}` as Sq);
    if (!c) continue;
    return c.color === mover ? null : { sq: `${from[0]}${r}`, type: c.type };
  }
  return null;
}

/** THE MOVE GUARDS A PIECE UNDER FIRE: a friendly piece the enemy attacks gets
 *  one more guard from the moved piece, and needed it (as many attackers as
 *  guards before). Board-true; the moved piece is not the one guarded. */
function guardPoint(fenBefore: string, after: Chess, mv: Move, moverIsStudent: boolean): { text: string; squares: string[] } | null {
  if (mv.captured || mv.piece === 'k') return null;
  const before = new Chess(fenBefore);
  const enemy: 'w' | 'b' = mv.color === 'w' ? 'b' : 'w';
  // EVERY piece the move guards under fire, most valuable first — never the
  // biggest alone (G4.5: a move that guards two loose pieces does both).
  const guarded: { sq: string; type: string; by: string }[] = [];
  for (const c of after.board().flat()) {
    if (!c || c.color !== mv.color || c.type === 'k' || c.square === mv.to) continue;
    const hitBy = after.attackers(c.square, enemy);
    if (hitBy.length === 0) continue;
    if (!after.attackers(c.square, mv.color).includes(mv.to)) continue;
    if (before.attackers(c.square, mv.color).length >= before.attackers(c.square, enemy).length) continue;
    guarded.push({ sq: c.square, type: c.type, by: hitBy[0] });
  }
  if (guarded.length === 0) return null;
  guarded.sort((a, b) => (PIECE_VAL[b.type] ?? 0) - (PIECE_VAL[a.type] ?? 0));
  const theirs = moverIsStudent ? 'their' : 'your';
  const named = andList(guarded.map((g) => `the ${PIECE_NOUN[g.type]} on ${g.sq}`));
  const hitters = [...new Set(guarded.map((g) => g.by))];
  const hitter = after.get(hitters[0] as Sq);
  const tail = hitters.length === 1
    ? `which ${theirs} ${PIECE_NOUN[hitter?.type ?? ''] ?? 'piece'} attacks`
    : guarded.length === 2 ? 'both of them under attack' : `all ${countWord(guarded.length)} under attack`;
  return { text: `Guards ${named}, ${tail}.`, squares: [...new Set(guarded.flatMap((g) => [g.sq, g.by]))] };
}

/** A KING STEPS OFF A SQUARE ITS OWN ROOK CAN NOW USE (9.Kh2: the rook on f1
 *  can come to g1). Not castling, and never a king in check: its move was
 *  forced, so making room is not what it was FOR (prod Learn 2026-10-31,
 *  …Ra8+ Kc7: "steps off c8 so the rook can come to c8" of a king driven out
 *  of check by a skewer that won the rook). */
function kingAsidePoint(after: Chess, mv: Move): { text: string; squares: string[] } | null {
  if (mv.piece !== 'k' || mv.isKingsideCastle() || mv.isQueensideCastle()) return null;
  if (new Chess(mv.before).inCheck()) return null;
  const rook = after.attackers(mv.from, mv.color).find((s) => after.get(s)?.type === 'r');
  if (!rook) return null;
  return { text: `Steps off ${mv.from} so the rook can come to ${mv.from}.`, squares: [mv.from, rook] };
}

/** LUFT — a quiet pawn step beside the CASTLED king that makes an escape square. */
function luftPoint(chessAfter: Chess, mv: Move, phrases: PhraseMemory | null = null): string | null {
  if (mv.piece !== 'p' || mv.captured) return null;
  const king = chessAfter.board().flat().find((c) => c && c.type === 'k' && c.color === mv.color);
  const backRank = mv.color === 'w' ? '1' : '8';
  const luftRank = mv.color === 'w' ? '3' : '6';
  if (
    king
    && king.square[1] === backRank
    && (king.square[0] === 'g' || king.square[0] === 'b' || king.square[0] === 'c') // a castled king
    && Math.abs(mv.to.charCodeAt(0) - king.square.charCodeAt(0)) <= 1
    && mv.to[1] === luftRank
  ) {
    return sayIdea(phrases, 'luft', ['Makes luft, a breathing hole for the king, so a back-rank check can never turn into mate.', 'Makes luft — the same back-rank insurance.']);
  }
  return null;
}

/** The POINT of a student's own sound move, when it has a notable one the
 *  board can prove — an unpin or luft (the review walk's own clauses). Null for
 *  anything else: most moves have no point worth interrupting play for, and
 *  Learn names the move's point only when there is one (David 2026-09-24: not
 *  every ply). The caller adds the material and bishop-pair cases it counts. */
export function quietMovePoint(fenBefore: string, san: string): string | null {
  const chess = new Chess(fenBefore);
  let mv: Move;
  try { mv = chess.move(san); } catch { return null; }
  return unpinPoint(fenBefore, chess, mv, true) ?? pawnKickPoint(chess, mv, true)?.text ?? luftPoint(chess, mv) ?? pawnKickNextPoint(chess, mv, true);
}

/**
 * Build a grounded review note for ONE move. `fenBefore` is the position
 * before the move; `san` is the move played. Returns a concrete, board-true
 * sentence for EVERY move (David 2026-07-25: "TEACH TEACH TEACH — cannot stay
 * silent"): the specific idea when there is one, else the universal teacher
 * (what the piece now attacks/controls, the file it takes, the king's journey).
 */
/** THE CENTER FIGHT, said in full once a lesson — every developing move
 *  fights for the center, and hearing it on every ply was the most repeated
 *  phrase in the app (150 times over 25 lessons). */
function centerFight(phrases: PhraseMemory | null, chess: Chess, color: 'w' | 'b', moverIsStudent: boolean, piece: string, squares: string[], tail: string): string | null {
  // A SQUARE IS NAMED WITH WHAT IT IS FOR, or not at all (David 2026-10-15:
  // "Start replacing descriptions with teachings"). "The knight bears down on
  // d5" was the most repeated description in the app; the teaching is why d5
  // matters — their pawn's next step, a hole, a square their piece wants.
  const parts = namedSquareParts(chess, squares, color, moverIsStudent ? 'their' : 'your');
  if (!parts) return null;
  // The lead square in its sentence, the other squares' jobs in one more.
  const also = parts.also.length ? ` It is also ${parts.also.length === 1 ? parts.also[0] : `${parts.also.slice(0, -1).join(', ')} and ${parts.also[parts.also.length - 1]}`}.` : '';
  const sqs = parts.lead;
  return sayIdea(phrases, 'center-fight', [
    `${moverIsStudent ? 'Your' : 'Their'} ${piece} bears down on ${sqs}${tail}.${also}`,
    `${moverIsStudent ? 'Your' : 'Their'} ${piece} adds its weight to ${sqs}${tail}.${also}`,
    `${moverIsStudent ? 'Your' : 'Their'} ${piece} joins the fight for ${sqs}${tail}.${also}`,
    `${moverIsStudent ? 'Your' : 'Their'} ${piece} covers ${sqs}${tail}.${also}`,
  ]);
}

/** A move's teaching and the squares it names (see `buildReviewMoveTeachingFact`). */
interface MoveTeachingFact {
  text: string; squares: string[]; claim?: string;
  /** Which idea the reading is (ONE vocabulary, `ideaKind.ts`). */
  idea: IdeaKind;
  /** A refer-back to an idea this lesson or walk already said in full — it
   *  adds nothing on its own, so a move with nothing else stays quiet. */
  restates?: boolean;
}

export function buildReviewMoveTeaching(
  fenBefore: string,
  san: string,
  moverIsStudent: boolean,
  phrases: PhraseMemory | null = null,
): string | null {
  return buildReviewMoveTeachingFact(fenBefore, san, moverIsStudent, phrases)?.text ?? null;
}

/** `buildReviewMoveTeaching`, keeping the squares each reading named (A-plan
 *  P5): the board-teacher's reason went out with no squares, so a computed
 *  board fact spoke as an unproven description. */
export function buildReviewMoveTeachingFact(
  fenBefore: string,
  san: string,
  // WHOSE side of the board is "theirs" (David 2026-09-15, from a real prod
  // transcript: the coach said White's queen "takes the open c-file — a highway
  // straight into their position" to a student playing BLACK, i.e. it called the
  // student's own camp "theirs"). The clauses below are written from the MOVER's
  // seat, so when the mover is the opponent every "their" must flip to "your".
  // REQUIRED (oct3a review walk: the stronger-line playback took the default
  // and narrated the opponent's …f6 as "kicks their knight").
  moverIsStudent: boolean,
  /** THE LESSON'S PHRASE MEMORY (the DNA template: say an idea in full once,
   *  then refer to it). Null for a one-off read. */
  phrases: PhraseMemory | null = null,
): MoveTeachingFact | null {
  /** The sentence, and the squares it names beyond the move itself — empty
   *  where it names none (a bare "castles" is not a board proof). */
  const out = (idea: IdeaKind, text: string | null, squares: readonly string[] = []): MoveTeachingFact | null => (text ? { text, squares: [...squares], idea } : null);
  const chess = new Chess(fenBefore);
  let mv: Move;
  try {
    const applied = chess.move(san);
    if (!applied) return null;
    mv = applied;
  } catch {
    return null;
  }
  const toRank = Number(mv.to[1]);

  // Castling — the idea is king safety + rook activation, not "castles".
  // OPPOSITE WINGS (fix 5, 2026-11-13; the writers' "Both sides often use
  // their pawns … to open lines on the side they are attacking"): when this
  // castling puts the kings on opposite wings, that is the game's plan, and
  // it is said instead of the shelter.
  if (mv.san.startsWith('O-O')) {
    const other = chess.board().flat().find((p) => p && p.type === 'k' && p.color !== mv.color)?.square ?? null;
    const home = mv.color === 'w' ? '8' : '1';
    const mine = mv.san.startsWith('O-O-O') ? 'q' : 'k';
    const theirs = other && other[1] === home ? ('abc'.includes(other[0]) ? 'q' : 'fgh'.includes(other[0]) ? 'k' : null) : null;
    if (other && theirs && theirs !== mine) {
      return out('attack-king', `The kings are on opposite wings now, ${mv.to} and ${other}, so each side can throw its pawns at the other king without opening its own.`, [mv.to, other]);
    }
  }
  if (mv.san.startsWith('O-O-O')) {
    return out('castle', sayIdea(phrases, 'castle-long', ['The king finds shelter on the queenside and the rook swings toward the open center.', 'The king goes long, and the rook comes to the center.']));
  }
  if (mv.san.startsWith('O-O')) {
    return out('castle', sayIdea(phrases, 'castle', ['The king is tucked safely away and the rook connects to the center.', 'The king steps out of the middle.', 'The king is castled and the rook is in play.']));
  }

  // A CAPTURING PIECE THAT IS TAKEN STRAIGHT BACK DOES NOTHING FROM ITS SQUARE (task 172,
  // 2026-11-11: "…Bxf1 goes after their pawn on g2 — nothing guards it" with
  // Kxf1 next, three Benko lines; "…Nxb3 trains on their rook on a1" with Bxb3
  // next; "…Nxc3 bears down on d5 and e4" with bxc3 next). Everything below
  // reads what the moved piece sees, guards, pins or controls from where it
  // landed, so it is said only of a piece that is still there when the
  // exchange on its square is over (`material.exchangeEnd`). A pawn that is
  // taken back still changed the structure: that is read on the board the
  // exchange ends on, and nothing else of it is said.
  // An exchange is started by a capture: a quiet move is read as it always was.
  const end = mv.captured ? exchangeEnd(fenBefore, san) : null;
  const taken = !!end && !actsFromItsSquare(end);
  if (taken && mv.piece !== 'p') return null;

  // A CONCRETE THREAT LEADS over the developing gloss (David 2026-09-07: "it
  // should say what it threatens… especially move 20 more than move 4"). If the
  // minor piece now attacks an enemy piece, the "bears down on the center" /
  // "rakes toward" development line under-states it — so when there's a real
  // enemy target, skip the developing gloss and fall through to the universal
  // teacher below, which names the piece under pressure ("the knight trains on
  // the queen on d8 — pressure they have to answer"). A purely developing move
  // (no target) keeps its fight-for-the-center line. The facts were always
  // computed (pieceEyes); this only reorders which one leads.
  // The MOVED piece's board vision, and the one REAL threat it makes (if any).
  // A "real threat" is a WINNABLE enemy piece — one that hangs (undefended) or
  // is worth more than the attacker (win the exchange). Attacking a DEFENDED
  // equal/lesser piece is NOT "pressure they have to answer" (David 2026-07-19:
  // don't overstate the why; 2026-09-07: that false "pressure" on a defended
  // knight/pawn was a fail). Computed once, reused below.
  const moverEyes = pieceEyes(chess, mv.to, mv.piece, mv.color);
  const enemyColor: 'w' | 'b' = mv.color === 'w' ? 'b' : 'w';
  const attackerVal = PIECE_VAL[mv.piece] ?? 0;
  const winnableTarget = moverEyes.enemies
    .filter((e) => e.type !== 'k')
    // A KING TAKES ONLY WHAT NOTHING GUARDS (prod Learn audit 2026-10-29: "Their
    // king trains on your rook on f2, which is worth more than the king"): it
    // can never capture a guarded piece, so "worth more than the attacker"
    // is not a threat when the attacker is the king.
    .filter((e) => chess.attackers(e.sq as Sq, enemyColor).length === 0 || (mv.piece !== 'k' && (PIECE_VAL[e.type] ?? 0) > attackerVal))
    .sort((a, b) => (PIECE_VAL[b.type] ?? 0) - (PIECE_VAL[a.type] ?? 0))[0] ?? null;
  // A minor only skips its developing gloss when it makes a REAL threat.
  const minorAttacksPiece = (mv.piece === 'n' || mv.piece === 'b') && winnableTarget !== null;

  // UNPIN — the move's real point is often freeing a pinned friend (David
  // 2026-09-14: the review said Be7 "covers f8, getting into the game" and
  // missed that it unpinned the knight + eyed the enemy bishop). Board-true:
  // a friendly piece pinned BEFORE the move and free AFTER it (and still on its
  // square) was unpinned. Leads over the generic developing gloss, but not over
  // a concrete winnable threat.
  if (!winnableTarget) {
    // A RECAPTURE HANDED TO A PAWN (golden speedrun 10.Qd2: after …Bxf3 the
    // g-pawn takes back and the g-file opens) — leads over the unpin it also is.
    const recap = recaptureShiftPoint(fenBefore, chess, mv, moverIsStudent);
    if (recap) return out('recapture', recap.text, recap.squares);
    const unpin = unpinPoint(fenBefore, chess, mv, moverIsStudent);
    if (unpin) return out('unpin', unpin);
    // A GUARD FOR WHAT IS UNDER FIRE (golden speedrun 3.Nc3: "it guards e4",
    // where the gloss said "bears down on d5").
    const guard = guardPoint(fenBefore, chess, mv, moverIsStudent);
    if (guard) return out('guard', guard.text, guard.squares);
    // PRESSURE ON THE ONLY GUARD (P4: the Ruy's Bb5 — the written note teaches
    // "White attacks its defender — the c6-knight" where this said "it bears
    // down on c4"). Decided by the one computer of it, the fundamentals'
    // `attack-defender` (Review leads its ply with the same idea); its squares
    // are read here and said from the speaker's seat, never its mover-seated
    // words, so their move says it as well as yours.
    const pressure = guardPressure(fenBefore, mv, chess, moverIsStudent, phrases);
    if (pressure) return out('pressure', pressure.text, pressure.squares);
    // A KING THAT STEPS ASIDE FOR ITS ROOK (9.Kh2: the rook can come to g1).
    const aside = kingAsidePoint(chess, mv);
    if (aside) return out('prepare', aside.text, aside.squares);
  }

  // Minor-piece development — carry what the picture doesn't: the squares it
  // now bears on. Never "develops the knight" (restates the move).
  //
  // 🔒 A CHECK IS NOT A DEVELOPING GLOSS. `isDevelopingGloss` skips these two
  // branches when the move gives check, so the check clause below still wins.
  // Caught by a regression when the Q2 vocabulary widened to include the
  // squares beside the enemy king: `Bb5+` suddenly HAD a target there (d7), so
  // this branch returned "The bishop rakes toward c4 and d7" and swallowed
  // "Forces the king to react" entirely. The widening was right; the ordering
  // was always wrong and nothing had exercised it.
  const isDevelopingGloss = !minorAttacksPiece && !mv.san.includes('+');
  if (mv.piece === 'n' && isDevelopingGloss) {
    const targets = knightCentralTargets(chess, mv.to, mv.color);
    const fight = targets.length ? centerFight(phrases, chess, mv.color, moverIsStudent, 'knight', targets, '') : null;
    if (fight) return out('center', fight, targets);
    // no central target → fall through to the light developing tag
  }
  if (mv.piece === 'b' && isDevelopingGloss) {
    if (FIANCHETTO.has(mv.to)) {
      const read = longDiagonalRead(chess, mv.to, mv.color, moverIsStudent);
      if (read) return out('diagonal', read.text, read.squares);
    }
    const targets = bishopCentralTargets(chess, mv.to, mv.color);
    const fight = targets.length ? centerFight(phrases, chess, mv.color, moverIsStudent, 'bishop', targets, '') : null;
    if (fight) return out('center', fight, targets);
    // no central target → fall through to the light developing tag
  }

  // Pawn moves — structural change (applies to pushes AND captures), then
  // center stake / space for quiet pushes.
  if (mv.piece === 'p') {
    // Structural change: did the move open a file for the mover, or create an
    // outpost? Compare the structure before vs after (board-true delta). This
    // catches captures like exd6 that leave a half-open file behind.
    const before = describeStructure(fenBefore);
    // The structure that STAYS: the board the exchange on this square ends on.
    // When a side had a choice of capturer on the way there (`end.forced`
    // false) that board is one of several, so a claim is kept only when the
    // board the move leaves shows it too.
    const now = describeStructure(chess.fen());
    const after = end && end.sans.length > 0 ? describeStructure(end.fen) : now;
    const choice = !!end && end.sans.length > 0 && !end.forced;
    if (before && after && now) {
      const moverKey = mv.color; // 'w' | 'b'
      // §1: a created enemy weakness is the strongest "because" — name it first.
      const settledTarget = createdEnemyWeakness(before, after, moverKey, moverIsStudent);
      const target = choice && createdEnemyWeakness(before, now, moverKey, moverIsStudent) !== settledTarget ? null : settledTarget;
      // A file the mover's pawn has left, with THEIR pawn still on it. With a
      // choice of capturer the file must be the mover's to use on both boards,
      // and half-open on either (…cxd4 met by cxd4 or Nxd4: the c-file is open
      // in one line and half-open in the other — half-open is what is sure).
      const left = (st: NonNullable<typeof now>, f: string): boolean => !st.pawns.pawnFiles[moverKey].includes(f);
      const gainedHalfOpen = 'abcdefgh'.split('').filter((f) => before.pawns.pawnFiles[moverKey].includes(f) && left(after, f)
        && (choice
          ? left(now, f) && (after.pawns.halfOpenFiles[moverKey].includes(f) || now.pawns.halfOpenFiles[moverKey].includes(f))
          : after.pawns.halfOpenFiles[moverKey].includes(f)));
      if (gainedHalfOpen.length && hasRook(chess.fen(), mv.color)) {
        // TOWARD THE KING it faces (11.gxf3: the g-file opens toward yours).
        const f = gainedHalfOpen[0];
        const enemyKing = chess.board().flat().find((c) => c && c.type === 'k' && c.color !== mv.color);
        // A file the mover's pawn has left with THEIR pawn still on it is
        // HALF-open — which is all this branch reads (`halfOpenFiles`). It was
        // said as "opens the e-file" with a White pawn on e4, while the pawn
        // break said "half-opens" of the same move (task 172).
        const opens = 'Half-opens';
        // …and it runs TOWARD THE KING only when the king stands on it: a
        // half-open file ends at their pawn. "…dxc6 opens the d-file for the
        // rooks, toward your king" was said with the king on e1, beside the
        // file and behind its own d-pawn (four times in two lessons).
        const toward = enemyKing && enemyKing.square[0] === f ? `, toward ${moverIsStudent ? 'their' : 'your'} king` : '';
        return out('file', target
          // One dash a sentence: the target carries its own.
          ? `${opens} the ${f}-file for the rooks${toward}, and ${target}.`
          : `${opens} the ${f}-file for the rooks${toward}.`);
      }
      const newOutpost = after.outposts.find(
        (o) => o.color === moverKey && !before.outposts.some((b) => b.square === o.square && b.color === o.color)
          && (!choice || now.outposts.some((n) => n.square === o.square && n.color === o.color)),
      );
      if (newOutpost) {
        // The outpost's defining property IS the "because": no enemy pawn can
        // ever challenge it (that's what the detector guarantees).
        // A pawn move only makes the square safe for the piece already there —
        // name that piece (review tape 2026-10-15: "plant an outpost" of e6).
        { const f = out('outpost', `Makes ${newOutpost.square} an outpost for the ${PIECE_NOUN[newOutpost.piece] ?? 'piece'} — no enemy pawn can ever challenge it.`, [newOutpost.square]); return f ? { ...f, claim: outpostKey(newOutpost.square) } : null; }
      }
      if (target) {
        // A pawn move that created a weakness without opening a file / outpost
        // (e.g. a capture that isolates an enemy pawn) — the target IS the point.
        // …and WHEN: a weakness that exists only once they take back is said
        // as the trade's result (Danya 4e6z 13…exd5: "the capture means their
        // d-pawn is isolated now" — it is isolated only after 14.exd5).
        const onlyAfterTrade = !!end && end.sans.length > 0 && createdEnemyWeakness(before, now, moverKey, moverIsStudent) !== target;
        const text = onlyAfterTrade
          ? `Once ${moverIsStudent ? 'they take' : 'you take'} back, ${target.replace(/ is isolated now/, ' is isolated')}.`
          : `${mv.captured ? 'The capture means' : 'Now'} ${target}.`;
        return out('weakness', text);
      }
    }
    // A pawn that is taken back did nothing else that lasts.
    if (taken) return null;
    // Quiet central push (not a capture) — stake the center / gain space. Not
    // in a pure pawn ending: there are no pieces to open lines for or cramp,
    // and "f4, gains space and cramps the opponent" was said of a runner in a
    // pawn race (calc hand walk 2026-10-01).
    if (!mv.captured && CENTER.has(mv.to) && hasPieces(chess)) {
      const brk = centralBreak(chess, mv, moverIsStudent);
      if (brk) return out('center', brk.text, brk.squares);
      // A push that makes a head-on locked pair CLOSES the centre — never
      // "opens lines" (his 2Mys 7.d5). The one owner of that claim is the
      // locked-centre habit (`habitMoments` 'centre-locked', off
      // `boardStructure.lockedPawnPairs`), so the move's centre line stands aside.
      if (lockedPawnPairs(chess).some((p) => p.white === mv.to || p.black === mv.to)) return null;
      return out('center', sayIdea(phrases, 'pawn-center', ['Stakes a claim in the center and opens lines for the pieces.', 'Takes its share of the center.', 'Adds another pawn to the center.']));
    }
    if (!mv.captured && BROAD_CENTER.has(mv.to) && (toRank === 4 || toRank === 5) && hasPieces(chess)) {
      // A c/f-file pawn that ATTACKS a central square is fighting for the centre
      // from the flank — NOT a space-grab / "cramp" (David 2026-09-14: "the first
      // pawn push on my side is not a land grab as much as fighting for the
      // centre from the flank"). The Sicilian …c5 attacks d4; the Dutch …f5
      // attacks e4. A pawn whose captures reach no centre square (e.g. a White
      // c4-c5 advance hitting d6) genuinely grabs space.
      const dir = mv.color === 'w' ? 1 : -1;
      const ff = mv.to.charCodeAt(0) - 97;
      const rr = Number(mv.to[1]) - 1;
      const struck = [[ff - 1, rr + dir], [ff + 1, rr + dir]]
        .filter(([af, ar]) => af >= 0 && af <= 7 && ar >= 0 && ar <= 7)
        .map(([af, ar]) => `${String.fromCharCode(97 + af)}${ar + 1}`)
        .filter((sq) => CENTER.has(sq));
      if (!struck.length) return out('space', `Gains space and cramps ${moverIsStudent ? 'them' : 'you'}.`);
      // WHAT IT STRIKES, said (2026-10-15: "striking at the central squares"
      // named none of them): a pawn of theirs it hits, or the square with its role.
      const hitPawn = struck.find((sq) => { const p = chess.get(sq as Sq); return p && p.type === 'p' && p.color !== mv.color; });
      const whose = moverIsStudent ? 'their' : 'your';
      if (hitPawn) return out('pressure', `Strikes at ${whose} pawn on ${hitPawn} from the flank — a central pawn ${moverIsStudent ? 'you can trade off or make them' : 'they can trade off or make you'} defend.`, [hitPawn]);
      const named = namedSquares(chess, struck, mv.color, whose);
      return named ? out('center', `Fights for the center from the flank: ${named}.`, struck) : out('space', 'Gains space on the flank.');
    }
    // LUFT — a pawn beside the CASTLED king making an escape square. Board-true:
    // the king sits on its castled back-rank square and this pawn just advanced
    // one rank on an adjacent file. That's back-rank insurance, a real teaching
    // point currently spoken as silence.
    const kick = pawnKickPoint(chess, mv, moverIsStudent);
    if (kick) return out('tempo', kick.text, [kick.square]);
    const fix = pawnFixPoint(fenBefore, chess, mv, moverIsStudent);
    if (fix) return out('weakness', fix.text, [fix.square]);
    const luft = luftPoint(chess, mv, phrases);
    if (luft) return out('king-safety', luft);
    const kickNext = pawnKickNextPoint(chess, mv, moverIsStudent);
    if (kickNext) return out('prepare', kickNext);
    // quiet pawn with no structural point → fall through to the universal teacher
  }

  // ── UNIVERSAL TEACHER — EVERY move teaches something concrete (David
  //    2026-07-25: "TEACH TEACH TEACH — cannot stay silent"; overrides the old
  //    "silence is acceptable" for the review walk). Everything below is
  //    board-true from chess.js (G0/G3): the enemy piece the move now attacks,
  //    the file it seizes, the squares it controls, or the king's journey. It
  //    NEVER returns null and never falls back to a generic "quiet development"
  //    tag — the whole point of the 2026-07-25 rebuild.
  const eyes = moverEyes;
  // (a) A check forces a reply — the mover keeps the initiative for a move.
  //     SEAT-NEUTRAL ON PURPOSE (David 2026-09-14: "they are checking me, so it's
  //     MY king not their king"): "the king" is whoever is in check, correct for a
  //     student check AND an opponent check (reframed). And it does NOT restate
  //     "check" — the SAN's "+" already sanitises to "check" at speak time, so a
  //     "their king … check" concept clause after it read "check … with check …
  //     check forces their king" (the triple-check redundancy David flagged).
  if (mv.san.includes('+') && !mv.san.includes('#')) {
    return out('check', 'Forces the king to react, seizing the initiative for a move.');
  }
  // (b) The move makes a REAL threat — attacks a WINNABLE enemy piece (hangs, or
  // wins the exchange). A defended equal/lesser piece is NOT "pressure" (the
  // 2026-09-07 fail: false "pressure" on a defended knight/pawn).
  if (winnableTarget) {
    // The target is said with its owner — the mover's opponent's piece. "Their
    // pawn hits the pawn on g7" (Learn prod 2026-10-21) left the student to
    // work out whose pawn it was.
    // EVERY saying carries the stake (V7, Learn 2026-10-29): the bare "The queen
    // hits your knight on g4." said no why and, rotating with one other stem,
    // came back three times a game. The stake is the one `winnableTarget`
    // already computed — nothing guards it, or it is worth more than the
    // attacker — so each kind keeps its own memory and its own forms.
    const p = PIECE_NOUN[mv.piece]; const t = `${moverIsStudent ? 'their' : 'your'} ${PIECE_NOUN[winnableTarget.type]} on ${winnableTarget.sq}`;
    // THE ASK IS SAID ONCE, by the surface that knows the reply must come now
    // (Review's "it needs an answer this move"): "— pressure you have to answer
    // — it needs an answer this move" was one claim twice (decision baseline
    // 2026-11-12, sicilian …Nf6).
    const loose = chess.attackers(winnableTarget.sq as Sq, enemyColor).length === 0;
    const forms = loose
      ? [`${moverIsStudent ? 'Your' : 'Their'} ${p} hits ${t}, and nothing guards it.`, `${moverIsStudent ? 'Your' : 'Their'} ${p} hits ${t}, which has no guard.`, `${moverIsStudent ? 'Your' : 'Their'} ${p} goes after ${t} — nothing guards it.`, `${moverIsStudent ? 'Your' : 'Their'} ${p} attacks ${t}, and it hangs.`]
      : [`${moverIsStudent ? 'Your' : 'Their'} ${p} trains on ${t}, worth more than the ${p}, so it has to move or be guarded.`, `${moverIsStudent ? 'Your' : 'Their'} ${p} hits ${t}, which is worth more than the ${p}.`, `${moverIsStudent ? 'Your' : 'Their'} ${p} goes after ${t}. Trading the ${p} for it wins material.`, `${moverIsStudent ? 'Your' : 'Their'} ${p} attacks ${t}, a bigger piece, so a trade there wins material.`];
    // An attack on a target that can be WON (loose, or worth more than the
    // attacker) is pressure — it contains the bare attack on the same square.
    return out('pressure', sayIdea(phrases, loose ? 'pressure-loose' : 'pressure-exchange', forms), [mv.to, winnableTarget.sq]);
  }
  // (c) A rook or queen seizing a file.
  if (mv.piece === 'r' || mv.piece === 'q') {
    const file = mv.to[0];
    const struct = describeStructure(chess.fen());
    if (struct?.pawns.openFiles.includes(file)) {
      // A capture's SAN already says "takes" (David 2026-10-30: "Rxf5 — it
      // takes the open f-file"), so a capture seizes the file.
      return out('file', `${moverIsStudent ? 'Your' : 'Their'} ${PIECE_NOUN[mv.piece]} ${mv.captured ? 'seizes' : 'takes'} the open ${file}-file — a highway straight into ${moverIsStudent ? 'their' : 'your'} position.`);
    }
    if (struct?.pawns.halfOpenFiles[mv.color].includes(file)) {
      // WHAT IS LEFT THERE, named (12.Rg1: the rook aims at g7, before the king).
      // …and only what it SEES: with a piece of its own in front of it, or
      // their pawn already behind it, it presses on nothing (task 172: "Re1
      // presses down the half-open e-file, leaning on what's left there" with
      // its own bishop on e2 in the way; "Qc2 … the c-file" behind its knight
      // on c3). The line that named nothing is gone with the cases it hid.
      const at = firstEnemyUpFile(chess, mv.to, mv.color);
      // WHAT STANDS BEHIND IT (v6b #45/#49: on c7 the queen looks through
      // the knight on c3 at the c2 pawn, which nothing guards — so the knight
      // cannot leave). Said only when the unit behind is theirs and unguarded.
      const behind = at ? firstEnemyUpFile(chess, at.sq, mv.color) : null;
      const loose = behind && behind.type !== 'k' && chess.attackers(behind.sq as Sq, mv.color === 'w' ? 'b' : 'w').length === 0 ? behind : null;
      const whose = moverIsStudent ? 'their' : 'your';
      const tail = at && loose ? ` Behind it, ${whose} ${PIECE_NOUN[loose.type]} on ${loose.sq} has no guard: if the ${PIECE_NOUN[at.type]} leaves ${at.sq}, the ${PIECE_NOUN[loose.type]} hangs.` : '';
      if (at) return out('file', `${moverIsStudent ? 'Your' : 'Their'} ${PIECE_NOUN[mv.piece]} presses down the half-open ${file}-file at ${whose} ${PIECE_NOUN[at.type]} on ${at.sq}.${tail}`, loose ? [at.sq, loose.sq] : [at.sq]);
    }
  }
  // (d) Controls central squares, or reaches into the opponent's half.
  // Q2, and NO SLICE (G4.5): `.slice(0, 3)` dropped computed squares the
  // student never heard. A long list is a phrasing problem — `list` handles it.
  // Not for a KING, and not in a pure pawn ending (calc hand walk 2026-10-01:
  // "Kxb6, the king clamps down on c5, fighting for the center … Kb7, the king
  // now covers c7, a7, b8, b6, c8, c6, a8, and a6"). A king always covers its
  // neighbours and a pawn race has no centre to fight for — square lists there
  // describe, they teach nothing. The king's own branch below speaks for it.
  const coverageTeaches = mv.piece !== 'k' && hasPieces(chess);
  const targets = coverageTeaches ? keyTargetSquares(chess, mv.color === 'w' ? 'white' : 'black') : [];
  const central = eyes.controlled.filter((s) => targets.includes(s));
  if (central.length) {
    const nearKing = kingZoneAmong(central, chess, mv.color === 'w' ? 'white' : 'black');
    const fight = centerFight(phrases, chess, mv.color, moverIsStudent, PIECE_NOUN[mv.piece], central, kingZoneClause(nearKing, moverIsStudent ? 'their' : 'your'));
    if (fight) return out('center', fight, central);
  }
  const advanced = coverageTeaches ? eyes.controlled.filter((s) => (mv.color === 'w' ? Number(s[1]) >= 5 : Number(s[1]) <= 4)) : [];
  if (advanced.length) {
    // The PIECE's reach, not the piece: "the pawn reaches into your half" was
    // said of White's a4 — a pawn still in its own half whose CONTROL reaches
    // b5 (walk 5, 2026-09-23). And no slice here either, the same G4.5 cap
    // this block's own header had already banned one clause up.
    // A covered square TEACHES only when it takes the square from an enemy
    // piece that could have used it (review audit 2026-10-14: "The pawn now
    // covers b4 in their half." said nothing about why). The square is denied
    // when landing there would lose the piece: to a pawn always, to a piece
    // when the square is unguarded or the lander is worth more.
    // Nothing wanted the square → the coverage teaches nothing and the move
    // falls through (David 2026-10-14: a description speaks only inside a
    // line that gives a reason).
    for (const sq of advanced) {
      if (chess.get(sq as Sq)) continue;
      const enemyOn = chess.attackers(sq as Sq, enemyColor);
      // Guarded by a SECOND enemy piece — the lander does not guard itself.
      const guarded = enemyOn.length > 1;
      for (const from of enemyOn) {
        const piece = chess.get(from);
        if (!piece || piece.type === 'p' || piece.type === 'k') continue;
        if (mv.piece !== 'p' && guarded && (PIECE_VAL[piece.type] ?? 0) <= attackerVal) continue;
        return out('prevent', `${moverIsStudent ? 'Your' : 'Their'} ${PIECE_NOUN[mv.piece]} takes ${sq} away from ${moverIsStudent ? 'their' : 'your'} ${PIECE_NOUN[piece.type]} on ${from}.`, [sq, from]);
      }
    }
  }
  // (e) The king — its journey IS the lesson (endgame = few pieces left → the
  //     king turns into a fighting piece; else it's about getting to safety).
  // A KING THAT TAKES is taking: the capture is its point, told by the capture
  // computers — "Kxf1 steps toward safety, out of the crossfire" was a forced
  // take-back that gave up castling (task 172, three Benko lines).
  if (mv.piece === 'k' && !mv.captured) {
    const heavyMinor = chess.board().flat().filter((c) => c && c.type !== 'p' && c.type !== 'k').length;
    // THE WORDS FOLLOW WHERE THE KING WENT (prod audit 2026-11-07: "The king
    // marches up" on …Kc8-b8 and "keeps marching up" on Kd1-e1 — sideways moves
    // along the back rank). Forward is marching up; toward the centre is
    // heading for the centre; in the middlegame only a step AWAY from the
    // centre is a step toward safety. Any other king move has none of these
    // ideas and falls through to what the move does see.
    const way = kingWay(mv.from, mv.to, mv.color);
    // A KING STEPPING OUT OF CHECK is answering the check, not marching
    // (prod Learn audit 2026-11-09: 30.Kh2 out of …Bc5+ was "Their king
    // marches up — in the endgame it stops hiding and becomes a fighting
    // piece"). And a step toward the corner is no march into the fight.
    let outOfCheck = false;
    try { outOfCheck = new Chess(mv.before).inCheck(); } catch { /* the move is read as played */ }
    // SAID IN FULL ONCE, THEN REFERRED TO (Review prod audit 2026-10-30: "it
    // marches up — in the endgame it stops hiding and becomes a fighting piece"
    // on three king moves of one game). The refer-back restates; the move says
    // it only beside something new.
    const said = outOfCheck
      ? null
      : heavyMinor <= 6
      ? way.forward && !way.awayFromCentre
        ? { key: 'king-march', idea: 'king-activity' as const, lines: ['The king marches up — in the endgame it stops hiding and becomes a fighting piece.', 'The king keeps marching up.'] }
        : way.central
          ? { key: 'king-centre', idea: 'king-activity' as const, lines: ['The king heads for the centre — in the endgame it stops hiding and becomes a fighting piece.', 'The king keeps heading for the centre.'] }
          : null
      : way.awayFromCentre
        ? { key: 'king-shelter', idea: 'king-safety' as const, lines: ['The king steps toward safety, out of the crossfire before it starts.', 'The king steps toward safety again.'] }
        : null;
    // THE CHECKS IT LEAVES BEHIND (mirror -FRuDd_oXz4 #131): in the middlegame, a king
    // step after which two or more of the squares they could check it from no longer
    // give check, and they have fewer checks than before. That is the concrete reason,
    // so it is said in place of the general "toward safety".
    if (!outOfCheck && heavyMinor > 6) {
      try {
        const partsFen = withMover(mv.before, mv.color === 'w' ? 'b' : 'w') ?? '';
        const isCheck = (m: Move): boolean => m.san.includes('+') || m.san.includes('#');
        const before = new Chess(partsFen).moves({ verbose: true }).filter(isCheck);
        const after = new Chess(mv.after).moves({ verbose: true }).filter(isCheck);
        const still = new Set(after.map((m) => `${m.from}${m.to}`));
        const gone = [...new Set(before.filter((m) => !still.has(`${m.from}${m.to}`) && !m.captured).map((m) => m.to))].sort();
        if (gone.length >= 2 && after.length < before.length) {
          return out('king-safety', `The king steps out of the checks: on ${mv.from} it could be checked from ${andList(gone)}, and on ${mv.to} none of those reaches it.`, [mv.to, ...gone]);
        }
      } catch { /* no read: the general words below */ }
    }
    if (said) {
      const fact = out(said.idea, sayIdea(phrases, said.key, said.lines));
      return fact && (phrases?.get(said.key) ?? 0) > 1 ? { ...fact, restates: true } : fact;
    }
  }
  // (f) Last resort — name a REAL point, never a meaningless empty/own-origin
  //     square (David 2026-09-14: "Be7 covers f8 … f8 is the starting square,
  //     that's a bad computed line"). Prefer an enemy piece it now eyes (even a
  //     defended one — "eyes", not "pressure they must answer", so it isn't
  //     overstated); otherwise state the development plainly without inventing a
  //     covered square.
  const eyedEnemy = eyes.enemies.find((e) => e.type !== 'k');
  // "Aims at", with whose piece it is: "eyes the pawn on e7" was the
  // machine's word and left the owner out (the voice rules ban "eyes").
  if (eyedEnemy) {
    const chain = mv.piece === 'b' ? bishopPastChain(chess, mv) : null;
    const own = moverIsStudent ? 'your' : 'their';
    const why = chain ? ` ${moverIsStudent ? 'Your' : 'Their'} centre pawns on ${andList(chain.pawns)} stand on ${chain.dark ? 'light' : 'dark'} squares, so they never block this ${chain.dark ? 'dark' : 'light'}-squared bishop: ${mv.to} is its square in this structure, behind ${own} pawn on ${chain.behind}.` : '';
    return out('threat', `${moverIsStudent ? 'Your' : 'Their'} ${PIECE_NOUN[mv.piece]} aims at ${moverIsStudent ? 'their' : 'your'} ${PIECE_NOUN[eyedEnemy.type]} on ${eyedEnemy.sq}.${why}`, [mv.to, eyedEnemy.sq, ...(chain?.pawns ?? [])]);
  }
  // "Develops" is true only of a knight or bishop leaving its home rank; said
  // of d3, Re1, Qb8 or a retreat (Nf1) it was a false claim (census group 6,
  // 2026-10-07). Anything else has nothing true left to say — silence.
  const homeRank = mv.color === 'w' ? '1' : '8';
  if ((mv.piece === 'n' || mv.piece === 'b') && mv.from[1] === homeRank) return out('develop', `${moverIsStudent ? 'Your' : 'Their'} ${PIECE_NOUN[mv.piece]} develops to ${mv.to}, joining the game.`);
  return null;
}

/** Anything on the board besides kings and pawns. */
function hasPieces(c: Chess): boolean {
  return c.board().flat().some((x) => !!x && x.type !== 'p' && x.type !== 'k');
}

/**
 * §7 ENDGAME PHASE — name the endgame when the position IS one and BOTH sides
 * share the same heaviest major piece (the clean "rook endgame" / "queen
 * endgame" Danya names). Mixed major material ("Q vs R") stays null — the phase
 * is muddier and naming it risks overstatement (empty > generic). Board-true
 * from chess.js + boardStructure. Returns a phrase (no leading "We've reached")
 * or null. Announced ONCE by the caller via a one-shot flag.
 */
export function nameEndgamePhase(fen: string): string | null {
  const s = describeStructure(fen);
  if (!s || s.material.endgameType === null) return null;
  let wq = 0, bq = 0, wr = 0, br = 0, wm = 0, bm = 0;
  try {
    for (const row of new Chess(fen).board()) {
      for (const cell of row) {
        if (!cell) continue;
        const w = cell.color === 'w';
        if (cell.type === 'q') { if (w) wq++; else bq++; }
        else if (cell.type === 'r') { if (w) wr++; else br++; }
        else if (cell.type === 'n' || cell.type === 'b') { if (w) wm++; else bm++; }
      }
    }
  } catch { return null; }
  if (wq > 0 && bq > 0) return 'a queen endgame — king safety and precision decide it';
  // A CLEAN rook endgame has no minors — rooks + bishops is a rook-and-minor
  // endgame, not a rook endgame (audit 2026-07-24: bishops on the board were
  // called "a rook endgame"). With minors present, skip rather than mislabel.
  if (wq === 0 && bq === 0 && wr > 0 && br > 0 && wm + bm === 0) return 'a rook endgame — activity over material, rooks belong behind passed pawns';
  if (wq + bq + wr + br === 0) {
    return wm + bm > 0 ? 'a minor-piece endgame — the better piece and the outside pawn win it' : 'a king-and-pawn endgame — every tempo counts';
  }
  return null; // mixed major pieces → skip
}

/** Name a mate PATTERN when the move is checkmate and the geometry is
 *  unambiguous (back-rank / smothered). Returns null otherwise — the board
 *  shows the mate; we only add the NAME when we're certain (G0). */
function nameMatePattern(chessAfterMate: Chess, mv: Move): string | null {
  if (!chessAfterMate.isCheckmate()) return null;
  const mated: 'w' | 'b' = chessAfterMate.turn(); // side to move is the mated side
  // Locate the mated king.
  let kingSq: string | null = null;
  for (const row of chessAfterMate.board()) {
    for (const cell of row) if (cell && cell.type === 'k' && cell.color === mated) kingSq = cell.square;
  }
  if (!kingSq) return null;
  const kf = kingSq.charCodeAt(0) - 97;
  const kr = Number(kingSq[1]) - 1;

  // Smothered: a KNIGHT delivered it and every square around the king is
  // occupied by the mated side's OWN pieces (no empty flight, no enemy blocker).
  if (mv.piece === 'n') {
    let allOwn = true;
    let any = false;
    for (let df = -1; df <= 1; df++) {
      for (let dr = -1; dr <= 1; dr++) {
        if (df === 0 && dr === 0) continue;
        const nf = kf + df;
        const nr = kr + dr;
        if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
        any = true;
        const occ = chessAfterMate.get(`${String.fromCharCode(97 + nf)}${nr + 1}` as Sq);
        if (!occ || occ.color !== mated) { allOwn = false; break; }
      }
      if (!allOwn) break;
    }
    if (any && allOwn) return "Smothered mate — the king boxed in by its own pieces.";
  }

  // Back-rank: the mated king sits on its own back rank, and its three forward
  // squares are all blocked by its OWN pawns (the classic "luft never made").
  const backRank = mated === 'w' ? 0 : 7;
  if (kr === backRank && (mv.piece === 'r' || mv.piece === 'q')) {
    const fwd = mated === 'w' ? 1 : -1;
    let blocked = 0;
    let flight = 0;
    for (let df = -1; df <= 1; df++) {
      const nf = kf + df;
      const nr = kr + fwd;
      if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
      flight++;
      const occ = chessAfterMate.get(`${String.fromCharCode(97 + nf)}${nr + 1}` as Sq);
      if (occ && occ.type === 'p' && occ.color === mated) blocked++;
    }
    if (flight > 0 && blocked === flight) return 'Back-rank mate — the king trapped behind its own pawns.';
  }
  return null;
}

/**
 * §7 CONVERSION teaching — the MATE PATTERN when a student move is a detectable
 * back-rank / smothered mate; else null. (Endgame-phase naming is a one-shot,
 * handled by the caller via `nameEndgamePhase` + a flag, so it fires exactly
 * once per game rather than on every endgame ply.) SILENCE otherwise — no
 * per-move filler in the middlegame. All computed (chess.js); nothing invented.
 */
export function buildReviewConversionTeaching(
  fenBefore: string,
  san: string,
): string | null {
  const chess = new Chess(fenBefore);
  let mv: Move;
  try {
    const applied = chess.move(san);
    if (!applied) return null;
    mv = applied;
  } catch {
    return null;
  }
  const mate = nameMatePattern(chess, mv);
  if (mate) return mate;

  // GENERIC CHECKMATE — the move delivers mate but the geometry isn't a named
  // pattern (back-rank / smothered). We still NAME it as checkmate: it IS mate
  // (board truth, G0 — chess.js confirms it), and the finish is the single most
  // important beat of the game. Without this the mating move fell through to the
  // plyFacts fallback ("the rook gives check, the fork is extra sauce") and never
  // said "mate" — the audit's MATE gate caught it (2026-07-20, Rd8# Opera game).
  if (chess.isCheckmate()) {
    const pieceLabel = ({ p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const)[mv.piece] ?? 'piece';
    return `Checkmate — the ${pieceLabel} finishes it, and the king has no legal reply. Game over.`;
  }

  // KING CENTRALIZATION — the king is a fighting piece in the endgame. When the
  // heavy pieces are off and the king steps toward the center, that's a real
  // technique worth naming (currently silent). Board-true: no queens, light
  // material, and the king's move reduces its distance to the center.
  if (mv.piece === 'k' && !mv.san.startsWith('O-O')) {
    let pieces = 0;
    let queen = false;
    for (const row of chess.board()) {
      for (const c of row) {
        if (!c || c.type === 'k') continue;
        pieces++;
        if (c.type === 'q') queen = true;
      }
    }
    const centerDist = (sq: string): number =>
      Math.max(Math.abs((sq.charCodeAt(0) - 97) - 3.5), Math.abs((Number(sq[1]) - 1) - 3.5));
    if (!queen && pieces <= 8 && centerDist(mv.to) < centerDist(mv.from)) {
      return "The king marches toward the center — in the endgame it's a fighting piece, and an active king often decides the game.";
    }
  }
  return null;
}

/** THE BISHOP'S SQUARE IN A PAWN CHAIN (6si_sctYAS0#13, Bd3 in the French
 *  Advance): the mover's centre pawns (files c–f) are two or more, all on the
 *  colour the bishop does not stand on, and the bishop stands right behind
 *  one of them (on the same file, one rank back): the chain never blocks it,
 *  and from there its diagonal runs into their half. */
function bishopPastChain(b: Chess, mv: Move): { pawns: string[]; dark: boolean; behind: string } | null {
  const sqDark = (sq: string): boolean => (sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 1;
  const dark = sqDark(mv.to);
  const pawns: string[] = [];
  for (const row of b.board()) for (const c of row) {
    if (!c || c.type !== 'p' || c.color !== mv.color || !'cdef'.includes(c.square[0])) continue;
    if (Number(c.square[1]) < 3 || Number(c.square[1]) > 6) continue;
    if (sqDark(c.square) === dark) return null;
    pawns.push(c.square);
  }
  if (pawns.length < 2) return null;
  const ahead = mv.color === 'w' ? 1 : -1;
  const behind = `${mv.to[0]}${Number(mv.to[1]) + ahead}`;
  if (!pawns.includes(behind)) return null;
  return { pawns: pawns.sort(), dark, behind };
}
