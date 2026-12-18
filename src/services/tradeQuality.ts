/**
 * TRADE QUALITY — how well a trade serves the side that makes it (David
 * 2026-09-27: "I want teaching around trades … how well the trade benefits the
 * user", and on "their rook on f3 is well placed": "maybe a phrase about trying
 * to trade off a bad piece for their best one").
 *
 * Points say a knight for a bishop is even. The board says otherwise: the piece
 * you give and the piece you get are not the same piece. This computer reads a
 * roughly-even capture (minor for minor, rook for rook, queen for queen) and
 * judges it from the MOVER's side, from facts already computed elsewhere:
 *  - piece quality (`findPieceQuality`: outpost knight, rook on an open file or
 *    the seventh = good; bad bishop, knight on the rim = bad);
 *  - king defence (the piece covers two or more squares next to its own king);
 *  - the bishop pair (given up for a knight while the other side has lost it);
 *  - material (ahead → every trade helps; behind → trades help them).
 * Good and bad signals on one trade cancel — a mixed trade is not a lesson, so
 * it stays silent. Both seats are read; the clause is worded from the
 * student's side ("you" / "they").
 */
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { findPieceQuality, signedLegalSeeFor, type PieceQualityNote } from './positionReadingService';
import { MATERIAL_VALUE } from './pieceValues';
import { settledLeadFor, type LastMove } from './material';
import { describeStructure } from './boardStructure';
import { INACCURACY_CP } from './engineConstants';
import { rookJoinsWhy, renderTradeAheadRookJoins } from './teachingSentence';

const VAL: Readonly<Record<string, number>> = MATERIAL_VALUE;
const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

type TradeCall = 'good' | 'bad' | 'ahead' | 'behind' | 'mixed';

interface TradeRead {
  /** From the MOVER's side. */
  call: TradeCall;
  /** Spoken clause, worded from the student's seat. */
  text: string;
  squares: string[];
  /** Say-once key: the call and the reason, never the squares' prose. */
  key: string;
  moverIsStudent: boolean;
  /** Its sentence opens with the trade's own move ("Nxe5 is a good trade"):
   *  a later fact about the move may follow it as "It also …". */
  headsMove: boolean;
}


/** Squares next to `color`'s king that the piece on `sq` covers — counted
 *  only while the king is really under fire: the enemy queen is on and an
 *  enemy piece that STAYS ON THE BOARD aims at a square this piece guards. A
 *  rook "guarding the king" in a queenless ending, or a bishop covering an e1
 *  king nobody attacks, is not a defender worth naming (hand read
 *  2026-09-27). Nor is a piece whose guarded squares nobody hits, or only the
 *  piece being traded for it hits (task 172: "…Nxc3 is a good trade — it
 *  removes a defender of their king": the c3 knight covered d1 and e2, which
 *  nothing attacked — the only pressure on that king was the e4 knight's own,
 *  on d2 and f2, and the trade takes that knight off too). `leaving` is the
 *  other piece of the trade, REQUIRED so every reader says which piece goes. */
function kingGuardCount(chess: Chess, sq: Square, color: Color, leaving: Square): number {
  const king = chess.board().flat().find((c) => c && c.type === 'k' && c.color === color);
  if (!king) return 0;
  const enemy: Color = color === 'w' ? 'b' : 'w';
  if (!chess.board().flat().some((c) => c && c.type === 'q' && c.color === enemy)) return 0;
  const kf = king.square.charCodeAt(0); const kr = Number(king.square[1]);
  let n = 0; let pressed = false;
  for (let df = -1; df <= 1; df += 1) {
    for (let dr = -1; dr <= 1; dr += 1) {
      if (!df && !dr) continue;
      const f = kf + df; const r = kr + dr;
      if (f < 97 || f > 104 || r < 1 || r > 8) continue;
      const target = `${String.fromCharCode(f)}${r}` as Square;
      if (!chess.attackers(target, color).includes(sq)) continue;
      n += 1;
      if (chess.attackers(target, enemy).some((a) => a !== leaving)) pressed = true;
    }
  }
  return pressed ? n : 0;
}

