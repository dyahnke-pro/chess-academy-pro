// reviewPieceItinerary — §1 "piece routes as itineraries" (the transcript gap:
// Naroditsky narrates a knight's journey "f3–d2–c4", not three single moves).
//
// 100% G0/G3: the route is the piece's ACTUAL path in THIS game — chess.js
// replays the moves and chains each hop (a move whose FROM square is where the
// same piece last landed). Nothing is invented; we never fabricate a maneuver
// the student didn't play. A route only surfaces when it's a real REROUTE — a
// minor piece taking ≥2 hops to reach an ADVANCED square (its journey is the
// lesson, not a one-move development).

import { Chess } from 'chess.js';
import type { PieceSymbol } from 'chess.js';
import { homeSquaresOf } from './development';

const PIECE_LABEL: Record<string, string> = { n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };

export interface PieceItinerary {
  /** 1-based ply where the maneuver completes (the last hop). */
  ply: number;
  pieceType: 'n' | 'b' | 'r' | 'q';
  /** The chained squares, e.g. ['f3','d2','c4']. */
  route: string[];
  /** Grounded narration naming the whole route. */
  text: string;
}

interface ActiveRoute {
  pieceType: PieceSymbol;
  color: 'w' | 'b';
  squares: string[];
}

/** Is the square advanced enough that reaching it was worth a maneuver? Ranks
 *  4-6 for White / 3-5 for Black (out of your own half, toward the enemy). */
function isAdvanced(square: string, color: 'w' | 'b'): boolean {
  const r = Number(square[1]);
  return color === 'w' ? r >= 4 && r <= 6 : r >= 3 && r <= 5;
}

/**
 * Detect the student's real piece reroutes and return an itinerary beat for
 * each, keyed by the ply it completes. Minor pieces only — a knight/bishop
 * journey is the classic teaching maneuver. The BAR is the detector's own
 * (minor piece, ≥ 2 hops, landing advanced, one route per piece+origin); a
 * `budget` used to keep only the first two (B10, 2026-09-22) — a count that
 * could not know whether the third reroute was the game's best lesson.
 */
export function detectPieceItineraries(
  sans: string[],
  playerColor: 'white' | 'black',
): Map<number, PieceItinerary> {
  const studentWB: 'w' | 'b' = playerColor === 'white' ? 'w' : 'b';
  const chess = new Chess();
  // Active routes keyed by the square the piece currently sits on.
  const bySquare = new Map<string, ActiveRoute>();
  const found: PieceItinerary[] = [];
  const emittedRoutes = new Set<string>(); // dedup by piece+first-square

  for (let i = 0; i < sans.length; i++) {
    let mv;
    try {
      mv = chess.move(sans[i]);
    } catch {
      break; // an unparseable SAN — stop, keep what we have
    }
    if (!mv) break;
    const ply = i + 1;
    // A capture removes any route the captured piece owned on `to`.
    if (mv.captured) bySquare.delete(mv.to);

    if (mv.color !== studentWB) {
      // Opponent move: it may vacate/occupy squares, but we only chart the
      // student's own pieces. Still, if the student's route piece was captured
      // above we've handled it; move on.
      continue;
    }

    // A CAPTURE ENDS THE JOURNEY (learn-mistakes-only bug 8): the piece went
    // there to take, so no route passes through the capture square — any
    // journey from here starts on it ("by way of e6" said of a bishop that
    // took on e6 was a trade, not a reroute).
    if (mv.captured) {
      bySquare.delete(mv.from);
      bySquare.set(mv.to, { pieceType: mv.piece, color: mv.color, squares: [mv.to] });
      continue;
    }

    // Continue an existing route if this piece stepped off its last square.
    const prior = bySquare.get(mv.from);
    let route: ActiveRoute;
    if (prior && prior.pieceType === mv.piece && prior.color === mv.color) {
      bySquare.delete(mv.from);
      prior.squares.push(mv.to);
      bySquare.set(mv.to, prior);
      route = prior;
    } else {
      route = { pieceType: mv.piece, color: mv.color, squares: [mv.from, mv.to] };
      bySquare.set(mv.to, route);
    }

    // A real reroute = a minor piece, ≥3 squares (2+ hops), landing advanced.
    const key = `${route.pieceType}:${route.squares[0]}`;
    if (
      (route.pieceType === 'n' || route.pieceType === 'b')
      && route.squares.length >= 3
      && isAdvanced(mv.to, studentWB)
      && !emittedRoutes.has(key)
    ) {
      emittedRoutes.add(key);
      // The journey said the way a person says it — where it went and the
      // stop on the way ("by way of g3"), never the squares in a row; the
      // board draws the whole route.
      const via = route.squares[route.squares.length - 2];
      const label = PIECE_LABEL[route.pieceType];
      found.push({
        ply,
        pieceType: route.pieceType,
        route: route.squares.slice(),
        text: `Follow the ${label}'s journey: by way of ${via}, it reaches ${mv.to}.`,
      });
    }
  }

  // Chronological — you learn as you go.
  found.sort((a, b) => a.ply - b.ply);
  return new Map(found.map((it) => [it.ply, it]));
}

