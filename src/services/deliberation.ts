// deliberation — narrate the WEIGHING, not just the winner (G0).
//
// THE KEYSTONE (David 2026-08-26, emphatic): Danya has a one-sided DISCUSSION
// with his viewers; the app BROADCASTS. Every position we already run a MultiPV
// fan — the top candidate moves and why each falls short — and then speak ONLY
// the winner as a bare fact. That fan IS the discussion: "Knight f3? No, drops
// the pawn. Bishop d3? Solid but slow. It's got to be this." We compute the whole
// deliberation and delete it before we open our mouth. This turns it back on.
//
// It DECIDES nothing (G0): the candidates, their evals, and whether each drops
// material are all Stockfish + chess.js. This orders the weighing into board-true
// facts; the DNA register phrases them into the spoken discussion. Nothing is
// invented — the deliberation is SPOKEN, not manufactured.
//
// Doc: docs/plans/2026-08-26-coach-my-weakness-focus-lens.md §4.0.
import { renderAskedTry } from './teachingSentence';
import { afterCaptureSan } from '../utils/captureWords';
import { captureLeadsTo } from './captureLeadsTo';
import { openSentence } from '../utils/openSentence';
import { affirmMove } from './dnaRules';
import { Chess, type Square } from 'chess.js';
import type { StockfishAnalysis, WalkableLine } from '../types';
import { walkableLine, type Proof } from './proof';
import { findHangingPieces } from './tacticClassifier';
import { CAPTURE_VALUE, materialBalance } from './pieceValues';
import { refutationProof, moverLineProof } from './exchangeLedger';
import { strategicWhyLed } from './moveFundamentals';
import { ownsMoreSpace, legalSeeGainFor, seeReadsStanding } from './positionReadingService';
import { isPinnedPiece } from './nextPlans';
import { countKingAttack } from './kingSafety';
import { andList, fenAfterSans, lineAfterFirst, lineShape, lineShapePlies, orList, seatedLine } from '../utils/andList';
import { computeMustDefend, mateThreatsAgainst } from './threatOut';
import { describeMoveGeometry, quietPurposePhrase } from './groundedAnswer';
import { kickBreaksPin, pawnKickNext } from './pawnKickNext';
import { seatCp } from './winChance';
import { takesBack, takeBackAhead, type PrevCaptureContext } from './captureRun';

/** A capture that WINS material, the exchange counted out — that is the move's
 *  reason, ahead of any positional gloss. Hand walk 2340: dxe5 "stakes out the
 *  center" when his line was "that's a free pawn" (…Nxe5 loses the knight to
 *  Nxe5). Null for a trade or a sacrifice. Every reason here is said after
 *  the move's SAN ("The move is Qxe8 — it …"), which already says the capture,
 *  so it says what the capture leads to and never the capture again (David
 *  2026-10-30: "queen takes d8, takes the queen"; `captureWords`). */
function materialWhy(fenBefore: string, san: string, mover: 'w' | 'b', prevCapture: PrevCaptureContext | null): string | null {
  try {
    const c = new Chess(fenBefore);
    const m = c.move(san);
    // MATE IS THE REASON. "The move is Qxd6# — it wins the bishop on d6" (hand
    // walk 1200) named the capture and missed the point.
    if (c.isCheckmate()) return 'ends the game';
    if (!m?.captured) return null;
    // A recapture is the trade finishing, never material won — and taking back
    // IS the reason ("The move is Rexd8 — it takes the open d-file" after Qxd8).
    // Read off the capture RUN, never their SAN: …fxe6 after Bxe6 took a pawn
    // wins the bishop (prod Learn audit 2026-11-09, "it completes the trade").
    if (takesBack(prevCapture, m)) return afterCaptureSan({ kind: 'take-back', next: null }, 'verb');
    // A take-back that comes out ahead says what it cost too: "wins a queen
    // for a rook", never "wins a queen, and nothing can take back" — and when
    // the run's net is no one piece, the net (`captureRun.takeBackAhead`).
    const ahead = prevCapture ? takeBackAhead(prevCapture, m, {
      net: (VAL[m.captured] ?? 0) - prevCapture.net,
      fenAfter: c.fen(),
      final: !c.moves({ verbose: true }).some((x) => x.to === m.to && !!x.captured),
    }) : null;
    if (ahead) return afterCaptureSan(ahead, 'verb');
    // SEE counts the recaptures: a positive net is material won, not a trade.
    if (legalSeeGainFor(fenBefore, m.to, mover) <= 0) return null;
    // What THIS capture nets, read by the one board read: a take-back that
    // costs the capturer is said ("wins a rook for a knight", never "wins a
    // rook" for the exchange).
    const leadsTo = captureLeadsTo(fenBefore, san);
    if (leadsTo?.kind === 'nets') return afterCaptureSan(leadsTo, 'verb');
    const free = !c.moves({ verbose: true }).some((x) => x.to === m.to && !!x.captured);
    return afterCaptureSan({ kind: 'nets', captured: m.captured, free, gave: null }, 'verb');
  } catch {
    return null;
  }
}

const VAL = CAPTURE_VALUE;
const PNAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
/** Default candidates to weigh — David's call: "the first 3, maybe 4." */
const DEFAULT_MAX = 3;
/** A gap (cp, mover POV) past which an alternative is "clearly worse", not just
 *  "a touch less precise". */
const CLEARLY_WORSE_CP = 150;
/** Below this gap (cp) an alternative is a coin-flip, not a fork in the road.
 *  On a quiet opening spine EVERY reasonable move sits inside this band, so
 *  weighing them out loud is filler ("X is playable, but not as precise") — the
 *  exact banned register. `meaningfulAlternatives` drops these; a position with
 *  nothing past the band weighs to '' (silence, which the voice rules allow). */
const MEANINGFUL_DELTA_CP = 40;

type Shortfall = 'drops-material' | 'clearly-worse' | 'less-precise' | 'trades-queens';

export interface Candidate {
  san: string;
  /** Eval of THIS candidate, mover POV (cp; mate → ±100000). */
  evalCp: number;
  /** How much worse than the best move, mover POV (cp, ≥0). 0 for the best. */
  deltaCp: number;
  /** Why it falls short (alternatives only). */
  shortfall?: Shortfall;
  /** The piece it drops, when `shortfall === 'drops-material'`, and the
   *  candidate's own line from their reply to the capture — how it falls. */
  drops?: { piece: string; square: string; line: string[]; /** The candidate's own piece (it moved there). */ moved: boolean };
  /** A piece of the mover's the move leaves under fire — not loose, but lost
   *  to the exchange (a pawn hit by a knight, guarded by a queen). The BOARD
   *  fact behind "clearly worse" when no line proves more (pass 1: "Bxc4 is
   *  clearly worse than Nf3" with no reason — …Nxd4 takes the d4 pawn). */
  leaves?: { piece: string; square: string; attacker: string; attackerSquare: string };
  /** The candidate's own engine line cut to the point it PROVES against the
   *  mover ("Nxe5, Qd4 and Qxe5 — they win a knight"), when it proves one
   *  (WO-TEACH-02 S5). A candidate is a lesson only with its reason. */
  proof?: string;
  /** The moves `proof` names, from the position before the candidate — so a
   *  surface that says the proof can also play it on the board. */
  proofSans?: readonly string[];
  /** The proof itself (`refutationProof`) — the line, its result and whether
   *  it is exact — for a surface that hands the rule-out on as a fact. */
  refutation?: Proof;
  /** The moves from the candidate to where both queens are off, for a
   *  'trades-queens' shortfall — the trade said as the line it is. */
  tradeSans?: readonly string[];
}

