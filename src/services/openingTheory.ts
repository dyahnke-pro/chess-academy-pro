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
import { Chess, type Color, type Square } from 'chess.js';
import { masterMovesCachedSync, type LocalDbMove } from './masterPlayLookup';
import { moveJob, MINE, THEIRS } from './bookMoveWhy';
import { keyDecisionLine, withoutCastleTail } from './theoryComposer';
import { NO_FOLLOW } from './exchangeLedger';
import { shareAdverb } from '../utils/shareWords';
import { scoreWords } from './explorerTranslate';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';
import { andList } from '../utils/andList';
import { trendCountsSync } from './mastersContinuation';
import { renderHeavyTheory, renderLineTrend, renderKnownAlternative, renderBookLine, renderSoundRoads, renderFewerTrickyLines, renderNextDecision } from './teachingSentence';
import { clubMovesAt } from './habitMoments';
import { bookLinesThrough } from './openingDetectionService';
import { openingAtPosition, openingPositionsLoaded } from './openingPositions';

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

export type TheoryFactKind = 'book-standing' | 'book-alternatives' | 'book-reply' | 'book-score';

/** THE BOOK'S DEPTH: the masters' main line is followed from the board after
 *  a move while at least this many of their games reach each position. */
export const DEPTH_MIN_GAMES = 50;
/** HEAVY THEORY: a move the book's named lines (the Lichess DB, G3) pass
 *  through at least this many times… */
export const HEAVY_NAMED_LINES = 10;
/** …and at least this many times as often as through any other move from the
 *  same board — most of the theory from here goes through it. */
export const HEAVY_SHARE_RATIO = 2;
/** THE BOOK LINE: said when the masters' main move is this firm (share of
 *  their games) at each of this many plies after the move. */
export const BOOK_LINE_PLIES = 3;
export const FIRM_SHARE = 0.45;
/** The first moves name the opening rather than choose a road in it: the
 *  heavy-theory and trend reads start at this ply (0-based: Black's third). */
