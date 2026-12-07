// OPENING THEORY, CALCULATED (David 2026-11-12: "I want opening theory to be
// calculated" → "I want the gap filled"). The ideas a theory page states about
// a move — is it the main move, what else is played here and what each aims
// for, what the other side answers, how it scores — read off the masters'
// games at the board and the board itself. Sources (Wikibooks, Wikipedia) are
// training and reference only: no sentence of theirs is spoken.
//
// Gap list A2 (main move), A3 (expected reply), A4 (alternatives with their
// aims), A5 (results). Pure: the masters' table is read synchronously; no
// engine, no fetch. G3: every move named is one masters played here.
import { Chess, type Color } from 'chess.js';
import { masterMovesCachedSync, type LocalDbMove } from './masterPlayLookup';
import { moveJob, MINE, THEIRS } from './bookMoveWhy';
import { keyDecisionLine, withoutCastleTail } from './theoryComposer';
import { NO_FOLLOW } from './exchangeLedger';
import { shareAdverb } from '../utils/shareWords';
import { scoreWords } from './explorerTranslate';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';
import { andList } from '../utils/andList';
import { trendCountsSync } from './mastersContinuation';
import { renderBookDepth, renderLineTrend } from './teachingSentence';

/** Fewer master games than this and the board has no theory to state. */
export const THEORY_MIN_GAMES = 40;
/** A move this share of the games or more is one of the board's main moves. */
export const MAIN_SHARE = 15;
/** Another move at this share or more is a real alternative, said with its
 *  aim. Measured on the Wikibooks pages (2,528 alternatives they name): 15%
 *  and up caught 373, 10% adds 53 more; below that the pages name moves
 *  masters barely play — refutations, which are the known-mistake index's. */
export const ALT_SHARE = 10;
/** A move below this share is a sideline worth saying so. */
export const RARE_SHARE = 5;
/** A score this far from even, over enough games, is worth saying. */
export const SCORE_EDGE = 0.05;
export const SCORE_MIN_GAMES = 100;

export type TheoryFactKind = 'book-standing' | 'book-alternatives' | 'book-reply' | 'book-score' | 'book-depth';

/** THE BOOK'S DEPTH: the masters' main line is followed from the board after
 *  a move while at least this many of their games reach each position. */
export const DEPTH_MIN_GAMES = 50;
/** A main line this many plies deep or more past the move is deep theory. */
export const DEEP_THEORY_PLIES = 16;
/** THE TREND: each era needs this many master games at the board, and the
 *  move this many in the recent one, before its share is compared. */
export const TREND_MIN_GAMES = 100;
export const TREND_MIN_MOVE_GAMES = 30;
/** A share that grew this many times over is a move that has grown popular;
 *  one that shrank to this fraction or less has gone out of fashion. */
export const TREND_RISE = 1.5;
export const TREND_FALL = 0.5;
/** The share the move must hold in the era it is popular in. */
export const TREND_MIN_SHARE = 0.15;

export interface TheoryFact {
  kind: TheoryFactKind;
  /** Said as the turn's lead, after the move's intro: "is the main move here". */
  clause: string;
  /** Said behind another line on the move: "It's the main move here." */
  sentence: string;
  /** Squares the fact is about: the played move's, an alternative's, the reply's. */
  squares: string[];
  /** The moves it names (SAN), for the say-once claim. */
  names: string[];
}

interface Read { san: string; games: number; pct: number; score: number | null; to: string }

function readBoard(fen: string, mover: Color): { total: number; moves: Read[] } | null {
  const raw: LocalDbMove[] | null = masterMovesCachedSync(fen);
  if (!raw || raw.length === 0) return null;
  const total = raw.reduce((s, m) => s + m.games, 0);
  if (total < THEORY_MIN_GAMES) return null;
  const moves: Read[] = [];
  for (const m of [...raw].sort((a, b) => b.games - a.games)) {
    let to = '';
    try { to = new Chess(fen).move(m.san).to; } catch { continue; }
    const decided = (m.white ?? 0) + (m.draws ?? 0) + (m.black ?? 0);
    const won = mover === 'w' ? (m.white ?? 0) : (m.black ?? 0);
    const score = decided > 0 ? (won + 0.5 * (m.draws ?? 0)) / decided : null;
    moves.push({ san: m.san, games: m.games, pct: (100 * m.games) / total, score, to });
  }
  return { total, moves };
}

