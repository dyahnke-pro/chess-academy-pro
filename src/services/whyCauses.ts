// THE BOARD CAUSES OF THE WHY (the wiring sweep, David 2026-12-18: "a sweep to
// wire in all of the computers"). Every reason a strong coach gives reaches the
// why unit as ONE shape: a cause on the board, the contrast (what the other
// move fails to do, on its own board) and the proving move.
//
// Each reader here wraps a computer the app ALREADY has (never a second copy)
// and asks it the contrastive question: does the GOOD move do this, and the
// OTHER move not? (`good`: the better move on a correction, the student's own
// move on a decision; `other`: the move they played, or the move a player at
// their rating weighs.) The fact is read on each move's own board; the proof is
// the good move itself (ply 0 of its line), so `lineTrust` names it as near.
//
// Words are players' words, from the student's seat, with no counts and no
// lists. Three forms per cause so every surface words the SAME fact:
//   job        — what the good move does, present, no subject, never its own
//                landing square ("stops their …c5 break");
//   failsPast  — what the other move did instead ("left your king on g1 less
//                sheltered");
//   failsWould — the same, after "would" ("leave your king on g1 less sheltered").
// Stakes are a fixed table below a pawn (100): a board cause never outranks a
// mate or settled material the line shows; among themselves they rank by how
// much each usually costs. PURE: chess.js and the existing readers.
import { Chess, type Color, type Move, type Square } from 'chess.js';
import type { ConceptId } from './conceptNames';
import { homeMinorCount, isMinorAtHome } from './development';
import { findPassedPawns, findOpenFiles, computeTerritory, kingSafetyRead, legalSeeGainFor } from './positionReadingService';
import { phaseOfFen, type Phase } from './boardConcepts';
import { centreDistance } from '../utils/centreDistance';
import { activity, biggestShift } from './positionalReason';
import { breakStopped } from './breakTiming';
import { castlingTakenAway } from './castlingTakenAway';
import { intoTheirCamp } from './intoTheirCamp';
import { pressureOf } from './targetSelector';
import { counterThreat } from './counterThreat';
import { backRankWeakness } from './kingSiege';
import { shoulderOn } from './shoulderRead';

/** The readers, one row each: a new reader fails to compile until it has its
 *  concept and its stakes. */
export type WhyCauseReader =
  | 'development' | 'king-shelter' | 'castling-taken' | 'open-file' | 'into-camp'
  | 'endgame-king' | 'passed-pawn' | 'break-stopped' | 'pressure' | 'piece-activity'
  | 'their-piece-freed' | 'space' | 'counter-threat' | 'back-rank' | 'cut-off';

export const READER_CONCEPT: Readonly<Record<WhyCauseReader, ConceptId>> = {
  development: 'board:development',
  'king-shelter': 'board:king-shield',
  'castling-taken': 'board:king-safety',
  'open-file': 'board:open-file',
  'into-camp': 'board:infiltration',
  'endgame-king': 'board:active-king',
  'passed-pawn': 'board:passed-pawn',
  'break-stopped': 'board:pawn-break',
  pressure: 'board:weak-pawn',
  'piece-activity': 'board:piece-activity',
  'their-piece-freed': 'board:piece-activity',
  space: 'board:space',
  'counter-threat': 'board:counter-threat',
  'back-rank': 'board:back-rank',
  'cut-off': 'board:cut-off',
};
/** Below a pawn (100): never above what the line's material proves. */
export const READER_STAKES: Readonly<Record<WhyCauseReader, number>> = {
  'king-shelter': 90, 'counter-threat': 90, 'back-rank': 85, 'cut-off': 75, 'break-stopped': 80, 'passed-pawn': 80,
  'castling-taken': 70, 'endgame-king': 70, pressure: 70, 'into-camp': 65,
  development: 60, 'open-file': 60, 'piece-activity': 50, 'their-piece-freed': 50, space: 40,
};

