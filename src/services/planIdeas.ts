// planIdeas — THE PLAN A STRONG PLAYER READS OFF THE STRUCTURE (transcript
// gold, 2026-12-06: his plan ideas were the largest missing kind, ~65 of 81
// on a board).
//
// Each read is a general rule about pawns, kings, files and pieces, read off
// the board with chess.js; the engine's lines (when the surface has them)
// decide only which move comes next and veto a plan the engine disagrees with.
// Data only — the sentence is `teachingSentence.renderPlanIdea`.
//
//   chain-lever      — their pawn chain, and the pawn moves of yours that hit
//                      its links (front link first), with the prep a lever
//                      square needs when they guard it more than you do.
//   pawn-guard       — your advanced central pawn hit by their pieces with no
//                      pawn guarding it, and the one-step push that guards it.
//   pawn-target      — their pawn in your half that no pawn of theirs can ever
//                      guard, and the quiet moves of yours that hit it.
//   capture-target   — a pawn capture of yours that, after their pawn takes
//                      back, leaves that pawn one no pawn can guard.
//   fianchetto-attack— their king castled behind g6 and a bishop on g7, your
//                      king not on that wing: close the centre, Qd2/Be3,
//                      castle long, Bh6 to trade the bishop, the h-pawn at g6.
//   storm-slow       — kings on opposite wings, your storm pawn N moves from
//                      contact and no good engine move pushes it, while a
//                      piece move is as good as the best.
//   rooks-centre     — minors out and king castled: the rooks to the open
//                      central file, and behind an attacked central pawn.
//   develop-next     — the engine's best line develops a minor from home next.
//   swing            — the best line brings a queen, rook or knight to the
//                      enemy king's wing, hitting more squares round it.
//   castle-signal    — a rook move that gives up short castling while long
//                      castling stays: the king goes long.
//   pawn-freed       — a piece moves off the square in front of its own pawn,
//                      freeing pushes, one of them a break.
//   target-shift     — a pawn move that leaves a pawn of the mover's that no
//                      pawn can guard any more: a new target.
// Pure: chess.js.
import { Chess, type Color, type Move, type Square } from 'chess.js';
import { withMover } from '../utils/sideToMove';
import { type EngineLine, lineScore, playLine, sortedLines } from './engineLineRead';
import { pawnHook } from './moveInsight';
import type { IdeaKind } from './ideaKind';
import { materialBalance } from './pieceValues';

const FILES = 'abcdefgh';
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const sq = (f: number, r: number): Square | null => (f < 0 || f > 7 || r < 1 || r > 8 ? null : `${FILES[f]}${r}` as Square);
const fileOf = (s: string): number => s.charCodeAt(0) - 97;
const rankOf = (s: string): number => Number(s[1]);
const dirOf = (c: Color): number => (c === 'w' ? 1 : -1);
const isDark = (s: string): boolean => (fileOf(s) + rankOf(s)) % 2 === 0;

export type PlanIdea =
  | { kind: 'chain-lever'; side: Color; levers: Array<{ move: string; hits: string; prep: string | null }>; order: { first: string; later: string; link: string; step: string } | null }
  | { kind: 'pawn-guard'; side: Color; pawn: string; move: string; attackers: number; blocker: { piece: string; square: string } | null }
  | { kind: 'pawn-target'; side: Color; pawn: string; hitters: Array<{ move: string; piece: string }> }
  | { kind: 'capture-target'; side: Color; capture: string; recapture: string; pawn: string }
  | { kind: 'fianchetto-attack'; side: Color; king: string; bishop: string; close: string | null; develop: string[]; castleLong: boolean; trade: string | null; hPawn: { from: string; to: string; hits: string } | null; gPawn: { support: string; kicks: string | null } | null }
  | { kind: 'storm-slow'; side: Color; pawn: string; contact: string; hook: string; pushes: number; piece: string }
  | { kind: 'majority-push'; side: Color; wing: 'queenside' | 'kingside'; count: number; against: number; pawn: string; support: string | null; push: string }
  | { kind: 'rooks-centre'; side: Color; open: { file: string; move: string } | null; behind: { pawn: string; move: string } | null }
  | { kind: 'develop-next'; side: Color; moves: string[] }
  | { kind: 'swing'; side: Color; move: string; piece: string; king: string; gain: number; first: boolean }
  | { kind: 'castle-signal'; side: Color; move: string; king: string }
  | { kind: 'pawn-freed'; side: Color; move: string; pawn: string; pushes: string[]; hits: string }
  | { kind: 'base-choice'; side: Color; base: string; hold: string; develop: string; capture: string; costCp: number; played: boolean }
  | { kind: 'material-open'; side: Color; move: string; ahead: number; file: string }
  | { kind: 'line-regain'; side: Color; after: string; regain: string; pawns: number }
  | { kind: 'route'; side: Color; piece: string; moves: string[]; first: boolean; from: string }
  | { kind: 'minority-attack'; side: Color; pawns: string[]; target: string; rook: string | null }
  | { kind: 'king-in'; side: Color; moves: string[] }
  | { kind: 'rook-behind'; side: Color; move: string; pawn: string; push: string }
  | { kind: 'open-file-king'; side: Color; file: string; rook: string; king: string; half: boolean }
  | { kind: 'grab-or-develop'; side: Color; grab: string; develop: string; frees: string | null; costCp: number; played: string }
  | { kind: 'pawn-offer'; side: Color; offer: string; take: string; takeCost: number; push: string | null; pushCost: number | null; best: string }
  | { kind: 'greek-gift-setup'; side: Color; bishop: string; knight: string; king: string }
  | { kind: 'outpost-trade'; side: Color; move: string; bishop: string; hole: string; knight: string }
  | { kind: 'if-kicked'; side: Color; their: string; piece: string; from: string; to: string; king: string }
  | { kind: 'target-shift'; side: Color; move: string; pawn: string; was: string[]; shieldsKing: string | null };

export interface PlanIdeasInput {
  /** The board the plan is read on. */
  fen: string;
  /** The move that reached `fen`, with the board before it, when there is one. */
  prior: { fenBefore: string; san: string } | null;
  /** The engine's lines on `fen`, White's seat (moves UCI). Empty: none. */
  lines: readonly EngineLine[];
  /** The engine's lines on the board before `prior` (White's seat), where the
   *  surface has them: what the mover could have played instead. */
  priorLines?: readonly EngineLine[];
}

function load(fen: string): Chess | null { try { return new Chess(fen); } catch { return null; } }

function pawns(c: Chess, color: Color): Square[] {
  return c.board().flat().flatMap((p) => (p && p.type === 'p' && p.color === color ? [p.square] : []));
}

function kingOf(c: Chess, color: Color): Square | null {
  return c.findPiece({ type: 'k', color })[0] ?? null;
}

/** Legal moves of `color` on `fen`, the side put on move when it is not. */
function movesOf(fen: string, color: Color): Move[] {
  const f = withMover(fen, color);
  if (!f) return [];
  try { return new Chess(f).moves({ verbose: true }); } catch { return []; }
}

/** Squares a pawn of `color` on `from` attacks. */
function pawnHits(from: string, color: Color): Square[] {
  return [sq(fileOf(from) - 1, rankOf(from) + dirOf(color)), sq(fileOf(from) + 1, rankOf(from) + dirOf(color))].filter((s): s is Square => !!s);
}

function pawnAttackers(c: Chess, target: string, color: Color): number {
  return c.attackers(target as Square, color).filter((a) => c.get(a)?.type === 'p').length;
}

/** No pawn of `color` stands guarding `pawnSq` now, and none on a neighbouring
 *  file stands behind it to step up and guard it later. */
export function unguardablePawn(c: Chess, pawnSq: string, color: Color): boolean {
  const d = dirOf(color);
  for (const df of [-1, 1]) {
    const f = fileOf(pawnSq) + df;
    if (f < 0 || f > 7) continue;
    for (let r = 1; r <= 8; r += 1) {
      const p = c.get(sq(f, r) as Square);
      if (!p || p.type !== 'p' || p.color !== color) continue;
      // A pawn level with it or behind it (toward its own home) can still
      // reach the guarding square, rank+... in front of it never comes back.
      if ((rankOf(pawnSq) - r) * d > 0) return false;
    }
  }
  return true;
}