/** How many of the squares around `victim`'s king — the king's own square
 *  included, so a checking piece counts — the piece on `sq` attacks. The
 *  attacker half of `kingGuardCount`: a trade that removes a piece bearing on
 *  your king (one-coach P2: this lesson lived only in Learn's old judge). */
function kingAttackCount(chess: Chess, sq: Square, victim: Color): number {
  const king = chess.board().flat().find((c) => c && c.type === 'k' && c.color === victim);
  if (!king) return 0;
  const attacker: Color = victim === 'w' ? 'b' : 'w';
  const kf = king.square.charCodeAt(0); const kr = Number(king.square[1]);
  let n = 0;
  for (let df = -1; df <= 1; df += 1) {
    for (let dr = -1; dr <= 1; dr += 1) {
      const f = kf + df; const r = kr + dr;
      if (f < 97 || f > 104 || r < 1 || r > 8) continue;
      if (chess.attackers(`${String.fromCharCode(f)}${r}` as Square, attacker).includes(sq)) n += 1;
    }
  }
  return n;
}

/** Does taking back on `sq` cost the recapturer structure — every legal
 *  recapture is a pawn that ends up doubled, or one pulled off the king's
 *  cover? Read on the board after the trade move, recapturer to move. */
export function recaptureDamage(after: Chess, sq: Square): 'doubled' | 'isolated' | 'king-cover' | null {
  const caps = after.moves({ verbose: true }).filter((m) => m.to === sq && m.captured);
  if (caps.length === 0 || caps.some((m) => m.piece !== 'p')) return null;
  const side = after.turn();
  const other: Color = side === 'w' ? 'b' : 'w';
  const queensOn = after.board().flat().some((c) => c && c.type === 'q' && c.color === other);
  // KING COVER is the app's ONE shield rule (`kingSafety.kingCover`, read here
  // through `boardStructure.shieldPawns`: per file within one of the king, an
  // own pawn on its rank or up to two ranks in front) — this read used to keep
  // a private one that counted a pawn on any rank.
  const shieldBefore = describeStructure(after.fen())?.kings.shieldPawns[side] ?? 0;
  let kingCover = queensOn; let doubled = true; let isolated = true;
  for (const m of caps) {
    after.move(m);
    const pawns = after.board().flat().flatMap((c) => (c && c.type === 'p' && c.color === side ? [c] : []));
    const shieldAfter = describeStructure(after.fen())?.kings.shieldPawns[side] ?? 0;
    after.undo();
    const file = m.to.charCodeAt(0);
    if (pawns.filter((p) => p.square.charCodeAt(0) === file).length < 2) doubled = false;
    if (pawns.some((p) => Math.abs(p.square.charCodeAt(0) - file) === 1)) isolated = false;
    if (shieldAfter >= shieldBefore) kingCover = false;
  }
  if (doubled) return 'doubled';
  if (isolated) return 'isolated';
  if (kingCover) return 'king-cover';
  return null;
}

/** The file a pawn recapture on `sq` opens for the recapturing side's rook:
 *  every pawn retake leaves the file it came from with none of that side's
 *  pawns on it and one of its rooks already standing there (Danya, lyUZ 7.Qxb6
 *  axb6: "the trade hands Black the half-open a-file"). Null otherwise, or when
 *  a piece can take back instead. */
export function recaptureOpensFile(after: Chess, sq: Square): string | null {
  const caps = after.moves({ verbose: true }).filter((m) => m.to === sq && m.captured);
  if (caps.length === 0 || caps.some((m) => m.piece !== 'p')) return null;
  const side = after.turn();
  let file: string | null = null;
  for (const m of caps) {
    after.move(m);
    const f = m.from[0];
    const onFile = after.board().flat().flatMap((c) => (c && c.square[0] === f && c.color === side ? [c] : []));
    after.undo();
    if (onFile.some((c) => c.type === 'p') || !onFile.some((c) => c.type === 'r')) return null;
    if (file && file !== f) return null;
    file = f;
  }
  return file;
}