export interface BoardCause {
  reader: WhyCauseReader;
  concept: ConceptId;
  stakesCp: number;
  /** The square the cause is about, on the board it is read on. */
  square: string | null;
  job: string;
  failsPast: string;
  failsWould: string;
  /** The job says HOW the good move does it (a piece, a square, a file), not
   *  only the failure turned round — only then is it said as the contrast. */
  mechanism: boolean;
}

const NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

interface Side { san: string; uci: string; move: Move; board: Chess }
interface Ctx { fen: string; mover: Color; them: Color; phase: Phase; good: Side; other: Side; goodLine: readonly string[]; otherLine: readonly string[] }

function side(fen: string, uci: string): Side | null {
  try {
    const board = new Chess(fen);
    const move = board.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return move ? { san: move.san, uci, move, board } : null;
  } catch { return null; }
}
function kingOf(c: Chess, color: Color): Square | null {
  for (const row of c.board()) for (const p of row) if (p && p.type === 'k' && p.color === color) return p.square;
  return null;
}
const dots = (c: Ctx, san: string): string => `${c.them === 'b' ? '…' : ''}${san}`;
const tryMove = (fen: string, m: { from: string; to: string }): Chess | null => {
  try { const c = new Chess(fen); return c.move(m) ? c : null; } catch { return null; }
};

type Reader = (c: Ctx) => (Omit<BoardCause, 'reader' | 'concept' | 'stakesCp'> & { concept?: ConceptId }) | null;