// ── chain-lever ────────────────────────────────────────────────────────────
function chainLever(c: Chess, fen: string, side: Color): PlanIdea | null {
  const them = other(side);
  const d = dirOf(them);
  const theirs = new Set(pawns(c, them));
  // Links of a chain: their pawns diagonally connected, front-to-back, at
  // least the front one advanced past the middle into your half or the centre.
  const links = [...theirs].filter((p) => {
    const behind = [sq(fileOf(p) - 1, rankOf(p) - d), sq(fileOf(p) + 1, rankOf(p) - d)];
    const ahead = [sq(fileOf(p) - 1, rankOf(p) + d), sq(fileOf(p) + 1, rankOf(p) + d)];
    return behind.some((s) => s && theirs.has(s)) || ahead.some((s) => s && theirs.has(s));
  }).filter((p) => (them === 'b' ? rankOf(p) <= 5 : rankOf(p) >= 4));
  if (links.length < 2) return null;
  const moves = movesOf(fen, side).filter((m) => m.piece === 'p' && !m.captured && !m.promotion);
  const out: Array<{ move: string; hits: string; prep: string | null; depth: number }> = [];
  for (const link of links) {
    // A link one of your pawns already hits is tension, not a plan.
    if (pawnAttackers(c, link, side) > 0) continue;
    for (const m of moves) {
      if (!pawnHits(m.to, side).includes(link as Square)) continue;
      const after = new Chess(c.fen().split(' ')[1] === side ? c.fen() : (withMover(fen, side) as string));
      after.move(m.san);
      // The lever is an offer to trade on its square: the link takes it, so
      // the link counts among their attackers there.
      const mine = after.attackers(m.to, side).length;
      const foe = after.attackers(m.to, them).length;
      let prep: string | null = null;
      if (foe > mine) {
        // A pawn move first that guards the lever square.
        const p = moves.find((pm) => pm.from !== m.from && pawnHits(pm.to, side).includes(m.to));
        if (!p) continue;
        prep = p.san;
      }
      out.push({ move: m.san, hits: link, prep, depth: Math.abs(rankOf(link) - (them === 'b' ? 8 : 1)) });
      break;
    }
  }
  if (out.length === 0) return null;
  // The front link (deepest into your half) first.
  out.sort((a, b) => b.depth - a.depth);
  const seen = new Set<string>();
  const levers = out.filter((l) => (seen.has(l.move) ? false : (seen.add(l.move), true))).map(({ move, hits, prep }) => ({ move, hits, prep }));
  // WHY THIS ORDER: a later lever played first lets its link step past it
  // (onto an empty square no pawn of yours hits), and the lever hits nothing.
  let order: { first: string; later: string; link: string; step: string } | null = null;
  for (const l of levers.slice(1)) {
    const b = new Chess(withMover(fen, side) as string);
    try { b.move(l.move); } catch { continue; }
    const step = sq(fileOf(l.hits), rankOf(l.hits) + d);
    if (!step || b.get(step) || pawnAttackers(b, step, side) > 0) continue;
    order = { first: levers[0].move, later: l.move, link: l.hits, step };
    break;
  }
  return { kind: 'chain-lever', side, levers, order };
}

/** THE CHAIN LEVERS `planIdeas` says for `side` on `fen` (the one owner of
 *  the claim "push X to hit their chain link on Y"): what another computer
 *  saying the same break on the same board defers to. */
export function chainLeversOf(fen: string, side: Color): ReadonlyArray<{ move: string; hits: string }> {
  const c = load(fen);
  if (!c) return [];
  const p = chainLever(c, fen, side);
  return p && p.kind === 'chain-lever' ? p.levers.map((l) => ({ move: l.move, hits: l.hits })) : [];
}

// ── pawn-guard ─────────────────────────────────────────────────────────────
function pawnGuard(c: Chess, fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  const them = other(side);
  const adv = side === 'w' ? [4, 5] : [5, 4];
  const moves = movesOf(fen, side).filter((m) => m.piece === 'p' && !m.captured && Math.abs(rankOf(m.to) - rankOf(m.from)) === 1);
  for (const p of pawns(c, side)) {
    if (!'cdef'.includes(p[0]) || !adv.includes(rankOf(p))) continue;
    if (pawnAttackers(c, p, side) > 0) continue;
    const attackers = c.attackers(p, them).length;
    // Real pressure: hit twice or more, and at least as often as it is guarded
    // (a pawn hit once is the threat reader's, answered by any guard).
    if (attackers < 2 || attackers < c.attackers(p, side).length) continue;
    let m: { san: string } | undefined = moves.find((pm) => pawnHits(pm.to, side).includes(p) && pawnAttackers(c, pm.to, them) === 0);
    // The guarding square may hold a piece of yours that has to step aside
    // first: "once your knight on c3 moves, c3 gives it one".
    let blocker: { piece: string; square: string } | null = null;
    if (!m) {
      for (const df of [-1, 1]) {
        const to = sq(fileOf(p) + df, rankOf(p) - dirOf(side));
        const from = to ? sq(fileOf(to), rankOf(to) - dirOf(side)) : null;
        if (!to || !from) continue;
        const pawn = c.get(from); const occ = c.get(to);
        if (pawn?.type === 'p' && pawn.color === side && occ && occ.color === side && (occ.type === 'n' || occ.type === 'b') && pawnAttackers(c, to, them) === 0) {
          m = { san: to }; blocker = { piece: occ.type, square: to }; break;
        }
      }
    }
    if (!m) continue;
    // On the move with the engine's lines, the push must be among its good moves.
    // (or comes within the side's first three moves of a good line: Ne2 then c3).
    if (c.turn() === side && lines.length && !inGoodLines(fen, lines, side, m.san, 3)) continue;
    return { kind: 'pawn-guard', side, pawn: p, move: m.san, attackers, blocker };
  }
  return null;
}

// ── pawn-target ────────────────────────────────────────────────────────────
function targetsIn(c: Chess, side: Color): Square[] {
  const them = other(side);
  return pawns(c, them).filter((p) => (them === 'b' ? rankOf(p) <= 4 : rankOf(p) >= 5))
    .filter((p) => unguardablePawn(c, p, them));
}

function hittersOf(fen: string, side: Color, target: string): Array<{ move: string; piece: string }> {
  const them = other(side);
  const out: Array<{ move: string; piece: string }> = [];
  for (const m of movesOf(fen, side)) {
    if (m.captured || m.piece === 'p' || m.piece === 'k' || m.flags.includes('k') || m.flags.includes('q')) continue;
    const before = new Chess(withMover(fen, side) as string);
    if (before.attackers(target as Square, side).includes(m.from)) continue;
    const after = new Chess(withMover(fen, side) as string);
    after.move(m.san);
    if (!after.attackers(target as Square, side).includes(m.to)) continue;
    // Safe: no pawn of theirs hits the square, and nothing hangs there.
    if (pawnAttackers(after, m.to, them) > 0) continue;
    if (after.attackers(m.to, them).length > after.attackers(m.to, side).length) continue;
    out.push({ move: m.san, piece: m.piece });
  }
  const rank: Record<string, number> = { n: 0, b: 1, q: 2, r: 3 };
  return out.sort((a, b) => rank[a.piece] - rank[b.piece]);
}

function pawnTarget(c: Chess, fen: string, side: Color): PlanIdea | null {
  for (const t of targetsIn(c, side)) {
    const hitters = hittersOf(fen, side, t);
    if (hitters.length === 0) continue;
    return { kind: 'pawn-target', side, pawn: t, hitters };
  }
  return null;
}

// ── capture-target ─────────────────────────────────────────────────────────
function captureTarget(c: Chess, fen: string, side: Color): PlanIdea | null {
  if (c.turn() !== side) return null;
  const them = other(side);
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'p' || m.captured !== 'p') continue;
    const a = new Chess(fen); a.move(m.san);
    const back = a.moves({ verbose: true }).find((r) => r.to === m.to && r.piece === 'p');
    if (!back) continue;
    a.move(back.san);
    if (!unguardablePawn(a, m.to, them)) continue;
    if (them === 'b' ? rankOf(m.to) > 5 : rankOf(m.to) < 4) continue;
    return { kind: 'capture-target', side, capture: m.san, recapture: back.san, pawn: m.to };
  }
  return null;
}

