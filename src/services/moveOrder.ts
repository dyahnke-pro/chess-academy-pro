// MOVE ORDER — "X first, because Y right now runs into R" (census #1, the most
// frequent thing he teaches that the coach did not: 540 of 11,435 lines).
//
// His habit: "The key move order — you take on d4 first." / "Capture on e5
// first; the immediate check is just met by a pawn move." / "Take the knight
// first, and only then does the check pick up the piece."
//
// The computer: the student played X. Their next move in the engine's own line
// after X is Y. Play Y FIRST instead and ask the engine what the opponent does
// (one search, handed in as `yFirst`). It is a move-order point only when ALL
// of these hold — each guard is a real false positive from 1,400 of his moves:
//   · Y-first costs at least a pawn against X (the engine's own numbers);
//   · their answer R is not simply taking the piece Y moved (that is "Y hangs",
//     a different lesson, and was most of the raw hits);
//   · X is still playable after Y and R, so the two moves really do swap;
//   · R wins material by exchange count, or mates — the line names a concrete
//     cost the student can see, never an engine number.
// Measured on 80 of his speedrun games: ~0.7 points a game, including his own
// "the key move order — you take on d4 first".
//
// Pure: the engine reads are handed in. Returns null rather than a vague line.
import { Chess, type Square } from 'chess.js';
import type { AnalysisLine } from '../types';
import { proofCut } from './exchangeLedger';
import { MATERIAL_VALUE } from './pieceValues';
import { sideToMoveAs } from './threatOut';
import { legalSeeGainFor } from './positionReadingService';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';

/** Y-first must cost at least this much, in centipawns, against X. */
const ORDER_COST_CP = 100;
/** THE TEMPO ORDER (QVw8 #143, gaps-r7: "…Nc6 earlier runs into d5 with tempo"):
 *  Y-first loses no material but their answer hits Y's piece and the engine's
 *  line sends it back — a smaller cost, still the order's whole point. */
const TEMPO_COST_CP = 40;

const NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen' };
const MATE = 100_000;

interface MoveOrderPoint {
  text: string;
  /** X's landing square, Y's from/to, and R's squares — never empty. */
  squares: string[];
  /** The follow-up that must wait, and the answer it would run into. */
  followUp: { san: string; uci: string };
  answer: { san: string; uci: string };
  costCp: number;
  about: 'student' | 'opponent';
  /** The follow-up was held (Learn's live board): draw no arrow to it or to
   *  the answer it would meet — the text names neither. */
  held: boolean;
}

const valueFor = (l: AnalysisLine | undefined, pov: 'w' | 'b'): number | null => {
  if (!l) return null;
  const v = l.mate !== null && l.mate !== undefined ? (l.mate > 0 ? MATE : -MATE) : l.evaluation;
  if (typeof v !== 'number') return null;
  return pov === 'w' ? v : -v;
};
/** X's line priced at the opponent's BEST reply (Danya v4 26ZX game 1, …Nc6
 *  before …Qd6: the follow-up came from the line where White answers with
 *  their blunder Bf4, so …Qd6 at once read "about 5 pawns worse" against a
 *  board where the opponent had thrown a piece away). The follow-up still
 *  comes from `line`; what X is worth is what the best reply leaves. `best` is
 *  the engine's top line after X. */
export function priceAtBest(line: AnalysisLine, best: AnalysisLine | undefined, mover: 'w' | 'b'): AnalysisLine {
  const vLine = valueFor(line, mover); const vBest = valueFor(best, mover);
  if (!best || vLine === null || vBest === null || vBest >= vLine) return line;
  return { ...line, evaluation: best.evaluation, mate: best.mate };
}
const moveOf = (uci: string): { from: string; to: string; promotion?: string } =>
  ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4, 5) || undefined });

/** What `winner` nets (pawns) from the captures of the line that land on
 *  `square` alone — the trade there, counted on its own. */
function netOnSquare(fen: string, sans: readonly string[], square: string, winner: 'w' | 'b'): number {
  let net = 0;
  try {
    const c = new Chess(fen);
    for (const s of sans) {
      const m = c.move(s);
      if (!m) break;
      if (m.to !== square || !m.captured) continue;
      const v = MATERIAL_VALUE[m.captured] ?? 0;
      net += m.color === winner ? v : -v;
    }
  } catch { /* the playable prefix is what is counted */ }
  return net;
}

