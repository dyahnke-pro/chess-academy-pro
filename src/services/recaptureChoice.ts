// RECAPTURE CHOICE (census #8, 272 of his lines): which piece takes back, and
// why — "dxc6, not bxc6: it opens the bishop's diagonal and the d-file",
// "the knight, not the queen — a queen on d4 gets hit by …c5", "the b-pawn,
// not the d-pawn, which allows a queen trade and costs castling", "toward the
// centre with the f-pawn, opening the f-file".
//
// Pure: for the student's recapture on square S, every legal recapture on S is
// read for the same board facts, and the played one is compared with the
// strongest alternative. Only a DIFFERENCE between the two is spoken.
import { CAPTURE_VALUE } from './pieceValues';
import { Chess, type Move, type Square } from 'chess.js';
import { rookReachesFile } from './positionalRead';
import { pawnsOf } from './boardStructure';
import { openSentence } from '../utils/openSentence';
import { creditableCost, type UnpricedCredit } from './engineConstants';

interface RecaptureFacts {
  san: string;
  /** Good points of this recapture. */
  plus: string[];
  /** Drawbacks of this recapture, as "would …" clauses ("would double your pawns"). */
  minus: string[];
}

const CENTRE_DIST = (file: string): number => Math.abs(file.charCodeAt(0) - 100.5); // d/e = 0.5
const PIECE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

function pawnsOnFile(c: Chess, file: string, color: 'w' | 'b'): number {
  let n = 0;
  for (let r = 1; r <= 8; r++) { const p = c.get(`${file}${r}` as Square); if (p && p.type === 'p' && p.color === color) n++; }
  return n;
}
function bishopReach(c: Chess, color: 'w' | 'b'): number {
  const probe = new Chess(c.fen().replace(/ [wb] /, ` ${color} `).replace(/ [KQkq-]+ /, ' - ').replace(/ [a-h][36] | - /, ' - '));
  try { return probe.moves({ verbose: true }).filter((m) => m.piece === 'b').length; } catch { return 0; }
}
function isolated(c: Chess, file: string, color: 'w' | 'b'): boolean {
  return pawnsOf(c.fen(), color).isolated.some((sq) => sq[0] === file);
}
/** Can the opponent hit the square with a pawn or minor next move, safely? */
function hitWithTempo(c: Chess, sq: string, them: 'w' | 'b', skip: string | null): string | null {
  const probe = new Chess(c.fen());
  if (probe.turn() !== them) return null;
  for (const m of probe.moves({ verbose: true })) {
    if (m.piece !== 'p' && m.piece !== 'n' && m.piece !== 'b') continue;
    if (m.captured || m.san === skip) continue;
    probe.move(m);
    const hits = probe.attackers(sq as Square, them).includes(m.to);
    // safe: the moved piece is not simply taken for free
    const safe = !probe.attackers(m.to, them === 'w' ? 'b' : 'w').length || m.piece === 'p';
    probe.undo();
    if (hits && safe) return m.san;
  }
  return null;
}

/** The file a pawn recapture opens for the mover's rook — the one test the
 *  recapture's "it opens the X-file for your rook" is said on, so the claim
 *  that sentence carries (`fileClaim`) is read off the same board. */
function opensFileFor(after: Chess, file: string, me: 'w' | 'b'): boolean {
  return pawnsOnFile(after, file, me) === 0 && rookReachesFile(after.fen(), me, file);
}

/** The file the played pawn capture opens for the mover's rook, or null. */
export function recaptureOpensFile(fenBefore: string, san: string): string | null {
  try {
    const after = new Chess(fenBefore);
    const m = after.move(san);
    if (m.piece !== 'p' || !m.captured) return null;
    return opensFileFor(after, m.from[0], m.color) ? m.from[0] : null;
  } catch { return null; }
}