// ── fianchetto-attack ──────────────────────────────────────────────────────
function fianchettoAttack(c: Chess, fen: string, side: Color, sideCp: number | null): PlanIdea | null {
  if (sideCp !== null && sideCp < -100) return null;
  const them = other(side);
  const back = them === 'b' ? 8 : 1;
  const king = kingOf(c, them);
  if (!king || rankOf(king) !== back || !'gh'.includes(king[0])) return null;
  const g = them === 'b' ? 'g6' : 'g3';
  const gb = them === 'b' ? 'g7' : 'g2';
  const gp = c.get(g as Square); const bp = c.get(gb as Square);
  if (!gp || gp.type !== 'p' || gp.color !== them || !bp || bp.type !== 'b' || bp.color !== them) return null;
  const mine = kingOf(c, side);
  if (!mine || 'fgh'.includes(mine[0])) return null;
  if (c.findPiece({ type: 'q', color: side }).length === 0) return null;
  const bishops = c.findPiece({ type: 'b', color: side }).filter((b) => isDark(b) === isDark(gb));
  if (bishops.length === 0) return null;
  const moves = movesOf(fen, side);
  const mv = (san: string): boolean => moves.some((m) => m.san === san);
  // Close the centre: your d-pawn hit by their e-pawn, d-pawn push legal.
  const d4 = side === 'w' ? 'd4' : 'd5'; const e5 = side === 'w' ? 'e5' : 'e4'; const d5 = side === 'w' ? 'd5' : 'd4';
  const dp = c.get(d4 as Square); const ep = c.get(e5 as Square);
  const close = dp?.type === 'p' && dp.color === side && ep?.type === 'p' && ep.color === them && mv(d5) ? d5 : null;
  const develop: string[] = [];
  const e3 = side === 'w' ? 'e3' : 'e6'; const d2 = side === 'w' ? 'd2' : 'd7'; const h6 = side === 'w' ? 'h6' : 'h3';
  const onDiag = (s: string): boolean => {
    // The bishop's diagonal toward h6 (h3): squares where file - rank is the
    // same as h6's.
    return (fileOf(s) - rankOf(s)) === (fileOf(h6) - rankOf(h6)) || (fileOf(s) + rankOf(s)) === (fileOf(h6) + rankOf(h6));
  };
  const bishopOnDiag = bishops.find((b) => onDiag(b));
  if (!bishopOnDiag) return null;
  const queen = c.findPiece({ type: 'q', color: side })[0];
  if (queen === (side === 'w' ? 'd1' : 'd8') && !c.get(d2 as Square)) develop.push(`Q${d2}`);
  if (bishopOnDiag !== e3 && bishopOnDiag !== h6 && !c.get(e3 as Square) && moves.some((m) => m.from === bishopOnDiag && m.to === e3)) develop.unshift(`B${e3}`);
  const rights = fen.split(' ')[2] ?? '-';
  const castleLong = mine === (side === 'w' ? 'e1' : 'e8') && rights.includes(side === 'w' ? 'Q' : 'q');
  // The trade: a clear diagonal from the bishop to h6 (h6 empty).
  let trade: string | null = null;
  if (!c.get(h6 as Square)) {
    const df = Math.sign(fileOf(h6) - fileOf(bishopOnDiag)); const dr = Math.sign(rankOf(h6) - rankOf(bishopOnDiag));
    let f = fileOf(bishopOnDiag) + df; let r = rankOf(bishopOnDiag) + dr; let clear = true;
    while (f !== fileOf(h6)) { if (c.get(sq(f, r) as Square)) { clear = false; break; } f += df; r += dr; }
    if (clear && df !== 0) trade = `B${h6}`;
  }
  // The h-pawn at g6: its file clear up to the square that hits g6.
  let hPawn: { from: string; to: string; hits: string } | null = null;
  const hp = pawns(c, side).find((p) => p[0] === 'h');
  const h5 = side === 'w' ? 'h5' : 'h4';
  // A pawn already on (or past) h5 has no push to it: the walk toward h5
  // would never reach it (it looped forever on an h6 pawn).
  if (hp && (rankOf(h5) - rankOf(hp)) * dirOf(side) > 0) {
    let clear = true;
    for (let r = rankOf(hp) + dirOf(side); r !== rankOf(h5) + dirOf(side); r += dirOf(side)) if (c.get(sq(7, r) as Square)) clear = false;
    if (clear && rankOf(hp) !== rankOf(h5)) hPawn = { from: hp, to: h5, hits: g };
  }
  // f3 backing g4, and what g5 kicks.
  let gPawn: { support: string; kicks: string | null } | null = null;
  const f3 = side === 'w' ? 'f3' : 'f6'; const g2 = side === 'w' ? 'g2' : 'g7'; const f6 = side === 'w' ? 'f6' : 'f3';
  const fp = c.get(f3 as Square); const gpp = c.get(g2 as Square);
  if (fp?.type === 'p' && fp.color === side && gpp?.type === 'p' && gpp.color === side) {
    const kn = c.get(f6 as Square);
    gPawn = { support: f3, kicks: kn && kn.type === 'n' && kn.color === them ? f6 : null };
  }
  if (!trade && !hPawn) return null;
  return { kind: 'fianchetto-attack', side, king, bishop: gb, close, develop, castleLong, trade, hPawn, gPawn };
}

// ── storm-slow ─────────────────────────────────────────────────────────────
const GOOD_CP = 50;
function goodFirstMoves(fen: string, lines: readonly EngineLine[], side: Color): Move[] {
  const ls = sortedLines(lines, side);
  if (ls.length === 0) return [];
  const top = lineScore(ls[0], side);
  return ls.filter((l) => top - lineScore(l, side) <= GOOD_CP).flatMap((l) => playLine(fen, l.moves, 1).moves.slice(0, 1));
}

/** Does `san` come among `side`'s first `n` moves of a good line (within
 *  GOOD_CP of the best)? True when the engine gave no lines. */
function inGoodLines(fen: string, lines: readonly EngineLine[], side: Color, san: string, n: number): boolean {
  const ls = sortedLines(lines, side);
  if (ls.length === 0) return true;
  const top = lineScore(ls[0], side);
  return ls.filter((l) => top - lineScore(l, side) <= GOOD_CP).some((l) => {
    const { moves } = playLine(fen, l.moves, 2 * n);
    return moves.filter((_, i) => i % 2 === 0).some((m) => m.san === san);
  });
}

/** The opposite-wing storm the engine does not want: none of its good first
 *  moves pushes the storm pawn. Null when the engine gave no lines. */
export function stormNotWanted(fen: string, lines: readonly EngineLine[], side: Color): boolean | null {
  const c = load(fen);
  if (!c || c.turn() !== side || lines.length === 0) return null;
  const hook = pawnHook(fen, side);
  if (!hook) return null;
  const good = goodFirstMoves(fen, lines, side);
  if (good.length === 0) return null;
  return !good.some((m) => m.from === hook.pawn);
}

function stormSlow(c: Chess, fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  if (c.turn() !== side) return null;
  const them = other(side);
  const mine = kingOf(c, side); const theirs = kingOf(c, them);
  if (!mine || !theirs) return null;
  const wing = (s: string): 'k' | 'q' | null => (fileOf(s) >= 5 ? 'k' : fileOf(s) <= 2 ? 'q' : null);
  if (!wing(mine) || !wing(theirs) || wing(mine) === wing(theirs)) return null;
  if (c.findPiece({ type: 'q', color: side }).length === 0) return null;
  const hook = pawnHook(fen, side);
  if (!hook) return null;
  if (stormNotWanted(fen, lines, side) !== true) return null;
  const piece = goodFirstMoves(fen, lines, side).find((m) => m.piece !== 'p' && m.piece !== 'k');
  if (!piece) return null;
  const dist = Math.abs(rankOf(hook.contact) - rankOf(hook.pawn));
  const homeRank = side === 'w' ? 2 : 7;
  const pushes = rankOf(hook.pawn) === homeRank && dist >= 2 ? dist - 1 : dist;
  return { kind: 'storm-slow', side, pawn: hook.pawn, contact: hook.contact, hook: hook.hook, pushes, piece: piece.san };
}