export const ROAD_MIN_PLY = 5;
/** The masters' main line is said with it when it runs this many plies on. */
export const SAY_DEPTH_PLIES = 8;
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
    // The rest of the masters' known moves here (3nyx #204: "d5 and Nf6, with
    // e6 also popular"): every other move played at a real share.
    const rest = here.moves.filter((m) => m !== top && clean(m.san) !== clean(san) && m.pct >= RARE_SHARE).map((m) => dotted(m.san, mover));
    const also = rest.length ? `, and ${andList(rest)} ${rest.length === 1 ? 'is' : 'are'} also played` : '';
    out.push({ kind: 'book-standing', clause: `is one of the main moves here, beside ${topSaid}${also}`, sentence: `It's one of the main moves here, beside ${topSaid}${also}.`, squares: [to, top.to], names: [san, top.san] });
  } else if (played && played.pct >= RARE_SHARE) {
    // A REAL SECOND CHOICE: not a main move, not a sideline — masters play it
    // often enough that it is known theory beside the main move.
    const said = renderKnownAlternative({ share: played.pct / 100, top: topSaid });
    out.push({ kind: 'book-standing', clause: said.clause, sentence: said.sentence, squares: [to, top.to], names: [san, top.san] });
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
  // FEWER TRICKY LINES (his 1671 3…Bc5: "fewer tricky lines, easier to
  // learn"): on the key decision, the other road lets them answer with a
  // forcing hit and the road chosen does not.
  if (decision) {
    const alt = decision.names.find((n) => clean(n) !== clean(san));
    const sharp = alt ? forcingReplyOf(fenBefore, alt) : null;
    if (alt && sharp && !forcingReplyOf(fenBefore, san)) {
      const them: Color = mover === 'w' ? 'b' : 'w';
      out.push({ kind: 'book-alternatives', clause: 'gives fewer forcing answers than the other road', sentence: renderFewerTrickyLines({ chosen: dotted(clean(san), mover), alt: dotted(clean(alt), mover), reply: dotted(sharp.reply, them), target: sharp.target, targetPiece: PIECE_WORD[sharp.piece] ?? 'piece', hits: sharp.hits, mine }), squares: [sharp.target], names: [san, alt, sharp.reply] });
    }
  }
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
  // THE NEXT REAL DECISION (his 475 "after …Bg4 the first real decision was
  // c3 or Bc4"): where a board ahead splits into two real roads with
  // different jobs — by the masters' games, or, where they have too few, by
  // club games at the student's level — the decision is named before it
  // comes. Read on the board after the move, or, when the masters agree on
  // the reply, on the board after that reply.
  const firm = next && next.moves[0].pct >= 45 ? next.moves[0] : null;
  const ahead = ((): { fen: string; side: Color; after: string | null } | null => {
    if (!firm) return { fen: fenAfter, side: them, after: null };
    try { const c = new Chess(fenAfter); c.move(firm.san); return { fen: c.fen(), side: mover, after: dotted(clean(firm.san), them) }; } catch { return null; }
  })();
  const decision2 = ahead ? nextDecisionAt(ahead.fen, ahead.side, ahead.side === mover ? mine : !mine) : null;
  if (ahead && decision2) {
    out.push({ kind: 'book-reply', clause: `sets up ${decision2.whose} first real decision`, sentence: renderNextDecision({ whose: decision2.whose, after: ahead.after, a: decision2.a, b: decision2.b }), squares: decision2.squares, names: decision2.names });
  }
  // THE BOOK LINE ON: where the masters agree for several moves, the main
  // line itself, said as its moves (the student's next decisions included —
  // a surface that may not name them holds the fact as it holds the reply).
  const line = firmMainLine(fenAfter, BOOK_LINE_PLIES);
  if (line.length >= BOOK_LINE_PLIES) {
    out.push({ kind: 'book-reply', clause: `starts the main line: ${line.map((m) => m.said).join(', ')}`, sentence: renderBookLine(line.map((m) => m.said)), squares: line.map((m) => m.to), names: line.map((m) => m.san) });
  }
  // THE GATEWAY (work-b29, QVw8 #107: "d6 is the entry point to many King's
  // Indian variations"): the named lines the masters' moves reach from the
  // board after the move, a few plies on (their top three moves each step),
  // by position — so a game reached by another move order still counts.
  {
    const names = namedLinesAhead(fenAfter, 4);
    const fam = (n: string): string => n.split(':')[0].trim();
    const own = openingAtPosition(fenAfter);
    const family = own ? fam(own.name) : null;
    const same = family ? names.filter((n) => fam(n) === family) : names;
    if (same.length >= 3) {
      const list = andList(same.slice(0, 4).map((n) => (n.includes(':') ? n.split(':').slice(1).join(':').trim() : n)));
      const what = family ? `${same.length} named lines of the ${family}` : `${same.length} named lines`;
      out.push({ kind: 'book-alternatives', clause: `is the gateway to many variations: from here the masters' moves lead into ${what}`, sentence: `${dotted(san, mover)} is the gateway to many variations: from here the masters' moves lead into ${what}, among them ${list}.`, squares: [to], names: [san] });
    }
  }
  return out;
}

/** The opening names (by position) the masters' top three moves reach from
 *  a board within `plies` (the board's own name excluded). */
export function namedLinesAhead(fen: string, plies: number): string[] {
  if (!openingPositionsLoaded()) return [];
  const own = openingAtPosition(fen)?.name ?? null;
  const seen = new Set<string>(); const names = new Set<string>();
  const walk = (f: string, left: number): void => {
    if (left === 0) return;
    const ms = (masterMovesCachedSync(f) ?? []).slice(0, 3);
    for (const m of ms) {
      let next: string;
      try { const c = new Chess(f); c.move(m.san); next = c.fen(); } catch { continue; }
      const k = next.split(' ').slice(0, 4).join(' ');
      if (seen.has(k)) continue;
      seen.add(k);
      const n = openingAtPosition(next)?.name;
      if (n && n !== own) names.add(n);
      walk(next, left - 1);
    }
  };
  walk(fen, plies);
  return [...names];
}

const PIECE_WORD: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };

/** A FORCING REPLY to `road` on `fen`: a move the masters play after it in at
 *  least ALT_SHARE of their games that hits a unit of the road's side more
 *  times than it is guarded, where it was not so before (the reply among the
 *  hitters). Null where the masters' replies are all quiet. */