export interface Deliberation {
  /** The move the engine plays. */
  best: Candidate;
  /** The tempting-but-worse alternatives, most-tempting first (best runner-up). */
  alternatives: Candidate[];
  /** True when there's a genuine choice to weigh out loud (≥1 real alternative). */
  isRealChoice: boolean;
  /** Why the best move is best, from the board (`strategicWhyLed`). Null when
   *  the board gives no reason — then the verdict is not spoken. */
  bestWhy: string | null;
  /** The best move's own line, played out, when it proves a win of material
   *  or mate within the horizon — the "if X, then Y" half of the verdict. */
  bestLine?: string | null;
  /** The moves `bestLine` names, from the position before the move. */
  bestLineSans?: readonly string[] | null;
  /** The proof `bestLine` says (`moverLineProof`). */
  bestLineProof?: Proof | null;
  /** `bestLine` said FROM THE REPLY and anchored on the move, for a surface
   *  that has already named the move ("You play Bxf7+ — …"): "After Bxf7+,
   *  they answer Kxf7 and you play Qxd8 — you win a queen and a pawn for a
   *  bishop." Never "You play Bxf7+" twice, and never a bare "Then …" that a
   *  rule-out said just before would seem to continue. */
  bestLineAfter?: string | null;
  /** The engine's reply to the best move (SAN), so "what's their best
   *  defence?" is answered even when the line proves nothing countable. */
  bestReply?: string | null;
  /** The move the student named, weighed (when `named` was given). */
  named?: Candidate;
  /** Why the NAMED move is good, from the board — its own reason, never the
   *  best move's (hand walk 2026-10-09: "d4 is fine … it guards e4" — that was
   *  d3's reason, said of d4). */
  namedWhy?: string | null;
}

function uciToSan(fen: string, uci: string): string | null {
  try {
    const c = new Chess(fen);
    const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return m ? m.san : null;
  } catch { return null; }
}

/** Material the MOVER leaves hanging after playing `uci` from `fen` (SEE-lite via
 *  findHangingPieces) — the concrete "that drops the …" read. Returns the biggest
 *  hanging piece, or null. */
/** The squares their first two answers in a line (UCI, the mover's move
 *  first) capture on — where a "drop" can be what the line punishes. */
/** The candidate's own line, in SAN, from their reply through the move that
 *  takes on `square` (WO-DEPTH-01, 2026-11-08: "Bxh7+? That drops the bishop
 *  on h7" said THAT it falls, never how). Empty when the line takes nothing
 *  there. */
function dropLineSans(fen: string, moves: readonly string[], square: string): string[] {
  try {
    const c = new Chess(fen);
    const sans: string[] = [];
    for (let i = 0; i < Math.min(moves.length, 4); i++) {
      const u = moves[i];
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      if (i > 0) sans.push(m.san);
      if (i % 2 === 1 && m.to === square && m.captured) return sans;
    }
  } catch { /* an unreadable line proves nothing */ }
  return [];
}

function takenByLine(moves: readonly string[]): ReadonlySet<string> {
  return new Set(moves.slice(1).filter((_, k) => k % 2 === 0).slice(0, 2).map((u) => u.slice(2, 4)));
}

function dropsAfter(fen: string, uci: string, moverColor: 'w' | 'b', takenOn: ReadonlySet<string>): { piece: string; square: string; value: number } | null {
  let after: Chess;
  let captured = 0;
  let landed = '';
  try {
    after = new Chess(fen);
    const m = after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (!m) return null;
    captured = m.captured ? VAL[m.captured] ?? 0 : 0;
    landed = m.to;
  } catch { return null; }
  let worst: { piece: string; square: string; value: number } | null = null;
  try {
    for (const h of findHangingPieces(after)) {
      if (h.color !== moverColor) continue;
      // THE PIECE THE REFUTATION TAKES (Gotham–Jelena, depth 20): "Qf5? That
      // drops the rook on h1" — taking it walks into Qxf7#, and their best is
      // …Qd7; "Bg5+? That drops the queen" — the answer is …Kxf7, the bishop.
      // A loose piece their line never takes is not why the move fails.
      if (!takenOn.has(h.square)) continue;
      const value = VAL[h.piece.toLowerCase()] ?? 0;
      if (!worst || value > worst.value) worst = { piece: h.piece.toLowerCase(), square: h.square, value };
    }
  } catch { return null; }
  if (!worst || worst.value < 2) return null;
  // AN EXCHANGE IS NOT A DROP. The capturing piece standing en prise on the
  // square it took on is a trade when it took at least as much (hand walk
  // 2026-09-24: "Rxd8? That drops the rook on d8." — rook for rook).
  if (worst.square === landed && captured >= worst.value - 1) return null;
  return worst;
}

/**
 * Build the weighing from the MultiPV fan. Takes the top `maxCandidates`
 * (default 3) lines, converts each to a SAN, computes the mover-POV eval + the
 * gap to the best, and classifies why each alternative falls short (drops
 * material / clearly worse / just less precise). Empty `alternatives` → nothing
 * to weigh (a forced position); `isRealChoice` is then false.
 */