const READERS: Readonly<Record<WhyCauseReader, Reader>> = {
  // DEVELOPMENT (opening): the good move brings a minor off its home square,
  // and the other leaves one more at home.
  development: (c) => {
    if (c.phase !== 'opening') return null;
    if (!isMinorAtHome(c.good.move.piece, c.mover, c.good.move.from)) return null;
    if (homeMinorCount(c.other.board, c.mover) - homeMinorCount(c.good.board, c.mover) < 1) return null;
    return { square: c.good.move.from, job: `develops your ${NAME[c.good.move.piece]}`, failsPast: 'left a minor piece at home', failsWould: 'leave a minor piece at home', mechanism: true };
  },
  // KING SHELTER (not the endgame): the one shelter read (`kingSafetyRead`),
  // the same count the positional reader weighs.
  'king-shelter': (c) => {
    if (c.phase === 'endgame') return null;
    const ko = kingSafetyRead(c.other.board.fen(), c.mover); const kg = kingSafetyRead(c.good.board.fen(), c.mover);
    const ks = (k: typeof ko): number => (k ? (3 - k.shieldPawns) + k.openFilesNearKing.length + (k.inCenter ? 1 : 0) : 0);
    if (!ko || !kg || ks(ko) - ks(kg) < 1) return null;
    const ksq = kingOf(c.other.board, c.mover);
    if (!ksq) return null;
    // HOW the good move shelters it: the one part of the read that differs.
    const job = /^O-O/.test(c.good.san) || (ko.inCenter && !kg.inCenter) ? 'gets your king out of the centre'
      : kg.shieldPawns > ko.shieldPawns ? 'keeps the pawns in front of your king'
      : kg.openFilesNearKing.length < ko.openFilesNearKing.length ? 'keeps the files by your king closed' : 'keeps your king sheltered';
    return { ...(job === 'gets your king out of the centre' ? { concept: 'board:king-in-centre' as const } : {}), square: ksq, job, failsPast: `left your king on ${ksq} less sheltered`, failsWould: `leave your king on ${ksq} less sheltered`, mechanism: job !== 'keeps your king sheltered' };
  },
  // THEIR CASTLING TAKEN AWAY (`castlingTakenAway`): the good move covers a
  // square their king must cross; the other move does not.
  'castling-taken': (c) => {
    const t = castlingTakenAway(c.fen, c.good.san, c.mover);
    if (!t || t.ownGoal || t.denied !== c.them) return null;
    const o = castlingTakenAway(c.fen, c.other.san, c.mover);
    if (o && o.key === t.key) return null;
    const wing = t.wing === 'k' ? 'short' : 'long';
    return { square: t.squares[t.squares.length - 1] ?? null, job: 'covers a square their king must cross to castle', failsPast: `let their king castle ${wing}`, failsWould: `let their king castle ${wing}`, mechanism: true };
  },
  // A ROOK TO THE OPEN FILE (`findOpenFiles`): the good move puts a rook on an
  // open or half-open file it was not on; the other leaves no rook there.
  'open-file': (c) => {
    if (c.good.move.piece !== 'r') return null;
    const files = findOpenFiles(c.good.board.fen());
    const semi = c.mover === 'w' ? files.whiteSemiOpen : files.blackSemiOpen;
    const onFile = (f: string): boolean => files.open.includes(f) || semi.includes(f);
    const f = c.good.move.to[0];
    if (!onFile(f) || c.good.move.from[0] === f) return null;
    const rookOn = (b: Chess): boolean => b.board().some((row) => row.some((p) => !!p && p.type === 'r' && p.color === c.mover && p.square[0] === f));
    if (rookOn(c.other.board)) return null;
    const kind = files.open.includes(f) ? 'open' : 'half-open';
    return { square: null, job: `puts your rook on the ${kind} ${f}-file`, failsPast: `left the ${kind} ${f}-file to them`, failsWould: `leave the ${kind} ${f}-file to them`, mechanism: true };
  },
  // INTO THEIR CAMP (`intoTheirCamp`): the good move gets a piece into their
  // half where it hits what they cannot keep, or doubles rooks on the
  // seventh; the other move gets no piece in.
  'into-camp': (c) => {
    const r = intoTheirCamp(c.fen, c.good.san);
    if (!r || (r.kind !== 'infiltration' && r.kind !== 'seventh-doubled')) return null;
    const o = intoTheirCamp(c.fen, c.other.san);
    if (o && (o.kind === 'infiltration' || o.kind === 'seventh-doubled')) return null;
    if (r.kind === 'seventh-doubled') return { square: null, job: 'doubles your rooks on the seventh rank', failsPast: 'kept your rooks off the seventh rank', failsWould: 'keep your rooks off the seventh rank', mechanism: false };
    const pn = NAME[r.moved.piece] ?? 'piece';
    return { square: null, job: `gets your ${pn} into their camp`, failsPast: `kept your ${pn} out of their camp`, failsWould: `keep your ${pn} out of their camp`, mechanism: false };
  },
  // THE ENDGAME KING (`centreDistance`): the good move is a king step toward
  // the centre; after the other the king stands further out.
  'endgame-king': (c) => {
    if (c.phase !== 'endgame' || c.good.move.piece !== 'k') return null;
    const kg = kingOf(c.good.board, c.mover); const ko = kingOf(c.other.board, c.mover);
    if (!kg || !ko || centreDistance(ko) - centreDistance(kg) < 1) return null;
    return { square: ko, job: 'brings your king toward the centre', failsPast: `left your king on ${ko}, far from the centre`, failsWould: `leave your king on ${ko}, far from the centre`, mechanism: false };
  },
  // A PASSED PAWN (`findPassedPawns`) the good move makes and keeps: one more
  // passer than after the other move, and not simply lost on its square.
  'passed-pawn': (c) => {
    const pg = findPassedPawns(c.good.board.fen(), c.mover);
    const po = new Set(findPassedPawns(c.other.board.fen(), c.mover));
    const fresh = pg.filter((s) => !po.has(s) && legalSeeGainFor(c.good.board.fen(), s, c.them) <= 0);
    if (fresh.length === 0 || pg.length <= po.size) return null;
    return { square: fresh[0], job: `makes you a passed pawn on the ${fresh[0][0]}-file`, failsPast: 'gave you no passed pawn', failsWould: 'give you no passed pawn', mechanism: true };
  },
  // THEIR PAWN BREAK STOPPED (`breakStopped`): the good move takes their break
  // away; after the other move the same break is legal and keeps its pawn.
  'break-stopped': (c) => {
    const s = breakStopped(c.fen, c.good.san);
    if (!s) return null;
    const after = tryMove(c.other.board.fen(), s.brk);
    if (!after || legalSeeGainFor(after.fen(), s.brk.to, c.mover) >= 1) return null;
    // When the good move lands on the break's own square (…c5 against c4-c5),
    // the break is named by its pawn, never by the square: Learn never says
    // the better move's landing square (real games, step 1).
    if (s.brk.to === c.good.move.to) {
      const pawn = `${s.brk.from[0]}-pawn`;
      return { square: null, job: `gets there before their ${pawn} can`, failsPast: `let their ${pawn} come forward`, failsWould: `let their ${pawn} come forward`, mechanism: true };
    }
    const brk = dots(c, s.brk.san);
    const job = s.how === 'illegal' ? `blocks their ${brk} break` : `makes their ${brk} break lose the pawn`;
    return { square: s.brk.to, job, failsPast: `let them play ${brk}`, failsWould: `let them play ${brk}`, mechanism: true };
  },
  // PRESSURE ON A WEAK PAWN (`pressureOf`): the good move brings a heavy piece
  // onto the file of their isolated or backward pawn; the other adds nothing there.
  pressure: (c) => {
    const p = pressureOf(c.fen, c.good.san, c.goodLine.slice(1));
    if (!p) return null;
    const o = pressureOf(c.fen, c.other.san, c.otherLine.slice(1));
    if (o && o.target === p.target) return null;
    const why = p.why === 'isolated' ? 'isolated ' : p.why === 'backward' ? 'backward ' : '';
    // "onto the file" only when the piece lands on the pawn's file; on a rank
    // or a diagonal it is brought to bear (the real board, step 1).
    const how = p.moved.to[0] === p.target[0] ? 'onto the file of' : 'to bear on';
    return { square: p.target, job: `brings your ${NAME[p.moved.piece]} ${how} their ${why}pawn on ${p.target}`, failsPast: `left their ${why}pawn on ${p.target} alone`, failsWould: `leave their ${why}pawn on ${p.target} alone`, mechanism: true };
  },
  // YOUR PIECE'S ROOM (`positionalReason.biggestShift` + `activity`, the bars
  // the positional reader uses): one of your pieces has much less room after
  // the other move. No counts: the gap decides the words.
  'piece-activity': (c) => {
    const mine = biggestShift(c.fen, c.other.san, c.other.board, c.good.san, c.good.board, c.mover);
    if (!mine || mine.gap < 3 || activity(c.good.board, c.mover) - activity(c.other.board, c.mover) < 4) return null;
    const how = mine.gap >= 6 ? 'shut in' : 'with less room';
    const pn = NAME[mine.type] ?? 'piece';
    return { square: mine.at, job: `keeps your ${pn} free`, failsPast: `left your ${pn} on ${mine.at} ${how}`, failsWould: `leave your ${pn} on ${mine.at} ${how}`, mechanism: false };
  },
  // THEIR PIECE FREED: the other move gives one of their boxed pieces room.
  'their-piece-freed': (c) => {
    const theirs = biggestShift(c.fen, c.good.san, c.good.board, c.other.san, c.other.board, c.them);
    if (!theirs || theirs.gap < 3 || activity(c.other.board, c.them) - activity(c.good.board, c.them) < 4) return null;
    const pn = NAME[theirs.type] ?? 'piece';
    // "Freed" only when their side got more room than on the board before;
    // otherwise the good move is the one that boxes it (Ne6 against the
    // bishop on d7), and the other move just left it as it was.
    const freed = activity(c.other.board, c.them) > activity(new Chess(c.fen), c.them);
    return freed
      ? { square: theirs.at, job: `keeps their ${pn} on ${theirs.at} boxed in`, failsPast: `freed their ${pn} on ${theirs.at}`, failsWould: `free their ${pn} on ${theirs.at}`, mechanism: false }
      : { square: theirs.at, job: `boxes in their ${pn} on ${theirs.at}`, failsPast: `left their ${pn} on ${theirs.at} free`, failsWould: `leave their ${pn} on ${theirs.at} free`, mechanism: false };
  },
  // SPACE (`computeTerritory`), past the positional reader's bar of two.
  space: (c) => {
    const sp = (b: Chess): number => { const t = computeTerritory(b.fen()); return c.mover === 'w' ? t.white - t.black : t.black - t.white; };
    if (sp(c.good.board) - sp(c.other.board) < 2) return null;
    // "Gave up" only when the other move lost space against the board before
    // it; otherwise it simply took none (b6 where …c5 was there to play).
    const lost = sp(c.other.board) < sp(new Chess(c.fen));
    return lost
      ? { square: null, job: 'keeps your space in the centre', failsPast: 'gave up space in the centre', failsWould: 'give up space in the centre', mechanism: false }
      : { square: null, job: 'takes space in the centre', failsPast: 'took no space in the centre', failsWould: 'take no space in the centre', mechanism: false };
  },
  // THE COUNTER-THREAT (`counterThreat`): your attacked piece stays, and the
  // good move hits a bigger piece of theirs; the other move makes no such hit.
  'counter-threat': (c) => {
    const t = counterThreat(c.fen, c.good.san);
    if (!t) return null;
    if (counterThreat(c.fen, c.other.san)) return null;
    return { square: t.hit.square, job: `hits their ${NAME[t.hit.piece] ?? t.hit.piece} on ${t.hit.square} instead`, failsPast: 'answered their threat with no threat of your own', failsWould: 'answer their threat with no threat of your own', mechanism: true };
  },
  // THE BACK RANK (`backRankWeakness`): after the other move, a check on your
  // back rank is held by one overworked guard; after the good move it is not.
  'back-rank': (c) => {
    const w = backRankWeakness(c.other.board.fen(), c.mover);
    if (!w || backRankWeakness(c.good.board.fen(), c.mover)) return null;
    const k = kingOf(new Chess(c.fen), c.mover);
    const luft = c.good.move.piece === 'p' && !!k && Math.abs(c.good.move.from.charCodeAt(0) - k.charCodeAt(0)) <= 1 && Math.abs(Number(c.good.move.from[1]) - Number(k[1])) <= 1;
    return { square: w.check.to, job: luft ? 'gives your king a square off the back rank' : 'keeps your back rank safe', failsPast: `left your back rank weak to ${dots(c, w.check.san)}`, failsWould: `leave your back rank weak to ${dots(c, w.check.san)}`, mechanism: luft };
  },
  // THE CUT-OFF (`shoulderOn`, pure king-rook-pawn endings): after the good
  // move your rook or king keeps their king from the pawn; after the other it
  // does not.
  'cut-off': (c) => {
    const g = shoulderOn(c.good.board.fen(), c.mover);
    if (!g || g.side !== c.mover) return null;
    const o = shoulderOn(c.other.board.fen(), c.mover);
    if (o && o.side === c.mover && o.king === g.king) return null;
    const job = g.by === 'r' ? 'cuts their king off with your rook' : 'shoulders their king away';
    return { square: g.king, job, failsPast: 'let their king get to the pawn', failsWould: 'let their king get to the pawn', mechanism: true };
  },
};