export function forcingReplyOf(fen: string, road: string): { reply: string; target: string; piece: string; hits: number } | null {
  let after: Chess;
  let side: Color;
  try { after = new Chess(fen); side = after.turn(); after.move(road); } catch { return null; }
  const them: Color = side === 'w' ? 'b' : 'w';
  const replies = masterMovesCachedSync(after.fen());
  if (!replies || replies.length === 0) return null;
  const total = replies.reduce((t, m) => t + m.games, 0);
  if (total < THEORY_MIN_GAMES) return null;
  const under = (b: Chess, sq: string): boolean => b.attackers(sq as Square, them).length > b.attackers(sq as Square, side).length;
  for (const r of [...replies].sort((a, b) => b.games - a.games)) {
    if ((100 * r.games) / total < ALT_SHARE) continue;
    const b = new Chess(after.fen());
    let to: string;
    try { to = b.move(r.san).to; } catch { continue; }
    for (const u of b.board().flat()) {
      if (!u || u.color !== side || u.type === 'k') continue;
      if (!b.attackers(u.square, them).includes(to as Square)) continue;
      if (!under(b, u.square) || under(after, u.square)) continue;
      return { reply: clean(r.san), target: u.square, piece: u.type, hits: b.attackers(u.square, them).length };
    }
  }
  return null;
}

/** SOUND ROADS (his 2Mys …d6, …e5, …d5 and …c6 "are all fine"): the masters'
 *  moves here (each at least SOUND_SHARE of their games) that the engine's own
 *  lines keep within SOUND_CP of the best — at least three of them. By the
 *  scores, never by a share alone: a popular move the engine marks down is
 *  not in the set, and a move absent from the engine's lines is not judged. */
/** The next decision's roads: each at least this share; the top under the clear share; club boards from this many games. */
export const NEXT_ROAD_SHARE = 10;
export const NEXT_CLEAR_SHARE = 85;
export const CLUB_MIN_GAMES = 1000;
export const SOUND_SHARE = 3;
export const SOUND_CP = 50;
export function soundMasterRoads(fen: string, lines: ReadonlyArray<{ evaluation: number; mate: number | null; moves: readonly string[] }>): { moves: string[]; mover: Color } | null {
  let mover: Color;
  try { mover = new Chess(fen).turn(); } catch { return null; }
  const here = readBoard(fen, mover);
  if (!here || lines.length < 3 || lines.some((l) => l.mate != null)) return null;
  const sign = mover === 'w' ? 1 : -1;
  const best = lines[0].evaluation * sign;
  const sanOfUci = (u: string): string | null => { try { return new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san; } catch { return null; } };
  const engine = new Map<string, number>();
  for (const l of lines) { const s = l.moves[0] ? sanOfUci(l.moves[0]) : null; if (s) engine.set(clean(s), l.evaluation * sign); }
  const sound = here.moves.filter((m) => m.pct >= SOUND_SHARE && engine.has(clean(m.san)) && best - (engine.get(clean(m.san)) as number) <= SOUND_CP);
  return sound.length >= 3 ? { moves: sound.map((m) => clean(m.san)), mover } : null;
}

/** The sentence for `soundMasterRoads`, the moves dotted for their side. */
export function soundRoadsText(r: { moves: readonly string[]; mover: Color }, mine: boolean, key: string): string {
  return renderSoundRoads({ moves: r.moves.map((m) => dotted(m, r.mover)), mine }, key);
}

/** The decision at `fen` for `side` (`mine`: the student's): two real roads
 *  (masters, or club games where the masters have too few) with different
 *  jobs. Null where one move is plainly the move. */
