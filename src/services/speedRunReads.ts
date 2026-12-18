// SPEED-RUN READS, batch 1 — checked against existing computers first (phase
// change → phaseTransitionDetector/principleVoice; sole defender → tacticsDetector
// overload: those are NOT here, by design; lines opened are READ from boardDelta).
// (the saved build queue, docs/naroditsky-insight-catalogue.md
// §BUILD QUEUE). Pure board reads, each one of his habits of thought, handed to
// the one producer (`thinkAloud.depthClauses`) as `speedrun-read` facts the one
// door ranks. G0: nothing here decides — each says what the board shows.
import type { NamedMove } from './studentMoveNaming';
import { Chess, type Square } from 'chess.js';
import { MATERIAL_VALUE } from './pieceValues';
import { PIECE_NAMES } from '../types/tacticTypes';
import { sayMoveClause } from './spokenMove';
import { criticalityThresholds } from './criticalityScan';
import { captureRead, legalSeeGainFor } from './positionReadingService';
import { isPinnedPiece } from './nextPlans';
import { isOutpost } from './outpost';
import { findLoosePieces } from './loosePieces';
import { computeBoardDelta } from './boardDelta';
import { costStakes, piecePoints, type FactStakes } from './factStakes';
import { moverCp } from './winChance';
import { findPawnBreaks, findWeakPawns } from './positionReadingService';
import { computeMustDefend, flipSideToMove } from './threatOut';
import { computePieceRoute } from './forwardTeaching';
import { knightReach } from './moveInsight';
import type { GamePromise } from './learnBoardTeaching';
import { countWord, withArticle } from '../utils/andList';
import { openSentence } from '../utils/openSentence';
import { pieceRef } from './pieceRef';
import { renderDecisionWeight, renderDecisionWeightIdea } from './teachingSentence';

const name = (p: string): string => PIECE_NAMES[p] ?? 'piece';
/** PHRASING ROTATES, NEVER ROLLS (CLAUDE.md §THE FOUNDATION): keyed on the
 *  move number, so a replay says the same thing and a game does not. */
const rot = (fen: string, ...forms: string[]): string => forms[Number(fen.split(' ')[5] ?? 1) % forms.length];
const play = (fen: string, san: string): { board: Chess; move: ReturnType<Chess['move']> } | null => {
  try { const board = new Chess(fen); const move = board.move(san); return move ? { board, move } : null; } catch { return null; }
};
const sanOf = (fen: string, uci: string | undefined): string | null => {
  if (!uci || uci.length < 4) return null;
  try { return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san; } catch { return null; }
};

interface Read { text: string; squares?: string[]; /** It names the engine's move — speaks only where the move may be named. */ namesMove?: boolean; /** What rides on it (factStakes) — the ranker orders by this. */ stakes?: FactStakes; /** The IDEA without the move — spoken when the move is held back (named only where earned). */ idea?: string; /** The squares the IDEA names — lit while it is said (never the held move's own). */ ideaSquares?: string[]; /** REQUIRED: the once-per-game claim, keyed by the fact and its square (the voice package drops a repeat under any stem — Black walk 2026-10-19, "overprotect d5" said on two moves). */ claim: string; /** What would pay this idea off, and the line that closes the loop (the thread across moves). */ promise?: GamePromise; /** The student's move the IDEA points at by its piece ("your knight has a forcing move" with one knight move that forces it) — the door holds the idea while that move is theirs to play (OS-10). */ ideaNames?: NamedMove }
type Lines = ReadonlyArray<{ moves: readonly string[]; evaluation: number; mate: number | null }>;

/** The squares the named moves land on, played from `fen` — lit while the
 *  sentence that names them is said. A move that does not play is skipped. */
const toSquares = (fen: string, sans: readonly string[]): string[] => sans.flatMap((san) => { const p = play(fen, san); return p ? [p.move.to] : []; });

/** The cost of NOT playing line one: centipawns between it and line two. */
const choiceGap = (fen: string, lines: Lines): number | null => (lines.length >= 2 ? moverCp(fen, lines[0]) - moverCp(fen, lines[1]) : null);
const pieceStakes = (type: string, plies: number): FactStakes | undefined => (piecePoints(type) > 0 ? { points: piecePoints(type), plies } : undefined);

/** #23 WHO RELEASES THE TENSION: you can capture into the tension, the engine
 *  does not — keep it, and let them be the one to release. */
