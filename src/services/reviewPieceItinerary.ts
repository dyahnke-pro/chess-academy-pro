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
    const pawn = then.get(m.from as Parameters<Chess['get']>[0]);
    if (!pawn || pawn.type !== 'p' || pawn.color !== mover) continue;
    return { mover, piece: h.piece as VacatedTarget['piece'], square: h.from, left: h.san.replace(/[+#]/g, ''), movesAgo: ago };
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