const clean = (s: string): string => s.replace(/[+#!?]+$/, '');
const dotted = (san: string, mover: Color): string => (mover === 'b' ? `…${san}` : san);

/** What a move aims for, as a clause ("which prepares d4"), from the board. */
function aimOf(fen: string, san: string, mover: Color, mine: boolean): string | null {
  try {
    const job = moveJob(fen, san, mover, mine ? MINE : THEIRS, null, NO_FOLLOW);
    if (!job || !job.clause) return null;
    return job.clause.replace(/^it /, '');
  } catch { return null; }
}

/**
 * The theory facts for `san` played on `fenBefore`, in the mover's seat
 * (`mine`: the student moved). Each fact is said only where the masters'
 * games say something: a main move, a rare one, a real alternative, a firm
 * reply, a score away from even.
 */
export function openingTheoryFacts(fenBefore: string, san: string, mine: boolean): TheoryFact[] {
  let mover: Color;
  let fenAfter: string;
  let to: string;
  try { const c = new Chess(fenBefore); mover = c.turn(); const mv = c.move(san); to = mv.to; fenAfter = c.fen(); } catch { return []; }
  const here = readBoard(fenBefore, mover);
  if (!here) return [];
  const played = here.moves.find((m) => clean(m.san) === clean(san));
  const key = stemKeyOf(`${fenBefore}|${san}`);
  const out: TheoryFact[] = [];
  const who = mine ? 'you' : 'they';
  const Who = mine ? 'You' : 'They';

  // A2 — the move's standing among the masters' moves here.
  const top = here.moves[0];
  const topSaid = dotted(top.san, mover);
  if (played && clean(top.san) === clean(san) && played.pct >= MAIN_SHARE) {
    // NEVER BY POPULARITY (round 9): how many masters play it is only why it
    // is known. Its job is the move's own fact, said once by the move (the
    // standing carrying it too said "attacks their bishop on f5 … kicks their
    // bishop off f5" — composerSaysOnce).
    out.push({ kind: 'book-standing', clause: 'is the main move here', sentence: rotateStem(["It's the main move here.", "That's the main line."], key), squares: [to], names: [san] });
  } else if (played && played.pct >= MAIN_SHARE) {
    out.push({ kind: 'book-standing', clause: `is one of the main moves here, beside ${topSaid}`, sentence: `It's one of the main moves here, beside ${topSaid}.`, squares: [to, top.to], names: [san, top.san] });
  } else if (played && played.pct < RARE_SHARE) {
    out.push({ kind: 'book-standing', clause: `is a sideline — masters rarely play it, and ${topSaid} is the main move`, sentence: `It's a sideline — masters rarely play it here, and ${topSaid} is the main move.`, squares: [to, top.to], names: [san, top.san] });
  } else if (!played) {
    out.push({ kind: 'book-standing', clause: `leaves the masters' moves — ${topSaid} is the main move here`, sentence: `${Who} leave the masters' moves here: ${topSaid} is the main move.`, squares: [to, top.to], names: [san, top.san] });
  }

  // A4 — every other main move, each with what it aims for (a bar, never a cap).
  // An alternative that aims for what the move played aims for is said as
  // that ("Masters also play …Nc6 here, with the same idea") — never its aim
  // in the same words again (the voice gate, 2026-11-12: "d6 prepares e5 …
  // …Nc6, which prepares e5").
  // THE KEY DECISION (theoryComposer): on the move that made it, each road by
  // its job. The road it names is not said again below.
  const decision = keyDecisionLine({ fen: fenBefore, san, mover, whose: mine ? 'your' : 'their', roads: here.moves.map((m) => ({ san: m.san, pct: m.pct })), sayChosen: false });
  if (decision) out.push({ kind: 'book-alternatives', clause: decision.text.replace(/^The key decision: /, 'is the key decision here. '), sentence: decision.text, squares: [to, ...here.moves.filter((m) => decision.names.includes(m.san) && clean(m.san) !== clean(san)).map((m) => m.to)], names: decision.names });
  const ownAim = aimOf(fenBefore, san, mover, mine);
  const aimKey = (a: string): string => a.split(/[,—:]/)[0].trim();
  // 🔴 TWO ALTERNATIVES THAT WANT THE SAME THING ARE ONE SENTENCE (2026-12-03,
  // the voice gate). The guard above stops an alternative repeating the PLAYED
  // move's aim; nothing stopped two alternatives repeating EACH OTHER, so the
  // Caro Advance said, in consecutive breaths: "Masters also play Nc3 here,
  // which adds one guard to your pawn on e4, which their d-pawn attacks.
  // Masters also play Nd2 here, which adds one guard to your pawn on e4, which
  // their d-pawn attacks." — the same sentence twice with one move swapped,
  // which is the reason-variety rule broken and a square named twice over.
  // Grouped by aim and listed, never truncated (G4.5: a long list that all
  // cleared is a PHRASING problem — use an andList).
  const byAim = new Map<string, { aim: string; moves: Array<{ san: string; to: string }> }>();
  for (const m of here.moves.filter((x) => clean(x.san) !== clean(san) && x.pct >= ALT_SHARE && !(decision && decision.names.includes(x.san)))) {
    const aim = aimOf(fenBefore, m.san, mover, mine);
    if (!aim) continue;
    const k = aimKey(aim);
    const bucket = byAim.get(k);
    if (bucket) bucket.moves.push({ san: m.san, to: m.to });
    else byAim.set(k, { aim, moves: [{ san: m.san, to: m.to }] });
  }
  for (const { aim, moves } of byAim.values()) {
    const alts = andList(moves.map((m) => dotted(m.san, mover)));
    const same = ownAim !== null && aimKey(aim) === aimKey(ownAim);
    // One move keeps the singular ("which adds a guard"); several share it
    // ("each adds a guard"), so the aim is still said in full, once.
    const does = moves.length > 1 ? `each ${aim}` : `which ${aim}`;
    const squares = moves.map((m) => m.to);
    const names = moves.map((m) => m.san);
    out.push(same
      ? { kind: 'book-alternatives', clause: `isn't the only main move — masters also play ${alts}, with the same idea`, sentence: `Masters also play ${alts} here, with the same idea.`, squares, names }
      : { kind: 'book-alternatives', clause: `isn't the only main move — masters also play ${alts}, ${does}`, sentence: `Masters also play ${alts} here, ${does}.`, squares, names });
  }

  // A5 — how it scores for the mover, where the games say it clearly.
  if (played && played.score !== null && played.games >= SCORE_MIN_GAMES && Math.abs(played.score - 0.5) >= SCORE_EDGE) {
    const forWho = who === 'you' ? 'you' : 'them';
    out.push({ kind: 'book-score', clause: `${scoreWords(played.score)} for ${forWho} in master games`, sentence: `In master games it ${scoreWords(played.score)} for ${forWho}.`, squares: [to], names: [san] });
  }

  // THE BOOK'S DEPTH — how far the masters' main line runs past the move.
  const deep = bookDepth(fenAfter);
  if (played && deep >= DEEP_THEORY_PLIES) {
    const said = renderBookDepth(deep);
    out.push({ kind: 'book-depth', clause: said.clause, sentence: said.sentence, squares: [to], names: [san] });
  }

  // A3 — what the other side answers, when the masters agree.
  const them: Color = mover === 'w' ? 'b' : 'w';
  const next = readBoard(fenAfter, them);
  if (next && next.moves[0].pct >= 45) {
    const reply = next.moves[0];
    const r = dotted(reply.san, them);
    // The reply by its JOB (round 9); the share only tells which reply it is.
    const replyRaw = aimOf(fenAfter, reply.san, them, !mine);
    const replyAim = replyRaw ? withoutCastleTail(replyRaw) : null;
    out.push(replyAim
      ? { kind: 'book-reply', clause: `is met by ${r}, which ${replyAim}`, sentence: `The usual reply is ${r}. It ${replyAim}.`, squares: [reply.to], names: [reply.san] }
      : { kind: 'book-reply', clause: `is ${shareAdverb(reply.pct)} met by ${r} in master games`, sentence: `Masters ${shareAdverb(reply.pct)} answer with ${r}.`, squares: [reply.to], names: [reply.san] });
  }
  return out;
}

/** How many plies the masters' main line runs from `fen` while at least
 *  DEPTH_MIN_GAMES of their games reach each board (book, TWIC continuations,
 *  explorer book — whatever is in memory). */
export function bookDepth(fen: string): number {
  let plies = 0;
  let board: Chess;
  try { board = new Chess(fen); } catch { return 0; }
  for (let guard = 0; guard < 80; guard += 1) {
    const raw = masterMovesCachedSync(board.fen());
    if (!raw || raw.length === 0) break;
    const total = raw.reduce((t, m) => t + m.games, 0);
    if (total < DEPTH_MIN_GAMES) break;
    const top = [...raw].sort((a, b) => b.games - a.games)[0];
    try { board.move(top.san); } catch { break; }
    plies += 1;
  }
  return plies;
}

export interface LineTrend {
  /** Index in the moves of the move whose share changed. */
  ply: number;
  san: string;
  mover: Color;
  /** Its share of master games at that board through 2005 and since 2016. */
  oldShare: number;
  recentShare: number;
  dir: 'rise' | 'fall';
}

/** THE LINE'S TREND: of the moves played from the start, the LATEST whose
 *  share of master games at its board grew or shrank past the bars between
 *  the eras (through 2005, since 2016), where both eras hold enough games. Read off the
 *  explorer book's counts; null where none moved past the bars. */
export function lineTrend(moves: readonly string[]): LineTrend | null {
  const board = new Chess();
  let best: (LineTrend & { strength: number }) | null = null;
  for (let k = 0; k < moves.length; k += 1) {
    const fen = board.fen();
    const mover = board.turn();
    let played: string;
    try { played = board.move(moves[k]).san; } catch { break; }
    const counts = trendCountsSync(fen);
    if (!counts) continue;
    const rows = Object.entries(counts);
    const oldTotal = rows.reduce((t, [, c]) => t + c[0], 0);
    const recentTotal = rows.reduce((t, [, c]) => t + c[1], 0);
    if (oldTotal < TREND_MIN_GAMES || recentTotal < TREND_MIN_GAMES) continue;
    const mine = counts[played] ?? counts[clean(played)];
    if (!mine) continue;
    const oldShare = mine[0] / oldTotal;
    const recentShare = mine[1] / recentTotal;
    const ratio = oldShare > 0 ? recentShare / oldShare : Infinity;
    let dir: 'rise' | 'fall' | null = null;
    if (ratio >= TREND_RISE && recentShare >= TREND_MIN_SHARE && mine[1] >= TREND_MIN_MOVE_GAMES) dir = 'rise';
    else if (ratio <= TREND_FALL && oldShare >= TREND_MIN_SHARE && mine[0] >= TREND_MIN_MOVE_GAMES) dir = 'fall';
    if (!dir) continue;
    // THE LINE'S OWN MOVE: the latest move that moved is the one that names
    // the line the game is in (…Qd6 in the Scandinavian, not 1…d5 before it).
    best = { ply: k, san: played, mover, oldShare, recentShare, dir, strength: 0 };
  }
  if (!best) return null;
  const { strength: _s, ...t } = best;
  void _s;
  return t;
}

/** The trend said as a fact about the line ("…Qd6 has grown popular …"),
 *  the move named as it was played (a past move: relation `past`). */
export function lineTrendFact(moves: readonly string[], student: Color): { text: string; names: string[]; ply: number } | null {
  const t = lineTrend(moves);
  if (!t) return null;
  const text = renderLineTrend({ san: dotted(t.san, t.mover), mine: t.mover === student, oldShare: t.oldShare, recentShare: t.recentShare, dir: t.dir });
  return { text, names: [t.san], ply: t.ply };
}