export function buildDeliberation(input: {
  analysis: Pick<StockfishAnalysis, 'topLines'>;
  fenBefore: string;
  moverColor: 'w' | 'b';
  maxCandidates?: number;
  /** The move the surface is committed to (the DB-canonical TAUGHT move on a
   *  walkthrough). Dropped from the alternatives so the weighing never lists
   *  the move being played as a weaker option — which reads as a
   *  self-contradiction on the board (G3). */
  excludeSan?: string;
  /** The capture run after the opponent's move just before (`captureRun`), or
   *  null when unknown. REQUIRED: a capture back on the square they just took
   *  on is the trade finishing, so "it wins the queen on d8" after …Qxd8 is
   *  false (hand walk 2026-09-25) — and a capture worth more than what they
   *  took wins it (`takesBack`). */
  prevCapture: PrevCaptureContext | null;
  /** REQUIRED: the move that led to `fenBefore` and the board before it, or
   *  null where the surface has none. The best line played out is counted
   *  from before it when it opens by taking back on that move's square — a
   *  take-back is the other half of a trade, never a piece won
   *  (`moverLineProof`). */
  priorMove: { fenBefore: string; san: string } | null;
  /** A move the STUDENT named ("why is Ne4 best?", "is Qf3 ok?"), weighed
   *  beside the engine's own candidates (chat thinks like the coach,
   *  2026-10-09). `lineUci` is the engine's line from `fenBefore` STARTING
   *  with the named move; `evaluation`/`mate` are White's view of it, the
   *  same convention as `topLines`. Ignored when the named move already is
   *  one of the top lines — then that line is used. */
  named?: { lineUci: string[]; evaluation: number; mate: number | null };
}): Deliberation | null {
  const { fenBefore, moverColor, excludeSan } = input;
  const max = input.maxCandidates ?? DEFAULT_MAX;

  const lines = [...(input.analysis.topLines ?? [])]
    .sort((a, b) => a.rank - b.rank)
    .filter((l) => l.moves.length > 0);
  if (lines.length === 0) return null;

  const bestLine = lines[0];
  const bestSan = uciToSan(fenBefore, bestLine.moves[0]);
  if (!bestSan) return null;
  const bestEval = seatCp(bestLine, moverColor);
  const best: Candidate = { san: bestSan, evalCp: bestEval, deltaCp: 0 };

  const alternatives: Candidate[] = [];
  for (const l of lines.slice(1, max)) {
    const san = uciToSan(fenBefore, l.moves[0]);
    if (!san || san === bestSan || san === excludeSan) continue;
    const evalCp = seatCp(l, moverColor);
    const deltaCp = Math.max(0, bestEval - evalCp);
    // A DROP THE ENGINE DOES NOT PUNISH IS NOT A DROP (Damiano walk 2026-09-27:
    // "Bh6 was cleaner" then "Bh6? That drops the knight on a7" — the knight is
    // loose, but taking it walks into something worse, so the line holds). A
    // piece left en prise only counts when the eval says it costs.
    const loose = dropsAfter(fenBefore, l.moves[0], moverColor, takenByLine(l.moves));
    const drop = loose && Math.max(0, bestEval - seatCp(l, moverColor)) >= CLEARLY_WORSE_CP ? loose : null;
    // THE QUEEN TRADE THAT THROWS AWAY SPACE (game 1: "we have more space, and
    // the effect of a space advantage is greatly diminished if the queens are
    // off — fewer pieces to attack with"). Only where the engine agrees it is worse.
    // …and the same when you are ATTACKING (game 1: "there's zero reason to
    // trade queens here — you have a huge attack").
    const tradeLine = !drop && deltaCp >= MEANINGFUL_DELTA_CP && (moreSpace(fenBefore, moverColor) || attacking(fenBefore, moverColor)) ? queensOffLine(fenBefore, l.moves, 5) : null;
    const tradesQueens = !!tradeLine;
    const shortfall: Shortfall = drop ? 'drops-material' : tradesQueens ? 'trades-queens' : deltaCp >= CLEARLY_WORSE_CP ? 'clearly-worse' : 'less-precise';
    // Measured against the best move's own line: a pawn every move loses is
    // not why this one falls short (`refutationProof`).
    const lossProof = refutationProof(fenBefore, l.moves, bestLine.moves, moverColor);
    alternatives.push({
      san, evalCp, deltaCp, shortfall,
      drops: drop ? { piece: drop.piece, square: drop.square, line: dropLineSans(fenBefore, l.moves, drop.square), moved: l.moves[0].slice(2, 4) === drop.square } : undefined,
      ...(lossProof ? { proof: lossProof.short, proofSans: lossProof.line?.sans ?? [], refutation: lossProof } : {}),
      ...(tradeLine && !lossProof ? { tradeSans: tradeLine } : {}),
    });
  }

  // THE NAMED MOVE joins the weighing like any candidate — same eval maths,
  // same drop and proof computers — and is marked so the answer can speak to it.
  let namedCandidate: Candidate | null = null;
  const namedSan = input.named?.lineUci[0] ? uciToSan(fenBefore, input.named.lineUci[0]) : null;
  if (input.named && namedSan) {
    const inTop = lines.slice(0, max).find((l) => uciToSan(fenBefore, l.moves[0]) === namedSan);
    const line = inTop ? { moves: inTop.moves, evaluation: inTop.evaluation, mate: inTop.mate } : { moves: input.named.lineUci, evaluation: input.named.evaluation, mate: input.named.mate };
    if (namedSan === bestSan) {
      namedCandidate = best;
    } else {
      const existing = alternatives.find((a) => a.san === namedSan);
      if (existing) {
        namedCandidate = existing;
      } else {
        const evalCp = seatCp(line, moverColor);
        const deltaCp = Math.max(0, bestEval - evalCp);
        const loose = dropsAfter(fenBefore, line.moves[0], moverColor, takenByLine(line.moves));
        const drop = loose && deltaCp >= CLEARLY_WORSE_CP ? loose : null;
        const lossProof = refutationProof(fenBefore, line.moves, bestLine.moves, moverColor);
        let leaves: Candidate['leaves'];
        try {
          const after = new Chess(fenBefore);
          const u = line.moves[0];
          after.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
          const md = computeMustDefend(after.fen(), moverColor).pieces.find((h) => h.attacker && h.attackerSquare);
          if (md?.attacker && md.attackerSquare) leaves = { piece: md.piece, square: md.square, attacker: md.attacker, attackerSquare: md.attackerSquare };
        } catch { leaves = undefined; }
        namedCandidate = {
          san: namedSan, evalCp, deltaCp,
          shortfall: drop ? 'drops-material' : deltaCp >= CLEARLY_WORSE_CP ? 'clearly-worse' : 'less-precise',
          drops: drop ? { piece: drop.piece, square: drop.square, line: dropLineSans(fenBefore, line.moves, drop.square), moved: line.moves[0].slice(2, 4) === drop.square } : undefined,
          ...(lossProof ? { proof: lossProof.short, proofSans: lossProof.line?.sans ?? [], refutation: lossProof } : {}),
          ...(leaves ? { leaves } : {}),
        };
      }
    }
  }


  // Played out only when it takes more than the move itself to see (3+ plies):
  // a one-move win is already the reason.
  const played = moverLineProof(fenBefore, bestLine.moves, moverColor, input.priorMove);
  const playedSans = played?.line?.sans ?? [];
  const bestLineText = played && playedSans.length >= 3 ? played.short : null;
  // THE LINE'S LAST MOVE KEEPS WORKING (Danya v4 Rd7: "…Rxd7, and Bxd5 wins
  // the knight" — and the bishop on d5 then hits the rook on a8): said after
  // what the line wins, on the board the line reaches.
  const lastHits = played?.line ? lastMoveHits(played.line.fen, playedSans) : null;
  const bestLineAfter = bestLineText && played ? `After ${bestSan}, ${lineShape(playedSans.slice(1), 'they', fenAfterSans(played.line?.fen ?? null, playedSans.slice(0, 1)), 'second')} — ${played.short.slice(played.short.indexOf(' — ') + 3)}${lastHits ? `, and ${lastHits}` : ''}` : null;
  // A MOVE THAT STARTS A FORCED MATE IS BEST FOR THAT REASON (hard walk
  // 2026-10-10: "Nh6+ is best — it lands on the h6 outpost", then the mate in
  // four). The mate is the why; a square's geometry beside it teaches nothing.
  const mates = !!played && playedSans.length >= 3 && /and it's mate$/.test(played.short);
  const bestWhy = bestMoveReason(fenBefore, bestSan, moverColor, { mateIn: mates ? Math.ceil(playedSans.length / 2) : null, prevCapture: input.prevCapture });
  const namedWhy = namedCandidate && namedCandidate.san !== bestSan ? moveWhy(fenBefore, namedCandidate.san, moverColor, input.prevCapture) : null;
  const bestReply = (() => {
    if (!bestLine.moves[1]) return null;
    // Written as the reply is said: Black's move carries its ellipsis.
    try { const c = new Chess(fenBefore); c.move({ from: bestLine.moves[0].slice(0, 2), to: bestLine.moves[0].slice(2, 4), promotion: bestLine.moves[0][4] }); const r = uciToSan(c.fen(), bestLine.moves[1]); return r ? `${moverColor === 'w' ? '…' : ''}${r}` : null; } catch { return null; }
  })();
  return { best, alternatives, isRealChoice: alternatives.length > 0, bestWhy, bestLine: bestLineText, bestLineSans: bestLineText ? playedSans : null, bestLineProof: bestLineText ? played : null, bestLineAfter, bestReply, ...(namedCandidate ? { named: namedCandidate, namedWhy } : {}) };
}


/** What the mover's last move of a line hits on the board the line reaches:
 *  a rook or queen of the other side, worth more than the piece that moved
 *  (or nothing guarding it), "the bishop on d5 hits their rook on a8".
 *  Null when the line ends on the other side's move or hits nothing new. */
function lastMoveHits(fen: string, sans: readonly string[]): string | null {
  if (sans.length === 0 || sans.length % 2 === 0) return null;
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  let played: ReturnType<Chess['move']> | null = null;
  try { for (const s of sans) played = b.move(s); } catch { return null; }
  if (!played || b.inCheck()) return null;
  const last = played;
  const them = b.turn();
  const mover = last.color;
  const hit = b.board().flat().filter((c): c is NonNullable<typeof c> => !!c && c.color === them && (c.type === 'r' || c.type === 'q'))
    .filter((c) => b.attackers(c.square, mover).includes(last.to))
    .filter((c) => CAPTURE_VALUE[c.type] > CAPTURE_VALUE[last.piece] || b.attackers(c.square, them).length === 0)[0];
  if (!hit) return null;
  return `the ${PNAME[last.piece] ?? 'piece'} on ${last.to} hits their ${PNAME[hit.type] ?? 'piece'} on ${hit.square}`;
}

/** One alternative's shortfall, board-true and terse. Concrete where the drop is
 *  computed; honest-terse ("isn't as strong here") where only the eval says so —
 *  never an invented positional reason. */