export function keepTension(fen: string, me: 'w' | 'b', bestSan: string | null): Read | null {
  if (!bestSan) return null;
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  if (b.turn() !== me) return null;
  // En passant is not tension: it lands on an empty square ("their pawn on g6"
  // with the pawn on g5 — scale replay 2026-10-06).
  const tension = b.moves({ verbose: true }).find((m) => m.piece === 'p' && m.captured === 'p' && !m.isEnPassant());
  if (!tension || bestSan.replace(/[+#]/g, '') === tension.san.replace(/[+#]/g, '')) return null;
  const best = play(fen, bestSan);
  if (!best || best.move.captured) return null;
  return { claim: `srr:keep-tension:${tension.from}${tension.to}`,
    text: rot(fen, `Keep the tension between your pawn on ${tension.from} and theirs on ${tension.to} — whoever takes first releases it, and right now that helps them, not you.`, `Don't take on ${tension.to} yet — your pawn on ${tension.from} and theirs stare at each other, and releasing that tension helps them.`, `Leave the pawns on ${tension.from} and ${tension.to} where they are — the side that captures first gives the other the freer game here.`),
    squares: [tension.from, tension.to],
  };
}

/** "ANY MOVE IS FINE" (A12, his "know which decisions matter — spend ten
 *  seconds"): the top three moves sit within a hair of each other. */
export function anyMoveFine(fen: string, lines: Lines, played: string | null = null): Read | null {
  // Out of the opening only: "several moves are equal" on move one is true and teaches nothing.
  if (lines.length < 3 || Number(fen.split(' ')[5] ?? 1) < 8) return null;
  const cps = lines.slice(0, 3).map((l) => moverCp(fen, l));
  // The SAME bar the one criticality read uses (`criticalityThresholds`): all
  // three inside an inaccuracy of each other is "no real decision here".
  if (Math.max(...cps) - Math.min(...cps) >= criticalityThresholds().notable || Math.abs(cps[0]) > 300) return null;
  const sans = lines.slice(0, 3).map((l) => sanOf(fen, l.moves[0])).filter((x): x is string => !!x);
  if (sans.length < 3) return null;
  // 🔴 THE BOARD IS READ FOR THE MOVE ON IT (2026-12-06). A lesson and
  // Review read this board BEFORE the move they narrate, after the move is
  // played — so "for your next move" was said about the move just made. When
  // the board carries a played move, the read speaks of THAT move, and only
  // when it is one of the equal moves (otherwise the choice did matter, and
  // the move's own grade says so).
  if (played !== null) {
    const clean = (s: string): string => s.replace(/[+#!?]/g, '');
    if (!sans.some((s) => clean(s) === clean(played))) return null;
    return { idea: renderDecisionWeightIdea(true, fen), claim: 'srr:any-move-fine', namesMove: true, text: renderDecisionWeight({ moves: sans, played, mine: true, mover: fen.split(' ')[1] === 'b' ? 'b' : 'w' }, fen) };
  }
  // It speaks of the move IN FRONT of the student, and often beside the
  // verdict on the one they just played (Learn tape 2026-10-15) — so every
  // stem says which move it means. The board fact alone: clock advice is
  // never said (David 2026-11-19).
  return { idea: renderDecisionWeightIdea(false, fen), claim: 'srr:any-move-fine', namesMove: true, text: renderDecisionWeight({ moves: sans, played: null, mine: true, mover: fen.split(' ')[1] === 'b' ? 'b' : 'w' }, fen) };
}

/** D2 THE UGLY MOVE THAT IS CORRECT ("the hardest move to make"): the engine's
 *  best doubles your own pawns, or walks a piece back to its home rank. */
/** No held idea (Smith-Morra walk 2026-10-19, ply 35: "the best move here is
 *  an ugly pawn move — it doubles your own pawns", next move axb3): the
 *  description picks out the one move. Held, it stays quiet. */
export function uglyButRight(fen: string, bestSan: string | null): Read | null {
  if (!bestSan) return null;
  const r = play(fen, bestSan);
  if (!r) return null;
  const me = r.move.color;
  const home = me === 'w' ? '1' : '8';
  const doubled = (b: Chess): number => {
    let n = 0;
    for (const f of 'abcdefgh') {
      let k = 0;
      for (let rk = 1; rk <= 8; rk += 1) { const p = b.get(`${f}${rk}` as Square); if (p && p.type === 'p' && p.color === me) k += 1; }
      if (k > 1) n += 1;
    }
    return n;
  };
  let before: Chess;
  try { before = new Chess(fen); } catch { return null; }
  const retreatHome = r.move.piece !== 'p' && r.move.piece !== 'k' && r.move.to[1] === home && r.move.from[1] !== home && !r.move.captured;
  const doublesOwn = doubled(r.board) > doubled(before);
  if (!retreatHome && !doublesOwn) return null;
  const why = doublesOwn ? 'it doubles your own pawns' : `it walks your ${name(r.move.piece)} back home`;
  // Two sentences, never three dashes in one (Learn tape 2026-10-15).
  return { claim: `srr:ugly:${r.move.to}`, namesMove: true, text: `${sayMoveClause(r.move.san, fen).replace(/^./, (c) => c.toUpperCase())} looks ugly — ${why} — but it is the move. Don't reject a move for how it looks. Check it.` };
}

/** C8 WHICH SIDE TO CASTLE: both ways are legal and one wing's pawn cover is
 *  intact while the other has holes or a half-open file. */
export function castleSide(fen: string, me: 'w' | 'b'): Read | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  if (b.turn() !== me) return null;
  const sans = b.moves();
  if (!sans.includes('O-O') || !sans.includes('O-O-O')) return null;
  const rank = me === 'w' ? '2' : '7';
  const cover = (files: readonly string[]): number => files.filter((f) => { const p = b.get(`${f}${rank}` as Square); return p && p.type === 'p' && p.color === me; }).length;
  const short = cover(['f', 'g', 'h']); const long = cover(['a', 'b', 'c']);
  if (short === long) return null;
  const side = short > long ? 'short' : 'long';
  return { claim: 'srr:castle-side', promise: { key: 'castle', piece: 'k', square: `${side === 'short' ? 'g' : 'c'}${me === 'w' ? '1' : '8'}`, say: `Castled ${side} — onto the wing whose pawns are still at home.` }, text: rot(fen, `If you castle, castle ${side}: the pawns on that wing are still at home (${Math.max(short, long)} of 3), the other wing has already been loosened.`, `Castle ${side} when you castle — that wing's pawns are intact (${Math.max(short, long)} of 3). The other side is already loosened.`) };
}

/** A4 PROVOKE THE COMMITMENT ("Be2 provokes …c4, which releases the pressure"):
 *  the engine's best move is answered by a pawn advance that fixes their pawn
 *  on a square in your half you can aim at. */
export function provokes(fen: string, lines: Lines): Read | null {
  const l = lines[0];
  if (!l || l.moves.length < 2) return null;
  const best = sanOf(fen, l.moves[0]);
  if (!best) return null;
  const after = play(fen, best);
  if (!after) return null;
  const replySan = sanOf(after.board.fen(), l.moves[1]);
  const reply = replySan ? play(after.board.fen(), replySan) : null;
  if (!reply || reply.move.piece !== 'p' || reply.move.captured) return null;
  const rel = reply.move.color === 'w' ? Number(reply.move.to[1]) : 9 - Number(reply.move.to[1]);
  if (rel < 5) return null;
  return { claim: `srr:provokes:${reply.move.to}`, idea: `${openSentence(withArticle(name(after.move.piece)))} move here makes them commit their ${reply.move.from[0]}-pawn — a committed pawn is fixed, and becomes something to aim at.`, namesMove: true, text: `${sayMoveClause(best, fen).replace(/^./, (c) => c.toUpperCase())} invites ${sayMoveClause(reply.move.san, after.board.fen())} — once that pawn commits to ${reply.move.to}, it is fixed and becomes something to aim at.`, squares: [reply.move.to] };
}

// ── batch 2 (each checked against the existing computers first) ─────────────

/** The capture on `square` still wins at every turn of `me` along `line`
 *  (UCI, from `fen`), until the line itself takes there. False when the line
 *  is too short to show it past their first reply, or a move fails to play. */
function materialKeeps(fen: string, line: readonly string[], square: Square, me: 'w' | 'b'): boolean {
  let board: Chess;
  try { board = new Chess(fen); } catch { return false; }
  let checked = 0;
  for (let i = 0; i < line.length; i += 1) {
    const u = line[i];
    if (i > 0 && board.turn() === me) {
      if (u.slice(2, 4) === square && board.get(square)) return true;
      if (legalSeeGainFor(board.fen(), square, me) <= 0) return false;
      checked += 1;
    }
    try { board.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; }
  }
  if (board.turn() === me) {
    if (legalSeeGainFor(board.fen(), square, me) <= 0) return false;
    checked += 1;
  }
  return checked > 0;
}

/** #39 THE THREAT IS STRONGER THAN THE EXECUTION: you can win material right
 *  now, and the engine prefers a quiet move that keeps it hanging. */
export function threatStronger(fen: string, me: 'w' | 'b', lines: Lines): Read | null {
  const best = lines[0];
  const bestSan = sanOf(fen, best?.moves?.[0]);
  if (!best || !bestSan || /x/.test(bestSan)) return null;
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  if (b.turn() !== me) return null;
  const grab = b.moves({ verbose: true }).find((m) => m.captured && legalSeeGainFor(fen, m.to, me) > 0);
  if (!grab) return null;
  const grabLine = lines.find((l) => sanOf(fen, l.moves[0]) === grab.san);
  if (grabLine && moverCp(fen, best) - moverCp(fen, grabLine) < criticalityThresholds().notable) return null;
  // "THE MATERIAL WILL KEEP" MUST BE TRUE (walk 2026-10-07, 10.Bb5: said while
  // the engine's move was a kick that won a piece for another reason). After the
  // engine's move AND their best reply, the same capture must still win —
  // otherwise the target simply walks away and the sentence is false.
  // And it must keep through the engine's whole line, not one reply (article
  // board 2026-11-18, Korchnoi: "the material will keep" on b5 while the line
  // went a3 a5 Qf3 b4 — the pawn walked away two moves later). At every turn
  // of ours in the line the capture still wins, until the line takes it.
  if (!materialKeeps(fen, best.moves, grab.to, me)) return null;
  const gap = grabLine ? moverCp(fen, best) - moverCp(fen, grabLine) : null;
  // ONCE A GAME (claim): two consecutive moves heard it in the Learn tape.
  return { claim: 'srr:threat-stronger', promise: { key: `grab:${grab.to}`, piece: grab.piece, square: grab.to, takes: true, say: `Now you collect on ${grab.to} — the threat did its work first.` }, stakes: costStakes(gap) ?? { points: legalSeeGainFor(fen, grab.to, me), plies: 1 }, text: rot(fen, `You could take on ${grab.to} right now, but the threat is stronger than carrying it out — the material will keep, so keep it hanging over them and improve first.`, `The capture on ${grab.to} isn't going anywhere. Leave it hanging over them and make the useful move first: the threat is the stronger weapon.`, `Don't cash in on ${grab.to} yet. While the capture hangs over them they are tied up, so improve first and take it when it suits you.`), squares: [grab.to] };
}

/** A9 A PIECE HELD ONLY BY A TACTIC ("the loose b1 bishop survives tactically —
 *  recheck it every move"): more of theirs hit it than yours guard it, yet
 *  taking it loses for them. */
export function heldByTactic(fen: string, me: 'w' | 'b'): Read | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const them = me === 'w' ? 'b' : 'w';
  for (const cell of b.board().flat()) {
    if (!cell || cell.color !== me || cell.type === 'k' || cell.type === 'p') continue;
    const hits = b.attackers(cell.square, them).length;
    if (hits === 0 || hits <= b.attackers(cell.square, me).length) continue;
    // THROUGH THE SAFETY DOOR (Learn replay of his Scotch Gambit, 2026-11-08,
    // after 7.Qd5+: "Your bishop on c5 survives on a tactic … recheck it every
    // move" while the same turn said they win it). In check, a capture read
    // holds for one move only — the raw read is 0 there, never "safe".
    const read = captureRead(fen, cell.square, them);
    if (read === null || read > 0) continue;
    return { claim: `srr:held-by-tactic:${cell.square}`, stakes: pieceStakes(cell.type, 1), text: rot(fen, `Your ${name(cell.type)} on ${cell.square} is outnumbered but safe only because of a tactic — check it again after every move, because the moment the tactic disappears, so does its protection.`, `Your ${name(cell.type)} on ${cell.square} survives on a tactic, not on its guards — recheck it every move. One change and it simply hangs.`, `Count again on ${cell.square}: more of theirs hit your ${name(cell.type)} than yours guard it, and only a tactic holds it — keep checking.`), squares: [cell.square] };
  }
  return null;
}

/** C5 SECURE THE LOOSE PIECE BEFORE COLLECTING: a capture is there for you, a
 *  piece of yours is loose and hit, and the engine guards first. */
export function secureFirst(fen: string, me: 'w' | 'b', lines: Lines): Read | null {
  const bestSan = sanOf(fen, lines[0]?.moves?.[0]);
  if (!bestSan || /x/.test(bestSan)) return null;
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  // Something to COLLECT: a capture that actually wins material, not any capture.
  if (b.turn() !== me || !b.moves({ verbose: true }).some((m) => m.captured && legalSeeGainFor(fen, m.to, me) > 0)) return null;
  const loose = findLoosePieces(fen, me).find((l) => l.attacked && l.type !== 'p');
  if (!loose) return null;
  const after = play(fen, bestSan);
  if (!after || after.board.attackers(loose.square, me).length === 0 && after.move.from !== loose.square) return null;
  return { claim: `srr:secure-first:${loose.square}`, stakes: pieceStakes(loose.type, 1), text: `There is something to collect, but your ${name(loose.type)} on ${loose.square} is loose and under fire — ${rot(fen, 'secure it first. The capture will still be there.', 'tidy that up before you go collecting.', 'safety first — the material is not going anywhere.')}`, squares: [loose.square] };
}

/** B10 MUTUAL PINS: a piece of yours and a piece of theirs are both pinned to
 *  the king — whoever breaks free first wins the fight. */
export function mutualPins(fen: string): Read | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const pinned = (c: 'w' | 'b'): string | null => {
    for (const cell of b.board().flat()) if (cell && cell.color === c && cell.type !== 'k' && isPinnedPiece(b, cell.square, c)) return cell.square;
    return null;
  };
  const w = pinned('w'); const bl = pinned('b');
  if (!w || !bl) return null;
  const pts = Math.min(piecePoints(b.get(w as Square)?.type ?? ''), piecePoints(b.get(bl as Square)?.type ?? ''));
  return { claim: `srr:mutual-pins:${w}:${bl}`, stakes: pts > 0 ? { points: pts, plies: 2 } : undefined, text: `Both sides are pinned — your piece and theirs (${w} and ${bl}). Whoever breaks free first wins the fight, but kicking the pinner with a pawn costs pawn cover, so weigh it.`, squares: [w, bl] };
}

/** D1 OVERPROTECTION: your best piece sits on an outpost with a single guard —
 *  give it a second so it can never be traded off cheaply. */
export function overprotect(fen: string, me: 'w' | 'b'): Read | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  for (const cell of b.board().flat()) {
    if (!cell || cell.color !== me || (cell.type !== 'n' && cell.type !== 'b')) continue;
    if (!isOutpost(b, cell.square, me, true)) continue;
    if (b.attackers(cell.square, me).length !== 1) continue;
    return { claim: `srr:overprotect:${cell.square}`, stakes: pieceStakes(cell.type, 3), text: rot(fen, `Your ${name(cell.type)} on ${cell.square} is your best piece — overprotect it: a second guard means it can never be won or traded off cheaply, and it frees your other pieces.`, `Give your ${name(cell.type)} on ${cell.square} a second guard — it is your best piece, and one defender is one capture away from losing it.`), squares: [cell.square] };
  }
  return null;
}

/** #38 THE POSITION OPENED — HIT THE GAS: their last move opened a line for one
 *  of YOUR pieces (`boardDelta` decides what opened), and your best move is
 *  forcing. */
export function positionOpened(lastMove: { fenBefore: string; san: string } | undefined, me: 'w' | 'b', bestSan: string | null): Read | null {
  if (!lastMove || !bestSan || !/[+#x]/.test(bestSan)) return null;
  const sq = new Map<string, readonly string[]>();
  const deltas = computeBoardDelta(lastMove.fenBefore, lastMove.san, sq);
  const after = play(lastMove.fenBefore, lastMove.san);
  if (!after || after.move.color === me) return null;
  for (const t of deltas) {
    if (!/line just opened/.test(t)) continue;
    const at = sq.get(t)?.[0];
    const p = at ? after.board.get(at as Square) : null;
    if (p && p.color === me) {
      // "Forcing moves now" names what to look at — counted (52-errors #44),
      // and never said when there are none.
      const forcing = (() => { try { return new Chess(after.board.fen()).moves({ verbose: true }); } catch { return []; } })();
      // A promotion is ONE move to look at, not four (bxa8=Q/R/B/N): counted
      // by where the piece goes.
      const distinct = (ms: typeof forcing): number => new Set(ms.map((m) => `${m.from}${m.to}`)).size;
      const checks = distinct(forcing.filter((m) => /[+#]$/.test(m.san)));
      const takes = distinct(forcing.filter((m) => m.captured && !/[+#]$/.test(m.san)));
      if (checks + takes === 0) return null;
      // Counts are words, both of them (Smith-Morra replay 2026-10-19: "one
      // check and 2 captures" mixed the two styles in one sentence).
      const count = [checks ? `${countWord(checks)} check${checks === 1 ? '' : 's'}` : '', takes ? `${countWord(takes)} capture${takes === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ');
      return { claim: `srr:opened:${at}`, text: `Their move opened your ${name(p.type)}'s line — the position just opened up, so hit the gas: you have ${count} to look at, before they can close it again.`, squares: [...(sq.get(t) ?? [])] };
    }
  }
  return null;
}

/** B9 FORCE A PIECE ONTO AN AWKWARD SQUARE ("Bb5+ provokes …Bd7, which cuts the
 *  queen off"): the engine's check is answered by a block, and the blocking
 *  piece is left with almost nowhere to go. */
export function awkwardBlock(fen: string, lines: Lines): Read | null {
  const l = lines[0];
  const bestSan = sanOf(fen, l?.moves?.[0]);
  if (!l || !bestSan || !bestSan.includes('+') || l.moves.length < 2) return null;
  const a = play(fen, bestSan);
  if (!a) return null;
  const replySan = sanOf(a.board.fen(), l.moves[1]);
  const r = replySan ? play(a.board.fen(), replySan) : null;
  if (!r || r.move.piece === 'k' || r.move.captured) return null;
  let freeMoves = 0;
  try {
    const b = new Chess([r.board.fen().split(' ')[0], r.move.color, '-', '-', '0', '1'].join(' '));
    freeMoves = b.moves({ square: r.move.to }).length;
  } catch { return null; }
  if (freeMoves > 2) return null;
  return { claim: `srr:awkward-block:${r.move.to}`, ideaNames: { from: a.move.from, to: a.move.to }, idea: `Your ${name(a.move.piece)} has a check that drives their ${name(r.move.piece)} to an awkward square — the point of a check can be the square it forces.`, namesMove: true, text: `The check forces them to block with the ${name(r.move.piece)}, and there it is stuck — the point of the check is the awkward square it drives that piece to.`, squares: [r.move.to] };
}

// ── batch 3 (checked first: breaks → findPawnBreaks; knight routes →
// computePieceRoute; knight distance → moveInsight.knightReach; outposts → isOutpost) ──

/** PLAY IT ANYWAY: the engine's move allows their check or capture — the scary
 *  reply — and the line still holds for you. */
export function playAnyway(fen: string, lines: Lines): Read | null {
  const l = lines[0];
  if (!l || l.moves.length < 2) return null;
  const bestSan = sanOf(fen, l.moves[0]);
  const a = bestSan ? play(fen, bestSan) : null;
  if (!a || !bestSan) return null;
  const replySan = sanOf(a.board.fen(), l.moves[1]);
  if (!replySan || !/[+x]/.test(replySan)) return null;
  if (moverCp(fen, l) < 0) return null;
  // SCARY means it looks like it wins something: a check, or a capture that
  // nets them material on the count. A plain recapture is not scary.
  if (!replySan.includes('+')) {
    const rp = play(a.board.fen(), replySan);
    if (!rp || legalSeeGainFor(a.board.fen(), rp.move.to, rp.move.color) <= 0) return null;
    // Taking back what your move took is a trade, not a scare.
    if (a.move.captured && piecePoints(a.move.captured) >= piecePoints(rp.move.captured ?? '')) return null;
  }
  const what = replySan.includes('+') ? 'a check' : 'a capture';
  const rTo = play(a.board.fen(), replySan)?.move;
  const hits = replySan.includes('+') ? 'lets them check your king'
    : rTo?.captured && rTo.to === a.move.to ? `offers the ${name(rTo.captured)}` // naming the square would give the move away
      : rTo?.captured ? `lets them take your ${name(rTo.captured)} on ${rTo.to}` : 'allows a scary-looking reply';
  return { claim: `srr:play-anyway:${a.move.to}`, ideaNames: { from: a.move.from, to: a.move.to }, idea: `Your strongest ${name(a.move.piece)} move ${hits} — ${rot(fen, 'look one move past it: nothing follows for them.', 'check what happens next — the scare is empty.', 'follow it one more move and the danger disappears.')}`, namesMove: true, text: `${sayMoveClause(bestSan, fen).replace(/^./, (c) => c.toUpperCase())} allows ${what} — ${sayMoveClause(replySan, a.board.fen())} — and you play it anyway: look one move past the scary reply and nothing follows for them.` };
}

/** SKIP THE MIDDLEMAN: the break is there and the engine plays it now rather
 *  than preparing it — every preparing move is a tempo they get too. */
export function skipMiddleman(fen: string, bestSan: string | null): Read | null {
  if (!bestSan || /x/.test(bestSan)) return null;
  const r = play(fen, bestSan);
  if (!r || r.move.piece !== 'p') return null;
  if (!findPawnBreaks(fen).includes(r.move.to)) return null;
  const hit = [-1, 1].map((d) => `${String.fromCharCode(r.move.to.charCodeAt(0) + d)}${Number(r.move.to[1]) + (r.move.color === 'w' ? 1 : -1)}`)
    .find((q) => { const p = r.board.get(q as Square); return p && p.type === 'p' && p.color !== r.move.color; });
  const promise: GamePromise = { key: `break:${r.move.to}`, piece: 'p', square: r.move.to, say: `There's the ${r.move.from[0]}-pawn break we talked about${hit ? ` — it hits their pawn on ${hit}` : ''}.` };
  return { claim: `srr:break-ready:${r.move.to}`, promise, idea: 'A pawn break is ready now — find it. No need to prepare it: every preparing move is a move they get too.', namesMove: true, text: `The break is ready now — ${sayMoveClause(bestSan, fen)}. No need to prepare it first: every preparing move is a move they get to use too.`, squares: [r.move.to] };
}

/** THE USEFUL WAITING MOVE: no move matters much, and the engine's is a small
 *  rook-pawn step — air for the king while they have to commit first. */
export function usefulWaiting(fen: string, lines: Lines, played: string | null = null): Read | null {
  if (!anyMoveFine(fen, lines)) return null;
  const bestSan = sanOf(fen, lines[0]?.moves?.[0]);
  if (!bestSan || !/^[abgh][36]$/.test(bestSan)) return null;
  // Read for a move already played: only that move can be the waiting move.
  if (played !== null && played.replace(/[+#!?]/g, '') !== bestSan) return null;
  // A PAWN STEP THAT HITS A PIECE IS NOT A WAIT (Danya, the double attack #1:
  // "Black must act immediately or White's attack becomes unbearable" — g6
  // kicks the queen on f5 with tempo, and the read called it a move that
  // costs nothing and makes them commit first).
  const r = play(fen, bestSan);
  if (!r) return null;
  const hitsPiece = [-1, 1].some((d) => {
    const q = `${String.fromCharCode(r.move.to.charCodeAt(0) + d)}${Number(r.move.to[1]) + (r.move.color === 'w' ? 1 : -1)}`;
    const p = /^[a-h][1-8]$/.test(q) ? r.board.get(q as Square) : null;
    return !!p && p.color !== r.move.color && p.type !== 'p';
  });
  if (hitsPiece) return null;
  return { idea: 'Nothing has to happen yet — a useful waiting move is enough, and it makes them commit first.', claim: 'srr:waiting', namesMove: true, text: `Nothing has to happen yet — ${bestSan} is a useful waiting move: it costs nothing, gives your king air, and makes them commit first.`, squares: [r.move.to] };
}

/** KEEP A SQUARE VACANT FOR THE KNIGHT: your knight's route to its outpost
 *  runs through a square another piece of yours could block. */
export function keepSquareForKnight(fen: string, me: 'w' | 'b', bestSan: string | null): Read | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  if (b.turn() !== me) return null;
  const bestTo = bestSan ? play(fen, bestSan)?.move.to : undefined;
  for (const cell of b.board().flat()) {
    if (!cell || cell.color !== me || cell.type !== 'n') continue;
    const route = computePieceRoute(fen, cell.square);
    if (!route || route.route.length < 2) continue;
    const via = route.route[0];
    if (b.get(via) || bestTo === via) continue;
    const blocker = b.moves({ verbose: true }).find((m) => m.to === via && m.piece !== 'n');
    if (!blocker) continue;
    // The knight by what it is ("your knight"), its route lit on the board
    // rather than read out (David 2026-11-05: a list of squares is the robot).
    const knight = pieceRef(fen, cell.square, me)?.words ?? `your knight on ${cell.square}`;
    return { claim: `srr:keep-square:${via}`, promise: { key: `route:${route.target}`, piece: 'n', square: route.target, say: `The knight reaches ${route.target} — that's why ${via} had to stay empty.` }, text: rot(fen, `Keep ${via} empty — ${knight} needs it on the way to ${route.target}.`, `Don't park a piece on ${via} — it's the first stop for ${knight} on the way to ${route.target}.`), squares: [via, route.target, cell.square, ...route.route] };
  }
  return null;
}

/** THE RIGHT PIECE FOR THE HOLE: your bishop sits on an outpost a knight of
 *  yours could reach — the hole belongs to the knight, which no bishop of
 *  theirs can trade off for free and no pawn can chase. */
export function rightPieceForHole(fen: string, me: 'w' | 'b'): Read | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  for (const cell of b.board().flat()) {
    if (!cell || cell.color !== me || cell.type !== 'b') continue;
    if (!isOutpost(b, cell.square, me, true)) continue;
    const k = knightReach(fen, cell.square, me);
    if (!k || k.moves > 3) continue;
    return { claim: `srr:hole:${cell.square}`, promise: { key: `hole:${cell.square}`, piece: 'n', square: cell.square, say: `Now the knight sits on ${cell.square} — the right piece for the hole.` }, text: `The hole on ${cell.square} is held by your bishop, but it belongs to a knight — your knight on ${k.from} gets there in ${k.moves}. A knight on an outpost hits both colours and can only be traded for a piece.`, squares: [cell.square, k.from] };
  }
  return null;
}

// ── batch 4 — the rest of the owed list, every one from the engine's own lines
// (checked first: concessions AFTER a played move → concessionBeat, which
// compares two moves of one side, so a forced reply is new; threats → SEE). ──

const cap = (t: string): string => t.replace(/^./, (c) => c.toUpperCase());
/** Does any reply win something of `me` after `fenAfter` (them to move)?
 *  `took`: the move that led here captured — a piece taken back on that square
 *  is an EXCHANGE, not a loss, unless they win more than it took (Alekhine walk
 *  2026-10-19: exd6 "leaves your pawn on d6 to be taken" — pawn for pawn). */
const leavesSomething = (fenAfter: string, me: 'w' | 'b', took?: { square: string; piece: string }): string | null => {
  let b: Chess;
  try { b = new Chess(fenAfter); } catch { return null; }
  const them = me === 'w' ? 'b' : 'w';
  for (const cell of b.board().flat()) {
    if (!cell || cell.color !== me || cell.type === 'k') continue;
    if (!b.attackers(cell.square, them).length) continue;
    const gain = legalSeeGainFor(fenAfter, cell.square, them) - (took && took.square === cell.square ? MATERIAL_VALUE[took.piece] ?? 0 : 0);
    if (gain > 0) return cell.square;
  }
  return null;
};

/** #22 FINISH WHAT YOU STARTED: your last move started a pawn break and the
 *  engine's move carries it on with a pawn — don't stop halfway. */
export function finishStarted(lastOwn: { fenBefore: string; san: string } | undefined, fen: string, bestSan: string | null): Read | null {
  if (!lastOwn || !bestSan) return null;
  const last = play(lastOwn.fenBefore, lastOwn.san);
  if (!last || last.move.piece !== 'p' || last.move.captured) return null;
  if (!findPawnBreaks(lastOwn.fenBefore).includes(last.move.to)) return null;
  const best = play(fen, bestSan);
  if (!best || best.move.piece !== 'p') return null;
  if (Math.abs(best.move.from.charCodeAt(0) - last.move.to.charCodeAt(0)) > 1) return null;
  return { claim: `srr:finish:${last.move.to}`, idea: `You started the break with ${last.move.san} — finish it before they settle.`, ideaSquares: [last.move.to], namesMove: true, text: `You started something with ${last.move.san} — finish it: ${sayMoveClause(bestSan, fen)} keeps the break going instead of letting them settle.`, squares: [last.move.to, best.move.to] };
}

/** #27 A MOVE GOOD IN EVERY BRANCH: after the engine's move no reply of theirs
 *  wins anything of yours; after the next-best, one does. */
export function goodInEveryBranch(fen: string, me: 'w' | 'b', lines: Lines): Read | null {
  if (lines.length < 2) return null;
  // ONE CRITICALITY (OS-11 #9): "the next-best leaves a piece to be taken" is a
  // real decision only where the engine prices the next-best as costing — the
  // same bar `anyMoveFine` reads for "no big decision here", so the two can
  // never both be said of one board (g3 8.Nc2, 6 ms apart).
  const gap = choiceGap(fen, lines);
  if (gap === null || gap < criticalityThresholds().notable) return null;
  const a = sanOf(fen, lines[0].moves[0]); const b2 = sanOf(fen, lines[1].moves[0]);
  const pa = a ? play(fen, a) : null; const pb = b2 ? play(fen, b2) : null;
  if (!pa || !pb || !a || !b2 || pa.move.color !== me) return null;
  // A recapture works whatever they answer by nature — nothing to teach.
  if (pa.move.captured) return null;
  if (leavesSomething(pa.board.fen(), me)) return null;
  const loose = leavesSomething(pb.board.fen(), me, pb.move.captured ? { square: pb.move.to, piece: pb.move.captured } : undefined);
  if (!loose) return null;
  // ONCE A GAME (claim): the idea is the lesson; the third instance in one game
  // was a template, not teaching (Learn tape 2026-10-06, game 2).
  return { claim: 'srr:every-branch', stakes: costStakes(choiceGap(fen, lines)) ?? pieceStakes(pb.board.get(loose as Square)?.type ?? '', 1), ideaSquares: [loose], idea: `For every candidate move, ask one question: once it is played, can they take anything of yours? One ${name(pa.move.piece)} move here answers no, whatever they reply — the next-best leaves your ${name(pb.board.get(loose as Square)?.type ?? '')} on ${loose} to be taken.`, namesMove: true, text: `${cap(sayMoveClause(a, fen))} works whatever they answer — nothing of yours can be taken after it. After ${b2}, your ${name(pb.board.get(loose as Square)?.type ?? '')} on ${loose} can be collected.`, squares: [loose] };
}

/** #31 TAKE THE STING OUT: a piece of yours can be won, and the engine neither
 *  moves it nor adds a guard — its move makes taking it stop working. */
export function takeTheSting(fen: string, me: 'w' | 'b', bestSan: string | null): Read | null {
  if (!bestSan) return null;
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  if (b.turn() !== me) return null;
  const them = me === 'w' ? 'b' : 'w';
  const best = play(fen, bestSan);
  if (!best || best.move.captured) return null;
  for (const cell of b.board().flat()) {
    if (!cell || cell.color !== me || cell.type === 'k' || cell.type === 'p') continue;
    if (!b.attackers(cell.square, them).length || legalSeeGainFor(fen, cell.square, them) <= 0) continue;
    if (best.move.from === cell.square) continue;
    if (best.board.attackers(cell.square, me).length > b.attackers(cell.square, me).length) continue;
    // "Taking it no longer works" is a standing fact, read through the door: a
    // check stops the capture for one move only.
    const after = captureRead(best.board.fen(), cell.square, them);
    if (after === null || after > 0) continue;
    return { claim: `srr:sting:${cell.square}`, stakes: { points: legalSeeGainFor(fen, cell.square, them), plies: 1 }, ideaSquares: [cell.square], idea: `Your ${name(cell.type)} on ${cell.square} is attacked, but you don't have to move it or guard it. Look for the move that makes taking it fail.`, namesMove: true, text: `Your ${name(cell.type)} on ${cell.square} is attacked, but ${sayMoveClause(bestSan, fen)} neither moves it nor guards it — and their capture goes flat: taking it no longer works for them.`, squares: [cell.square] };
  }
  return null;
}

/** THE RETREAT THAT KEEPS YOUR BREAK: the engine's retreat steps off the square
 *  in front of your own pawn, and the break is on again. */
export function retreatKeepsBreak(fen: string, me: 'w' | 'b', bestSan: string | null): Read | null {
  const r = bestSan ? play(fen, bestSan) : null;
  if (!r || r.move.piece === 'p' || r.move.piece === 'k' || r.move.captured) return null;
  const back = me === 'w' ? Number(r.move.to[1]) < Number(r.move.from[1]) : Number(r.move.to[1]) > Number(r.move.from[1]);
  if (!back) return null;
  const behind = `${r.move.from[0]}${Number(r.move.from[1]) + (me === 'w' ? -1 : 1)}` as Square;
  const pawn = r.board.get(behind);
  if (!pawn || pawn.type !== 'p' || pawn.color !== me) return null;
  const flipped = flipSideToMove(r.board.fen());
  if (!flipped || !findPawnBreaks(flipped).includes(r.move.from)) return null;
  return { claim: `srr:retreat-break:${behind}`, promise: { key: `break:${r.move.from}`, piece: 'p', square: r.move.from, say: `And there's the ${behind[0]}-pawn break the retreat made room for.` }, idea: `Stepping your ${name(r.move.piece)} back clears the way for your ${behind[0]}-pawn to break — not every step back is passive.`, namesMove: true, text: `${cap(sayMoveClause(bestSan as string, fen))} is a retreat with a point — it clears ${r.move.from} so your pawn on ${behind} can break there.`, squares: [behind, r.move.from] };
}

/** THE BEST-CASE PLAN TEST: the slower plan, played out with best play from
 *  both sides, still leaves you with less than the engine's move. */
export function bestCasePlan(fen: string, lines: Lines): Read | null {
  if (lines.length < 2) return null;
  const quiet = (l: Lines[number]): boolean => {
    let b: Chess;
    try { b = new Chess(fen); } catch { return false; }
    let ours = 0;
    for (let i = 0; i < l.moves.length && i < 8; i += 1) {
      const u = l.moves[i];
      let m;
      try { m = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; }
      if (i % 2 === 0) { if (m.captured || m.san.includes('+')) return false; ours += 1; }
    }
    return ours >= 3;
  };
  const [one, two] = lines;
  if (!quiet(two)) return null;
  const gap = moverCp(fen, one) - moverCp(fen, two);
  // LEVEL IS A CLAIM ABOUT THE SCORE (Learn replay of his Najdorf, 34.Rh5
  // after …Rh8+: "it only gets you level" said of a block that dropped the
  // rook, mate in 20): the slow line is within half a pawn of level, either way.
  if (gap < criticalityThresholds().notable || Math.abs(moverCp(fen, two)) > 50) return null;
  const a = sanOf(fen, one.moves[0]); const b2 = sanOf(fen, two.moves[0]);
  if (!a || !b2) return null;
  return { claim: 'srr:best-case', stakes: costStakes(gap) ?? undefined, idea: `Test the slow plan with ${b2} by its best case: even if everything goes right, it only gets you level — something sharper is there.`, ideaSquares: toSquares(fen, [b2]), namesMove: true, text: `Test the slow plan with ${b2} by its best case: even when everything goes right for you, you end up no better than level. ${a} gets more.`, squares: toSquares(fen, [b2, a]) };
}

/** What the moves before a capture change about its target square, from the
 *  capturing side's seat: a defender removed, or an attacker added. Null when
 *  neither — then there is nothing honest to say about the preparation. */
const sanTo = (san: string): string | null => san.replace(/[+#!?]+$/, '').replace(/=[QRBN]$/, '').match(/([a-h][1-8])$/)?.[1] ?? null;

export function preparationOf(fen: string, captureSan: string, before: readonly string[]): string | null {
  const to = captureSan.includes('x') ? sanTo(captureSan) : null;
  if (!to || before.length === 0) return null;
  try {
    const now = new Chess(fen);
    const me = now.turn(); const them = me === 'w' ? 'b' : 'w';
    const occupant = now.get(to as Square);
    if (!occupant || occupant.color !== them) return null;
    const later = new Chess(fen);
    for (const u of before) later.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    if (later.turn() !== me) return null;
    const still = later.get(to as Square);
    if (!still || still.color !== them || still.type !== occupant.type) return null;
    const defNow = now.attackers(to as Square, them).length; const defLater = later.attackers(to as Square, them).length;
    const attNow = now.attackers(to as Square, me).length; const attLater = later.attackers(to as Square, me).length;
    if (defLater < defNow) return `take away a defender of ${to} first`;
    if (attLater > attNow) return `bring one more attacker onto ${to} first`;
    return null;
  } catch { return null; }
}

/** THE REJECTED MOVE THAT WORKS LATER: a move that is worse now turns up later
 *  in the engine's own line — after the preparation it works. */
export function rejectedMoveLater(fen: string, lines: Lines): Read | null {
  if (lines.length < 2) return null;
  const main = lines[0].moves;
  for (const l of lines.slice(1)) {
    if (moverCp(fen, lines[0]) - moverCp(fen, l) < criticalityThresholds().notable) continue;
    const u = l.moves[0];
    const at = main.findIndex((m, i) => i > 0 && i % 2 === 0 && m === u);
    if (at < 0) continue;
    const san = sanOf(fen, u); const first = sanOf(fen, main[0]);
    if (!san || !first) continue;
    // Only a move the student would be TEMPTED by — a capture or a check. A
    // random quiet move "doesn't work yet" teaches nothing (prod tape: h5,
    // Kb8, Rd6 each "rejected", five turns running).
    if (!/[x+]/.test(san)) continue;
    // THE HELD FORM SAYS WHAT THE PREPARATION DOES, never just "prepare it"
    // (Learn tape 2026-10-06: advice with nothing in it). Read off the board
    // before and after the engine's moves up to the capture; nothing nameable
    // changed → the held form says nothing.
    const prep = preparationOf(fen, san, main.slice(0, at));
    return { stakes: costStakes(moverCp(fen, lines[0]) - moverCp(fen, l)) ?? undefined, claim: `srr:rejected:${san}`, ...(prep ? { idea: `The ${san.includes('+') && !san.includes('x') ? 'check' : 'capture'} you may be eyeing doesn't work yet — ${prep}, and then it does.` } : {}), namesMove: true, squares: toSquares(fen, [san, first]), text: `${san} doesn't work yet — but it does after ${first}: it comes back ${at / 2} move${at === 2 ? '' : 's'} later in the line. A rejected move is not a dead move. Prepare it.` };
  }
  return null;
}

/** FORCE A CONCESSION: their best answer to the engine's move costs them
 *  something nameable — castling, or a new weak pawn. */
export function forceConcession(fen: string, lines: Lines): Read | null {
  const l = lines[0];
  const bestSan = sanOf(fen, l?.moves?.[0]);
  if (!l || !bestSan || l.moves.length < 2) return null;
  const a = play(fen, bestSan);
  if (!a) return null;
  const replySan = sanOf(a.board.fen(), l.moves[1]);
  const r = replySan ? play(a.board.fen(), replySan) : null;
  if (!r || !replySan) return null;
  const them = r.move.color;
  const rights = (f: string): string => f.split(' ')[2];
  const theirs = (f: string): string => rights(f).replace(them === 'w' ? /[kq]/g : /[KQ]/g, '').replace('-', '');
  if (r.move.piece === 'k' && !replySan.startsWith('O-O') && theirs(a.board.fen()) && !theirs(r.board.fen())) {
    return { claim: 'srr:concession:castle', ideaNames: { from: a.move.from, to: a.move.to }, idea: `Your ${name(a.move.piece)} has a forcing move that costs their king the right to castle — ${rot(fen, 'find it.', 'look at the checks first.', 'can you see it?')}`, namesMove: true, text: `${cap(sayMoveClause(bestSan, fen))} forces a concession — their best answer is ${replySan}, and their king loses the right to castle.`, squares: [r.move.to] };
  }
  // Only a STRUCTURAL weakness the reply itself made: an isolated or doubled
  // pawn of theirs that stands there, after a reply that moved or took a pawn.
  if (r.move.piece !== 'p' && r.move.captured !== 'p') return null;
  const weak = (f: string): Set<string> => { const w = findWeakPawns(f, them); return new Set([...w.isolated, ...w.doubled]); };
  const before = weak(a.board.fen());
  const fresh = [...weak(r.board.fen())].find((s2) => !before.has(s2) && r.board.get(s2 as Square)?.type === 'p' && r.board.get(s2 as Square)?.color === them);
  if (!fresh) return null;
  // A concession LASTS: at the end of the engine's line the pawn is still
  // there and still weak (1…d5 2.exd5 doubles the d-pawns, and …Qxd5 takes
  // one straight back — nothing was conceded).
  const end = new Chess(r.board.fen());
  for (const u of l.moves.slice(2, 6)) { try { end.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { break; } }
  if (end.get(fresh as Square)?.type !== 'p' || end.get(fresh as Square)?.color !== them || !weak(end.fen()).has(fresh)) return null;
  // Name the pawn as it stands NOW (the board the student sees): the file of
  // the pawn before the reply moved it.
  const pawnFile = (r.move.to === fresh && r.move.piece === 'p' ? r.move.from : fresh)[0];
  if (!fresh) return null;
  return { claim: `srr:concession:${pawnFile}`, ideaNames: { from: a.move.from, to: a.move.to }, idea: `Your ${name(a.move.piece)} has a forcing move that leaves their ${pawnFile}-pawn weak for good — ${rot(fen, 'find it.', 'look at the forcing moves first.', 'can you see it?')}`, namesMove: true, text: `${cap(sayMoveClause(bestSan, fen))} forces a concession — their best answer is ${replySan}, and it leaves their ${pawnFile}-pawn weak for good.`, squares: [fresh] };
}

/** FLEXIBLE MOVES FIRST: a piece move and a pawn move are about equal — play
 *  the piece; the pawn can come later, and it can never come back. */
export function flexibleFirst(fen: string, lines: Lines): Read | null {
  if (lines.length < 2) return null;
  const a = sanOf(fen, lines[0].moves[0]);
  const pa = a ? play(fen, a) : null;
  if (!pa || !a || pa.move.piece === 'p' || pa.move.captured || a.includes('+')) return null;
  for (const l of lines.slice(1)) {
    if (moverCp(fen, lines[0]) - moverCp(fen, l) >= criticalityThresholds().notable) continue;
    const s2 = sanOf(fen, l.moves[0]);
    const p2 = s2 ? play(fen, s2) : null;
    if (!p2 || !s2 || p2.move.piece !== 'p' || p2.move.captured) continue;
    // No payoff line: "And now h4 — the way it should be" praised the pawn move
    // whenever it came, with no why and even when the engine rated it worse
    // (re-walk 2026-10-11, 5.h4).
    // THE IDEA NAMES NO PIECE (OS-10, David's record 2026-10-19, ply 13:
    // "Commit the pawn last — a knight move now" said before his move — the
    // piece to move IS the answer). The principle stands alone.
    return { idea: rot(fen, 'Make the flexible move first — the pawn move can always come later, but a pawn can never go back.', "Keep your options open — the pawn move will still be there later, and a pawn move can't be taken back.", 'Commit the pawn last — a pawn move is the one you can never take back.'), claim: 'srr:flexible-first', namesMove: true, text: `${a} and ${s2} are about equal — make the flexible move first. ${a} keeps your options. The pawn move can always come later, but it can never go back.` };
  }
  return null;
}

/** THE QUEEN AS THE GLUE: your queen is the only guard of two attacked pieces
 *  — move or trade it and both come loose. */
export function queenGlue(fen: string, me: 'w' | 'b'): Read | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const them = me === 'w' ? 'b' : 'w';
  const q = b.board().flat().find((c) => c && c.type === 'q' && c.color === me);
  if (!q) return null;
  const held: string[] = [];
  for (const c of b.board().flat()) {
    if (!c || c.color !== me || c.type === 'k' || c.type === 'q') continue;
    const g = b.attackers(c.square, me);
    if (g.length === 1 && g[0] === q.square && b.attackers(c.square, them).length > 0) held.push(c.square);
  }
  if (held.length < 2) return null;
  const most = Math.max(...held.map((h) => piecePoints(b.get(h as Square)?.type ?? '')));
  return { claim: `srr:glue:${q.square}`, stakes: most > 0 ? { points: most, plies: 2 } : undefined, text: `Your queen on ${q.square} is the glue — it alone holds ${held[0]} and ${held[1]}. Move it or trade it and both come loose.`, squares: [q.square, ...held] };
}

/** EVERY READ, BY NAME — and the teaching move it makes (2026-11-05): the
 *  reads were all said as `speedrun-read` (S-PLAN) while four of them make a
 *  move of their own — the move that makes them commit or concede (M-PROVOKE),
 *  keep the tension (S-TENSION), the rejected move that works after the
 *  preparation (S-TRIGGER). A `Record`, so a new read fails to compile until
 *  it says which. Each placed where `speedrun-read` is (the group, the role,
 *  the rank), so nothing said moves. */
export type SpeedRunId =
  | 'positionOpened' | 'queenGlue' | 'takeTheSting' | 'finishStarted' | 'goodInEveryBranch' | 'forceConcession'
  | 'rejectedMoveLater' | 'bestCasePlan' | 'retreatKeepsBreak' | 'flexibleFirst' | 'threatStronger' | 'secureFirst'
  | 'heldByTactic' | 'mutualPins' | 'keepTension' | 'overprotect' | 'castleSide' | 'uglyButRight' | 'provokes'
  | 'awkwardBlock' | 'skipMiddleman' | 'playAnyway' | 'keepSquareForKnight' | 'rightPieceForHole' | 'usefulWaiting'
  | 'anyMoveFine';
export const SPEED_RUN_KIND: Record<SpeedRunId, 'speedrun-read' | 'provoke' | 'tension' | 'trigger'> = {
  provokes: 'provoke', forceConcession: 'provoke', awkwardBlock: 'provoke',
  keepTension: 'tension',
  rejectedMoveLater: 'trigger',
  positionOpened: 'speedrun-read', queenGlue: 'speedrun-read', takeTheSting: 'speedrun-read', finishStarted: 'speedrun-read',
  goodInEveryBranch: 'speedrun-read', bestCasePlan: 'speedrun-read', retreatKeepsBreak: 'speedrun-read', flexibleFirst: 'speedrun-read',
  threatStronger: 'speedrun-read', secureFirst: 'speedrun-read', heldByTactic: 'speedrun-read', mutualPins: 'speedrun-read',
  overprotect: 'speedrun-read', castleSide: 'speedrun-read', uglyButRight: 'speedrun-read', skipMiddleman: 'speedrun-read',
  playAnyway: 'speedrun-read', keepSquareForKnight: 'speedrun-read', rightPieceForHole: 'speedrun-read', usefulWaiting: 'speedrun-read',
  anyMoveFine: 'speedrun-read',
};
/** A read with the name it was made by. */
export type SpeedRunRead = Read & { id: SpeedRunId };
const tag = (id: SpeedRunId, r: Read | null): SpeedRunRead | null => (r ? { ...r, id } : null);
/** A SAN without its check, mate or comment marks. */
const clean = (s: string): string => s.replace(/[+#!?]/g, '');

/** Every read for the side to move, in his order of thought. */
export function speedRunReads(args: {
  fen: string; me: 'w' | 'b'; lines: Lines; lastMove?: { fenBefore: string; san: string }; lastOwnMove?: { fenBefore: string; san: string };
  /** Masters play this position with real mass: theory sets the move order
   *  here, so the move-order habit (flexible first) does not argue with it
   *  (Learn walk 2026-10-19: "commit the pawn last" in the Scandinavian). */
  /** REQUIRED: in book here — null when unknown, and then the out-of-book
   *  habits stay quiet. */
  inTheory: boolean | null;
  /** The move already played from this board, when the surface reads the
   *  board BEFORE the move it narrates (a lesson, Review). Null/absent: the
   *  move in front of the side to move (Learn, the live read). */
  played?: string | null;
}): SpeedRunRead[] {
  const bestSan = sanOf(args.fen, args.lines[0]?.moves?.[0]);
  // RELEVANCE (David 2026-10-06: "make sure all narrations are relevant"): with
  // a piece of the student's hanging, a quiet-move habit is noise — "leave the
  // capture hanging over them" beside "your queen on a5 is hanging" (prod tape,
  // a 171-word turn). Only the reads about SAFETY speak until the board calms.
  let onFire = false;
  try { onFire = computeMustDefend(args.fen, args.me).net >= 3; } catch { /* calm */ }
  if (onFire) {
    return [
      tag('secureFirst', secureFirst(args.fen, args.me, args.lines)),
      tag('takeTheSting', takeTheSting(args.fen, args.me, bestSan)),
      tag('queenGlue', queenGlue(args.fen, args.me)),
      tag('heldByTactic', heldByTactic(args.fen, args.me)),
    ].filter((r): r is SpeedRunRead => !!r);
  }
  return [
    tag('positionOpened', positionOpened(args.lastMove, args.me, bestSan)),
    tag('queenGlue', queenGlue(args.fen, args.me)),
    tag('takeTheSting', takeTheSting(args.fen, args.me, bestSan)),
    tag('finishStarted', finishStarted(args.lastOwnMove, args.fen, bestSan)),
    tag('goodInEveryBranch', goodInEveryBranch(args.fen, args.me, args.lines)),
    tag('forceConcession', forceConcession(args.fen, args.lines)),
    tag('rejectedMoveLater', rejectedMoveLater(args.fen, args.lines)),
    tag('bestCasePlan', bestCasePlan(args.fen, args.lines)),
    tag('retreatKeepsBreak', retreatKeepsBreak(args.fen, args.me, bestSan)),
    args.inTheory !== false ? null : tag('flexibleFirst', flexibleFirst(args.fen, args.lines)),
    tag('threatStronger', threatStronger(args.fen, args.me, args.lines)),
    tag('secureFirst', secureFirst(args.fen, args.me, args.lines)),
    tag('heldByTactic', heldByTactic(args.fen, args.me)),
    tag('mutualPins', mutualPins(args.fen)),
    tag('keepTension', keepTension(args.fen, args.me, bestSan)),
    tag('overprotect', overprotect(args.fen, args.me)),
    tag('castleSide', castleSide(args.fen, args.me)),
    tag('uglyButRight', uglyButRight(args.fen, bestSan)),
    tag('provokes', provokes(args.fen, args.lines)),
    tag('awkwardBlock', awkwardBlock(args.fen, args.lines)),
    tag('skipMiddleman', skipMiddleman(args.fen, bestSan)),
    tag('playAnyway', playAnyway(args.fen, args.lines)),
    tag('keepSquareForKnight', keepSquareForKnight(args.fen, args.me, bestSan)),
    tag('rightPieceForHole', rightPieceForHole(args.fen, args.me)),
    tag('usefulWaiting', usefulWaiting(args.fen, args.lines, args.played ?? null)) ?? tag('anyMoveFine', anyMoveFine(args.fen, args.lines, args.played ?? null)),
  ].filter((r): r is SpeedRunRead => !!r).filter((r) => {
    // A READ OF THE BOARD BEFORE A MOVE ALREADY PLAYED SPEAKS OF THAT MOVE
    // (transcript gold 2026-12-06): these reads name the engine's move to
    // play ("The break is ready now — c5"), so on a lesson's or Review's move
    // that was not the engine's, they advised a move other than the one on
    // the board. Read for a played move, a read that names the move to play
    // speaks only when the move played IS that move; the reads that judge
    // the played move itself (any move fine, the waiting move) or name a
    // rejected try (not yet, it comes later) answer for themselves.
    if (!args.played || !r.namesMove || !bestSan) return true;
    if (clean(args.played) === clean(bestSan)) return true;
    return !!r.claim && /^srr:(any-move-fine|waiting|rejected:)/.test(r.claim);
  }).filter((r) => {
    // RELEVANCE (prod tape 2026-10-06, 80 words a move): a read with no stake
    // of its own speaks only where the decision matters — the gap between the
    // engine's top two moves clears the bar the one criticality read uses. The
    // reads whose POINT is that nothing hinges on it (any move is fine, the
    // waiting move, flexible first) are exempt, and say once a game anyway.
    if (r.stakes && r.stakes.points > 0) return true;
    if (r.claim && /^srr:(any-move-fine|waiting|flexible-first)$/.test(r.claim)) return true;
    const gap = choiceGap(args.fen, args.lines);
    return gap !== null && gap >= criticalityThresholds().notable;
  }).map((r) => {
    if (r.stakes && r.stakes.points > 0) return r;
    // No stake of its own: the read carries the weight of the decision it
    // speaks to — what playing the next-best move instead costs (the same
    // centipawn gap the one criticality read measures). A quiet position
    // honestly carries almost nothing.
    const fallback = costStakes(choiceGap(args.fen, args.lines));
    const { stakes: _drop, ...rest } = r;
    return fallback ? { ...rest, stakes: fallback } : rest;
  });
}