/** THE ITINERARY THIS MOVE COMPLETES, either seat: the game so far (`history`)
 *  and the move `san`; the mover's minor piece that, with this move, has taken
 *  two or more hops to an advanced square. The one detector above, read at
 *  the move (the registry's `pieceItinerary`). */
export function itineraryAt(fenBefore: string, history: readonly string[], san: string): { itin: PieceItinerary; mover: 'w' | 'b' } | null {
  // The game behind the move must be the one on the board: replayed from the
  // start, it reaches `fenBefore` (a lesson from a set-up board has no game).
  const replay = new Chess();
  try { for (const m of history) replay.move(m); } catch { return null; }
  if (replay.fen().split(' ').slice(0, 4).join(' ') !== fenBefore.split(' ').slice(0, 4).join(' ')) return null;
  const mover = replay.turn();
  const it = detectPieceItineraries([...history, san], mover === 'w' ? 'white' : 'black').get(history.length + 1);
  return it ? { itin: it, mover } : null;
}

/** The itinerary said from the speaker's seat. */
export function itineraryLine(it: PieceItinerary, mine: boolean): string {
  const label = PIECE_LABEL[it.pieceType];
  const to = it.route[it.route.length - 1];
  const via = it.route[it.route.length - 2];
  return mine
    ? it.text
    : `Their ${label} came to ${to} by way of ${via}. It took the long road instead of settling for its first square.`;
}


/** THE TARGET THAT HAD ALREADY GONE (mirror -FRuDd_oXz4 #263: "…exf4, and no bishop hangs any more"): a pawn
 *  capture lands where the pawn attacks a square a piece of the other side stood on a few moves ago — while this
 *  same pawn already stood on the square it captures from — and that piece left by a capture of its own. The
 *  pawn now hits no unit at all: the capture would have come with a hit on that piece and comes with none.
 *  Read from the game behind the move (replayed to `fenBefore`), within that side's last three moves. */