// ── majority-push ──────────────────────────────────────────────────────────
function majorityPush(c: Chess, fen: string, side: Color, sideCp: number | null): PlanIdea | null {
  if (sideCp !== null && sideCp < -50) return null;
  const them = other(side);
  const d = dirOf(side);
  const mine = pawns(c, side); const theirs = pawns(c, them);
  // A majority is the plan when it is the game's trump: the side is pawns up,
  // or the queens are off (the ending a majority is made for).
  const queensOff = c.findPiece({ type: 'q', color: 'w' }).length + c.findPiece({ type: 'q', color: 'b' }).length === 0;
  if (mine.length <= theirs.length && !queensOff) return null;
  const wingOf = (s: string): 'q' | 'k' => (fileOf(s) <= 3 ? 'q' : 'k');
  for (const wing of ['q', 'k'] as const) {
    const m = mine.filter((p) => wingOf(p) === wing); const t = theirs.filter((p) => wingOf(p) === wing);
    if (m.length <= t.length || new Set(m.map((p) => p[0])).size <= t.length) continue;
    // The candidate: a pawn with no enemy pawn ahead on its file, the most advanced.
    const ahead = (p: string): boolean => t.some((x) => x[0] === p[0] && (rankOf(x) - rankOf(p)) * d > 0);
    const cand = m.filter((p) => !ahead(p)).sort((a, b) => (rankOf(b) - rankOf(a)) * d)[0];
    if (!cand) continue;
    const next = sq(fileOf(cand), rankOf(cand) + d);
    if (!next || c.get(next)) continue;
    const moves = movesOf(fen, side).filter((x) => x.piece === 'p' && !x.captured);
    const push = moves.find((x) => x.from === cand && x.to === next);
    if (!push) continue;
    let support: string | null = null;
    if (pawnAttackers(c, next, them) > pawnAttackers(c, next, side)) {
      // A pawn on a neighbouring file that can walk to the square guarding
      // the push (no pawn in its way; a piece of its own may still have to
      // step aside first): "c5, then d4".
      const guardSq = [sq(fileOf(next) - 1, rankOf(next) - d), sq(fileOf(next) + 1, rankOf(next) - d)].filter((x): x is Square => !!x);
      for (const g of guardSq) {
        const p = mine.find((x) => x[0] === g[0] && (rankOf(g) - rankOf(x)) * d > 0);
        if (!p) continue;
        let clear = true;
        for (let r = rankOf(p) + d; r !== rankOf(g) + d; r += d) { const o = c.get(sq(fileOf(p), r) as Square); if (o && (o.type === 'p' || o.color !== side)) clear = false; }
        if (clear && pawnAttackers(c, g, them) === 0) { support = g; break; }
      }
      if (!support) continue;
    }
    return { kind: 'majority-push', side, wing: wing === 'q' ? 'queenside' : 'kingside', count: m.length, against: t.length, pawn: cand, support, push: push.san };
  }
  return null;
}

// ── rooks-centre ───────────────────────────────────────────────────────────
function minorsHome(c: Chess, side: Color): boolean {
  const r = side === 'w' ? '1' : '8';
  const home: Record<string, string[]> = { n: ['b', 'g'], b: ['c', 'f'] };
  return c.board().flat().some((p) => !!p && p.color === side && (p.type === 'n' || p.type === 'b') && p.square[1] === r && home[p.type].includes(p.square[0]));
}

function rooksCentre(c: Chess, fen: string, side: Color): PlanIdea | null {
  const them = other(side);
  const king = kingOf(c, side);
  const back = side === 'w' ? 1 : 8;
  if (!king || rankOf(king) !== back || 'de'.includes(king[0])) return null;
  if (minorsHome(c, side)) return null;
  const rooks = c.findPiece({ type: 'r', color: side });
  if (rooks.length === 0) return null;
  const moves = movesOf(fen, side).filter((m) => m.piece === 'r' && !m.captured && rankOf(m.to) === back);
  const rookOnFile = (f: string): boolean => rooks.some((r) => r[0] === f);
  const pawnsOnFile = (f: string): number => [...pawns(c, 'w'), ...pawns(c, 'b')].filter((p) => p[0] === f).length;
  let open: { file: string; move: string } | null = null;
  for (const f of ['e', 'd', 'c']) {
    if (pawnsOnFile(f) !== 0 || rookOnFile(f)) continue;
    const m = moves.find((x) => x.to[0] === f);
    if (m) { open = { file: f, move: m.san }; break; }
  }
  let behind: { pawn: string; move: string } | null = null;
  for (const p of pawns(c, side)) {
    if (!'cde'.includes(p[0]) || rookOnFile(p[0])) continue;
    if (pawnAttackers(c, p, side) > 0 || c.attackers(p, them).length === 0) continue;
    const m = moves.find((x) => x.to[0] === p[0] && x.san !== open?.move);
    if (m) { behind = { pawn: p, move: m.san }; break; }
  }
  if (!open && !behind) return null;
  return { kind: 'rooks-centre', side, open, behind };
}

// ── develop-next ───────────────────────────────────────────────────────────
/** Is `san` legal for `side` once only its moves `own` are played from
 *  `fen` (the other side passing between them)? */
function legalAfterOwn(fen: string, side: Color, own: readonly string[], san: string): boolean {
  let f = fen;
  for (const o of own) {
    const c = load(withMover(f, side) ?? '');
    if (!c) return false;
    try { c.move(o); } catch { return false; }
    f = c.fen();
  }
  const c = load(withMover(f, side) ?? '');
  if (!c) return false;
  try { c.move(san); return true; } catch { return false; }
}

function developNext(fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  // THE OTHER SIDE'S PLAN TOO: on the board where it is not their move, their
  // moves inside the mover's best line (the odd plies).
  const start = c.turn() === side ? 0 : 1;
  const ls = sortedLines(lines, c.turn());
  if (ls.length === 0) return null;
  const top = lineScore(ls[0], c.turn());
  const backRank = side === 'w' ? '1' : '8';
  // The best line first; then a good line (within GOOD_CP) whose first move
  // develops a minor from home — the developing plan as good as the best.
  for (const l of start === 0 ? ls.filter((x) => top - lineScore(x, side) <= GOOD_CP) : ls.slice(0, 1)) {
    const { moves, boards } = playLine(fen, l.moves, 6 + start);
    const out: string[] = [];
    for (let i = start; i < moves.length; i += 2) {
      const m = moves[i];
      const b = load(boards[i]);
      if (!b) break;
      // Castling is development too: the king to safety and a rook to the centre.
      const castles = m.flags.includes('k') || m.flags.includes('q');
      const home = castles || ((m.piece === 'n' || m.piece === 'b') && m.from[1] === backRank && !m.captured && minorsHome(b, side));
      if (i === start && !home) break;
      // "X first, then Y" must be a plan the side can play on its own: Y
      // stands only when it is legal after the moves already named.
      if (home && i > start && !legalAfterOwn(fen, side, out, m.san)) break;
      if (home) out.push(m.san);
    }
    if (out.length) return { kind: 'develop-next', side, moves: out };
  }
  return null;
}

/** THE DEVELOPING MOVES `planIdeas` says for `side` on `fen` (develop-next,
 *  the one owner of "their next move is to bring out X"). */
export function developNextOf(fen: string, side: Color, lines: readonly EngineLine[]): readonly string[] {
  const p = developNext(fen, side, lines);
  return p && p.kind === 'develop-next' ? p.moves : [];
}

// ── swing ──────────────────────────────────────────────────────────────────
function zoneOf(king: string, them: Color, fen: string): Square[] {
  // A king still at home with short castling ahead is read at its castled square.
  const rights = fen.split(' ')[2] ?? '-';
  let k = king;
  if ((king === 'e8' && them === 'b' && rights.includes('k')) || (king === 'e1' && them === 'w' && rights.includes('K'))) k = them === 'b' ? 'g8' : 'g1';
  const out: Square[] = [];
  for (let df = -1; df <= 1; df += 1) for (let dr = -2; dr <= 2; dr += 1) { const s = sq(fileOf(k) + df, rankOf(k) + dr); if (s) out.push(s); }
  return out;
}

function swing(fen: string, side: Color, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const start = c.turn() === side ? 0 : 1;
  const them = other(side);
  const king = kingOf(c, them);
  if (!king) return null;
  const ls = sortedLines(lines, c.turn());
  if (ls.length === 0 || lineScore(ls[0], side) < -50) return null;
  const zone = zoneOf(king, them, fen);
  if (!'efgh'.includes(king[0])) return null;
  const { moves, boards } = playLine(fen, ls[0].moves, 6);
  for (let i = start; i < moves.length; i += 2) {
    const m = moves[i];
    if (m.captured || !'qrn'.includes(m.piece)) continue;
    if (fileOf(m.to) < 5) continue;
    const before = load(boards[i]); const after = load(boards[i + 1]);
    if (!before || !after) continue;
    const count = (b: Chess, from: string): number => zone.filter((z) => b.attackers(z, side).includes(from as Square)).length;
    const gain = count(after, m.to) - count(before, m.from);
    if (gain < 1) continue;
    return { kind: 'swing', side, move: m.san, piece: m.piece, king, gain, first: i === 0 && start === 0 };
  }
  return null;
}