function readRecapture(fenBefore: string, m: Move, me: 'w' | 'b', theirReply: string | null = null): RecaptureFacts {
  const plus: string[] = []; const minus: string[] = [];
  const after = new Chess(fenBefore); after.move(m.san);
  const them: 'w' | 'b' = me === 'w' ? 'b' : 'w';
  if (m.piece === 'p') {
    const from = m.from[0]; const to = m.to[0];
    // An open file outranks the direction (his gxf6: "the open g-file is worth more here").
    if (opensFileFor(after, from, me)) {
      plus.push(`it ${pawnsOnFile(after, from, them) ? 'half-opens' : 'opens'} the ${from}-file for your rook`);
    }
    // …and the same file opened beside your own king is a cost too (his 475
    // 10.Rxf3 or gxf3: "the recapture is a real decision, not automatic").
    const king = after.board().flat().find((x) => x && x.type === 'k' && x.color === me);
    // Real stakes only: their rook or queen can use it — no pawn of theirs on
    // the file either (161 of 3,702 bench boards on any opened file; 43 here).
    const theirHeavy = after.board().flat().some((x) => x && x.color === them && (x.type === 'r' || x.type === 'q'));
    if (pawnsOnFile(after, from, me) === 0 && pawnsOnFile(after, from, them) === 0 && theirHeavy && king && Math.abs(king.square.charCodeAt(0) - from.charCodeAt(0)) <= 1 && Number(king.square[1]) === (me === 'w' ? 1 : 8)) {
      minus.push(`would open the ${from}-file in front of your king`);
    }
    if (CENTRE_DIST(to) < CENTRE_DIST(from)) plus.push('it takes back toward the centre');
    else if (CENTRE_DIST(to) > CENTRE_DIST(from)) minus.push('would take back away from the centre');
    if (pawnsOnFile(after, to, me) >= 2) minus.push(`would double your pawns on the ${to}-file`);
    if (isolated(after, to, me) && !isolated(new Chess(fenBefore), to, me)) minus.push(`would leave an isolated pawn on ${m.to}`);
    const reachGain = bishopReach(after, me) - bishopReach(new Chess(fenBefore), me);
    if (reachGain >= 2) plus.push('it frees your bishop');
  } else {
    if (/^[de][45]$/.test(m.to) && m.piece === 'n') plus.push(`the knight lands in the centre on ${m.to}`);
    // A RECAPTURE THAT JUST LOSES THE PIECE says so first (manual claim check
    // 2026-09-30, item 84: "Qxd4 would put the queen on d4, where …e5 hits
    // it" — Nc6 simply takes it). Taken by something cheaper, or taken with
    // nothing to take back, is the whole reason.
    const takers = after.moves({ verbose: true }).filter((x) => x.to === m.to && x.captured);
    const cheapest = takers.sort((a, b) => (CAPTURE_VALUE[a.piece] ?? 99) - (CAPTURE_VALUE[b.piece] ?? 99))[0];
    const guarded = after.attackers(m.to, me).length > 0;
    if (cheapest && ((CAPTURE_VALUE[cheapest.piece] ?? 99) < (CAPTURE_VALUE[m.piece] ?? 0) || !guarded)) {
      minus.push(`would just lose the ${PIECE[m.piece]} to ${cheapest.san}`);
    } else if (m.piece === 'q') {
      // Not the move they actually played: it hit whatever took back (the
      // IMBSR0A9nJs walk: "Qxd4 would be hit by …c5" said after …c5 had just
      // hit the knight on d4 — true of both recaptures, so no reason at all).
      const hit = hitWithTempo(after, m.to, them, theirReply);
      if (hit) minus.push(`would put the queen on ${m.to}, where ${them === 'b' ? '…' : ''}${hit} hits it`);
    }
    const rights = (fenBefore.split(' ')[2] ?? '-');
    if (m.piece === 'k' && (me === 'w' ? /[KQ]/ : /[kq]/).test(rights)) minus.push('would give up castling');
  }
  return { san: m.san, plus, minus };
}

/**
 * The student recaptured with `playedSan` on the square their piece was just
 * taken. When another recapture exists and the two differ on a board fact, a
 * line comparing them — the played one first.
 *
 * NEVER THE BETTER RECAPTURE (Colle replay 2026-11-05, 20.Qxf4: the grade
 * said "…f6 attacks the bishop on g5 — Bxf4 was the move", and this line
 * added "Better to take back with the bishop — Bxf4; Qxf4 would put the queen
 * on f4, where …e5 hits it", a second reason that contradicted the first).
 * A recapture that is a fault is the one error computer's to explain; the
 * caller does not ask this one then, and it has no branch that names the
 * engine's recapture.
 */
