// lineEnds — WHAT A LINE ENDS IN WHEN IT ENDS IN NEITHER MATERIAL NOR MATE
// (David 2026-12-02: "Build the mate net and decisive attack reads").
//
// WHY. The review walk of his own speedrun game played a line out on ONE turn
// of 33. The gate is `moverLineProof`: it returns null unless the line's ledger
// nets material or the line itself mates — so a line whose point is a NET round
// the king, or an attack that is already winning, has no voice at all. Two of
// his own lines are exactly those shapes:
//
//   "Rc2, Rb1+, Nxb1 and the two knights make a mating net"
//   "if Bxb4, Nd5 leads to a decisive attack"
//
// NOTHING IS READ TWICE HERE, AND NO NEW READER IS INVENTED. Both board
// readers already exist and are already measured — `matingNet` (the king is
// imprisoned, chess.js only) and `kingSiege` + `siegeSpeaks` (fitted against
// 209 of his own boards) — and each is asked ONLY about the board in front of
// the student. These two play the line out and ask the same readers at its
// END. That is the whole build: a first attempt invented a third reader (the
// file a line opens), its sentence duplicated what the exchange ledger already
// said, and it was reverted rather than shipped dead (G8.5).
//
// THE DATA IS REUSED, THE SENTENCE IS NOT. Each reader's own prose is written
// for the board now — "Mate is one move away. Look for it.", "Make room for
// your king first" — which is false advice about a board the student is not
// looking at. So this computer returns DATA and `teachingSentence.renderLineEnd`
// writes the sentence: ONE renderer writes every teaching sentence, and a new
// computer does not get its own prose (CLAUDE.md, the renderer rule). The
// siege's own measured sentence rides along as `said` — it is a description of
// a position, true of whichever board it is asked about — and the renderer
// anchors it.
//
// EVERY FACT IS ANCHORED TO ITS OWN BOARD, and neither read returns squares:
// a square set computed on the end board and lit on the board in front of the
// student is the false-claim class the board stamp exists to stop. The board
// half is the PROOF's line (relation `line` → "after …").
import { Chess, type Color, type PieceSymbol } from 'chess.js';
import { legalLineProof, type Proof } from './proof';
import { lineSeatAt } from '../utils/andList';
import { kingSiege, siegeSpeaks, siegeLine } from './kingSiege';
import { matingNet } from './matingNet';

/** A line shorter than this says its point in the move itself. */
const MIN_PLIES = 3;
/** A line longer than this is not named anyway (`lineTrust`). */
const MAX_PLIES = 12;

/** A line already played out — handed between the two reads so one line is
 *  replayed once, not twice (`lineEndReads`). */
export interface Played { sans: string[]; end: Chess }

const sideOf = (fen: string): Color => { try { return new Chess(fen).turn(); } catch { return 'w'; } };
const otherOf = (c: Color): Color => (c === 'w' ? 'b' : 'w');

/** The line played from `fen`, as far as it is legal: its SANs and end board. */
function playOut(fen: string, uci: readonly string[]): Played | null {
  let end: Chess;
  try { end = new Chess(fen); } catch { return null; }
  const sans: string[] = [];
  for (const u of uci.slice(0, MAX_PLIES)) {
    try {
      const m = end.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined });
      if (!m) break;
      sans.push(m.san);
    } catch { break; }
  }
  return sans.length >= MIN_PLIES ? { sans, end } : null;
}

/** Does the side to move have a legal KING move? (The net's cheap converse.) */
function kingHasAMove(end: Chess): boolean {
  try {
    const king = end.findPiece({ type: 'k', color: end.turn() })[0];
    return !king || end.moves({ square: king, verbose: true }).length > 0;
  } catch { return true; }
}