// ── move reads: castle-signal, pawn-freed, target-shift ───────────────────
function castleSignal(prior: { fenBefore: string; san: string }, fen: string): PlanIdea | null {
  const b = load(prior.fenBefore);
  if (!b) return null;
  let m: Move;
  try { m = b.move(prior.san); } catch { return null; }
  if (m.piece !== 'r') return null;
  const mover = m.color;
  const before = prior.fenBefore.split(' ')[2] ?? '-'; const after = fen.split(' ')[2] ?? '-';
  const short = mover === 'w' ? 'K' : 'k'; const long = mover === 'w' ? 'Q' : 'q';
  if (!before.includes(short) || after.includes(short) || !after.includes(long)) return null;
  const king = mover === 'w' ? 'e1' : 'e8';
  return { kind: 'castle-signal', side: mover, move: m.san, king };
}

function pawnFreed(prior: { fenBefore: string; san: string }, fen: string): PlanIdea | null {
  const b = load(prior.fenBefore); const a = load(fen);
  if (!b || !a) return null;
  let m: Move;
  try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  if (m.piece === 'p' || m.piece === 'k') return null;
  const mover = m.color;
  const pawnSq = sq(fileOf(m.from), rankOf(m.from) - dirOf(mover));
  const p = pawnSq ? a.get(pawnSq) : null;
  if (!pawnSq || !p || p.type !== 'p' || p.color !== mover) return null;
  const pushes = movesOf(fen, mover).filter((x) => x.from === pawnSq && !x.captured).map((x) => x.san);
  if (pushes.length === 0) return null;
  // At least one of the freed pushes is a break: it lands hitting an enemy pawn.
  const hit = movesOf(fen, mover).filter((x) => x.from === pawnSq && !x.captured)
    .flatMap((x) => pawnHits(x.to, mover).filter((h) => { const q = a.get(h); return !!q && q.type === 'p' && q.color !== mover; }));
  if (hit.length === 0) return null;
  return { kind: 'pawn-freed', side: mover, move: m.san, pawn: pawnSq, pushes, hits: hit[0] };
}

function weakSet(c: Chess, color: Color): Set<string> {
  const home = color === 'w' ? 2 : 7;
  return new Set(pawns(c, color).filter((p) => 'bcdefg'.includes(p[0]) && rankOf(p) !== home && unguardablePawn(c, p, color)));
}

function targetShift(prior: { fenBefore: string; san: string }, fen: string): PlanIdea | null {
  const b = load(prior.fenBefore); const a = load(fen);
  if (!b || !a) return null;
  let m: Move;
  try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  if (m.piece !== 'p') return null;
  const mover = m.color;
  const was = weakSet(b, mover); const now = weakSet(a, mover);
  const fresh = [...now].filter((p) => !was.has(p) && p !== m.to);
  if (fresh.length === 0) return null;
  const pawn = fresh[0];
  const king = kingOf(a, mover);
  const shieldsKing = king && Math.abs(fileOf(king) - fileOf(pawn)) <= 1 && Math.abs(rankOf(king) - rankOf(pawn)) <= 2 ? king : null;
  return { kind: 'target-shift', side: other(mover), move: m.san, pawn, was: [...was].filter((p) => now.has(p)), shieldsKing };
}

// ── greek-gift-setup ───────────────────────────────────────────────────────
/** Their king still in the centre with short castling ahead; your bishop on
 *  the diagonal to h7 (h2) with the path clear; h7 a pawn nothing but the king
 *  would guard once castled (no knight on f6); a knight of yours one jump from
 *  g5 (g4) and your queen on the board: the Greek-gift setup, if they castle. */
function greekGiftSetup(c: Chess, side: Color): PlanIdea | null {
  const them = other(side);
  const king = kingOf(c, them);
  const home = them === 'b' ? 'e8' : 'e1';
  const rights = c.fen().split(' ')[2] ?? '-';
  if (king !== home || !rights.includes(them === 'b' ? 'k' : 'K')) return null;
  const h7 = them === 'b' ? 'h7' : 'h2'; const f6 = them === 'b' ? 'f6' : 'f3'; const g5 = them === 'b' ? 'g5' : 'g4';
  const hp = c.get(h7 as Square);
  if (!hp || hp.type !== 'p' || hp.color !== them) return null;
  const fk = c.get(f6 as Square);
  if (fk && fk.type === 'n' && fk.color === them) return null;
  // Guards of h7 other than the king and the h8 rook (which castling moves).
  const guards = c.attackers(h7 as Square, them).filter((a) => { const p = c.get(a); return !!p && p.type !== 'k' && !(p.type === 'r' && a === (them === 'b' ? 'h8' : 'h1')); });
  if (guards.length > 0) return null;
  if (c.findPiece({ type: 'q', color: side }).length === 0) return null;
  const bishop = c.findPiece({ type: 'b', color: side }).find((b) => {
    const df = Math.sign(fileOf(h7) - fileOf(b)); const dr = Math.sign(rankOf(h7) - rankOf(b));
    if (Math.abs(fileOf(h7) - fileOf(b)) !== Math.abs(rankOf(h7) - rankOf(b)) || df === 0) return false;
    for (let f = fileOf(b) + df, r = rankOf(b) + dr; f !== fileOf(h7); f += df, r += dr) if (c.get(sq(f, r) as Square)) return false;
    return true;
  });
  if (!bishop) return null;
  const jumps = (x: string): string[] => [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].map(([a, b]) => sq(fileOf(x) + a, rankOf(x) + b)).filter((y): y is Square => !!y);
  const knight = c.findPiece({ type: 'n', color: side }).find((n) => jumps(n).includes(g5 as Square) && !c.get(g5 as Square));
  if (!knight) return null;
  return { kind: 'greek-gift-setup', side, bishop, knight, king: home };
}

// ── outpost-trade ──────────────────────────────────────────────────────────
/** A bishop move of yours that offers a trade of their same-coloured bishop
 *  when that bishop is the only piece of theirs guarding a hole in their half
 *  (no pawn of theirs can ever cover it) that a knight of yours can reach in
 *  three jumps. */
function outpostTrade(c: Chess, fen: string, side: Color): PlanIdea | null {
  const them = other(side);
  const moves = movesOf(fen, side).filter((m) => m.piece === 'b' && !m.captured);
  const theirBishops = c.findPiece({ type: 'b', color: them });
  const knights = c.findPiece({ type: 'n', color: side });
  if (knights.length === 0) return null;
  const reach = (from: string, to: string, n: number): boolean => {
    let front = new Set<string>([from]);
    for (let k = 0; k < n; k += 1) {
      const next = new Set<string>();
      for (const x of front) for (const [a, b] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
        const y = sq(fileOf(x) + a, rankOf(x) + b);
        if (!y) continue;
        if (y === to) return true;
        const o = c.get(y);
        if (!o || o.color !== side) next.add(y);
      }
      front = next;
    }
    return false;
  };
  const pawnCanCover = (hole: string): boolean => {
    for (const df of [-1, 1]) {
      const f = fileOf(hole) + df;
      if (f < 0 || f > 7) continue;
      for (const p of pawns(c, them)) if (fileOf(p) === f && (rankOf(p) - rankOf(hole)) * dirOf(them) < 0) return true;
    }
    return false;
  };
  for (const tb of theirBishops) {
    for (let f = 0; f < 8; f += 1) for (let r = 1; r <= 8; r += 1) {
      const hole = sq(f, r) as Square;
      if (them === 'b' ? r < 5 || r > 6 : r < 3 || r > 4) continue;
      if (!'cdef'.includes(hole[0]) || c.get(hole)) continue;
      const guards = c.attackers(hole, them);
      if (guards.length !== 1 || guards[0] !== tb || pawnCanCover(hole)) continue;
      const knight = knights.find((n) => reach(n, hole, 3));
      if (!knight) continue;
      const m = moves.find((x) => {
        const a = new Chess(withMover(fen, side) as string); a.move(x.san);
        return a.attackers(tb, side).includes(x.to) && a.attackers(x.to, them).includes(tb);
      });
      if (m) return { kind: 'outpost-trade', side, move: m.san, bishop: tb, hole, knight };
    }
  }
  return null;
}