function nextDecisionAt(fen: string, side: Color, mine: boolean): { whose: 'your' | 'their'; a: { san: string; job: string }; b: { san: string; job: string }; squares: string[]; names: string[] } | null {
  const masters = readBoard(fen, side);
  const roads = ((): Array<{ san: string; pct: number }> | null => {
    if (masters) return masters.moves.map((m) => ({ san: m.san, pct: m.pct }));
    const club = clubMovesAt(fen);
    if (!club) return null;
    const total = club.reduce((t, m) => t + m.games, 0);
    return total >= CLUB_MIN_GAMES ? club.map((m) => ({ san: m.san, pct: (100 * m.games) / total })) : null;
  })();
  const real = (roads ?? []).filter((r) => r.pct >= NEXT_ROAD_SHARE);
  if (real.length < 2 || real[0].pct >= NEXT_CLEAR_SHARE) return null;
  const withJob = real.map((r) => ({ san: r.san, job: aimOf(fen, r.san, side, mine) })).filter((r): r is { san: string; job: string } => !!r.job);
  if (withJob.length < 2 || withJob[0].job === withJob[1].job) return null;
  const [a, b] = withJob;
  const squares = [a, b].map((r) => { try { return new Chess(fen).move(r.san).to; } catch { return ''; } }).filter(Boolean);
  return { whose: mine ? 'your' : 'their', a: { san: dotted(clean(a.san), side), job: withoutCastleTail(a.job) }, b: { san: dotted(clean(b.san), side), job: withoutCastleTail(b.job) }, squares, names: [a.san, b.san] };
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
  // ONLY WHILE THE GAME IS STILL IN THE BOOK: the line is the opening's, and
  // past the masters' games it is no longer the line on the board.
  {
    const end = new Chess();
    try { for (const m of moves.slice(0, -1)) end.move(m); } catch { return null; }
    const here = masterMovesCachedSync(end.fen());
    if (!here || here.reduce((t, m) => t + m.games, 0) < THEORY_MIN_GAMES) return null;
  }
  const board = new Chess();
  let best: (LineTrend & { strength: number }) | null = null;
  for (let k = 0; k < moves.length; k += 1) {
    const fen = board.fen();
    const mover = board.turn();
    let played: string;
    try { played = board.move(moves[k]).san; } catch { break; }
    if (k < ROAD_MIN_PLY) continue;
    // A LINE: the move ends a line the book names (the Lichess DB, G3).
    if (!bookLinesThrough(moves.slice(0, k)).some((t) => t.length === 1 && clean(t[0]) === clean(played))) continue;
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
export function lineTrendFact(moves: readonly string[], student: Color): { text: string; names: string[]; ply: number; squares: string[] } | null {
  const t = lineTrend(moves);
  if (!t) return null;
  const text = renderLineTrend({ san: dotted(t.san, t.mover), mine: t.mover === student, oldShare: t.oldShare, recentShare: t.recentShare, dir: t.dir });
  const b = new Chess();
  let to = '';
  try { for (const m of moves.slice(0, t.ply)) b.move(m); to = b.move(moves[t.ply]).to; } catch { return null; }
  return { text, names: [t.san], ply: t.ply, squares: [to] };
}

/** HEAVY THEORY on the last of `moves`: the book's named lines from the board
 *  before it run through it most (≥ HEAVY_NAMED_LINES, and ≥ HEAVY_SHARE_RATIO
 *  times the next move's), so playing it walks into the theory. With the
 *  masters' main line from the board after it, in plies (`bookDepth`). */
export function heavyTheory(moves: readonly string[]): { lines: number; depth: number } | null {
  if (moves.length <= ROAD_MIN_PLY) return null;
  const last = clean(moves[moves.length - 1]);
  const byNext = new Map<string, number>();
  for (const tail of bookLinesThrough(moves.slice(0, -1))) byNext.set(clean(tail[0]), (byNext.get(clean(tail[0])) ?? 0) + 1);
  const mine = byNext.get(last) ?? 0;
  if (mine < HEAVY_NAMED_LINES) return null;
  const other = Math.max(0, ...[...byNext.entries()].filter(([m]) => m !== last).map(([, n]) => n));
  if (mine < HEAVY_SHARE_RATIO * other) return null;
  const board = new Chess();
  try { for (const m of moves) board.move(m); } catch { return null; }
  return { lines: mine, depth: bookDepth(board.fen()) };
}

/** The heavy-theory facts for the move played (`moves` ends with it) and for
 *  the masters' usual reply to it — each said where it is the road most of
 *  the book's named lines take. */
export function heavyTheoryFacts(moves: readonly string[], student: Color, lead: string | null): Array<{ text: string; names: string[]; squares: string[] }> {
  if (moves.length === 0) return [];
  const out: Array<{ text: string; names: string[]; squares: string[] }> = [];
  const said = (plies: number): number | null => (plies >= SAY_DEPTH_PLIES ? Math.floor(plies / 2) : null);
  const own = heavyTheory(moves);
  if (own) out.push({ text: renderHeavyTheory({ subject: null, depthMoves: said(own.depth), lead }), names: [clean(moves[moves.length - 1])], squares: [] });
  const board = new Chess();
  try { for (const m of moves) board.move(m); } catch { return out; }
  const them: Color = board.turn();
  const replies = masterMovesCachedSync(board.fen());
  if (!replies || replies.length === 0) return out;
  const total = replies.reduce((t, m) => t + m.games, 0);
  const top = [...replies].sort((a, b) => b.games - a.games)[0];
  if (total < THEORY_MIN_GAMES || top.games / total < 0.45) return out;
  const reply = heavyTheory([...moves, top.san]);
  let replyTo = '';
  try { replyTo = new Chess(board.fen()).move(top.san).to; } catch { return out; }
  if (reply) out.push({ text: renderHeavyTheory({ subject: { san: dotted(clean(top.san), them), mine: them === student }, depthMoves: said(reply.depth), lead }), names: [clean(top.san)], squares: [replyTo] });
  return out;
}

/** The masters' main line from `fen` while each main move holds FIRM_SHARE
 *  of at least THEORY_MIN_GAMES games, up to `plies` moves (SAN, as said). */
export function firmMainLine(fen: string, plies: number): Array<{ san: string; said: string; to: string }> {
  const out: Array<{ san: string; said: string; to: string }> = [];
  let board: Chess;
  try { board = new Chess(fen); } catch { return out; }
  while (out.length < plies) {
    const raw = masterMovesCachedSync(board.fen());
    if (!raw || raw.length === 0) break;
    const total = raw.reduce((t, m) => t + m.games, 0);
    const top = [...raw].sort((a, b) => b.games - a.games)[0];
    if (total < THEORY_MIN_GAMES || top.games / total < FIRM_SHARE) break;
    const mover = board.turn();
    let to: string;
    try { to = board.move(top.san).to; } catch { break; }
    out.push({ san: top.san, said: dotted(clean(top.san), mover), to });
  }
  return out;
}

// ── OFF THE MAIN ROADS (Danya gold 475QvJRimkI#83, 2026-12-08) ───────────────
// The practical frame of a sideline: a side chose a move the masters rarely
// play (under RARE_SHARE of their games at a well-played board), and the
// book behind it runs thin. Said ONCE A GAME, on its event: the first board
// where the masters' games fall under DEPTH_MIN_GAMES (the book's depth),
// with the side that chose the sideline to move — the side whose road takes
// the opponent out of deep preparation. Pure: the masters' table in memory.

export interface OffMainRoad {
  /** The side that chose the sideline, to move now. */
  steerer: Color;
  /** The sideline move, its board (0-based ply), and its share there. */
  sideline: { ply: number; san: string; pct: number; boardGames: number };
  /** The masters' main move at that board, and how many games chose it. */
  main: { san: string; games: number };
  /** Master games at the board now (under DEPTH_MIN_GAMES, above none). */
  games: number;
}

const totalGames = (moves: readonly LocalDbMove[]): number => moves.reduce((t, m) => t + m.games, 0);

/** On the board after `moves` (the game so far), or null. */
export function offMainRoad(moves: readonly string[]): OffMainRoad | null {
  if (moves.length < 2) return null;
  const board = new Chess();
  const tables: Array<LocalDbMove[] | null> = [];
  const turns: Color[] = [];
  for (let i = 0; i <= moves.length; i += 1) {
    tables.push(masterMovesCachedSync(board.fen()));
    turns.push(board.turn());
    if (i === moves.length) break;
    try { board.move(moves[i]); } catch { return null; }
  }
  const now = tables[moves.length];
  const prev = tables[moves.length - 1];
  if (!now || now.length === 0 || !prev) return null;
  const games = totalGames(now);
  if (games >= DEPTH_MIN_GAMES || totalGames(prev) < DEPTH_MIN_GAMES) return null;
  const steerer = turns[moves.length];
  for (let i = 1; i < moves.length; i += 1) {
    const t = tables[i];
    if (!t || turns[i] !== steerer) continue;
    const boardGames = totalGames(t);
    if (boardGames < THEORY_MIN_GAMES) continue;
    const played = t.find((m) => clean(m.san) === clean(moves[i]));
    const pct = played ? (100 * played.games) / boardGames : 0;
    if (pct >= RARE_SHARE) continue;
    const top = [...t].sort((a, b) => b.games - a.games)[0];
    return { steerer, sideline: { ply: i, san: moves[i], pct, boardGames }, main: { san: top.san, games: top.games }, games };
  }
  return null;
}