/** Y (played on `fen`, its mover to move) leaves the square in front of one of
 *  its own pawns; that pawn can then push to a square from which it attacks an
 *  enemy pawn, and the push does not lose material by exchange count. */
function unblockedBreak(fen: string, yUci: string, mover: 'w' | 'b'): { pawn: string; push: string; target: string } | null {
  try {
    const c = new Chess(fen);
    const y = c.move(moveOf(yUci));
    if (!y || y.piece === 'p') return null;
    const dir = mover === 'w' ? 1 : -1;
    const file = y.from[0]; const rank = Number(y.from[1]);
    const pawnSq = `${file}${rank - dir}` as Square;
    const pawn = c.get(pawnSq);
    if (!pawn || pawn.type !== 'p' || pawn.color !== mover) return null;
    const again = sideToMoveAs(c.fen(), mover);
    if (!again) return null;
    const opp: 'w' | 'b' = mover === 'w' ? 'b' : 'w';
    for (const m of new Chess(again).moves({ square: pawnSq, verbose: true })) {
      if (m.captured || m.to[0] !== file) continue;
      const b = new Chess(again); b.move(m);
      const r = Number(m.to[1]) + dir;
      for (const df of [-1, 1]) {
        const f = String.fromCharCode(m.to.charCodeAt(0) + df);
        if (f < 'a' || f > 'h' || r < 1 || r > 8) continue;
        const t = b.get(`${f}${r}` as Square);
        if (!t || t.type !== 'p' || t.color !== opp) continue;
        if (legalSeeGainFor(b.fen(), m.to, opp) > 0) continue;
        return { pawn: pawnSq, push: m.san, target: `${f}${r}` };
      }
    }
  } catch { /* no tail */ }
  return null;
}

/** `fenAfterX`: the other side to move. The engine's line after X runs R1, Y
 *  (the king step), R2. With the king NOT moved (the mover passes after R1),
 *  R2 gives check; in the line itself, after Y, it does not. */