/** The readers whose fact is itself a threat: said beside a forcing move. */
const THREAT_READERS: ReadonlySet<WhyCauseReader> = new Set(['counter-threat', 'back-rank', 'into-camp', 'pressure']);
const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
/** IS THE GOOD MOVE FORCING? The student is in check; or it gives check; or
 *  it takes a piece (not a pawn: a pawn trade is structure) the other move
 *  does not take on the same square; or it newly hits a piece of theirs worth
 *  more than the hitter, or a piece (not a pawn) nothing of theirs guards. */
export function goodIsForcing(fen: string, good: Side, other: Side, mover: Color): boolean {
  const before = new Chess(fen);
  if (before.inCheck() || good.board.inCheck()) return true;
  if (good.move.captured && good.move.captured !== 'p' && !(other.move.captured && other.move.to === good.move.to)) return true;
  const them: Color = mover === 'w' ? 'b' : 'w';
  const hitter = VAL[good.move.piece];
  for (const row of good.board.board()) for (const p of row) {
    if (!p || p.color !== them || p.type === 'k') continue;
    if (!good.board.attackers(p.square, mover).includes(good.move.to as Square)) continue;
    if (before.attackers(p.square, mover).length > 0 && VAL[p.type] <= hitter) continue;
    if (VAL[p.type] > hitter || (p.type !== 'p' && good.board.attackers(p.square, them).length === 0)) return true;
  }
  return false;
}