/** THE RETAKE THAT BRINGS A ROOK INTO THE ATTACK (games 11–15, -FRuD #115:
 *  Bxf5 trades off an attacker, but …Rxf5 lifts the rook from f8 to f5, next
 *  to the king). The side to move on `after` takes back on `sq` with a rook,
 *  its cheapest retaker; its queen is on the board; the rook ends within three
 *  squares of the other king, no more than two files from it, and nearer than
 *  it stood. Returns where the rook comes from, or null. */
export function recaptureRookJoins(after: Chess, sq: Square): Square | null {
  if (cheapestRetaker(after, sq) !== 'r') return null;
  const side = after.turn();
  const board = after.board().flat();
  if (!board.some((c) => c && c.type === 'q' && c.color === side)) return null;
  const king = board.find((c) => c && c.type === 'k' && c.color !== side);
  if (!king) return null;
  const dist = (a: string, b: string): number => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b[1])));
  if (dist(sq, king.square) > 3 || Math.abs(sq.charCodeAt(0) - king.square.charCodeAt(0)) > 2) return null;
  const from = after.moves({ verbose: true }).filter((m) => m.to === sq && m.captured && m.piece === 'r').map((m) => m.from)
    .sort((a, b) => dist(b, king.square) - dist(a, king.square))[0];
  return from && dist(from, king.square) > dist(sq, king.square) ? from : null;
}

/** The piece the side to move would take back on `sq` with: its least
 *  valuable legal capturer there (the trade's natural retake), or null. */
function cheapestRetaker(after: Chess, sq: Square): PieceSymbol | null {
  let best: PieceSymbol | null = null;
  for (const m of after.moves({ verbose: true })) {
    if (m.to !== sq || !m.captured) continue;
    if (!best || (VAL[m.piece] ?? 99) < (VAL[best] ?? 99)) best = m.piece;
  }
  return best;
}

function noteAt(notes: readonly PieceQualityNote[], sq: string): PieceQualityNote | null {
  return notes.find((n) => n.square === sq) ?? null;
}

/** Short spoken name for a quality note ("on its outpost", "on the open file"). */
function qualityPhrase(n: PieceQualityNote): string {
  switch (n.kind) {
    case 'outpost': return 'on its outpost';
    case 'open-file': return 'on the open file';
    case 'semi-open-file': return 'on the half-open file';
    case 'seventh-rank': return 'on the seventh rank';
    case 'bad-bishop': return 'hemmed in behind its own pawns';
    case 'rim-knight': return 'stuck on the rim';
    default: return '';
  }
}

function bishopCount(chess: Chess, color: Color): number {
  return chess.board().flat().filter((c) => c && c.type === 'b' && c.color === color).length;
}

/**
 * Judge a capture as a trade. Null when the move is not a roughly-even trade
 * (a pawn capture, a free piece, a sacrifice) or when the trade carries no
 * lesson (neutral, or good and bad signals at once).
 */