/** A plus that only says where the piece lands — no consequence. */
const PLACEMENT_ONLY = /^(?:the knight lands in the centre|it takes back toward the centre)/;

export function recaptureChoice(
  fenBefore: string,
  playedSan: string,
  /** Their actual answer to the recapture, SAN without dots, when known. */
  theirReply: string | null,
  /** REQUIRED — may the line name the recapture played? Review and the
   *  lessons name it ("Nxd4 — the knight lands …"); Learn never names the
   *  student's own move, so there it is "that recapture" (LEARN NAMES NO
   *  MOVE UNASKED). */
  namesPlayedMove: boolean,
  /** REQUIRED: the recapture's cost, null unpriced. The line credits the
   *  move, so it speaks only under the one praise rule (`creditableCost`):
   *  Rxg2 at 217 cp was "Rxg2, not Qxg2" (learn-mistakes-only bug 3). */
  costCp: number | null,
  /** REQUIRED: what an unpriced move is to the praise rule (the surface's). */
  unpriced: UnpricedCredit,
): string | null {
  if (!creditableCost(costCp, unpriced)) return null;
  let played: Move; const b = new Chess(fenBefore);
  try { played = b.move(playedSan); } catch { return null; }
  if (!played?.captured || played.promotion) return null;
  const me = played.color;
  const options = new Chess(fenBefore).moves({ verbose: true }).filter((x) => x.to === played.to && x.captured && !x.promotion && x.san !== played.san);
  if (!options.length) return null;
  const reply = theirReply ? theirReply.replace(/^…/, '') : null;
  const mineAll = readRecapture(fenBefore, played, me, reply);
  const pick = options[0];
  const otherAll = readRecapture(fenBefore, pick, me, reply);
  // ONLY A DIFFERENCE IS SPOKEN (walk 2026-09-30: "bxc3 would double your
  // pawns" said for dxc3's sake, when dxc3 doubles them too).
  const mine = { ...mineAll, plus: mineAll.plus.filter((x) => !otherAll.plus.includes(x)), minus: mineAll.minus.filter((x) => !otherAll.minus.includes(x)) };
  const other = { ...otherAll, plus: otherAll.plus.filter((x) => !mineAll.plus.includes(x)), minus: otherAll.minus.filter((x) => !mineAll.minus.includes(x)) };
  const dot = me === 'b' ? '…' : '';
  const P = `${dot}${mine.san}`; const O = `${dot}${other.san}`;
  const good = mine.plus[0]; const bad = other.minus[0];
  // The SAN says which piece takes back ("exd5" is spoken "e-pawn takes
  // d5"); "exd5, taking back with the e-pawn" said the capture twice (David
  // 2026-10-30).
  // LEARN NEVER NAMES THE STUDENT'S OWN MOVE: there the line says what "that
  // recapture" does and what the other one would cost.
  const plusWords = (x: string): string => openSentence(x.replace(/^it /, 'that recapture '));
  if (good && bad) return namesPlayedMove ? `${P} — ${good}. ${openSentence(`${O} ${bad}`)}.` : `${plusWords(good)}. ${openSentence(`${O} ${bad}`)}.`;
  // A PLACEMENT ALONE IS THE BOARD (Review noise walk 2026-10-20: "Nxe5,
  // taking back with the knight: the knight lands in the centre on e5" said
  // with no contrast). Where the piece lands earns a line only against what
  // the other recapture would cost; on its own only a consequence speaks.
  if (good && !PLACEMENT_ONLY.test(good)) return namesPlayedMove ? `${P}: ${good}.` : `${plusWords(good)}.`;
  if (bad) return namesPlayedMove ? `${P}, not ${O}, which ${bad}.` : `Not ${O}, which ${bad}.`;
  return null;
}