function shortfallText(c: Candidate): string {
  // The proof leads: the line that shows WHY beats a label for it.
  // …for EVERY shortfall with a proof. `deliberationFacts` lets a less-precise
  // move through only BECAUSE it has one, and this branch used to skip it for
  // exactly that category — so the move fell to the filler line below (hand
  // walk 2026-09-24: "Bb3 is playable, but not as precise").
  if (c.proof) {
    // The proof line starts with the candidate itself; asked as a question it
    // is already named, so the answer starts with the REPLY — "Qf5? Then
    // castles, and the rook on e8 falls", never "Qf5? Qf5, castles…".
    // A long line is shaped AFTER the candidate is taken off the front, so the
    // answer names the reply and where it lands, never "the moves that follow".
    // ONE RULE WITH `lineShape` (hard-chat audit 2026-11-08: a four-move line,
    // "Nc3 …Rh6 Qxh6 …gxh6", was shortened to its first and last moves and then
    // lost its first, leaving "Nc3? Then two moves later, they play gxh6" —
    // the …Rh6 that traps the queen unsaid). Any line the shaper shortens is
    // shaped again from the reply.
    if (c.proofSans && lineShapePlies(c.proofSans, c.refutation?.line?.fen ?? null, 'second').length < c.proofSans.length && c.proofSans[0] === c.san && c.proof.includes(' — ')) {
      // The reply opens what is left, so it is said as theirs (OS-8 gap 7).
      return renderAskedTry({ san: c.san, line: lineShape(c.proofSans.slice(1), 'they', fenAfterSans(c.refutation?.line?.fen ?? null, c.proofSans.slice(0, 1)), 'first'), shows: c.proof.slice(c.proof.indexOf(' — ') + 3), join: 'dash' });
    }
    // The proof opens with the candidate the question already named; it is
    // said from the reply on (the one reader of the line format).
    const rest = lineAfterFirst(c.san, c.proof);
    if (rest !== c.proof) return renderAskedTry({ san: c.san, line: rest, shows: null, join: 'dash' });
    return renderAskedTry({ san: c.san, line: null, shows: openSentence(c.proof), join: 'dash' });
  }
  if (c.shortfall === 'trades-queens') {
    // THE TRADE IS A LINE, NOT A PROPERTY OF THE MOVE (hard walk 2026-10-10:
    // "Ne5 trades the queens" — Ne5 trades nothing; the queens come off later).
    // One ply long means the move itself took the last queen off — said once,
    // by its SAN at the head of the line (2026-10-30: "Qxd8? Qxd8 takes the
    // last queen off" said the move and its capture twice).
    const why = 'the queens come off — with more space or an attack going, you want them on. Every piece that comes off shrinks the edge';
    return renderAskedTry({ san: c.san, line: c.tradeSans && c.tradeSans.length > 1 ? seatedLine(c.tradeSans.slice(1), 'they') : null, shows: why, join: 'dash' });
  }
  if (c.shortfall === 'drops-material' && c.drops) {
    // HOW IT FALLS, played out: the line from their reply to the capture.
    // The piece that moved is "the bishop"; another one left behind is named
    // with its square ("Bg5+? Then they play Kxf7, and the bishop on f7 is
    // lost" — two bishops in one sentence).
    const noun = PNAME[c.drops.piece] ?? 'piece';
    return c.drops.line.length
      ? renderAskedTry({ san: c.san, line: seatedLine(c.drops.line, 'they'), shows: `the ${noun}${c.drops.moved ? '' : ` on ${c.drops.square}`} is lost`, join: 'and' })
      : renderAskedTry({ san: c.san, line: null, shows: `That drops the ${noun} on ${c.drops.square}`, join: 'dash' });
  }
  return renderAskedTry({ san: c.san, line: null, shows: null, join: 'dash', playable: true });
}

/**
 * The weighing as ordered board-true facts for voiceFacts — the tempting
 * alternatives first (each with why it falls short), then the move. The DNA
 * register turns this into the spoken discussion; this is only the facts.
 * Returns '' when there's nothing to weigh.
 */
export function deliberationFacts(
  d: Deliberation,
  said: ReadonlySet<string>,
  /** REQUIRED: does the weighing say the best line played out? No where the
   *  walked line owns it (`thinkAloud.walksBestLine`) — said once, by the walk. */
  saysBestLine: boolean,
): string {
  // Only a REAL fork is weighed out loud (the 2026-09-24 Learn tape: "h5 is
  // playable, but not as precise. g6 is playable, but not as precise. The move
  // is Rg8." on a quiet endgame move). Coin-flip alternatives are the banned
  // filler register; with none left there is no choice to narrate — silence.
  // …and only with a REASON. "g6 is playable, but not as precise" came back on
  // a real 40–150cp gap (same tape): true, and still filler — it names a move
  // and teaches nothing about it. An alternative is weighed out loud only when
  // the board says WHY it falls short: a line that proves it, a piece it drops,
  // or a gap big enough to call clearly worse.
  // "Clearly worse here" is a verdict, not a reason (rule 1, hand walk 1380:
  // "cxb3? Clearly worse here."). An alternative is ruled out loud only with
  // the line that proves it or the piece it drops.
  const reasoned = reasonedAlternatives(d, said);
  if (!d.isRealChoice || reasoned.length === 0) return '';
  // THE VERDICT CARRIES ITS REASON, or it is not said (David 2026-09-24:
  // "The move is Rxf3" alone is an order, not teaching). The weighing still
  // stands on its own — ruling the bad moves out IS the thinking out loud.
  const line = d.bestLine && saysBestLine ? ` ${openSentence(d.bestLine)}.` : '';
  const verdict = d.bestWhy ? ` The move is ${d.best.san} — it ${d.bestWhy}.${line}` : '';
  // WEIGH THE CANDIDATES BEFORE NAMING ONE (plan P2 #4): name the moves on the
  // table first, then rule the bad ones out, then conclude. Said only when a
  // conclusion follows — naming candidates and never choosing is not thinking
  // out loud. Alphabetical, so the order never telegraphs the answer.
  const opener = verdict
    ? `Candidates: ${orList([...new Set([...reasoned.map((a) => a.san), d.best.san])].sort())}. `
    : '';
  return `${opener}${reasoned.map(shortfallText).join(' ')}${verdict}`;
}

/** What a weighing says: the rule-outs always; the verdict ("The move is X —
 *  it …") and the best line only where the words say them. The held weighing
 *  (`deliberationWeighing`) says neither. */
export interface WeighingSays { verdict: boolean; bestLine: boolean }

/** What the full weighing (`deliberationFacts`) says, by the same rules. */
export function fullWeighingSays(d: Deliberation, saysBestLine: boolean): WeighingSays {
  return { verdict: !!d.bestWhy, bestLine: !!d.bestWhy && !!d.bestLine && saysBestLine };
}

/** The held weighing says the rule-outs alone — the move is kept back. */
export const HELD_WEIGHING_SAYS: WeighingSays = { verdict: false, bestLine: false };

/**
 * THE MARKS OF A WEIGHING — the squares it names and the lines it plays out —
 * from what its words SAY, so the board lights each one while it is said
 * (David 2026-11-05: "If a single square is being named it must also be
 * highlighted"; 2026-11-08: "they ALL appear AS THEY ARE STATED"). Each
 * ruled-out candidate's square, the line that proves it, the piece it drops or
 * leaves; the best move and its line only where the verdict is said. Played on
 * the board from `fen` (the position the weighing was built on), never read
 * back out of the sentence.
 *
 * ONE SOURCE FOR THE WORDS AND THE MARKS (marks sweep 2026-11-08): the marks
 * used to light the best move and draw its line whatever the words said, so
 * Learn's held weighing — "Bxh7+? That drops the queen on g4.", the move kept
 * back — lit e5 and drew Rxe5's whole line: the answer handed over on the
 * board. Each rule-out's line is a ply-by-ply line on the board (David
 * 2026-09-30); the candidate itself is a ply of it, never an arrow of advice.
 */
export function deliberationMarks(
  d: Deliberation,
  fen: string,
  said: ReadonlySet<string>,
  says: WeighingSays,
): { squares: string[]; lines: Array<{ fen: string; sans: readonly string[] }> } {
  const squares = new Set<string>();
  const lines: Array<{ fen: string; sans: readonly string[] }> = [];
  const play = (sans: readonly string[]): void => {
    let c: Chess;
    try { c = new Chess(fen); } catch { return; }
    for (const san of sans) {
      try { squares.add(c.move(san).to); } catch { return; }
    }
  };
  for (const a of reasonedAlternatives(d, said)) {
    play([a.san]);
    if (a.proofSans) play(a.proofSans);
    if (a.tradeSans) play(a.tradeSans);
    if (a.drops) squares.add(a.drops.square);
    if (a.leaves) { squares.add(a.leaves.square); squares.add(a.leaves.attackerSquare); }
    if (a.proofSans && a.proofSans.length >= 2 && a.proofSans[0] === a.san) lines.push({ fen, sans: [...a.proofSans] });
  }
  if (says.verdict) play([d.best.san]);
  if (says.bestLine && d.bestLineSans) {
    play(d.bestLineSans);
    if (d.bestLineSans.length >= 2) lines.push({ fen, sans: [...d.bestLineSans] });
  }
  return { squares: [...squares], lines };
}

/** The alternatives ruled out WITH a reason — the line that proves it or the
 *  piece it drops. The weighing speaks only these: one per loss, and a loss
 *  the student has already heard ruled out (`said`, the surface's say-once
 *  set) is not ruled out again. */