export function readTrade(
  fenBefore: string,
  san: string,
  studentColor: Color,
  /** The engine's cost of this move for its mover, in centipawns, when known.
   *  The verdict never contradicts the engine: "poor" needs a real cost (≥30),
   *  "good" needs a move the grader would not call an inaccuracy
   *  (< `INACCURACY_CP`, prod Review 2026-10-29: "Their Bxf5 was an
   *  inaccuracy … Their Bxf5 is a good trade for them"). Null = no read, and
   *  then NO verdict: every verdict says whom the trade helps, and that is the
   *  engine's to agree with, never the board's alone (WO-DANYA-READS-01 #6). */
  cpLoss: number | null,
  /** The move that LED to `fenBefore`. REQUIRED (oct3a review walk ply 16:
   *  "you were still 3 points behind" with …exd4 taking the knight straight
   *  back) — the count is the ONE settled balance, through this move. */
  priorMove: LastMove | null,
  /** REQUIRED — may the student's move just played be named? Learn says
   *  "your move" (David 2026-11-09; prod focus audit: "Knight takes g3 trades
   *  pieces while you're ahead"). Their moves are always named. */
  namesPlayedMove: boolean,
): TradeRead | null {
  let before: Chess;
  try { before = new Chess(fenBefore); } catch { return null; }
  let mv;
  try { mv = before.move(san.replace(/[?!]+$/, '')); } catch { return null; }
  if (!mv || !mv.captured || mv.piece === 'p' || mv.captured === 'p' || mv.piece === 'k') return null;
  // Roughly even: minor for minor, rook for rook, queen for queen.
  if (Math.abs(VAL[mv.piece] - VAL[mv.captured]) > 0) return null;
  const after = before; // already played
  // It is a TRADE only if taking back wins something back — otherwise the
  // move simply wins material. The retake's own exchange is signed: a retake
  // that loses is no retake. A capture that STARTS the exchange (the move
  // before took nothing here) needs a retake that recovers material — one that
  // nets zero hands nothing back, its capturer taken in turn (Review baseline,
  // colle800 28…Bxg5: Bxg5 is met by …Qxg5, so the knight was won — "Their
  // Bxg5 is a good trade for them" called winning a piece a trade,
  // 2026-11-04). A RECAPTURE (the move before took on this square) closes an
  // exchange already begun: a zero retake leaves it level (oct2a F13, Nxf6+
  // Bxf6 Bxf6 Qxf6). With no prior move known it is read as starting one:
  // a judge that cannot see the exchange's start does not call it a trade.
  {
    const enemyWB: Color = mv.color === 'w' ? 'b' : 'w';
    const canRetake = after.moves({ verbose: true }).some((m) => m.to === mv.to && !!m.captured);
    const startsExchange = !(priorMove?.captured && priorMove.to === mv.to);
    const retake = signedLegalSeeFor(after.fen(), mv.to, enemyWB);
    if (!canRetake || retake < 0 || (startsExchange && retake === 0)) return null;
  }

  // WHO A TRADE HELPS IS THE ENGINE'S CALL: no read of the move, no verdict.
  if (cpLoss === null) return null;
  const mover = mv.color;
  const enemy: Color = mover === 'w' ? 'b' : 'w';
  const board0 = new Chess(fenBefore);
  const notes = findPieceQuality(fenBefore);
  const given = noteAt(notes, mv.from);
  const got = noteAt(notes, mv.to);
  const moverIsStudent = mover === studentColor;
  const you = moverIsStudent;
  const yours = (w: string): string => (you ? `your ${w}` : `their ${w}`);
  const theirs = (w: string): string => (you ? `their ${w}` : `your ${w}`);

  const good: Array<{ why: string; key: string; sq: string[] }> = [];
  const bad: Array<{ why: string; key: string; sq: string[] }> = [];

  if (got && got.quality === 'good') {
    good.push({ why: `it takes off ${theirs('best piece')}, the ${NAME[mv.captured]} ${qualityPhrase(got)}`, key: 'best-taken', sq: [mv.to] });
  }
  if (given && given.quality === 'bad') {
    good.push({ why: `it swaps off ${yours(NAME[mv.piece])}, ${qualityPhrase(given)}`, key: 'bad-swapped', sq: [mv.from] });
  }
  if (kingAttackCount(board0, mv.to, mover) >= 2) {
    good.push({ why: `it takes off ${theirs(NAME[mv.captured])} that was bearing down on ${yours('king')}`, key: 'attacker-removed', sq: [mv.to] });
  }
  if (kingGuardCount(board0, mv.to, enemy, mv.from) >= 2) {
    good.push({ why: `it removes a defender of ${theirs('king')}`, key: 'guard-removed', sq: [mv.to] });
  }
  if (given && given.quality === 'good') {
    bad.push({ why: `it gives up ${yours('best piece')}, the ${NAME[mv.piece]} ${qualityPhrase(given)}`, key: 'best-given', sq: [mv.from] });
  }
  if (kingGuardCount(board0, mv.from, mover, mv.to) >= 2) {
    bad.push({ why: `it gives up a defender of ${yours('king')}`, key: 'guard-given', sq: [mv.from] });
  }
  if (mv.piece === 'b' && mv.captured === 'n' && bishopCount(board0, mover) === 2 && bishopCount(board0, enemy) < 2) {
    bad.push({ why: `it gives up the bishop pair`, key: 'pair-given', sq: [mv.from] });
  }
  // A BISHOP FOR A KNIGHT AGAINST A SIDE THAT KEEPS BOTH ITS BISHOPS hands
  // that side the pair (Danya, QUk 10.Nxc5 Bxc5 dxc5: "White gets the bishop
  // pair and a great position"; the judge heard only the doubled c-pawns).
  // Only when their natural retake is NOT a bishop: taking back with one of
  // the pair ends the pair (walk oct2a F13: …Bxf6 Bxf6 — no pair handed).
  if (mv.piece === 'b' && mv.captured === 'n' && bishopCount(board0, enemy) === 2 && cheapestRetaker(new Chess(after.fen()), mv.to) !== 'b') {
    bad.push({ why: `it hands ${you ? 'them' : 'you'} the bishop pair`, key: 'pair-handed', sq: [mv.from] });
  }
  const joins = recaptureRookJoins(new Chess(after.fen()), mv.to);
  if (joins) bad.push({ why: rookJoinsWhy(joins, mv.to, you), key: 'rook-joins', sq: [joins, mv.to] });
  const opened = recaptureOpensFile(new Chess(after.fen()), mv.to);
  if (opened) bad.push({ why: `taking back opens the ${opened}-file for ${theirs('rook')}`, key: 'opens-file', sq: [mv.to] });
  const damage = recaptureDamage(new Chess(after.fen()), mv.to);
  if (damage === 'doubled') good.push({ why: `taking back doubles ${theirs('pawns')}`, key: 'doubles', sq: [mv.to] });
  if (damage === 'isolated') good.push({ why: `taking back leaves ${theirs('pawn')} on ${mv.to} isolated`, key: 'isolates', sq: [mv.to] });
  if (damage === 'king-cover') good.push({ why: `taking back pulls a pawn off ${theirs("king's cover")}`, key: 'cover', sq: [mv.to] });
  if (got && got.quality === 'bad' && !(given && given.quality === 'bad')) {
    bad.push({ why: `it takes off ${theirs(NAME[mv.captured])}, which was ${qualityPhrase(got)} and doing little`, key: 'bad-taken', sq: [mv.to] });
  }

  // THE MATERIAL COUNT IS PART OF THE VERDICT (hand walk 2026-09-27, the
  // Najdorf: after …Nxe5 won a pawn, "their Nxe5 is a good trade for them —
  // taking back doubles your pawns" — while you stayed a clean pawn up and
  // every trade brought your won ending closer). A structural gain for the
  // side that is behind is weighed against the count, never read alone.
  // Structure is the only thing they got (doubled / isolated / cover), and a
  // bent pawn does not outweigh a pawn more heading into a simpler position.
  // A trade that removes their BEST piece still stands on its own.
  const edge0 = settledLeadFor(fenBefore, mover, priorMove);
  const STRUCTURAL = new Set(['doubles', 'isolates', 'cover']);
  // What the recapture hands the side that is ahead (the pair, a file) only
  // adds to "trades help you": the count still leads the verdict.
  const HANDED = new Set(['pair-handed', 'opens-file']);
  // The student trading while behind is a fault only at a real cost.
  if (edge0 <= -1 && good.length && bad.every((b) => HANDED.has(b.key)) && good.every((g) => STRUCTURAL.has(g.key)) && (!you || cpLoss >= 30)) {
    // Say BOTH halves — the dent and the count — because that weighing is the
    // lesson (Naroditsky at this exact move: "you take, inviting the trade —
    // White can't exploit it").
    // The count in words, never a point number (review audit 2026-10-14:
    // "you were still 3 points ahead"): a lead of 2 can only be two pawns; 3 or
    // more is a piece or more, said as plainly ahead on material.
    const n = -edge0;
    const ahead = n === 1 ? 'a pawn ahead' : n === 2 ? 'two pawns ahead' : 'clearly ahead on material';
    const behind = n === 1 ? 'a pawn behind' : n === 2 ? 'two pawns behind' : 'clearly behind on material';
    // The dent KEEPS its "taking back": it is about the pawn that will stand
    // on the square after the recapture. Stripped, "Their Nxe3 leaves your
    // pawn on e3 isolated" was said with their knight on e3 (claim check
    // 2026-09-28).
    const dent = good[0].why;
    return {
      call: 'behind',
      text: you
        // Said while the recapture is still pending, so the count is framed as
        // what holds ONCE it lands — never as a standing fact of this board.
        ? `After ${namesPlayedMove ? mv.san : 'your move'}, ${dent}, but you're still ${behind} — and trades help the side with more material.`
        : `After their ${mv.san}, ${dent}, but you're still ${ahead} — and every trade brings your ending closer.`,
      squares: good[0].sq, key: 'trade:behind-structure', moverIsStudent, headsMove: false,
    };
  }

  const playedMove = namesPlayedMove ? mv.san : 'Your move';
  const subject = you ? playedMove : `Their ${mv.san}`;
  const forWhom = you ? '' : ' for them';
  const sound = cpLoss < INACCURACY_CP;
  const costly = cpLoss >= 30;
  if (good.length && !bad.length && sound) {
    const g = good[0];
    return { call: 'good', text: `${subject} is a good trade${forWhom} — ${g.why}.`, squares: g.sq, key: `trade:good:${g.key}`, moverIsStudent, headsMove: true };
  }
  if (bad.length && !good.length && costly) {
    const b = bad[0];
    return { call: 'bad', text: `${subject} is a poor trade${forWhom} — ${b.why}.`, squares: b.sq, key: `trade:bad:${b.key}`, moverIsStudent, headsMove: true };
  }
  // A STRUCTURE TRADED FOR A STRUCTURE IS THE LESSON, said as the weighing
  // (Danya weighs exactly these: doubled pawns against the bishop pair or the
  // file the recapture opens). Any other mix stays silent — not a lesson.
  const WEIGHED = new Set(['pair-handed', 'pair-given', 'opens-file', 'rook-joins']);
  // One gain against one handed-over asset is a weighing too ("Bxf6 takes
  // off the knight bearing down on your king, but hands them the bishop pair").
  const gS = good.length === 1 ? good[0] : undefined;
  const bW = bad.length === 1 && WEIGHED.has(bad[0].key) ? bad[0] : undefined;
  if (gS && bW) {
    return { call: 'mixed', text: `${subject} cuts both ways${forWhom}: ${gS.why}, but ${bW.why}.`, squares: [...new Set([...gS.sq, ...bW.sq])], key: `trade:mixed:${gS.key}:${bW.key}`, moverIsStudent, headsMove: true };
  }
  // Ahead, the trade helps — but the retake brings their rook in: the count
  // and the cost said together (-FRuD #115).
  if (!good.length && bad.length === 1 && bad[0].key === 'rook-joins' && edge0 >= 2 && sound) {
    return { call: 'mixed', text: renderTradeAheadRookJoins(subject, you, bad[0].why), squares: bad[0].sq, key: 'trade:ahead:rook-joins', moverIsStudent, headsMove: true };
  }
  if (good.length || bad.length) return null; // mixed — not a lesson
  // Neutral pieces: the material count decides who the trade helps.
  const edge = edge0;
  // "Every trade brings a won ending closer" only on a trade the engine
  // calls sound: a costly swap while ahead gave some of the lead back.
  if (edge >= 2 && sound) {
    return {
      call: 'ahead',
      text: you
        ? `${playedMove} trades pieces while you're ahead — every trade brings a won ending closer.`
        : `Their ${mv.san} trades pieces while they're ahead — that helps them.`,
      squares: [mv.to], key: 'trade:ahead', moverIsStudent, headsMove: true,
    };
  }
  // "KEEP PIECES ON" IS A VERDICT THE ENGINE MUST AGREE WITH (hand walk 1690,
  // 2026-09-27: 29.Nxd7 — the engine's best move by 2.6 pawns, the first step
  // of Nxd7 … Bxe6+ … Nxf8 — heard "trades pieces while you're behind, so keep
  // pieces on"). The count is a rule of thumb; a trade that costs nothing is
  // not the mistake the rule warns about.
  // …and "that helps you" for their trade while behind only when it cost them.
  if (edge <= -2 && costly) {
    return {
      call: 'behind',
      text: you
        ? `${playedMove} trades pieces while you're behind — trades help the side with more material, so keep pieces on.`
        : `Their ${mv.san} trades pieces while they're behind — that helps you.`,
      squares: [mv.to], key: 'trade:behind', moverIsStudent, headsMove: true,
    };
  }
  return null;
}