/** The move at `ply` of a line, when it is forcing: a check, or a capture of
 *  a piece (not a pawn) that is not a recapture on the square just moved to. */
export function forcingContinuation(fen: string, line: readonly string[], ply: number): 'check' | 'capture' | null {
  if (line.length <= ply) return null;
  const c = new Chess(fen);
  let prev: Move | null = null;
  for (let k = 0; k <= ply; k += 1) {
    let m: Move | null = null;
    try { m = c.move({ from: line[k].slice(0, 2), to: line[k].slice(2, 4), promotion: line[k][4] }); } catch { return null; }
    if (!m) return null;
    if (k === ply) {
      if (c.inCheck()) return 'check';
      if (m.captured && m.captured !== 'p' && !(prev && prev.to === m.to)) return 'capture';
      return null;
    }
    prev = m;
  }
  return null;
}

/** EVERY BOARD CAUSE between the good move's line and the other's, highest
 *  stakes first. Empty when the moves are the same or illegal. */
export function boardCauses(fen: string, goodLine: readonly string[], otherLine: readonly string[]): BoardCause[] {
  if (!goodLine[0] || !otherLine[0] || goodLine[0] === otherLine[0]) return [];
  let mover: Color;
  try { mover = new Chess(fen).turn(); } catch { return []; }
  const good = side(fen, goodLine[0]); const other = side(fen, otherLine[0]);
  if (!good || !other) return [];
  const c: Ctx = { fen, mover, them: mover === 'w' ? 'b' : 'w', phase: phaseOfFen(fen) ?? 'middlegame', good, other, goodLine, otherLine };
  // A FORCING good move — or the student in check — has a forcing reason (the
  // check, the capture, the piece it hits), and a board cause beside it is a
  // side effect, never its why (real games, step 1: "Bxh7+ keeps the pawns in
  // front of your king", "f4 keeps your space" when f4 hits the queen). Only
  // the readers whose fact IS a threat stay.
  const forcing = goodIsForcing(fen, good, other, mover);
  // A FORCING CONTINUATION in either line — their reply to the other move
  // checks or takes a piece, or the good move's follow-up does — is the
  // tactical reason the engine shows; a board cause is then a side effect
  // ("Bd3 left your queen shut in" where …Qg5+ is the point). A check against
  // the king is still the king shelter's own story.
  const tactic = forcingContinuation(fen, otherLine, 1) ?? forcingContinuation(fen, goodLine, 2);
  const out: BoardCause[] = [];
  for (const reader of Object.keys(READERS) as WhyCauseReader[]) {
    if (forcing && !THREAT_READERS.has(reader)) continue;
    if (tactic && !THREAT_READERS.has(reader) && !(tactic === 'check' && reader === 'king-shelter')) continue;
    let r: ReturnType<Reader> = null;
    try { r = READERS[reader](c); } catch { r = null; }
    if (r) out.push({ reader, stakesCp: READER_STAKES[reader], ...r, concept: r.concept ?? READER_CONCEPT[reader] });
  }
  return out.sort((a, b) => b.stakesCp - a.stakesCp);
}

/** The past tense of a job's first verb ("stops their break" → "stopped their
 *  break"): Review and the decision's past forms say the same job. */
const PAST: Readonly<Record<string, string>> = {
  develops: 'developed', covers: 'covered', gives: 'gave', cuts: 'cut', shoulders: 'shouldered', blocks: 'blocked', hits: 'hit', keeps: 'kept', gets: 'got', stops: 'stopped', puts: 'put', doubles: 'doubled',
  brings: 'brought', makes: 'made', piles: 'piled', answers: 'answered', takes: 'took', boxes: 'boxed',
};
export function pastOf(job: string): string {
  return job.replace(/^(\w+)/, (w) => PAST[w] ?? w);
}