// ── if-kicked ──────────────────────────────────────────────────────────────
/** In a good line of the side to move (within GOOD_CP), their move newly hits
 *  a bishop of yours and your reply retreats it to a square whose diagonal
 *  reaches a square next to their castled king: "if they kick it, it drops
 *  back aimed at the king". */
function ifKicked(fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const mover = c.turn(); const side = other(mover);
  const king = kingOf(c, mover);
  if (!king || !'gh'.includes(king[0])) return null;
  const ls = sortedLines(lines, mover);
  if (ls.length === 0) return null;
  const top = lineScore(ls[0], mover);
  for (const l of ls.filter((x) => top - lineScore(x, mover) <= GOOD_CP)) {
    const { moves, boards } = playLine(fen, l.moves, 12);
    for (let i = 0; i + 1 < moves.length; i += 2) {
      const m = moves[i]; const reply = moves[i + 1];
      const before = load(boards[i]); const after = load(boards[i + 1]); const end = load(boards[i + 2]);
      if (!before || !after || !end || reply.piece !== 'b' || reply.captured) continue;
      if (!after.attackers(reply.from, mover).includes(m.to) || before.attackers(reply.from, mover).includes(m.from)) continue;
      const k = kingOf(end, mover);
      if (!k) continue;
      const zone = [-1, 0, 1].flatMap((df) => [-1, 0, 1].map((dr) => sq(fileOf(k) + df, rankOf(k) + dr))).filter((y): y is Square => !!y && y !== k);
      // The bishop's diagonal reaches the king's zone, through empty squares or its first piece.
      const aims = zone.some((z) => {
        if (Math.abs(fileOf(z) - fileOf(reply.to)) !== Math.abs(rankOf(z) - rankOf(reply.to)) || z === reply.to) return false;
        const df = Math.sign(fileOf(z) - fileOf(reply.to)); const dr = Math.sign(rankOf(z) - rankOf(reply.to));
        for (let f = fileOf(reply.to) + df, r = rankOf(reply.to) + dr; f !== fileOf(z); f += df, r += dr) { const o = end.get(sq(f, r) as Square); if (o && o.color === side) return false; }
        return true;
      });
      if (!aims) continue;
      return { kind: 'if-kicked', side, their: m.san, piece: 'b', from: reply.from, to: reply.to, king: k };
    }
  }
  return null;
}

// ── base-choice ────────────────────────────────────────────────────────────
/** Your pawn at the base of a chain (it guards a pawn of yours diagonally
 *  ahead) hit by a pawn of theirs, with no pawn guarding it, and a one-step
 *  push that would guard it. On the move: the engine's line that pushes it
 *  against a good line (within 80 cp) that develops a minor from home and lets
 *  them take the base — priced. After a developing move that let it go: the
 *  push that would have held it, and their best line taking. */
function baseOf(c: Chess, side: Color): { base: Square; hit: Square } | null {
  const them = other(side);
  for (const p of pawns(c, side)) {
    if (!'cdef'.includes(p[0])) continue;
    const ahead = pawnHits(p, side).some((a) => { const x = c.get(a); return !!x && x.type === 'p' && x.color === side; });
    if (!ahead || pawnAttackers(c, p, side) > 0) continue;
    const hit = c.attackers(p, them).find((a) => c.get(a)?.type === 'p');
    if (hit) return { base: p, hit };
  }
  return null;
}

function guardPush(fen: string, side: Color, base: string): string | null {
  return movesOf(fen, side).find((m) => m.piece === 'p' && !m.captured && Math.abs(rankOf(m.to) - rankOf(m.from)) === 1 && pawnHits(m.to, side).includes(base as Square))?.san ?? null;
}

function baseChoice(c: Chess, fen: string, lines: readonly EngineLine[], prior: { fenBefore: string; san: string } | null): PlanIdea | null {
  const toMove = c.turn();
  const ls = sortedLines(lines, toMove);
  if (ls.length === 0) return null;
  // On the move: hold or develop.
  const b = baseOf(c, toMove);
  if (b) {
    const hold = guardPush(fen, toMove, b.base);
    const top = lineScore(ls[0], toMove);
    const play = (l: EngineLine) => playLine(fen, l.moves, 2).moves;
    const holdLine = hold ? ls.find((l) => play(l)[0]?.san === hold) : undefined;
    const devLine = ls.find((l) => {
      const [m, r] = play(l);
      return !!m && !!r && (m.piece === 'n' || m.piece === 'b') && m.from[1] === (toMove === 'w' ? '1' : '8') && r.to === b.base && !!r.captured;
    });
    if (hold && holdLine && devLine && top - lineScore(devLine, toMove) <= 80) {
      const [m, r] = play(devLine);
      return { kind: 'base-choice', side: toMove, base: b.base, hold, develop: m.san, capture: r.san, costCp: lineScore(holdLine, toMove) - lineScore(devLine, toMove), played: false };
    }
  }
  // After a developing move of the other side that left its base to a capture.
  if (prior) {
    const before = load(prior.fenBefore);
    if (!before) return null;
    let m: Move;
    try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
    if (m.piece !== 'n' && m.piece !== 'b') return null;
    const mover = m.color;
    const ba = baseOf(c, mover);
    if (!ba) return null;
    const hold = guardPush(prior.fenBefore, mover, ba.base);
    const first = playLine(fen, ls[0].moves, 1).moves[0];
    if (!hold || !first || first.to !== ba.base || !first.captured) return null;
    return { kind: 'base-choice', side: mover, base: ba.base, hold, develop: m.san, capture: first.san, costCp: 0, played: true };
  }
  return null;
}

// ── material-open ──────────────────────────────────────────────────────────
/** A pawn capture by a side already a pawn or more ahead (on the board before
 *  it) that leaves its own file without a pawn of its: opening lines suits the
 *  side ahead, and the engine (when it has lines) keeps it a pawn better. */
function materialOpen(fen: string, lines: readonly EngineLine[], prior: { fenBefore: string; san: string }): PlanIdea | null {
  let m: Move;
  try { m = new Chess(prior.fenBefore).move(prior.san); } catch { return null; }
  if (m.piece !== 'p' || !m.captured) return null;
  const side = m.color;
  const ahead = materialBalance(prior.fenBefore) * (side === 'w' ? 1 : -1);
  if (ahead < 1) return null;
  const c = load(fen);
  if (!c || pawns(c, side).some((p) => p[0] === m.from[0])) return null;
  const ls = sortedLines(lines, c.turn());
  if (ls.length && lineScore(ls[0], side) < 100) return null;
  return { kind: 'material-open', side, move: m.san, ahead, file: m.from[0] };
}

// ── line-regain ────────────────────────────────────────────────────────────
/** In the best line, the side not to move is behind after the first reply,
 *  and one of its next two moves captures back to level or better. */
function lineRegain(fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const mover = c.turn(); const side = other(mover);
  const best = sortedLines(lines, mover)[0];
  if (!best) return null;
  const { moves, boards } = playLine(fen, best.moves, 5);
  if (moves.length < 2) return null;
  const mat = (f: string): number => materialBalance(f) * (side === 'w' ? 1 : -1);
  const down = mat(boards[1]);
  if (down > -1) return null;
  for (const i of [1, 3]) {
    const m = moves[i];
    if (!m || !m.captured) continue;
    if (mat(boards[i + 1]) >= 0 && mat(boards[i + 1]) > down) return { kind: 'line-regain', side, after: moves[0].san, regain: m.san, pawns: mat(boards[i + 1]) - down };
  }
  return null;
}

// ── route ──────────────────────────────────────────────────────────────────
/** A good line of the mover (within GOOD_CP) in which one piece of a side
 *  makes two of that side's moves in a row, quietly: the route it takes. */