export interface VacatedTarget { mover: 'w' | 'b'; piece: 'n' | 'b' | 'r' | 'q'; square: string; left: string; movesAgo: number }
export function vacatedTargetAt(fenBefore: string, history: readonly string[], san: string): VacatedTarget | null {
  const replay = new Chess();
  const boards: string[] = [replay.fen()];
  const played: Array<ReturnType<Chess['move']>> = [];
  try { for (const h of history) { played.push(replay.move(h)); boards.push(replay.fen()); } } catch { return null; }
  if (replay.fen().split(' ').slice(0, 4).join(' ') !== fenBefore.split(' ').slice(0, 4).join(' ')) return null;
  const mover = replay.turn();
  let m: ReturnType<Chess['move']>;
  try { m = replay.move(san); } catch { return null; }
  if (m.piece !== 'p' || !m.captured) return null;
  const them = mover === 'w' ? 'b' : 'w';
  const files = 'abcdefgh'; const f = files.indexOf(m.to[0]); const r = Number(m.to[1]) + (mover === 'w' ? 1 : -1);
  const hit = [f - 1, f + 1].filter((x) => x >= 0 && x < 8 && r >= 1 && r <= 8).map((x) => `${files[x]}${r}`);
  // The pawn hits nothing where it lands.
  if (hit.some((sq) => { const x = replay.get(sq as Parameters<Chess['get']>[0]); return !!x && x.color === them; })) return null;
  // Their last three moves, newest first: one that took a piece off a square the pawn now attacks, by a capture.
  let ago = 0;
  for (let i = history.length - 1; i >= 0 && ago < 3; i -= 1) {
    const h = played[i];
    if (h.color !== them) continue;
    ago += 1;
    if (h.piece === 'p' || h.piece === 'k' || !h.captured || !hit.includes(h.from)) continue;
    // This pawn already stood where it captures from, and its capture square is not the one the piece went to.
    const then = new Chess(boards[i]);
    const pawn = then.get(m.from);
    if (!pawn || pawn.type !== 'p' || pawn.color !== mover) continue;
    return { mover, piece: h.piece, square: h.from, left: h.san.replace(/[+#]/g, ''), movesAgo: ago };
  }
  return null;
}

/** That reading said from the speaker's seat (`mine`: the pawn capture is the student's). */
export function vacatedTargetLine(v: VacatedTarget, san: string, mine: boolean): string {
  const name = `${v.mover === 'b' ? '…' : ''}${san.replace(/[+#!?]/g, '')}`;
  const whose = mine ? 'their' : 'your';
  const left = `${v.mover === 'b' ? '' : '…'}${v.left}`;
  return `${name} takes without hitting anything: ${whose} ${PIECE_LABEL[v.piece]} had already left ${v.square} with ${left}, so the pawn that would have attacked it there gains no time.`;
}

/** THE TEMPO THAT CAPTURE WON, SPENT (mirror -FRuDd_oXz4 #264): the move right after a pawn capture that hit
 *  nothing because the piece it would have hit had already left by a capture of its own (`vacatedTargetAt`).
 *  Read for the side whose piece had left: no piece of theirs needs to step away, so the move is free, and this
 *  move brings a queen, rook or minor piece off its home square for the first time in the game. Read from the
 *  game behind the move (replayed to `fenBefore`). */
export interface TempoSpent { vacated: VacatedTarget; capture: string; piece: 'n' | 'b' | 'r' | 'q'; from: string }
const HOME: Record<'w' | 'b', Record<'n' | 'b' | 'r' | 'q', readonly string[]>> = {
  w: { n: homeSquaresOf('n', 'w'), b: homeSquaresOf('b', 'w'), r: homeSquaresOf('r', 'w'), q: homeSquaresOf('q', 'w') },
  b: { n: homeSquaresOf('n', 'b'), b: homeSquaresOf('b', 'b'), r: homeSquaresOf('r', 'b'), q: homeSquaresOf('q', 'b') },
};
export function tempoSpentAt(fenBefore: string, history: readonly string[], san: string): TempoSpent | null {
  if (history.length < 1) return null;
  const prior = history.slice(0, -1);
  const capture = history[history.length - 1];
  const replay = new Chess();
  const played: Array<ReturnType<Chess['move']>> = [];
  try { for (const h of prior) played.push(replay.move(h)); } catch { return null; }
  const vacated = vacatedTargetAt(replay.fen(), prior, capture);
  if (!vacated) return null;
  try { replay.move(capture); } catch { return null; }
  if (replay.fen().split(' ').slice(0, 4).join(' ') !== fenBefore.split(' ').slice(0, 4).join(' ')) return null;
  const mover = replay.turn();
  if (mover === vacated.mover) return null;
  let m: ReturnType<Chess['move']>;
  try { m = replay.move(san); } catch { return null; }
  if (m.captured || m.piece === 'p' || m.piece === 'k') return null;
  const piece = m.piece;
  if (!HOME[mover][piece].includes(m.from)) return null;
  // First time off that square: no earlier move of the mover's left it or landed on it.
  if (played.some((p) => p.color === mover && (p.from === m.from || p.to === m.from))) return null;
  return { vacated, capture: capture.replace(/[+#!?]/g, ''), piece, from: m.from };
}

/** That reading said from the speaker's seat (`mine`: the move is the student's). */
export function tempoSpentLine(t: TempoSpent, san: string, mine: boolean): string {
  const dot = (side: 'w' | 'b', s: string): string => `${side === 'b' ? '…' : ''}${s.replace(/[+#!?]/g, '')}`;
  const mover = t.vacated.mover === 'w' ? 'b' : 'w';
  const whose = mine ? 'your' : 'their';
  return `${dot(mover, t.vacated.left)} first paid off: ${dot(t.vacated.mover, t.capture)} hit nothing, so ${mine ? 'you' : 'they'} had a free move, and ${dot(mover, san)} spends it bringing ${whose} ${PIECE_LABEL[t.piece]} out from ${t.from}.`;
}

/** THE BISHOP THAT IS NO LONGER THERE TO DO ITS JOB (mirror -FRuDd_oXz4 #322): the mover puts a piece on a square
 *  where an enemy bishop, from an empty square no pawn of the mover covers, would hit it and another of the
 *  mover's pieces (a knight or more, never the king) at once — and the other side has no bishop of that colour
 *  left, because theirs was captured earlier in this game (within the last three moves of each side), from a square one bishop move from that square, and one of the two hit is a queen or a rook; a bishop there would stand (the other side covers that square at least as often as the mover). A piece that has left
 *  the board can no longer do its job. Read from the game behind the move (replayed to `fenBefore`). */
export interface GoneBishop { mover: 'w' | 'b'; square: string; landed: string; landedPiece: 'n' | 'b' | 'r' | 'q'; other: string; otherPiece: 'n' | 'b' | 'r' | 'q'; light: boolean; takenBy: string }
const isLight = (sq: string): boolean => ('abcdefgh'.indexOf(sq[0]) + Number(sq[1])) % 2 === 0;
/** The square `to` is one bishop move from `from` on this board: same diagonal, nothing between. */
function oneBishopStep(board: ReturnType<Chess['board']>, from: string, to: string): boolean {
  const files = 'abcdefgh';
  const f0 = files.indexOf(from[0]); const r0 = Number(from[1]); const f1 = files.indexOf(to[0]); const r1 = Number(to[1]);
  if (Math.abs(f1 - f0) !== Math.abs(r1 - r0) || f0 === f1) return false;
  const df = Math.sign(f1 - f0); const dr = Math.sign(r1 - r0);
  for (let k = 1; k < Math.abs(f1 - f0); k += 1) if (board[8 - (r0 + dr * k)][f0 + df * k]) return false;
  return true;
}
export function goneBishopAt(fenBefore: string, history: readonly string[], san: string): GoneBishop | null {
  const replay = new Chess();
  const played: Array<ReturnType<Chess['move']>> = [];
  try { for (const h of history) played.push(replay.move(h)); } catch { return null; }
  if (replay.fen().split(' ').slice(0, 4).join(' ') !== fenBefore.split(' ').slice(0, 4).join(' ')) return null;
  const mover = replay.turn();
  const them = mover === 'w' ? 'b' : 'w';
  let m: ReturnType<Chess['move']>;
  try { m = replay.move(san); } catch { return null; }
  if (m.piece === 'p' || m.piece === 'k') return null;
  const board = replay.board();
  const at = (f: number, r: number) => board[8 - r][f];
  const files = 'abcdefgh';
  const theirBishops = board.flat().filter((x): x is NonNullable<typeof x> => !!x && x.color === them && x.type === 'b').map((x) => isLight(x.square));
  // Squares a bishop of theirs would stand on, hitting the landed piece and one more of the mover's.
  const lf = files.indexOf(m.to[0]); const lr = Number(m.to[1]);
  for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    for (let k = 1; k < 8; k += 1) {
      const f = lf + df * k; const r = lr + dr * k;
      if (f < 0 || f > 7 || r < 1 || r > 8) break;
      if (at(f, r)) break;
      const sq = `${files[f]}${r}`;
      const light = isLight(sq);
      if (theirBishops.includes(light)) continue;
      // No pawn of the mover covers the square.
      const pr = r + (mover === 'w' ? -1 : 1);
      if ([f - 1, f + 1].some((x) => x >= 0 && x < 8 && pr >= 1 && pr <= 8 && at(x, pr)?.type === 'p' && at(x, pr)?.color === mover)) continue;
      // From there, the other diagonals: a second piece of the mover's, a knight or more.
      for (const [ef, er] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        if (ef === -df && er === -dr) continue;
        for (let j = 1; j < 8; j += 1) {
          const g = f + ef * j; const s = r + er * j;
          if (g < 0 || g > 7 || s < 1 || s > 8) break;
          const x = at(g, s);
          if (!x) continue;
          if (x.color === mover && x.type !== 'p' && x.type !== 'k' && x.square !== m.to) {
            // Their bishop of that colour was captured in this game, within their last ten moves.
            if (x.type !== 'q' && x.type !== 'r' && m.piece !== 'q' && m.piece !== 'r') break;
            let ago = 0; let takenBy: string | null = null; let takenOn: string | null = null;
            for (let i = played.length - 1; i >= 0 && ago < 6; i -= 1) {
              ago += 1;
              const p = played[i];
              if (p.color === mover && p.captured === 'b' && isLight(p.to) === light) { takenBy = p.san; takenOn = p.to; break; }
            }
            if (!takenBy || !takenOn || !oneBishopStep(board, takenOn, sq)) break;
            // A bishop there would stand: the other side covers the square at least as often as the mover does.
            const cover = (c: 'w' | 'b'): number => replay.attackers(sq as Parameters<Chess['get']>[0], c).length;
            if (cover(mover) > 0 && cover(them) < cover(mover)) break;
            return { mover, square: sq, landed: m.to, landedPiece: m.piece, other: x.square, otherPiece: x.type, light, takenBy: takenBy.replace(/[+#!?]/g, '') };
          }
          break;
        }
      }
    }
  }
  return null;
}

/** That reading said from the speaker's seat (`mine`: the move is the student's). */
export function goneBishopLine(g: GoneBishop, san: string, mine: boolean): string {
  const name = `${g.mover === 'b' ? '…' : ''}${san.replace(/[+#!?]/g, '')}`;
  const bis = `${mine ? 'their' : 'your'} ${g.light ? 'light' : 'dark'}-squared bishop`;
  const own = mine ? 'your' : 'their';
  const B = g.mover === 'w' ? '…B' : 'B';
  return `${name} has nothing to fear from ${B}${g.square}: ${bis} is off the board, so no bishop is left to come to ${g.square} and hit ${own} ${PIECE_LABEL[g.landedPiece]} on ${g.landed} and ${own} ${PIECE_LABEL[g.otherPiece]} on ${g.other} at once.`;
}