export interface LineEndRead {
  /** `net`: the king is imprisoned with a mate in one there. `siege`: pieces
   *  massed on it, outnumbering its defenders, the engine agreeing. */
  kind: 'net' | 'siege';
  proof: Proof;
  /** THE BOARD THE CLAIM IS ABOUT — the line's end, never the board on screen.
   *  The fact is stamped and GRADED here (`CoachFact.fen`); stamping it with
   *  the current board would grade "their king on g8" against a board the king
   *  is not on, which passes or fails for the wrong reason either way. */
  endFen: string;
  /** True when the king in the net / under siege is the OPPONENT's — the
   *  student's own attack. Returned, never read back out of the prose: that
   *  is the scrape-the-sentence anti-pattern. */
  mine: boolean;
  /** The king the read is about, on the end board. */
  king: string;
  /** `net` only: the pieces that draw it, and how many squares the king has
   *  (0 = its own pieces box it in). The mate is the one the ATTACKER
   *  threatens, so it is named only when it is the opponent's (`mine` false)
   *  — the student's own mate is theirs to find. */
  net?: { by: readonly PieceSymbol[]; pieces: number; flights: number; mate: string };
  /** `siege` only: the measured reader's own sentence about the end board,
   *  and its counts — the clause form (a try's "why") is written from these,
   *  because the sentence is three sentences long and a why is one clause. */
  said?: string;
  siege?: { attackers: number; coming: number; defenders: number };
  /** Say-once identity. */
  key: string;
}

/**
 * THE MATING NET at the end of a line: `matingNet` on the end board — every
 * square next to the king is its own piece's or covered, and the attacker has
 * a mate in one there. EXACT (chess.js, no engine) about a board the line
 * reaches legally.
 *
 * The student's own mate is never named — it is theirs to find (the
 * withholding rule); the opponent's is, because it is the thing to answer.
 */
export function mateNetAtLineEnd(fen: string, uci: readonly string[], student: Color, from?: Played): LineEndRead | null {
  const played = from ?? playOut(fen, uci);
  if (!played) return null;
  const { sans, end } = played;
  // CHEAP FIRST. A net means every square next to the king is its own piece's
  // or covered, so a king in one has NO legal king move — and that is read in
  // one chess.js call, where `matingNet` scans every flight square's attackers
  // and then every attacker move for a mate. Without this gate the review
  // surface's facet pass went from under five seconds to 6.6 (its own test
  // timed out), because the net was computed on every line of every ply.
  if (kingHasAMove(end)) return null;
  const net = matingNet(end.fen(), student);
  if (!net) return null;
  const proof = legalLineProof(fen, sans, lineSeatAt(fen, student), true);
  if (!proof) return null;
  // Keyed by the NET, not the line: two lines that end in the same net are
  // one claim, and the say-once ledger must hear it once.
  const netKey = [...net.cover.map((p) => p.square)].sort().join('');
  return {
    kind: 'net', proof, endFen: end.fen(), mine: net.side === student, king: net.king,
    net: { by: net.cover.map((p) => p.type), pieces: net.cover.length, flights: net.flights.length, mate: net.mate.replace('#', '') },
    key: `line-mate-net:${net.king}:${netKey}`,
  };
}

/**
 * THE DECISIVE ATTACK at the end of a line: `kingSiege` + `siegeSpeaks` on the
 * end board — three or more pieces on the king or a move from it, outnumbering
 * its defenders, with the engine agreeing the attacker stands better. That
 * last term is what tells a massing from pieces that merely stand near a king,
 * so a line with no number stays quiet: "leads to a decisive attack" with
 * nothing behind it is an assertion, not a computed fact.
 *
 * `endCp` is the line's eval from the seat that MOVES FIRST in it (the side to
 * move at `fen`). Which king is under siege follows from the sign — the side
 * the evaluation is against is the side being attacked — never from whose turn
 * it happens to be at the end.
 */