interface TradeTarget {
  text: string;
  squares: string[];
  key: string;
}

/**
 * THEIR BEST PIECE, YOUR WORST — the trade worth looking for. Speaks only when
 * the student has a piece the quality read calls bad, the opponent has one it
 * calls good, they are the same value class (minor/minor, rook/rook), and the
 * bad piece can capture the good one now or after one move. A principle with
 * no route to it is not advice — and no engine behind it is no advice either
 * (WO-DANYA-READS-01 #6: "this trade helps you" must agree with the engine):
 * the engine's best line on `fen` (`bestLine`, UCI, the student to move) must
 * make that trade, the bad piece taking the good one within the student's
 * first two moves. Null line, nothing said.
 */
export function findTradeTarget(fen: string, studentColor: Color, bestLine: readonly string[] | null): TradeTarget | null {
  if (!bestLine || bestLine.length === 0) return null;
  let chess: Chess;
  try { chess = new Chess(fen); } catch { return null; }
  if (chess.turn() !== studentColor) return null;
  const notes = findPieceQuality(fen);
  const worst = notes.filter((n) => n.color === studentColor && n.quality === 'bad');
  const best = notes.filter((n) => n.color !== studentColor && n.quality === 'good');
  for (const w of worst) {
    for (const b of best) {
      if (VAL[w.piece] !== VAL[b.piece]) continue;
      if (!canReach(chess, w.square, b.square, studentColor)) continue;
      if (!lineTrades(fen, bestLine, w.square, b.square, studentColor)) continue;
      return {
        text: `Their ${NAME[b.piece]} on ${b.square} is their best piece, and your ${NAME[w.piece]} on ${w.square} is your worst — look for a way to trade them.`,
        squares: [b.square, w.square],
        key: `trade-target:${w.square}:${b.square}`,
      };
    }
  }
  return null;
}