function route(fen: string, lines: readonly EngineLine[], side: Color): PlanIdea[] {
  const c = load(fen);
  if (!c) return [];
  const mover = c.turn();
  const ls = sortedLines(lines, mover);
  if (ls.length === 0) return [];
  const top = lineScore(ls[0], mover);
  const start = mover === side ? 0 : 1;
  const reachOf = (x: string): number => [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].filter(([df, dr]) => !!sq(fileOf(x) + df, rankOf(x) + dr)).length;
  const rel = (x: string): number => (side === 'w' ? rankOf(x) : 9 - rankOf(x));
  const out: PlanIdea[] = [];
  const seen = new Set<string>();
  const add = (p: Extract<PlanIdea, { kind: 'route' }>): void => { const k = p.moves.join(' '); if (!seen.has(k)) { seen.add(k); out.push(p); } };
  for (const l of ls.filter((x) => top - lineScore(x, mover) <= GOOD_CP)) {
    const { moves } = playLine(fen, l.moves, 8);
    for (let i = start; i < moves.length; i += 2) {
      const a = moves[i]; const b = moves[i + 2];
      if (a.captured || a.piece !== 'n') continue;
      // A knight's manoeuvre: two quiet jumps, ending out of its own two back
      // ranks on a square where it reaches more than where it started.
      if (b && !b.captured && b.from === a.to && b.to !== a.from && rel(b.to) >= 3 && reachOf(b.to) > reachOf(a.from)) {
        add({ kind: 'route', side, piece: 'n', moves: [a.san, b.san], first: l === ls[0] && i === start, from: a.from });
        break;
      }
      // A single jump out of a passive post, in the best line: a knight on its
      // own two back ranks reaching four squares or fewer, to one reaching more.
      if (l === ls[0] && i <= start + 2 && rel(a.from) <= 2 && reachOf(a.from) <= 4 && rel(a.to) >= 3 && reachOf(a.to) > reachOf(a.from)) {
        add({ kind: 'route', side, piece: 'n', moves: [a.san], first: i === start, from: a.from });
      }
    }
  }
  return out;
}

// ── minority-attack ────────────────────────────────────────────────────────
/** The Carlsbad shape: on the queenside your a- and b-pawns face three of
 *  theirs (a, b, c), their c-pawn on its sixth/third rank behind a d-pawn, and
 *  your c-file has no pawn: b4 and b5 at their c-pawn, a rook to the b-file. */
function minorityAttack(c: Chess, fen: string, side: Color): PlanIdea | null {
  const them = other(side);
  const mine = pawns(c, side).filter((p) => 'abc'.includes(p[0]));
  const theirs = pawns(c, them).filter((p) => 'abc'.includes(p[0]));
  if (mine.length !== 2 || theirs.length !== 3) return null;
  if (!mine.some((p) => p[0] === 'a') || !mine.some((p) => p[0] === 'b')) return null;
  const c6 = them === 'b' ? 'c6' : 'c3'; const d5 = them === 'b' ? 'd5' : 'd4'; const d4 = side === 'w' ? 'd4' : 'd5';
  const cp = c.get(c6 as Square); const dp = c.get(d5 as Square); const my = c.get(d4 as Square);
  if (cp?.type !== 'p' || cp.color !== them || dp?.type !== 'p' || dp.color !== them || my?.type !== 'p' || my.color !== side) return null;
  const b5 = side === 'w' ? 'b5' : 'b4';
  const bPawn = mine.find((p) => p[0] === 'b') as string;
  for (let r = rankOf(bPawn) + dirOf(side); r !== rankOf(b5) + dirOf(side); r += dirOf(side)) if (c.get(sq(1, r) as Square)?.type === 'p') return null;
  const steps = side === 'w' ? ['b4', 'b5'] : ['b5', 'b4'];
  const rookMove = movesOf(fen, side).find((m) => m.piece === 'r' && m.to[0] === 'b' && rankOf(m.to) === (side === 'w' ? 1 : 8));
  return { kind: 'minority-attack', side, pawns: steps.filter((s2) => s2 !== bPawn), target: c6, rook: rookMove?.san ?? null };
}

// ── king-in ────────────────────────────────────────────────────────────────
/** An ending (no queens, at most two pieces a side besides pawns): the side's
 *  king walks toward the centre in the mover's best line. */
function kingIn(fen: string, lines: readonly EngineLine[], side: Color): PlanIdea | null {
  const c = load(fen);
  if (!c || c.findPiece({ type: 'q', color: 'w' }).length + c.findPiece({ type: 'q', color: 'b' }).length > 0) return null;
  const pieces = (col: Color): number => c.board().flat().filter((p) => p && p.color === col && p.type !== 'p' && p.type !== 'k').length;
  if (pieces('w') > 3 || pieces('b') > 3) return null;
  const best = sortedLines(lines, c.turn())[0];
  if (!best) return null;
  const start = c.turn() === side ? 0 : 1;
  const { moves } = playLine(fen, best.moves, 6);
  const dist = (s2: string): number => Math.max(Math.abs(fileOf(s2) - 3.5), Math.abs(rankOf(s2) - 4.5));
  const out: string[] = [];
  for (let i = start; i < moves.length; i += 2) {
    const m = moves[i];
    if (m.piece === 'k' && dist(m.to) < dist(m.from)) out.push(m.san);
  }
  return out.length ? { kind: 'king-in', side, moves: out } : null;
}

// ── rook-behind ────────────────────────────────────────────────────────────
/** A good line's rook move to the file of a pawn of its own side, behind it,
 *  where that pawn has a push that hits an enemy pawn: the rook backs the break. */
function rookBehind(fen: string, lines: readonly EngineLine[], side: Color): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const mover = c.turn();
  const ls = sortedLines(lines, mover);
  if (ls.length === 0) return null;
  const top = lineScore(ls[0], mover);
  const start = mover === side ? 0 : 1;
  for (const l of ls.filter((x) => top - lineScore(x, mover) <= GOOD_CP)) {
    const { moves, boards } = playLine(fen, l.moves, 4);
    for (let i = start; i < moves.length; i += 2) {
      const m = moves[i];
      if (m.piece !== 'r' || m.captured) continue;
      const b = load(boards[i + 1]);
      if (!b) continue;
      const pawn = pawns(b, side).filter((p) => p[0] === m.to[0] && (rankOf(p) - rankOf(m.to)) * dirOf(side) > 0)
        .sort((x, y) => (rankOf(x) - rankOf(y)) * dirOf(side))[0];
      if (!pawn) continue;
      let clear = true;
      for (let r = rankOf(m.to) + dirOf(side); r !== rankOf(pawn); r += dirOf(side)) if (b.get(sq(fileOf(pawn), r) as Square)) clear = false;
      const next = sq(fileOf(pawn), rankOf(pawn) + dirOf(side));
      if (!clear || !next || b.get(next)) continue;
      const hits = pawnHits(next, side).some((h) => { const q = b.get(h); return !!q && q.type === 'p' && q.color !== side; });
      if (hits) return { kind: 'rook-behind', side, move: m.san, pawn, push: next };
      break;
    }
  }
  return null;
}

// ── open-file-king ─────────────────────────────────────────────────────────
/** A file on the enemy king's wing with no pawn of the side (and none of the
 *  enemy's either, or only one), with a rook of the side on it: the file is
 *  already open, so no pawn storm is needed to get at the king. */
function openFileKing(c: Chess, side: Color): PlanIdea | null {
  const them = other(side);
  const king = kingOf(c, them);
  if (!king || !'fgh'.includes(king[0])) return null;
  for (const f of ['h', 'g', 'f']) {
    if (Math.abs(fileOf(f + '1') - fileOf(king)) > 1) continue;
    if (pawns(c, side).some((p) => p[0] === f)) continue;
    const rook = c.findPiece({ type: 'r', color: side }).find((r) => r[0] === f);
    if (!rook) continue;
    return { kind: 'open-file-king', side, file: f, rook, king, half: pawns(c, them).some((p) => p[0] === f) };
  }
  return null;
}

// ── grab-or-develop ────────────────────────────────────────────────────────
/** On the board before a move: a capture of a pawn was there, and the best
 *  move instead develops (a minor from home, castling, or a pawn move that
 *  opens a home bishop's diagonal) by GOOD_CP or more is not needed: by
 *  at least 20 cp. Said after either move: the choice and its price. */