export function decisiveAttackAtLineEnd(fen: string, uci: readonly string[], student: Color, endCp: number | null, from?: Played): LineEndRead | null {
  if (endCp === null) return null;
  const played = from ?? playOut(fen, uci);
  if (!played) return null;
  const { sans, end } = played;
  if (end.isGameOver()) return null;
  // CHEAP FIRST, read off the board the line reaches: `siegeSpeaks` says a
  // siege only where the ATTACKER still has its queen, and `kingSiege` counts
  // the attackers and defenders of a whole king zone before that check is
  // reached. Asked on every line of every ply, that count is the review
  // surface's whole facet budget.
  const atk: Color = endCp >= 0 ? sideOf(fen) : otherOf(sideOf(fen));
  if (!end.findPiece({ type: 'q', color: atk }).length) return null;
  // And it needs three pieces to mass with (`siegeSpeaks`: attackers plus the
  // ones a move away, at least three, outnumbering the defenders) — counted
  // off the squares, before any attack generation.
  if (end.board().flat().filter((c) => c && c.color === atk && c.type !== 'p' && c.type !== 'k').length < 3) return null;
  const leader = sideOf(fen);
  const defender: Color = endCp >= 0 ? otherOf(leader) : leader;
  const attackerCp = endCp >= 0 ? endCp : -endCp;
  const endFen = end.fen();
  const siege = kingSiege(endFen, defender);
  if (!siege) return null;
  if (!siegeSpeaks(endFen, siege, attackerCp)) return null;
  // 🔴 THE ATTACK MUST BE WHAT THE LINE PRODUCES. Measured on his game first
  // without this gate: 23 of 125 stored lines fired, on 11 of 25 boards, in
  // near-identical wording — because the siege bar reads the line's eval, and
  // in a decided game EVERY line's end reads decided. The board readers answer
  // the board they are asked about; whether the answer is news is this
  // computer's job. So: silent when the same king is already under siege on
  // the board in front of the student, where the board computers say it
  // already (`kingReadsOn`). What is left is the line whose POINT is the
  // attack — his own "if Bxb4, Nd5 leads to a decisive attack".
  const atStart = safe(() => {
    const s0 = kingSiege(fen, defender);
    return s0 && siegeSpeaks(fen, s0, attackerCp) ? s0 : null;
  });
  if (atStart) return null;
  const proof = legalLineProof(fen, sans, lineSeatAt(fen, student));
  if (!proof) return null;
  const said = siegeLine(siege, student, endFen);
  if (!said) return null;
  return {
    kind: 'siege', said, proof, endFen, king: siege.king,
    siege: { attackers: siege.attackers.length, coming: siege.coming.length, defenders: siege.defenders.length },
    mine: defender !== student,
    // 🔴 KEYED BY THE KING ALONE, so it is said ONCE A GAME for that king.
    // It used to carry the massed pieces' squares too, and those change every
    // ply — so the key changed every ply and the say-once ledger never
    // blocked a repeat. Measured on the decision baseline (2026-12-03): three
    // times in one game, in near-identical words — "After that line, their
    // king on g8 faces two of your pieces, and two more are a move away",
    // then "one of your pieces aims at their king on g8, and four more are a
    // move away". That is the same claim twice, and the WHY standard's
    // reason-variety measure allows no formula more than twice a game.
    // The siege a line REACHES is one thing about one king, not a new fact
    // each time a piece joins.
    key: `line-siege:${siege.king}`,
  };
}

/** Both reads for one line, the net first — it is the stronger claim, and an
 *  unstoppable mate makes "decisive" an understatement. */
export function lineEndReads(fen: string, uci: readonly string[], student: Color, endCp: number | null): LineEndRead[] {
  // ONE REPLAY. Both reads answer about the SAME end board, so the line is
  // played once here and handed to each — asked on every candidate of every
  // ply, a second twelve-move replay is the surface's own budget.
  const played = safe(() => playOut(fen, uci));
  if (!played) return [];
  const net = safe(() => mateNetAtLineEnd(fen, uci, student, played));
  if (net) return [net];
  const attack = safe(() => decisiveAttackAtLineEnd(fen, uci, student, endCp, played));
  return attack ? [attack] : [];
}

function safe<T>(f: () => T | null): T | null {
  try { return f(); } catch { return null; }
}