function reasonedAlternatives(d: Deliberation, said: ReadonlySet<string>): Candidate[] {
  const claimed = new Set<string>();
  return meaningfulAlternatives(d).filter((a) => {
    if (!(!!a.proof || (a.shortfall === 'drops-material' && !!a.drops) || a.shortfall === 'trades-queens')) return false;
    const claim = ruleOutClaim(a);
    if (!claim) return true;
    if (said.has(claim) || claimed.has(claim)) return false;
    claimed.add(claim);
    return true;
  });
}

/** Nothing said yet — for a weighing the student ASKED for, where every
 *  rule-out is owed whatever was said before. */
export const NOTHING_SAID: ReadonlySet<string> = new Set<string>();

/**
 * THE CLAIM A RULE-OUT MAKES — the material it loses, keyed on the square it
 * is lost on (or the mate). Learn audit 2026-10-21: "…Rf4+? Then … Qxa7 —
 * they win a pawn" and, a move later, "…Rg4? Then they answer Qxa7 — they
 * win a pawn": two candidates, one loose pawn, two turns running. Once the
 * student has heard the a7 pawn falls, a second candidate losing it teaches
 * nothing new. Null where the rule-out loses nothing countable (the
 * queen-trade principle).
 */
function ruleOutClaim(c: Candidate): string | null {
  if (c.proof && c.proofSans && c.proofSans.length > 0) {
    const last = c.proofSans[c.proofSans.length - 1].replace(/^…/, '');
    const sq = /([a-h][1-8])(?:=[QRBN])?[+#]?$/.exec(last)?.[1] ?? null;
    if (/and it's mate$/.test(c.proof)) return `rule-out:mate:${sq ?? last}`;
    return sq ? `rule-out:${sq}` : null;
  }
  if (c.shortfall === 'drops-material' && c.drops) return `rule-out:${c.drops.square}`;
  return null;
}

/** The claims of the rule-outs a weighing SAYS — the surface remembers them
 *  once spoken, so the next turn does not rule the same loss out again. */
export function ruleOutClaims(d: Deliberation, said: ReadonlySet<string>): string[] {
  if (!d.isRealChoice) return [];
  return reasonedAlternatives(d, said).flatMap((a) => { const k = ruleOutClaim(a); return k ? [k] : []; });
}

/**
 * THE WEIGHING WITH THE ANSWER HELD BACK (David 2026-10-02: "hold the move only
 * at deciding moments, and the student's next move on the board is the answer").
 * The bad moves are ruled out loud — that is the thinking — and the move that
 * holds is kept for after the student has answered on the board. Empty when
 * there is nothing reasoned to rule out.
 */
export function deliberationWeighing(d: Deliberation, said: ReadonlySet<string>): string {
  if (!d.isRealChoice) return '';
  return reasonedAlternatives(d, said).map(shortfallText).join(' ');
}

/** The held answer — the move and the reason it is the move, or null when no
 *  reason is computed (a bare "the move is X" is an order, not teaching). */
export interface HeldVerdict { san: string; why: string; line: string | null }
export function deliberationVerdict(d: Deliberation): HeldVerdict | null {
  if (!d.isRealChoice || !d.bestWhy) return null;
  return { san: d.best.san, why: d.bestWhy, line: d.bestLine ?? null };
}

/** The alternatives that are a real fork in the road — they drop material or
 *  sit a meaningful gap below the best. Coin-flip moves (inside
 *  `MEANINGFUL_DELTA_CP`) are dropped: on a quiet opening spine every reasonable
 *  move is one, and weighing them is filler. */
function meaningfulAlternatives(d: Deliberation): Candidate[] {
  return d.alternatives.filter(
    (a) => a.shortfall === 'drops-material' || a.deltaCp >= MEANINGFUL_DELTA_CP,
  );
}

/** ONE MOVE RULED OUT, AS A FACT (WO-STORY-MATRIX-01 P1-9): the candidate,
 *  why it falls short in words, the square the loss lands on, and the proof
 *  the line gives. */
export interface RuleOut {
  san: string;
  text: string;
  /** The square the loss lands on (the piece dropped, the line's last
   *  capture), or none for a principle (the queen trade). */
  squares: string[];
  /** The rule-out's claim (`ruleOutClaim`): one loss is ruled out once. */
  claim: string | null;
  /** How much worse than the best move it is, mover's seat (cp). */
  deltaCp: number;
  /** The line that proves it, or null when the board states it (a piece
   *  left hanging, the queens coming off). */
  proof: Proof | null;
}

/**
 * The moves ruled out WITH a reason, each its own fact — the weighing WITHOUT
 * the "the move is X" conclusion, so a taught line (whose move may not be the
 * engine's best, G3) can say it. Only a real fork in the road is weighed: a
 * coin-flip alternative or one with no reason is not a fact. `said` is the
 * surface's say-once set (a loss already ruled out is not ruled out again).
 */
export function ruleOuts(d: Deliberation, said: ReadonlySet<string>): RuleOut[] {
  if (!d.isRealChoice) return [];
  return reasonedAlternatives(d, said).map((c) => {
    const last = c.proofSans?.[c.proofSans.length - 1]?.replace(/^…/, '') ?? null;
    const lineSq = last ? /([a-h][1-8])(?:=[QRBN])?[+#]?$/.exec(last)?.[1] ?? null : null;
    const squares = c.drops ? [c.drops.square] : lineSq ? [lineSq] : [];
    return { san: c.san, text: shortfallText(c), squares, claim: ruleOutClaim(c), deltaCp: c.deltaCp, proof: c.refutation ?? null };
  });
}

/** Why `san` is the move, phrased to follow "it" ("…— it wins the pawn on
 *  d5"). The ONE reason computer behind "The move is X" — shared so every lane
 *  that names a move gives the same reason. Null when nothing is computable. */
/**
 * WHY THE BEST MOVE IS BEST — the ONE computer every "why is this the best
 * move" answer reads (Learn's weighing, the chat's best-move answer, the Why
 * button, the engine walk's first move). Three copies each decided this on
 * their own, so a rule fixed in one stayed broken in the others (hard walk
 * 2026-10-10: "a mating move is best for the mate" took three fixes). A
 * clause with no leading "it" ("starts a forced mate in 4 moves", "takes
 * their knight on c6"). `mateIn` is REQUIRED (null when none) and from the
 * MOVER's side, in moves: the caller must say whether the move mates.
 */
export function bestMoveReason(fenBefore: string, san: string, mover: 'w' | 'b', ctx: { mateIn: number | 'forced' | null; prevCapture: PrevCaptureContext | null }): string | null {
  // A move that starts a forced mate is best for that reason; a square beside
  // it teaches nothing. A move that mates now says so.
  if (ctx.mateIn !== null) {
    try { const c = new Chess(fenBefore); if (c.move(san) && c.isCheckmate()) return 'ends the game'; } catch { /* not legal here */ }
    if (ctx.mateIn === 'forced') return 'starts a forced mate';
    if (ctx.mateIn > 1) return `starts a forced mate in ${ctx.mateIn} moves`;
  }
  // THE TACTIC IT LANDS LEADS (merge 2026-10-10: Nc7+ forking king and rook was
  // "eyes d5", a real pin was "lines up an x-ray"): a mate, fork or pin the
  // board shows — landing-safe and winning by its own checks — is the reason.
  const tactic = describeMoveGeometry(fenBefore, san, mover === 'w' ? 'white' : 'black');
  if (tactic && /^(?:forks |pins )/.test(tactic)) return tactic;
  // A quiet move still has its job on the board (walk 2026-10-10: "best move?"
  // gave Kd3 "brings the king to d3, where it covers e4 and c4" and "why does
  // Kd3 work?" gave no reason at all — two answers, two computers).
  return moveJobWhy(fenBefore, san, mover, ctx.prevCapture)
    ?? quietPurposePhrase(fenBefore, san, mover === 'w' ? 'white' : 'black', 'mover');
}

/** THE MATE IT THREATENS — a mate in one the move creates, when it gives no
 *  check (hard-question walk 2026-10-11: Nh5 was "it lands on the h5
 *  outpost" with Qg7# threatened). Mate outranks every other reason. */
function mateThreatWhy(fenBefore: string, san: string, mover: 'w' | 'b'): string | null {
  try {
    const c = new Chess(fenBefore);
    const inCheck = c.inCheck();
    const m = c.move(san);
    if (!m || c.inCheck()) return null;
    const them: 'w' | 'b' = mover === 'w' ? 'b' : 'w';
    const before = new Set(mateThreatsAgainst(fenBefore, them).moves.map((x) => x.san));
    // A CHECK ESCAPE MAKES NO MATE THREAT IT TAKES NO PART IN (prod Learn
    // audit 2026-11-09: "it let them play king to d2, which threatens rook to
    // a8, checkmate" — Ra8# stood before …Rc1+; the check only paused it). A
    // side in check has only its escapes, so the board before cannot show the
    // mates it already threatened: a mate counts as the move's own only where
    // the move takes part in it.
    const fresh = mateThreatsAgainst(c.fen(), them).moves.filter((x) => !before.has(x.san))
      .filter((x) => !inCheck || takesPartInMate(c, m, x, them));
    // Subjectless like every other job ("it" is the caller's): the review walk
    // said "it would it threatens Qxg1#, mate" (2026-10-20) — and the SAN's
    // "#" already says checkmate, so no second "mate".
    return fresh.length ? `threatens ${fresh[0].san}` : null;
  } catch { return null; }
}

/** Does the move take part in the mate `x`: the moved piece mates, it
 *  stepped off the mating piece's line, or it now covers a square next to the
 *  mated king. `after` is the board after the move. */
function takesPartInMate(after: Chess, m: { from: string; to: string }, x: { from: string; to: string }, mated: 'w' | 'b'): boolean {
  if (x.from === m.to) return true;
  if (strictlyBetween(x.from, x.to, m.from)) return true;
  const king = after.board().flat().find((p) => p?.type === 'k' && p.color === mated)?.square;
  if (!king) return false;
  const kf = king.charCodeAt(0); const kr = Number(king[1]);
  for (let df = -1; df <= 1; df += 1) {
    for (let dr = -1; dr <= 1; dr += 1) {
      if (df === 0 && dr === 0) continue;
      const f = kf + df; const r = kr + dr;
      if (f < 97 || f > 104 || r < 1 || r > 8) continue;
      const sq = `${String.fromCharCode(f)}${r}` as Square;
      if (after.attackers(sq, mated === 'w' ? 'b' : 'w').includes(m.to as Square)) return true;
    }
  }
  return false;
}

/** `s` lies strictly between `a` and `b` on one rank, file or diagonal. */
function strictlyBetween(a: string, b: string, s: string): boolean {
  const [af, ar, bf, br, sf, sr] = [a.charCodeAt(0), Number(a[1]), b.charCodeAt(0), Number(b[1]), s.charCodeAt(0), Number(s[1])];
  const df = Math.sign(bf - af); const dr = Math.sign(br - ar);
  if (!(af === bf || ar === br || Math.abs(bf - af) === Math.abs(br - ar))) return false;
  for (let f = af + df, r = ar + dr; f !== bf || r !== br; f += df, r += dr) {
    if (f === sf && r === sr) return true;
  }
  return false;
}

/** THE KICK THAT FREES A PIN — a pawn step whose next step hits the piece
 *  pinning one of yours (David's Learn game, 2026-10-20: the move he should
 *  have played at 13, a4, was "it would grab space on the queenside"; its job
 *  was a5 against the queen on b6 that pinned his d4 pawn to his king). The
 *  one pin walker and the one prepared-kick reader (`pawnKickNext`). */
function pinKickWhy(fenBefore: string, san: string, mover: 'w' | 'b'): string | null {
  try {
    const c = new Chess(fenBefore);
    const m = c.move(san);
    if (!m || m.color !== mover) return null;
    const kick = pawnKickNext(c, m);
    const pin = kick ? kickBreaksPin(c, kick, mover) : null;
    const pinned = pin ? c.get(pin.pinned as Square) : null;
    if (!kick || !pin || !pinned) return null;
    return `prepares ${kick.next} to kick their ${PIECE_WORD[kick.target.type]} off ${kick.target.sq} and free your ${PIECE_WORD[pinned.type]} on ${pin.pinned} from the pin`;
  } catch { return null; }
}

export function moveWhy(fenBefore: string, san: string, mover: 'w' | 'b', prevCapture: PrevCaptureContext | null): string | null {
  return moveJobWhy(fenBefore, san, mover, prevCapture) ?? checkWhy(fenBefore, san);
}

/** What the move does on the board beyond the bare fact of a check — the
 *  reasons `moveWhy` reads before it falls back to "checks the king on g1".
 *  The why-best computer reads only these: a check alone says WHAT, never why
 *  the move is best (prod Review 2026-11-09, 22…Nh5: "Better was knight to
 *  e2, check: it would check your king"; `isBareJob` holds the same rule for
 *  the book move's job). */
function moveJobWhy(fenBefore: string, san: string, mover: 'w' | 'b', prevCapture: PrevCaptureContext | null): string | null {
  const first = mateThreatWhy(fenBefore, san, mover)
    ?? materialWhy(fenBefore, san, mover, prevCapture)
    ?? threatAnswerWhy(fenBefore, san, mover)
    ?? threatMadeWhy(fenBefore, san, mover)
    ?? pinKickWhy(fenBefore, san, mover);
  if (first) return first;
  // A CAPTURE SAYS WHAT IT TAKES (walk 4: "Bxc6+ — it lines up an x-ray at
  // their rook on a8", the knight it takes and the check never named). An even
  // trade is still the move's first job.
  const took = bareCaptureLead(fenBefore, san);
  if (took) {
    const extras = extraJobs(fenBefore, san);
    return extras.length ? `${took}, and it also ${andList(extras)}` : took;
  }
  // SEVERAL JOBS AT ONCE (catalogue §3; game 1, Bf4: "it develops the bishop,
  // protects the pawn and sets up a potential x-ray"): the fundamental, plus
  // the guard it adds and the x-ray it lines up.
  const strategic = strategicWhyLed(fenBefore, san, mover === 'w' ? 'white' : 'black');
  const extras = extraJobs(fenBefore, san);
  if (strategic && extras.length > 0) return `${strategic}, and it also ${andList(extras)}`;
  if (extras.length > 0) return andList(extras);
  return strategic;
}

/** "trades the bishop for the knight, with check" — what the capture a move
 *  makes leads to. Said after the move's SAN, which already says the capture
 *  ("The move is Bxc6+ — it took their knight on c6" was "bishop takes c6 — it
 *  takes their knight", David 2026-10-30), so it is the trade, the material it
 *  nets or the piece it gives (`captureLeadsTo`), never the capture again. */
export function bareCaptureLead(fen: string, san: string): string | null {
  let m;
  try { m = new Chess(fen).move(san); } catch { return null; }
  if (!m?.captured) return null;
  const leadsTo = captureLeadsTo(fen, san);
  if (!leadsTo) return null;
  const check = /[+#]$/.test(m.san) ? (m.san.endsWith('#') ? ', and it is mate' : ', with check') : '';
  return `${afterCaptureSan(leadsTo, 'verb')}${m.isEnPassant() ? ', en passant' : ''}${check}`;
}

/**
 * The jobs a move does that the fundamentals computer does not name (game 1,
 * Bf4): it adds a guard to one of your attacked pieces that was short of
 * guards, and it lines up THROUGH one piece at their queen, rook or king.
 */
function extraJobs(fen: string, san: string): string[] {
  const out: string[] = [];
  let before: Chess; let after: Chess;
  try { before = new Chess(fen); after = new Chess(fen); } catch { return out; }
  let m;
  try { m = after.move(san); } catch { return out; }
  if (!m) return out;
  const me = m.color; const them = me === 'w' ? 'b' : 'w';
  for (const cell of after.board().flat()) {
    if (!cell || cell.color !== me || cell.square === m.to || cell.type === 'k') continue;
    try {
      const hits = after.attackers(cell.square, them).length;
      const was = before.attackers(cell.square, me).length;
      const now = after.attackers(cell.square, me).length;
      if (hits > was && now > was && after.attackers(cell.square, me).includes(m.to)) {
        out.push(`protects your ${cell.type === 'p' ? 'pawn' : PIECE_WORD[cell.type]} on ${cell.square}`);
        break;
      }
    } catch { /* skip */ }
  }
  if ('bqr'.includes(m.piece)) {
    const dirs = m.piece === 'b' ? [[1, 1], [1, -1], [-1, 1], [-1, -1]] : m.piece === 'r' ? [[1, 0], [-1, 0], [0, 1], [0, -1]] : [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of dirs) {
      let x = m.to.charCodeAt(0) + dx; let y = Number(m.to[1]) + dy; let between = 0; let front = '';
      while (x >= 97 && x <= 104 && y >= 1 && y <= 8) {
        const p = after.get(`${String.fromCharCode(x)}${y}` as Square);
        if (p) {
          if (between === 0) { between = 1; front = p.color === them && p.type === 'k' ? 'king' : ''; }
          else {
            const at = `${String.fromCharCode(x)}${y}`;
            // Through THEIR king, it is a skewer (game 2, 20.Bb4+).
            if (p.color === them && front === 'king' && p.type !== 'p') out.push(`checks the king with their ${PIECE_WORD[p.type]} on ${at} standing behind it`);
            else if (p.color === them && (p.type === 'q' || p.type === 'r' || p.type === 'k')) out.push(`lines up an x-ray at their ${PIECE_WORD[p.type]} on ${at}`);
            break;
          }
        }
        x += dx; y += dy;
      }
    }
  }
  return out;
}
const PIECE_WORD: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };



/** The plain fact of a check, when nothing richer is computed — in an ending
 *  the centre reason no longer stands in for it (Rh5+ "takes aim at the
 *  center, hitting d5" was the king on d5, Learn walk 2026-10-01). */
function checkWhy(fenBefore: string, san: string): string | null {
  if (!/\+$/.test(san)) return null;
  try {
    const c = new Chess(fenBefore);
    const m = c.move(san);
    const k = c.board().flat().find((x) => x && x.type === 'k' && x.color !== m.color);
    return k ? `checks the king on ${k.square}` : null;
  } catch { return null; }
}

/**
 * THE THREAT, AND THE MOVE THAT MEETS IT (David 2026-09-27 — the corpus names
 * the threat and the answer together: "the threat is Qe7 hitting e4, so you
 * double back to f3"). The coach named the threat and stopped; when the move
 * IS the answer, its reason should say so. Two board-true shapes:
 *  - another of the mover's pieces (a minor or more) that the opponent was
 *    winning is safe after the move — a defender arrived or the attacker was
 *    blocked;
 *  - a piece pinned to the king before the move is free after it.
 * The moved piece itself is `strategicWhyLed`'s "steps out of reach", not this.
 */
export function threatAnswerWhy(fenBefore: string, san: string, mover: 'w' | 'b'): string | null {
  try {
    const board0 = new Chess(fenBefore);
    const after = new Chess(fenBefore);
    const m = after.move(san);
    if (!m) return null;
    const opp: 'w' | 'b' = mover === 'w' ? 'b' : 'w';
    const mine = board0.board().flat().flatMap((c) => (c && c.color === mover && c.type !== 'k' ? [c] : []));
    for (const c of mine) {
      if (c.square === m.from || VAL[c.type] < 3) continue;
      const still = after.get(c.square);
      if (!still || still.color !== mover) continue;
      if (legalSeeGainFor(fenBefore, c.square, opp) <= 0) continue;
      if (legalSeeGainFor(after.fen(), c.square, opp) > 0) continue;
      // TAKING THE ATTACKER IS NOT GUARDING (hand walk 1690, 2026-09-27:
      // 18.Nxf7 "guards the queen on h6" — it removed the knight that forked it).
      // Said after the move's SAN, which already says the capture: the reason
      // is what the taken piece was doing, never the capture again ("Nxf7 —
      // it takes the knight that was hitting…" was said twice, 2026-10-30).
      if (m.captured && board0.attackers(c.square, opp).includes(m.to)) {
        return `removes the ${PNAME[m.captured]} that was hitting the ${PNAME[c.type]} on ${c.square}`;
      }
      // A CHECK IS NOT A GUARD (clean-pass walk 13, SI5q0VJz 31.Rc7+: "guards
      // the knight on f3"). In check, the capture is illegal for one move only
      // — the piece hangs again after the king steps away. Safe-by-check is no
      // reason to name.
      if (!seeReadsStanding(after.fen(), c.square, opp)) continue;
      return `guards the ${PNAME[c.type]} on ${c.square}, which they were about to win`;
    }
    for (const c of mine) {
      if (c.square === m.from) continue;
      if (isPinnedPiece(board0, c.square, mover) && !isPinnedPiece(after, c.square, mover) && after.get(c.square)?.color === mover) {
        return `breaks the pin on the ${PNAME[c.type]} on ${c.square}`;
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * THE MOVE MAKES A THREAT (question walk 2026-09-27: "why did they play e5?"
 * was graded and costed but never said e5 hits the knight on f6). The moved
 * piece now attacks an enemy piece that is worth more than it, or that nothing
 * defends — the question the opponent must answer next move.
 */
export function threatMadeWhy(fenBefore: string, san: string, mover: 'w' | 'b'): string | null {
  try {
    const after = new Chess(fenBefore);
    const m = after.move(san);
    if (!m || m.captured || after.inCheck()) return null;
    const opp: 'w' | 'b' = mover === 'w' ? 'b' : 'w';
    const targets = after.board().flat()
      .flatMap((c) => (c && c.color === opp && c.type !== 'k' && c.type !== 'p' ? [c] : []))
      .filter((c) => after.attackers(c.square, mover).includes(m.to))
      .filter((c) => VAL[c.type] > VAL[m.piece] || after.attackers(c.square, opp).length === 0)
      .sort((a, b) => VAL[b.type] - VAL[a.type]);
    if (targets.length === 0) return null;
    return `attacks ${andList(targets.map((t) => `the ${PNAME[t.type]} on ${t.square}`))}`;
  } catch {
    return null;
  }
}

/**
 * The held answer in words. `now` — the student tapped "show me" before
 * moving; `found` — they played it; `missed` — they played something else and
 * nothing before this named the move. The reason always rides with the move.
 */
export function heldVerdictText(v: HeldVerdict): string {
  const line = v.line ? ` ${openSentence(v.line)}.` : '';
  return `The move is ${v.san} — it ${v.why}.${line}`;
}

/** THE HELD MOVE, FOUND — credit with its reason, the stem ROTATED (OS-11 g1:
 *  "That was the move here — it …" seven times in one game). `stem` is the
 *  per-game count of found credits (`learnMemory.nextStem`), REQUIRED so a
 *  caller cannot fall back to one stem. `fenBefore` is the board the move was
 *  played from — the stem names the move (`affirmMove`). */
export function heldFoundText(v: HeldVerdict, stem: number): string {
  return affirmMove(v.why, stem);
}

/** The mover's pawns have claimed more room behind them (`computeTerritory`). */
function moreSpace(fen: string, mover: 'w' | 'b'): boolean {
  try { return ownsMoreSpace(fen, mover); } catch { return false; }
}

/** Both queens are gone within `plies` of the line. */
/** The line, in SAN, up to the ply where no queen is left — null when the
 *  queens are still on after `plies`. */
function queensOffLine(fen: string, uci: readonly string[], plies: number): string[] | null {
  try {
    const c = new Chess(fen);
    // No queen to trade: the line takes nothing off (Alekhine walk 2026-10-19:
    // "h4 takes the last queen off" twenty moves after the queens went).
    if (!c.board().flat().some((x) => x && x.type === 'q')) return null;
    // A TRADE NEEDS A QUEEN ON EACH SIDE (Danya, how to ruin your pawn
    // structure #0: "Kf8? Then they play Bxd2 — the queens come off" with no
    // white queen on the board: Bxd2 just wins the black one).
    if (!c.board().flat().some((x) => x && x.type === 'q' && x.color === 'w') || !c.board().flat().some((x) => x && x.type === 'q' && x.color === 'b')) return null;
    const sans: string[] = [];
    let off: string[] | null = null;
    for (const u of uci.slice(0, plies)) {
      sans.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san);
      if (!c.board().flat().some((x) => x && x.type === 'q')) { off = [...sans]; break; }
    }
    if (!off) return null;
    // THE TRADE IS THE REASON ONLY WHEN IT IS A TRADE (Danya, the importance
    // of solving studies #0: "Qxb7+? Then they play Qxb7 and you answer axb7
    // — the queens come off … every piece that comes off shrinks the edge",
    // when Qxb7+ wins a knight and the line goes wrong on …gxf1=R+). Read to
    // the line's end: a promotion, or material that does not come out even,
    // is the line's real story, and the space-and-attack principle is not it.
    const before = materialBalance(fen);
    for (const u of uci.slice(off.length, LINE_END_PLIES)) {
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      if (m.promotion) return null;
    }
    if (uci.slice(0, off.length).some((u) => u.length > 4)) return null;
    return materialBalance(c.fen()) === before ? off : null;
  } catch { return null; }
}

/** How far a queen-trade line is read to see it come out even. */
const LINE_END_PLIES = 8;

/** The mover has more pieces bearing on the enemy king than defend it (`countKingAttack`). */
function attacking(fen: string, mover: 'w' | 'b'): boolean {
  try {
    const a = countKingAttack(new Chess(fen), mover);
    return !!a && a.attackers.size >= 2 && a.attackers.size > a.defenders.size;
  } catch { return false; }
}

/** MEANINGFUL_DELTA_CP, for the answer about a named move. */
const NAMED_SAME_AS_BEST_CP = MEANINGFUL_DELTA_CP;

/**
 * THE ANSWER ABOUT A MOVE THE STUDENT NAMED — the coach's own weighing, said
 * to the student who asked. The best move with its reason, or why theirs falls
 * short with the line that proves it, or "about as good" inside the coin-flip
 * band. Null when the weighing has nothing to say about it.
 */
/** Is the named move as sound as the best — within the same-as-best margin,
 *  dropping nothing? The chat says what such a move DOES (its own thought),
 *  then how it compares (`namedMoveAnswer` with `ownSaid`). */
export function namedIsSound(d: Deliberation): boolean {
  const n = d.named;
  return !!n && n.san !== d.best.san && n.deltaCp < NAMED_SAME_AS_BEST_CP && n.shortfall !== 'drops-material';
}

export function namedMoveAnswer(d: Deliberation, ask: 'why-best' | 'is-it-good', opts: { ownSaid?: boolean } = {}): string | null {
  const n = d.named;
  if (!n) return null;
  const line = d.bestLine ? ` ${openSentence(d.bestLine)}.` : '';
  const bestReason = d.bestWhy ? ` — it ${d.bestWhy}` : '';
  if (n.san === d.best.san) {
    // Asked for, so every rule-out is owed.
    const others = deliberationWeighing(d, NOTHING_SAID);
    // THE DEFENCE, NAMED (hard walk 2026-10-10: "why does Ng5 work — what's
    // their best defence?" got the line with the defence buried in it). When
    // the move's own line proves, their best reply is said as the defence and
    // the rest of the line as what it cannot stop.
    const sans = d.bestLineSans ?? [];
    if (d.bestLine && d.bestReply && sans.length >= 3) {
      const tail = d.bestLine.replace(/^.*? — /, '');
      return `${n.san} is the best move here${bestReason}. Their best defence is ${d.bestReply}, and then ${lineShape(sans.slice(2), 'you', fenAfterSans(d.bestLineProof?.line?.fen ?? null, sans.slice(0, 2)), 'first')} — ${tail}.${others ? ` ${others}` : ''}`;
    }
    // No countable proof: the engine's reply is still the answer to "what's
    // their best defence?" (hard walk 2026-10-10, a pawn ending — Kd3 with
    // nothing said about …Kd6).
    const reply = !d.bestLine && d.bestReply ? ` Their best reply is ${d.bestReply}.` : '';
    return `${n.san} is the best move here${bestReason}.${line}${reply}${others ? ` ${others}` : ''}`;
  }
  if (n.deltaCp < NAMED_SAME_AS_BEST_CP && n.shortfall !== 'drops-material') {
    // Each move carries its own reason: the student's move first, then the
    // engine's alternative with its reason, never one reason across both.
    // Said already when the move's own thought leads the answer.
    const own = d.namedWhy && !opts.ownSaid ? ` — it ${d.namedWhy}` : '';
    const alt = d.bestWhy ? ` ${d.best.san} is the engine's choice${bestReason}.` : ` The engine slightly prefers ${d.best.san}.`;
    // "Fine" is a verdict on the position, not only on the gap (walk 4:
    // "castling is fine" with the b5 bishop hanging and the game lost). When
    // the move leaves a piece under fire, say so; when the position is bad
    // either way, say it holds up as well as the engine's move — not "fine".
    const leaves = n.leaves
      ? ` It leaves your ${PIECE_WORD[n.leaves.piece] ?? 'piece'} on ${n.leaves.square} under fire from their ${PIECE_WORD[n.leaves.attacker] ?? 'piece'} on ${n.leaves.attackerSquare}.`
      : '';
    const verdict = n.evalCp <= -200 ? 'holds up about as well as anything here' : 'is fine';
    return `${n.san} ${verdict}${own}.${leaves}${alt}`;
  }
  const lead = ask === 'why-best' ? `${n.san} isn't the best move here. ` : '';
  const subject = lead ? 'It' : n.san;
  let why: string;
  let namesBest = false;
  if (n.proof || (n.shortfall === 'drops-material' && n.drops)) {
    why = shortfallText(n);
  } else if (n.shortfall === 'clearly-worse') {
    const leaves = n.leaves
      ? ` It leaves your ${PIECE_WORD[n.leaves.piece] ?? 'piece'} on ${n.leaves.square} under fire from their ${PIECE_WORD[n.leaves.attacker] ?? 'piece'} on ${n.leaves.attackerSquare}.`
      : '';
    why = `${subject} is clearly worse than ${d.best.san}${d.bestWhy ? `, which ${d.bestWhy}` : ''}.${leaves}${d.bestWhy ? line : ''}`;
    namesBest = true;
  } else {
    why = `${subject} is playable, but ${d.best.san} is more accurate${d.bestWhy ? ` — it ${d.bestWhy}` : ''}.${d.bestWhy ? line : ''}`;
    namesBest = true;
  }
  // The better move is named WITH its reason, or attributed — never a bare
  // "The move is X" (an order, not teaching).
  const verdict = namesBest ? ''
    : d.bestWhy ? ` The move is ${d.best.san}${bestReason}.${line}` : ` The engine prefers ${d.best.san}.${line}`;
  return `${lead}${why}${verdict}`;
}

/**
 * THE LINES AN ANSWER SAID, as lines the board can play (WO-CHAT-01: "show me"
 * found nothing after the coach had just recited a mate). Only a line whose
 * words are in `text` is returned — no marks without words — and each comes
 * from the moves the proof computer kept, never read back out of the prose.
 */
export function spokenLines(d: Deliberation, fenBefore: string, text: string): WalkableLine[] {
  const out: WalkableLine[] = [];
  const add = (said: string | null | undefined, sans: readonly string[] | null | undefined): void => {
    if (!said || !sans?.length) return;
    // A rule-out says the candidate as a question and the rest after "Then"
    // ("Qf7+? Then Kxf7 — they win a queen"), so its words are the proof
    // without its first move.
    const rest = said.replace(/^\S+(?:, | and )/, '');
    if (!text.includes(said) && !(rest !== said && text.includes(rest))) return;
    const w = walkableLine(fenBefore, sans, sans[0]);
    if (w && !out.some((o) => o.plies.map((p) => p.san).join(' ') === w.plies.map((p) => p.san).join(' '))) out.push(w);
  };
  add(d.bestLine, d.bestLineSans);
  // The engine's reply, when that is what was said ("Their best reply is Kd6").
  // The proof said with its defence named ("Their best defence is …Be8, and
  // then …") is the same line.
  if (d.bestReply && d.bestLineSans?.length && text.includes(`Their best defence is ${d.bestReply}, and then`)) {
    const w = walkableLine(fenBefore, d.bestLineSans, d.best.san);
    if (w && !out.some((o) => o.plies.map((p) => p.san).join(' ') === w.plies.map((p) => p.san).join(' '))) out.push(w);
  }
  if (d.bestReply && text.includes(`Their best reply is ${d.bestReply}`)) {
    const w = walkableLine(fenBefore, [d.best.san, d.bestReply.replace(/^…/, '')], d.best.san);
    if (w && !out.some((o) => o.plies.map((p) => p.san).join(' ') === w.plies.map((p) => p.san).join(' '))) out.push(w);
  }
  for (const c of [d.named, ...d.alternatives]) if (c) add(c.proof, c.proofSans);
  return out;
}