/** Does `line` from `fen` have the piece now on `from` take the piece on
 *  `target` (never moved before then) within `side`'s first two moves? */
function lineTrades(fen: string, line: readonly string[], from: Square, target: Square, side: Color): boolean {
  let c: Chess;
  try { c = new Chess(fen); } catch { return false; }
  let at: Square = from;
  let mine = 0;
  for (const u of line) {
    let m;
    try { m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return false; }
    if (m.from === target && m.color !== side) return false;
    if (m.color === side) {
      mine += 1;
      if (m.from === at && m.to === target) return true;
      if (m.from === at) at = m.to;
      if (mine >= 2) return false;
    } else if (m.to === at) {
      return false;
    }
  }
  return false;
}

/** Can the piece on `from` capture on `target` now, or after one quiet move? */
function canReach(chess: Chess, from: Square, target: Square, color: Color): boolean {
  const fenParts = chess.fen().split(' ');
  fenParts[1] = color; fenParts[3] = '-';
  let c: Chess;
  try { c = new Chess(fenParts.join(' ')); } catch { return false; }
  if (c.attackers(target, color).includes(from)) return true;
  for (const m of c.moves({ square: from, verbose: true })) {
    if (m.captured) continue;
    c.move(m);
    const hits = c.attackers(target, color).includes(m.to);
    c.undo();
    if (hits) return true;
  }
  return false;
}