function kingDodges(fenAfterX: string, xLine: AnalysisLine, yUci: string): { san: string; mate: boolean } | null {
  const pv = xLine.moves ?? [];
  if (pv.length < 3 || pv[1] !== yUci) return null;
  try {
    const real = new Chess(fenAfterX);
    real.move(moveOf(pv[0])); real.move(moveOf(pv[1]));
    const r2 = real.move(moveOf(pv[2]));
    if (!r2 || real.inCheck()) return null;
    const stay = new Chess(fenAfterX);
    const r1 = stay.move(moveOf(pv[0]));
    if (!r1 || stay.inCheck()) return null;
    const passed = sideToMoveAs(stay.fen(), r1.color);
    if (!passed) return null;
    const b = new Chess(passed);
    const hit = b.move(moveOf(pv[2]));
    if (!hit || !b.inCheck()) return null;
    return { san: hit.san.replace(/[+#]$/, ''), mate: b.isCheckmate() };
  } catch { return null; }
}

/** The student's next move in the engine's line after X: `after[0].moves[1]`. */
export function followUpOf(after: readonly AnalysisLine[]): string | null {
  const pv = after[0]?.moves ?? [];
  return pv.length >= 2 ? pv[1] : null;
}

/**
 * Is X a move-order point? `xLine` is the engine's best line after X (White
 * POV, as every `AnalysisLine`); `followUpUci` is Y; `yFirst` is the engine's
 * best line in the position where Y was played instead of X (opponent to move).
 */
export function moveOrder(
  fenBefore: string,
  playedSan: string,
  followUpUci: string,
  xLine: AnalysisLine,
  yFirst: AnalysisLine,
  /** Whose move X is, for the wording. REQUIRED — the seat is part of the claim. */
  seat: 'student' | 'opponent',
  /** REQUIRED: may the student's follow-up be named? It is a move they have
   *  NOT played yet — Learn's live board holds it (LEARN NAMES NO MOVE
   *  UNASKED; Black walk 2026-10-19, 21.Rf2: "The order matters: rook to f2
   *  before knight to c4"); Review and chat name it. The opponent's own
   *  order is theirs, and is always named. */
  namesStudentMoves: boolean,
  /** The move is not played yet: the order on the board ahead (the side to
   *  move's best move X before its follow-up Y), said in the present. */
  ahead: boolean = false,
): MoveOrderPoint | null {
  let mover: 'w' | 'b';
  let x; let y; let yFen: string;
  try {
    const a = new Chess(fenBefore);
    mover = a.turn();
    x = a.move(playedSan);
    if (!x) return null;
    const b = new Chess(fenBefore);
    try { y = b.move(moveOf(followUpUci)); } catch { y = null; }
    if (!y) {
      // Y IS NOT POSSIBLE YET (work-b29, Nd2N #81: "d5 before trading on b6"
      // — Bxb6 needs d4 cleared): the move played is what makes it possible.
      // X itself must make it possible: Y plays on the board after X with
      // the other side passing, and Y is not the same piece moving on (a
      // route, not an order).
      if (followUpUci.slice(0, 2) === x.to) return null;
      // Out of check, every move is impossible until the check is answered:
      // that is the check, not an order.
      // …unless X itself stood on the square Y lands on (mirror build 6,
      // -FRuD #306: the knight blocks the check from g1 and so gives the king
      // e2): then the check is not what kept Y off the board, X's own piece was.
      const inCheck = new Chess(fenBefore).inCheck();
      const vacates = followUpUci.slice(2, 4) === x.from;
      if (inCheck && !vacates) return null;
      const c = new Chess(fenBefore); c.move(playedSan);
      const pass = sideToMoveAs(c.fen(), x.color);
      let later; try { later = pass ? new Chess(pass).move(moveOf(followUpUci)) : null; } catch { later = null; }
      if (!later) return null;
      const dotx = (san: string, side: 'w' | 'b'): string => (side === 'b' ? `…${san}` : san);
      const X = dotx(x.san, x.color); const Y = dotx(later.san, later.color);
      const held = seat === 'student' && !namesStudentMoves;
      if (inCheck) {
        // Y is the mover's next move in the engine's own line after X (the
        // caller's `followUpUci`), so "comes next" is the engine's word.
        if (held || (xLine.moves ?? [])[1] !== followUpUci) return null;
        const whose = seat === 'student' ? 'your' : 'their';
        const lead = seat === 'student' ? X : `Their ${X}`;
        const text = `${lead} answers the check and clears ${x.from} for ${whose} ${later.piece === 'k' ? 'king' : NAME[later.piece] ?? 'piece'}: ${Y} comes next in the engine's line.`;
        return { text, squares: [...new Set([x.to, x.from, later.from])],
          followUp: { san: later.san, uci: followUpUci }, answer: { san: '', uci: '' }, costCp: 0, about: seat, held: false };
      }
      const text = held
        ? `${X} first: it clears the way for your ${NAME[later.piece] ?? 'piece'}, which could not go there before.`
        : seat === 'student'
        ? `${X} comes first because it makes ${Y} possible: before it, ${Y} could not be played.`
        : `Their ${X} comes first because it makes ${Y} possible: before it, ${Y} could not be played.`;
      // WHAT Y IS FOR (mirror build 6, -FRuD #39: the king step makes the
      // knight's retreat possible, and the retreat is what lets the f-pawn
      // go): Y leaves a square right in front of its own pawn, and that pawn's
      // push then hits an enemy pawn without losing material. Said only when
      // Y is named.
      const freed = held || !pass ? null : unblockedBreak(pass, followUpUci, x.color);
      const who = seat === 'student' ? ['your', 'their'] : ['their', 'your'];
      // WHY THE KING NEEDS THE SQUARE (mirror build 6, -FRuD #281: the rook
      // moves off f1 so the king can leave the g-file before their rook lands
      // on it): Y is a king step, and the other side's next move in the
      // engine's own line after X would be check — or mate — with the king
      // still where it stood, and is no check once Y is played.
      const dodge = held || freed || later.piece !== 'k' ? null : kingDodges(c.fen(), xLine, followUpUci);
      const tail = freed
        ? ` ${Y} in turn unblocks ${who[0]} pawn on ${freed.pawn}, so ${dotx(freed.push, x.color)} can come against ${who[1]} pawn on ${freed.target}.`
        : dodge
        ? ` ${Y} in turn takes ${who[0]} king out of the way of ${dotx(dodge.san, x.color === 'w' ? 'b' : 'w')}: with the king still on ${later.from}, that move would be ${dodge.mate ? 'mate' : 'check'}.`
        : '';
      const base = ahead ? text.replace('could not be played', 'cannot be played') : text;
      return { text: base + tail, squares: held ? [x.to, later.from] : [...new Set([x.to, later.from, later.to, ...(freed ? [freed.pawn, freed.push, freed.target] : [])])],
        followUp: { san: later.san, uci: followUpUci }, answer: { san: '', uci: '' }, costCp: 0, about: seat, held };
    }
    yFen = b.fen();
  } catch { return null; }
  if (`${x.from}${x.to}` === `${y.from}${y.to}`) return null;
  const opp: 'w' | 'b' = mover === 'w' ? 'b' : 'w';

  const vX = valueFor(xLine, mover);
  const vY = valueFor(yFirst, mover);
  // Any worse eval is a difference (work-b29, the coordinator: "the other
  // order must cost a pawn" is a WHEN decision, left to FIRING and the fit;
  // the cost rides as the fact's stakes). ORDER_COST_CP stays the old bar.
  if (vX === null || vY === null || vX - vY <= 0) return null;
  void ORDER_COST_CP;

  const rUci = yFirst.moves?.[0];
  if (!rUci) return null;
  let r; let mates = false; let removesTaker = false; let squareReady = false; let laterLoss: string | null = null;
  try {
    const c = new Chess(yFen);
    r = c.move(moveOf(rUci));
    if (!r) return null;

    mates = c.isCheckmate();
    // Y simply hangs — a different lesson. Unless X is the capture that
    // removes the very piece that would take Y (work-b29, OE2p #45–#47:
    // "Nxc6 first" — the knight on c6 is the one that answers e5 with …Nxe5).
    if (r.to === y.to && r.captured) {
      // Y a trade (it took a unit worth as much as its own) taken back: the
      // order is the point, not a hanging piece (Nd2N #81: d5 before Bxb6).
      const trade = !!y.captured && (MATERIAL_VALUE[y.captured] ?? 0) >= (MATERIAL_VALUE[y.piece] ?? 0);
      if (x.captured && r.from === x.to) removesTaker = true;
      else if (!trade) {
        // THE SQUARE HAS TO BE MADE READY (work-b29, KwbA #169: "something has
        // to come first before the knight can reach c6"): Y now hangs on its
        // square, but after X (the other side passing) the same move lands
        // safely — X is what makes the square safe for the piece.
        let ready = false;
        try {
          const p0 = new Chess(fenBefore); p0.move(playedSan);
          const pass = sideToMoveAs(p0.fen(), mover);
          if (pass) { const p1 = new Chess(pass); const yy = p1.move(moveOf(followUpUci)); ready = !!yy && legalSeeGainFor(p1.fen(), yy.to, opp) <= 0; }
        } catch { ready = false; }
        if (!ready) return null;
        squareReady = true;
      }
    }
    // THE UNIT Y MOVED IS WON A MOVE LATER (mirror build 9, -FRuD #244: g4
    // at once meets …Qh4+ and …Bxg4; f3 first guards g4): R does not take
    // Y's unit itself, but the engine's line after Y wins it on Y's square
    // within their next two moves, the line's ledger nets at least that
    // unit, and after X (the other side passing) X's own piece guards that
    // square and Y lands there safely. Then the order is the guard, and X
    // need not stay playable after R (the loss is the point, not a swap).
    if (!mates && !removesTaker && !squareReady && !(r.captured && r.to === y.to)) {
      try {
        const w = new Chess(yFen); const sans: string[] = []; let won: string | null = null;
        for (const [k, u] of (yFirst.moves ?? []).entries()) {
          const m = w.move(moveOf(u)); if (!m) break; sans.push(m.san);
          if (k <= 2 && m.color === opp && m.to === y.to && m.captured === y.piece && !won) won = m.san;
        }
        const proof = won && sans.length ? proofCut(yFen, sans, opp) : null;
        const net = proof && !proof.mate && proof.ledger ? proof.ledger.netPawns : 0;
        if (won && net >= (MATERIAL_VALUE[y.piece] ?? 0)) {
          const p0 = new Chess(fenBefore); p0.move(playedSan);
          const pass = sideToMoveAs(p0.fen(), mover);
          const p1 = pass ? new Chess(pass) : null;
          const yy = p1 ? p1.move(moveOf(followUpUci)) : null;
          if (p1 && yy && p1.attackers(yy.to as Square, mover).includes(x.to as Square) && legalSeeGainFor(p1.fen(), yy.to, opp) <= 0) laterLoss = won;
        }
      } catch { laterLoss = null; }
    }
    // The order must really swap: X still playable after Y and R.
    // (not when X's target is the very piece R moved: it has left the square)
    if (!mates && !removesTaker && !laterLoss && !c.move(playedSan)) return null;
  } catch { return null; }

  // What R wins, counted by exchange on its square (their gain, in pawns).
  let cost: string | null = null;
  // The tempo: R (no capture) hits the piece Y moved, and the engine's line
  // after it moves that piece again — Y's move was spent for nothing.
  let tempo: { back: string | null } | null = null;
  if (!mates && !r.captured) {
    try {
      const t = new Chess(yFen); t.move(moveOf(rUci));
      const hit = t.attackers(y.to, opp).includes(r.to);
      const next = yFirst.moves?.[1];
      if (hit && next && next.slice(0, 2) === y.to) {
        const back = t.move(moveOf(next));
        tempo = { back: back ? back.to : null };
      }
    } catch { tempo = null; }
  }
  // One wording for the drop, said by both forms (WO-OUTCOME-01: an outcome
  // is worded once per producer, from the ledger's count).
  const DROPPED = 'would simply have dropped';
  let drops = false;
  if (mates) cost = 'and it would have been mate';
  else if (r.captured && !(r.to === y.to && y.captured)) {
    // What R's LINE nets them, settled by the ledger (WO-OUTCOME-01 B) — the
    // engine's line after Y is in hand, so a one-square swap count is not the
    // proof. A line that gives the piece back never "dropped" it.
    const sans: string[] = [];
    try {
      const w = new Chess(yFen);
      for (const u of yFirst.moves ?? []) { const m = w.move(moveOf(u)); if (!m) break; sans.push(m.san); }
    } catch { /* a shorter line proves less */ }
    const proof = sans.length ? proofCut(yFen, sans, opp) : null;
    const net = proof && !proof.mate && proof.ledger ? proof.ledger.netPawns : 0;
    const piece = NAME[r.captured] ?? 'piece';
    // THE SQUARE IS NAMED ONLY WHERE THE MATERIAL GOES (Dutch …d4: "…Ng4 at
    // once would have met Nxd7, and it would have cost material on d7" — Nxd7
    // Qxd7 is a bishop for a knight; the line's pawn falls on d5 later). The
    // proved line's captures ON R's square, counted on their own, say whether
    // the cost is there; when the gain lands elsewhere the cost is the line's.
    const onSquare = proof ? netOnSquare(yFen, proof.sans, r.to, opp) : 0;
    if (net >= (MATERIAL_VALUE[r.captured] ?? 0) && onSquare >= (MATERIAL_VALUE[r.captured] ?? 0)) { cost = `and the ${piece} on ${r.to} ${DROPPED}`; drops = true; }
    else if (net > 0) cost = onSquare > 0 ? `and it would have cost material on ${r.to}` : 'and the line after it would have cost material';
  }
  // WHAT THE SWAPPED ORDER ALLOWS when R wins nothing at once (work-b29,
  // David 2026-12-09: "test the swapped order and say what it allows"): the
  // check R gives, or the units it hits — read on the board after R, never an
  // engine number. Still only where Y-first costs a pawn by the engine.
  if (removesTaker && !mates) cost = 'removes-taker';
  // THE TEMPO ORDER (QVw8 #143, B1 r2): R, not a capture, hits the piece Y
  // moved and the line moves it again — said when R wins nothing at once.
  let tempoHit = false;
  if (!cost && tempo) {
    const back = tempo.back ? (tempo.back === y.from ? `, and it has to go back to ${tempo.back}` : `, and it has to move again, to ${tempo.back}`) : '';
    cost = `hitting the ${NAME[y.piece] ?? 'piece'} with tempo${back}`;
    tempoHit = true;
  }
  const tempoOnly = !cost;
  if (!cost && r) {
    try {
      const c = new Chess(yFen); c.move(moveOf(rUci));
      const hit = c.board().flat().filter((u): u is NonNullable<typeof u> => !!u && u.color === mover && u.type !== 'p' && u.type !== 'k')
        .filter((u) => c.attackers(u.square, opp).includes(r!.to))
        .filter((u) => (MATERIAL_VALUE[u.type] ?? 0) > (MATERIAL_VALUE[r!.piece] ?? 0) || c.attackers(u.square, mover).length === 0);
      const own = seat === 'student' ? 'your' : 'their';
      const names = hit.map((u) => `${own} ${NAME[u.type]} on ${u.square}`);
      if (c.inCheck() && names.length) cost = `which checks and hits ${names.join(' and ')}`;
      else if (c.inCheck()) cost = 'which comes with check';
      else if (names.length >= 2) cost = `which hits ${names.join(' and ')} at once`;
      else if (names.length === 1) cost = `which hits ${names[0]}`;
    } catch { /* nothing named, nothing said */ }
  }
  // Nothing on the board: the engine's difference itself, in pawns.
  let evalOnly = false;
  if (!cost) {
    evalOnly = true;
    const gap = vX - vY;
    cost = gap >= MATE / 2 ? 'and it would have let the mate slip' : gap < 40 ? 'and the engine rates it a little worse' : gap < 80 ? 'and the engine rates it about half a pawn worse' : gap < 150 ? 'and the engine rates it about a pawn worse' : `and the engine rates it about ${Math.round(gap / 100)} pawns worse`;
  }

  // WHY THE ORDER WORKS (475QvJRimkI#190, "Qh3 ties Black down and makes dxe5
  // a real problem"): after X, with Y played, R is no longer legal because X's
  // piece pins R's piece to its king. Then that pin is the order's reason.
  let pinned = false;
  if (!mates && r.piece !== 'k') {
    try {
      const p0 = new Chess(fenBefore); p0.move(playedSan);
      const pass = sideToMoveAs(p0.fen(), mover);
      const p1 = pass ? new Chess(pass) : null;
      const yy = p1 ? p1.move(moveOf(followUpUci)) : null;
      if (p1 && yy) {
        let stops = false; try { stops = !new Chess(p1.fen()).move(moveOf(rUci)); } catch { stops = true; }
        const king = p1.board().flat().find((u) => !!u && u.type === 'k' && u.color === opp)?.square;
        if (stops && king && x.piece !== 'k') {
          const q = new Chess(p1.fen()); q.remove(x.to as Square);
          let free = false; try { free = !!q.move(moveOf(rUci)); } catch { free = false; }
          const f = (sq: string): number => sq.charCodeAt(0) - 97; const rk = (sq: string): number => Number(sq[1]) - 1;
          const dx1 = f(r.from) - f(x.to); const dy1 = rk(r.from) - rk(x.to); const dx2 = f(king) - f(r.from); const dy2 = rk(king) - rk(r.from);
          const line = dx1 * dy2 === dy1 * dx2 && Math.sign(dx1) === Math.sign(dx2) && Math.sign(dy1) === Math.sign(dy2);
          pinned = free && line;
        }
      }
    } catch { pinned = false; }
  }

  // THE ANSWER IT READIES (mirror build 9, -FRuD #39: the king step gets g3
  // ready to meet …Nh5, since from h2 the king guards h3): in the engine's
  // own line after X, Y is X's side's answer to their very next move R1, and
  // on that board X's piece guards the square R would have won a unit on, so
  // R no longer wins it by exchange count.
  let readies: string | null = null;
  if (drops && r.captured && !(seat === 'student' && !namesStudentMoves)) {
    try {
      const pv = xLine.moves ?? [];
      if (pv.length >= 2 && pv[1] === followUpUci) {
        const c = new Chess(fenBefore); c.move(playedSan);
        const r1 = c.move(moveOf(pv[0]));
        const yy = r1 && !r1.captured && !c.inCheck() ? c.move(moveOf(pv[1])) : null;
        const unit = yy ? c.get(r.to as Square) : null;
        // Y ANSWERS R1: Y is a quiet pawn push that takes away a square R1's
        // piece could go to next (the pawn now hits it, no pawn of the
        // mover's did before) — "g3 keeps the knight out of f4".
        let keepsOut: string | null = null;
        if (r1 && yy && yy.piece === 'p' && !yy.captured && r1.piece !== 'p' && r1.piece !== 'k') {
          const before = new Chess(fenBefore); before.move(playedSan); before.move(moveOf(pv[0]));
          const theirTurn = sideToMoveAs(before.fen(), opp);
          const reach = theirTurn ? new Chess(theirTurn).moves({ square: r1.to as Square, verbose: true }).map((m) => m.to) : [];
          const dir = mover === 'w' ? 1 : -1;
          const hits = [-1, 1].map((df) => `${String.fromCharCode(yy.to.charCodeAt(0) + df)}${Number(yy.to[1]) + dir}`)
            .filter((sq) => /^[a-h][1-8]$/.test(sq));
          keepsOut = hits.find((sq) => reach.includes(sq as Square) && !before.attackers(sq as Square, mover).some((a) => before.get(a)?.type === 'p')) ?? null;
        }
        if (r1 && yy && unit && keepsOut && unit.color === mover && c.attackers(r.to as Square, mover).includes(x.to as Square)
          && legalSeeGainFor(c.fen(), r.to, opp) <= 0) readies = `${r1.san}|${keepsOut}|${NAME[r1.piece] ?? 'piece'}`;
      }
    } catch { readies = null; }
  }
  const dot = (san: string, side: 'w' | 'b'): string => (side === 'b' ? `…${san}` : san);
  const X = dot(x.san, mover); const Y = dot(y.san, mover); const R = dot(r.san, opp);
  const key = stemKeyOf(fenBefore);
  const held = seat === 'student' && !namesStudentMoves;
  // Held: ONE sentence with its reason — the follow-up by its piece, the cost
  // without the square it lands on (the square would name the move). The
  // two-sentence stem lost its reason sentence on the live board.
  const heldCost = mates ? 'would have run into mate' : tempoHit ? 'would have been hit with tempo' : drops && r.captured ? `${DROPPED} your ${NAME[r.captured] ?? 'piece'}` : evalOnly ? 'would have been worse' : tempoOnly ? 'would have handed them a move with gain of time' : 'would have cost material';
  const text = held
    ? `${X} first, and the order matters: moving your ${NAME[y.piece] ?? 'piece'} straight away ${heldCost}.`
    : seat === 'student'
    ? rotateStem([
      `${X} first — ${Y} straight away would have run into ${R}, ${cost}.`,
      `The order matters: ${X} before ${Y}. ${Y} at once would have met ${R}, ${cost}.`,
    ], key)
    : rotateStem([
      `Their ${X} comes first for a reason — ${Y} straight away would have run into your ${R}, ${cost}.`,
      `They get the order right: ${X} before ${Y}, because ${Y} at once would have walked into your ${R}, ${cost}.`,
    ], key);
  // THE IDEA RIGHT, THE TIMING WRONG (v4 game 1, …b6 before …Qd6): when the
  // swapped order costs only a little by the engine and nothing on the board,
  // the follow-up is still the plan's own move (it is the best line's next
  // move) — the order alone decides. Said where the price is that small.
  const timing = !held && evalOnly && vX - vY < 150 && xLine.moves[1] === followUpUci
    ? ` ${rotateStem(seat === 'student'
      ? ['Both moves belong in the plan; the order is what decides.', 'The idea is sound; the timing is what decides.']
      : ['Both moves belong in their plan; the order is what decides.', 'Their idea is sound; the timing is what decides.'], key)}`
    : '';
  // X removes the piece that would take Y: said as the reason for the order.
  const said = squareReady
    ? (held
      ? `${X} has to come first: it makes the square safe for your ${NAME[y.piece] ?? 'piece'}, which would be lost there right now.`
      : seat === 'student'
      ? `${X} has to come first: it makes ${y.to} safe for your ${NAME[y.piece] ?? 'piece'}. ${Y} straight away would lose it to ${R}.`
      : `Their ${X} has to come first: it makes ${y.to} safe for their ${NAME[y.piece] ?? 'piece'}. ${Y} straight away would lose it to your ${R}.`)
    : removesTaker && cost === 'removes-taker'
    ? (held
      ? `${X} first: it removes the piece that would take your ${NAME[y.piece] ?? 'piece'} if it went first.`
      : seat === 'student'
      ? `${X} first: it removes their ${NAME[r.piece] ?? 'piece'} on ${r.from}, the piece that would meet ${Y} with ${R}.`
      : `Their ${X} comes first: it removes your ${NAME[r.piece] ?? 'piece'} on ${r.from}, which would meet ${Y} with ${R}.`)
    : laterLoss
    ? (held
      ? `${X} has to come first: it guards the square your ${NAME[y.piece] ?? 'piece'} goes to next, which would be lost there right now.`
      : seat === 'student'
      ? `${X} has to come first: it guards ${y.to}, so ${Y} can follow safely. ${Y} straight away would lose the ${NAME[y.piece] ?? 'piece'} to ${R} and ${dot(laterLoss, opp)}.`
      : `Their ${X} has to come first: it guards ${y.to}, so ${Y} can follow safely. ${Y} straight away would lose the ${NAME[y.piece] ?? 'piece'} to your ${R} and ${dot(laterLoss, opp)}.`)
    : readies && !held
    ? (seat === 'student'
      ? `${X} first: it gets ${Y} ready to meet ${dot(readies.split('|')[0], opp)} by keeping their ${readies.split('|')[2]} out of ${readies.split('|')[1]}, since from ${x.to} your ${x.piece === 'k' ? 'king' : NAME[x.piece] ?? 'piece'} guards ${r.to}. ${Y} straight away would have run into ${R}, ${cost}.`
      : `Their ${X} comes first: it gets ${Y} ready to meet your ${dot(readies.split('|')[0], opp)} by keeping your ${readies.split('|')[2]} out of ${readies.split('|')[1]}, since from ${x.to} their ${x.piece === 'k' ? 'king' : NAME[x.piece] ?? 'piece'} guards ${r.to}. ${Y} straight away would have run into your ${R}, ${cost}.`)
    : pinned && !held
    ? (seat === 'student'
      ? `${X} first: it pins their ${NAME[r.piece] ?? 'piece'} on ${r.from} to their king, so after it ${Y} can no longer be met by ${R}. ${Y} straight away would have run into ${R}, ${cost}.`
      : `Their ${X} comes first: it pins your ${NAME[r.piece] ?? 'piece'} on ${r.from} to your king, so after it ${Y} can no longer be met by your ${R}. ${Y} straight away would have run into your ${R}, ${cost}.`)
    : `${text}${timing}`;
  const tensed = ahead
    ? said.replace(/would have been/g, 'would be').replace(/would simply have dropped/g, 'would simply drop').replace(/would have met/g, 'would meet').replace(/would have walked into/g, 'would walk into').replace(/would have /g, 'would ').replace(/^Their (\S+) comes first for a reason/, 'For them, $1 comes first')
      // the order is ahead of them, not one they played: not "they get it right"
      .replace(/^They get the order right: /, 'For them, ')
    : said;
  return {
    text: tensed,
    squares: held ? [x.to, y.from] : [...new Set([x.to, y.from, y.to, r.from, r.to])],
    followUp: { san: y.san, uci: followUpUci },
    answer: { san: r.san, uci: rUci },
    costCp: vX - vY,
    about: seat,
    held,
  };
}