function grabOrDevelop(prior: { fenBefore: string; san: string }, priorLines: readonly EngineLine[]): PlanIdea | null {
  const b = load(prior.fenBefore);
  if (!b) return null;
  const mover = b.turn();
  const ls = sortedLines(priorLines, mover);
  if (ls.length < 2) return null;
  const firstOf = (l: EngineLine): Move | undefined => playLine(prior.fenBefore, l.moves, 1).moves[0];
  const best = firstOf(ls[0]);
  if (!best) return null;
  const back = mover === 'w' ? '1' : '8';
  const frees = (() => {
    if (best.piece !== 'p') return null;
    const a = load(playLine(prior.fenBefore, ls[0].moves, 1).boards[1]);
    if (!a) return null;
    for (const bsq of b.findPiece({ type: 'b', color: mover })) {
      if (bsq[1] !== back) continue;
      const before = b.moves({ square: bsq, verbose: true }).length;
      const after = new Chess(withMover(a.fen(), mover) as string).moves({ square: bsq, verbose: true }).length;
      if (after > before) return bsq;
    }
    return null;
  })();
  const develops = best.flags.includes('k') || best.flags.includes('q') || ((best.piece === 'n' || best.piece === 'b') && best.from[1] === back) || !!frees;
  if (!develops || best.captured) return null;
  const grabLine = ls.find((l) => { const m = firstOf(l); return !!m && m.captured === 'p' && m.piece !== 'p'; });
  if (!grabLine) return null;
  const cost = lineScore(ls[0], mover) - lineScore(grabLine, mover);
  if (cost < 20) return null;
  return { kind: 'grab-or-develop', side: mover, grab: firstOf(grabLine)!.san, develop: best.san, frees, costCp: cost, played: prior.san };
}

// ── pawn-offer ─────────────────────────────────────────────────────────────
/** Your pawn deep in their half hit by a pawn of theirs that it can take (a
 *  gambit pawn offered): the engine's price of taking it, of pushing past it
 *  (giving the pawn back on your terms), against its best move. */
function pawnOffer(fen: string, lines: readonly EngineLine[]): PlanIdea | null {
  const c = load(fen);
  if (!c) return null;
  const side = c.turn(); const them = other(side);
  const ls = sortedLines(lines, side);
  if (ls.length < 2) return null;
  const firstOf = (l: EngineLine): Move | undefined => playLine(fen, l.moves, 1).moves[0];
  for (const p of pawns(c, side)) {
    const deep = side === 'w' ? rankOf(p) >= 5 : rankOf(p) <= 4;
    if (!deep) continue;
    const hitter = c.attackers(p, them).find((a) => c.get(a)?.type === 'p');
    if (!hitter) continue;
    const take = ls.find((l) => { const m = firstOf(l); return !!m && m.from === p && m.to === hitter; });
    if (!take) continue;
    const push = ls.find((l) => { const m = firstOf(l); return !!m && m.from === p && !m.captured; });
    const best = ls[0];
    if (take === best) continue;
    const top = lineScore(best, side);
    return { kind: 'pawn-offer', side, offer: hitter, take: firstOf(take)!.san, takeCost: top - lineScore(take, side),
      push: push ? firstOf(push)!.san : null, pushCost: push ? top - lineScore(push, side) : null, best: firstOf(best)!.san };
  }
  return null;
}

/** Every plan idea on the board, both seats. */
export function planIdeas(input: PlanIdeasInput): PlanIdea[] {
  const c = load(input.fen);
  if (!c) return [];
  const out: PlanIdea[] = [];
  const toMove = c.turn();
  const cpFor = (side: Color): number | null => {
    const ls = sortedLines(input.lines, toMove);
    return ls.length ? lineScore(ls[0], side) : null;
  };
  for (const side of ['w', 'b'] as const) {
    const push = (p: PlanIdea | null): void => { if (p) out.push(p); };
    push(chainLever(c, input.fen, side));
    push(pawnGuard(c, input.fen, side, input.lines));
    push(majorityPush(c, input.fen, side, cpFor(side)));
    push(pawnTarget(c, input.fen, side));
    push(captureTarget(c, input.fen, side));
    push(fianchettoAttack(c, input.fen, side, cpFor(side)));
    push(rooksCentre(c, input.fen, side));
    push(greekGiftSetup(c, side));
    push(minorityAttack(c, input.fen, side));
    push(openFileKing(c, side));
    if (input.lines.length) {
      for (const r of route(input.fen, input.lines, side)) out.push(r);
      push(kingIn(input.fen, input.lines, side));
      push(rookBehind(input.fen, input.lines, side));
    }
    push(outpostTrade(c, input.fen, side));
    if (input.lines.length) {
      if (side === toMove) push(stormSlow(c, input.fen, side, input.lines));
      push(developNext(input.fen, side, input.lines));
      push(swing(input.fen, side, input.lines));
    }
  }
  if (input.lines.length) {
    for (const p of [ifKicked(input.fen, input.lines), baseChoice(c, input.fen, input.lines, input.prior), lineRegain(input.fen, input.lines), pawnOffer(input.fen, input.lines)]) if (p) out.push(p);
  }
  if (input.prior) { const mo = materialOpen(input.fen, input.lines, input.prior); if (mo) out.push(mo); }
  if (input.prior && input.priorLines?.length) { const g = grabOrDevelop(input.prior, input.priorLines); if (g) out.push(g); }
  if (input.prior) {
    for (const p of [castleSignal(input.prior, input.fen), pawnFreed(input.prior, input.fen), targetShift(input.prior, input.fen)]) if (p) out.push(p);
  }
  return out;
}

/** The squares a plan idea is about (lit while it is said). */
export function planIdeaSquares(p: PlanIdea): string[] {
  const sqOf = (san: string): string[] => {
    const m = /([a-h][1-8])(?:=[QRBN])?[+#]?$/.exec(san);
    return m ? [m[1]] : [];
  };
  switch (p.kind) {
    case 'chain-lever': return p.levers.flatMap((l) => [...sqOf(l.move), l.hits]);
    case 'pawn-guard': return [p.pawn, ...sqOf(p.move)];
    case 'pawn-target': return [p.pawn, ...p.hitters.flatMap((h) => sqOf(h.move))];
    case 'capture-target': return [p.pawn];
    case 'fianchetto-attack': return [p.king, p.bishop, ...(p.hPawn ? [p.hPawn.hits] : [])];
    case 'storm-slow': return [p.pawn, p.contact, p.hook];
    case 'majority-push': return [p.pawn, ...sqOf(p.push), ...(p.support ? sqOf(p.support) : [])];
    case 'rooks-centre': return [...(p.open ? sqOf(p.open.move) : []), ...(p.behind ? [p.behind.pawn] : [])];
    case 'develop-next': return p.moves.flatMap(sqOf);
    case 'swing': return [...sqOf(p.move), p.king];
    case 'castle-signal': return [p.king];
    case 'pawn-freed': return [p.pawn, p.hits];
    case 'target-shift': return [p.pawn];
    case 'greek-gift-setup': return [p.bishop, p.knight, p.king];
    case 'route': return p.moves.flatMap(sqOf);
    case 'pawn-offer': return [p.offer, ...sqOf(p.take)];
    case 'minority-attack': return [...p.pawns, p.target];
    case 'king-in': return p.moves.flatMap(sqOf);
    case 'rook-behind': return [...sqOf(p.move), p.pawn, p.push];
    case 'open-file-king': return [p.rook, p.king];
    case 'grab-or-develop': return [...sqOf(p.grab), ...sqOf(p.develop)];
    case 'base-choice': return [p.base, ...sqOf(p.hold), ...sqOf(p.develop)];
    case 'material-open': return [...sqOf(p.move)];
    case 'line-regain': return [...sqOf(p.regain)];
    case 'outpost-trade': return [...sqOf(p.move), p.bishop, p.hole];
    case 'if-kicked': return [p.from, p.to, p.king];
  }
}

/** The idea each plan kind is, for the composer's one-idea-a-turn rule — read
 *  off a fact's claim key (`plan-idea:<kind>:…`). */
const PLAN_IDEA_KIND: Record<PlanIdea['kind'], IdeaKind> = {
  'chain-lever': 'structure', 'pawn-guard': 'guard', 'pawn-target': 'weakness', 'capture-target': 'weakness',
  'fianchetto-attack': 'attack-king', 'storm-slow': 'attack-king', 'majority-push': 'passed-pawn', 'rooks-centre': 'file',
  'develop-next': 'develop', swing: 'attack-king', 'castle-signal': 'king-safety', 'pawn-freed': 'prepare', 'target-shift': 'weakness',
  'base-choice': 'choice', 'material-open': 'plan', 'line-regain': 'win-material',
  route: 'route', 'pawn-offer': 'choice', 'minority-attack': 'structure', 'king-in': 'king-activity', 'rook-behind': 'file', 'open-file-king': 'attack-king', 'grab-or-develop': 'choice',
  'greek-gift-setup': 'attack-king', 'outpost-trade': 'outpost', 'if-kicked': 'attack-king',
};
export function planIdeaKind(key: string): IdeaKind {
  return PLAN_IDEA_KIND[key.split(':')[1] as PlanIdea['kind']] ?? 'plan';
}