export type TradeGift =
  | { kind: 'bishop-pair'; side: Color }
  | { kind: 'half-open-file'; side: Color; file: string; rook: string }
  /** A cost, not a gift: the trades leave `side` with doubled pawns on
   *  `file` and no pawn of its own on a file beside them (DqBi#136, "bxc3
   *  damages White's pawn structure"). */
  | { kind: 'doubled-isolated'; side: Color; file: string };

/** WHAT A RUN OF TRADES HANDS OVER (the trade owner's read over a whole
 *  line; `readTrade` judges the one capture), read on the board before it and where it
 *  settles: the bishop pair (one side keeps two bishops on opposite colours
 *  while the other, which had two, is down to one or none), and a half-open
 *  file (a side's rook stands on a file its own pawn left in the trades,
 *  with an enemy pawn still on it). */
export function tradeGifts(fenStart: string, fenEnd: string): TradeGift[] {
  let a: Chess; let b: Chess;
  try { a = new Chess(fenStart); b = new Chess(fenEnd); } catch { return []; }
  const out: TradeGift[] = [];
  const bishops = (c: Chess, side: Color): Square[] => c.board().flat().filter((x): x is NonNullable<typeof x> => !!x && x.type === 'b' && x.color === side).map((x) => x.square);
  const pair = (c: Chess, side: Color): boolean => {
    const sq = bishops(c, side);
    const col = (s: string): number => (s.charCodeAt(0) - 97 + Number(s[1])) % 2;
    return sq.length >= 2 && new Set(sq.map(col)).size === 2;
  };
  for (const side of ['w', 'b'] as const) {
    const them: Color = side === 'w' ? 'b' : 'w';
    if (pair(b, side) && !pair(b, them) && pair(a, them)) out.push({ kind: 'bishop-pair', side });
  }
  const pawnOn = (c: Chess, side: Color, file: string): boolean => c.board().flat().some((x) => x && x.type === 'p' && x.color === side && x.square[0] === file);
  for (const x of b.board().flat()) {
    if (!x || x.type !== 'r') continue;
    const f = x.square[0];
    const them: Color = x.color === 'w' ? 'b' : 'w';
    if (!pawnOn(b, x.color, f) && pawnOn(b, them, f) && pawnOn(a, x.color, f)) out.push({ kind: 'half-open-file', side: x.color, file: f, rook: x.square });
  }
  const pawnsOn = (c: Chess, side: Color, file: string): number => c.board().flat().filter((x) => x && x.type === 'p' && x.color === side && x.square[0] === file).length;
  for (const side of ['w', 'b'] as const) {
    for (const f of 'abcdefgh') {
      if (pawnsOn(b, side, f) < 2 || pawnsOn(a, side, f) >= 2) continue;
      const near = [String.fromCharCode(f.charCodeAt(0) - 1), String.fromCharCode(f.charCodeAt(0) + 1)].filter((g) => g >= 'a' && g <= 'h');
      if (near.some((g) => pawnOn(b, side, g))) continue;
      out.push({ kind: 'doubled-isolated', side, file: f });
    }
  }
  return out;
}

