// WHAT A MOVE STOPS (gap B2, David 2026-11-12: "I want the gap filled").
// Theory says it constantly — "controlling g4, so …Bg4 cannot pin", "stops
// …Bb4", "rules out Bb5+". Computed, never read: the opponent's useful moves
// on the board before the move (a pin, a kick, a fork — `theirWantedMoves` —
// and a check that lands safely) that no longer work after it. A stop that
// only moves the threatened piece out of the way is that piece's rescue, said
// by the move's job, so it is not a stop here.
//
// Pure (chess.js + the SEE reader). Both seats.
import { Chess, type Color, type Square } from 'chess.js';
import { theirWantedMoves } from './prophylaxis';
import { sideToMoveAs, mateThreatsAgainst, mustDefendPieces } from './threatOut';
import { legalSeeGainFor, asIfToMove } from './positionReadingService';
import type { AnalysisLine } from '../types';
import { PIECE_NAMES } from '../types/tacticTypes';
import { seatPieceWords } from './pieceRef';
import { isOutpost, noPawnCanChallenge } from './outpost';
import { MATERIAL_VALUE } from './pieceValues';

export interface MoveStop {
  /** `square`: a development square taken from their knight. `break`: their
   *  masters' pawn break, which would now lose material. */
  kind: 'pin' | 'kick' | 'fork' | 'check' | 'square' | 'break' | 'mate' | 'attack' | 'landing' | 'capture' | 'push' | 'indirect';
  /** Their move it stops, as they would have played it (SAN). */
  san: string;
  /** "would pin your knight on c3 against your queen" — from the mover's seat. */
  would: string;
  /** What the move does, said after the move: "stops …Bg4, which would pin
   *  your knight on f3 against your queen on d1". */
  clause: string;
  squares: string[];
}

const NAME = PIECE_NAMES as Readonly<Record<string, string>>;

interface WinningCheck { san: string; from: Square; to: Square; hit: { square: Square; piece: string } }

/** Their checks that land safely on `fen` (they to move via a pass) AND win
 *  something: once the king steps aside, the checking piece takes a piece of
 *  `me`'s that the trade on its square loses. A check that only checks is
 *  answered by a block or a king step and stops nothing worth teaching (Nc3
 *  against an early queen led with "it stops …Qe4+" over "develops with
 *  tempo, hitting the queen" — 2026-11-12). */
function winningChecks(fen: string, me: Color): WinningCheck[] {
  const them: Color = me === 'w' ? 'b' : 'w';
  const f = sideToMoveAs(fen, them);
  if (!f) return [];
  let b: Chess;
  try { b = new Chess(f); } catch { return []; }
  if (b.inCheck()) return [];
  const out: WinningCheck[] = [];
  for (const m of b.moves({ verbose: true })) {
    if (!m.san.includes('+') || m.captured || m.piece === 'p') continue;
    b.move(m);
    let hit: WinningCheck['hit'] | null = null;
    if (legalSeeGainFor(b.fen(), m.to, me) <= 0) {
      // Every answer to the check leaves the checking piece a capture that
      // wins (a fork of the king and a unit): read over the real replies — a
      // board with them to move again while in check is no legal position
      // (Nd2NeAbF3k8#232: …Qe3+ forks the king and the e5 pawn).
      const replies = b.moves({ verbose: true });
      let all = replies.length > 0;
      for (const r of replies) {
        b.move(r);
        let got: WinningCheck['hit'] | null = null;
        if (r.to !== m.to) {
          for (const x of b.moves({ square: m.to, verbose: true })) {
            if (!x.captured || x.captured === 'k') continue;
            if (legalSeeGainFor(b.fen(), x.to, them) > 0) { got = { square: x.to, piece: x.captured }; break; }
          }
        }
        b.undo();
        if (!got) { all = false; break; }
        hit ??= got;
      }
      if (!all) hit = null;
    }
    b.undo();
    if (hit) out.push({ san: m.san, from: m.from, to: m.to, hit });
  }
  return out;
}

function boardIsCheck(fen: string): boolean {
  try { return new Chess(fen).inCheck(); } catch { return true; }
}

/** The move from→to, played on `fen` (its side to move), mates. */
function stillMates(fen: string, from: string, to: string): boolean {
  try {
    const b = new Chess(fen);
    b.move({ from, to, promotion: 'q' });
    return b.isCheckmate();
  } catch { return false; }
}

/** The square `vacated` the king now steps to when their move from→to gives
 *  check on `fen` (the escape the move made), or null. */
function escapeAfter(fen: string, from: string, to: string, vacated: string): string | null {
  try {
    const b = new Chess(fen);
    b.move({ from, to, promotion: 'q' });
    if (!b.inCheck()) return null;
    return b.moves({ verbose: true }).some((x) => x.piece === 'k' && x.to === vacated) ? vacated : null;
  } catch { return null; }
}

/** THE INDIRECT ANSWER to their move `from`→`to` on `fen` (them to move): once
 *  it is played, a check of the mover's after which, whatever they answer, the
 *  piece that came to `to` is taken and nothing wins the taker back. Proven on
 *  the board against every answer to the check (chess.js + the SEE reader).
 *  Null when there is none. */
function checkThenTakes(fen: string, from: string, to: string, me: Color): { theirs: string; check: string; take: string } | null {
  const them: Color = me === 'w' ? 'b' : 'w';
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  if (b.turn() !== them) return null;
  let theirs: string;
  try { theirs = b.move({ from, to }).san; } catch { return null; }
  for (const chk of b.moves({ verbose: true }).filter((x) => x.san.includes('+'))) {
    const c = new Chess(b.fen());
    c.move(chk.san);
    const answers = c.moves({ verbose: true });
    if (answers.length === 0) continue; // mate is another computer's line
    let take: string | null = null;
    let every = true;
    for (const ans of answers) {
      const d = new Chess(c.fen());
      d.move(ans.san);
      const x = d.moves({ verbose: true }).find((y) => y.to === to && !!y.captured && (() => {
        const e = new Chess(d.fen());
        e.move(y.san);
        return legalSeeGainFor(e.fen(), to as Square, them) <= 0;
      })());
      if (!x) { every = false; break; }
      if (take === null) take = x.san.replace(/[+#]/g, '');
      else if (take !== x.san.replace(/[+#]/g, '')) take = '';
    }
    if (!every || take === null) continue;
    return { theirs, check: chk.san, take };
  }
  return null;
}

/** The opponent's ideas the move `san` on `fenBefore` takes away. `mine`:
 *  the student moved (words in the student's seat). */
export function moveStops(fenBefore: string, san: string, mine: boolean): MoveStop[] {
  let me: Color;
  let fenAfter: string;
  let moved: { from: string; to: string };
  try { const c = new Chess(fenBefore); me = c.turn(); const mv = c.move(san); moved = { from: mv.from, to: mv.to }; fenAfter = c.fen(); } catch { return []; }
  const own = mine ? 'your' : 'their';
  const dot = (s: string): string => (me === 'w' ? `…${s}` : s);
  const out: MoveStop[] = [];
  const after = theirWantedMoves(fenAfter, me);
  const still = (from: string, to: string): boolean => after.some((w) => w.from === from && w.to === to);
  const pawnHits = (fen: string, sq: string): Square[] => {
    try { const b = new Chess(fen); return b.attackers(sq as Square, me).filter((f) => b.get(f)?.type === 'p'); } catch { return []; }
  };
  for (const w of theirWantedMoves(fenBefore, me)) {
    if (still(w.from, w.to)) {
      // STILL THERE, BUT NOW MET BY A PAWN (his "d6 ensures White can't kick
      // the knight with e5"): the kick or pin lands on a square one of the
      // mover's pawns now takes on, so it is a trade, not a free tempo.
      const was = pawnHits(fenBefore, w.to);
      const taker = pawnHits(fenAfter, w.to).find((f) => !was.includes(f));
      if (!taker || w.hit.some((h) => h.square === moved.from)) continue;
      const [v0] = w.hit;
      const answer = `${me === 'b' ? '…' : ''}${taker[0]}x${w.to}`;
      const piece0 = seatPieceWords(fenBefore, v0.square, own, `${own} ${NAME[v0.piece] ?? 'piece'} on ${v0.square}`);
      const act = w.kind === 'pin' ? `pin ${piece0}` : w.kind === 'fork' ? 'fork your pieces' : `kick ${piece0}`;
      const act2 = mine ? act : act.replace('your pieces', 'their pieces');
      out.push({ kind: w.kind, san: dot(w.san), would: `would ${act2}, but ${answer} now answers it`, clause: `means ${answer} now answers ${dot(w.san)}, which would ${act2}`, squares: [w.to, taker, v0.square] });
      continue;
    }
    // The threatened piece walked away: its rescue, not a stop.
    if (w.hit.some((h) => h.square === moved.from)) continue;
    const [v, ...rest] = w.hit;
    const piece = (h: { square: string; piece: string }): string => seatPieceWords(fenBefore, h.square, own, `${own} ${NAME[h.piece] ?? 'piece'} on ${h.square}`);
    const would = w.kind === 'pin' ? `would pin ${piece(v)}${rest[0] ? ` against ${piece(rest[0])}` : ''}`
      : w.kind === 'fork' ? `would fork ${[v, ...rest].map(piece).join(' and ')}`
        : `would hit ${piece(v)}`;
    // THE MOVE STANDS ON THE SQUARE THEIR MOVE WANTED: it keeps their piece
    // off it ("Your …d5 keeps their pawn off d5, where it would hit your
    // knight on c6"), never "Your d5 stops d5" (How-to-think probe 2026-11-17).
    let mover: string | null = null;
    try { mover = NAME[new Chess(fenBefore).get(w.from)?.type ?? ''] ?? null; } catch { mover = null; }
    const clause = w.to === moved.to && mover
      ? `keeps ${mine ? 'their' : 'your'} ${mover} off ${w.to}, where it ${would}`
      : `stops ${dot(w.san)}, which ${would}`;
    out.push({ kind: w.kind, san: dot(w.san), would, clause, squares: [w.to, ...w.hit.map((h) => h.square)] });
  }
  // THEIR MATE, STOPPED (Danya, how to play a brilliancy #2: "Rfd1 opens an
  // escape square for the king" — …Qh2 was mate with the rook on f1). Their
  // mate in one before the move (the turn handed over) that does not mate
  // after it. A check of the mover's is not a stop: the mate comes back once
  // the check is answered. Said with the square the king can now step to
  // when the move made one.
  if (!boardIsCheck(fenAfter)) {
    for (const m of mateThreatsAgainst(fenBefore, me).moves) {
      if (stillMates(fenAfter, m.from, m.to)) continue;
      const plain = m.san.replace(/#$/, '');
      const flight = escapeAfter(fenAfter, m.from, m.to, moved.from);
      const kingWords = mine ? 'your king' : 'their king';
      const would = flight ? `would be mate, and now ${kingWords} has ${flight}` : 'would be mate';
      out.push({ kind: 'mate', san: dot(plain), would, clause: `stops ${dot(plain)}, which ${would}`, squares: [m.to, ...(flight ? [flight] : [])] });
    }
  }
  const checksAfter = winningChecks(fenAfter, me);
  for (const c of winningChecks(fenBefore, me)) {
    if (checksAfter.some((x) => x.from === c.from && x.to === c.to)) continue;
    if (out.some((o) => o.san === dot(c.san))) continue;
    const would = `would give check from ${c.to} and win ${own} ${NAME[c.hit.piece] ?? 'piece'} on ${c.hit.square}`;
    out.push({ kind: 'check', san: dot(c.san), would, clause: `stops ${dot(c.san)}, which ${would}`, squares: [c.to, c.hit.square] });
  }
  // THEIR ATTACK ON A UNIT, STOPPED (his "Be7 stops Ng5 hitting f7"): a
  // quiet knight, bishop or queen move of theirs that landed safely before
  // the move and left a unit of the mover's to be won (the one must-defend
  // read), and that now lands on a square it loses material on.
  {
    const asThem = (fen: string): string | null => sideToMoveAs(fen, me === 'w' ? 'b' : 'w');
    const fb = asThem(fenBefore); const fa = asThem(fenAfter);
    let quiet = true;
    try { quiet = !new Chess(fenBefore).move(san).captured; } catch { quiet = false; }
    const kingSq = new Chess(fenBefore).board().flat().find((c) => c && c.type === 'k' && c.color === me)?.square ?? null;
    const nearKing = (sq: string): boolean => !!kingSq && Math.max(Math.abs(sq.charCodeAt(0) - kingSq.charCodeAt(0)), Math.abs(Number(sq[1]) - Number(kingSq[1]))) <= 1;
    if (quiet && fb && fa && !boardIsCheck(fenAfter)) {
      const hangBefore = new Set(mustDefendPieces(fenBefore, me).map((h) => h.square));
      const bb = new Chess(fb);
      for (const x of bb.moves({ verbose: true })) {
        if (!['n', 'b', 'q'].includes(x.piece) || x.captured || x.san.includes('+')) continue;
        if (out.some((o) => o.san === dot(x.san))) continue;
        const land = new Chess(fb); land.move({ from: x.from, to: x.to });
        if (legalSeeGainFor(land.fen(), x.to as Square, me) > 0) continue;
        const hit = mustDefendPieces(land.fen(), me).find((h) => !hangBefore.has(h.square) && land.attackers(h.square as Square, me === 'w' ? 'b' : 'w').includes(x.to as Square)
          && (h.piece !== 'p' || nearKing(h.square)));
        if (!hit) continue;
        // after the move: illegal, or it now loses material where it lands
        let stopped = false;
        try {
          const nb = new Chess(fa); nb.move({ from: x.from, to: x.to });
          stopped = legalSeeGainFor(nb.fen(), x.to as Square, me) > 0;
        } catch { stopped = true; }
        // …or it still lands, but the unit is no longer to be won there,
        // because the piece that moved now guards it (his "if the knight goes
        // to d2, White walks into …Qd7": Ng1 is the move that covers h3).
        let guardedBy: string | null = null;
        if (!stopped) {
          try {
            const nb = new Chess(fa); nb.move({ from: x.from, to: x.to });
            const still = mustDefendPieces(nb.fen(), me).some((h2) => h2.square === hit.square);
            const guards = nb.attackers(hit.square as Square, me).includes(moved.to as Square);
            const did = new Chess(fb).attackers(hit.square as Square, me).includes(moved.from as Square);
            if (!still && guards && !did) guardedBy = NAME[nb.get(moved.to as Square)?.type ?? ''] ?? null;
          } catch { guardedBy = null; }
        }
        if (!stopped && !guardedBy) continue;
        // A knight that lands there also eyes a hole in the mover's camp (video
        // 4: Ng5 hits the rook on f7, and from g5 it eyes e6, which no pawn of
        // Black's can cover).
        const holes = x.piece === 'n' ? knightHoles(fb, x.to, me) : [];
        const would = `would hit ${own} ${NAME[hit.piece] ?? 'piece'} on ${hit.square}${holes.length ? ` and eye ${holes.length === 1 ? `${holes[0]}, a hole` : `${holes.slice(0, -1).join(', ')} and ${holes[holes.length - 1]}, holes`} no pawn of ${mine ? 'yours' : 'theirs'} can cover` : ''}`;
        out.push({ kind: 'attack', san: dot(x.san), would, clause: guardedBy ? `stops ${dot(x.san)}, which ${would}: from ${moved.to} ${own} ${guardedBy} guards it` : `stops ${dot(x.san)}, which ${would}`, squares: guardedBy ? [x.to, hit.square, moved.to] : [x.to, hit.square] });
        break;
      }
    }
  }
  // A SQUARE TAKEN FROM THEIR PIECE (Danya gold, move-purpose: "h5 stops
  // Ng4 and kills all counterplay", "…Nd7 before …Nf6 so White cannot play
  // Ne5"): a quiet knight, bishop or queen move of theirs that landed safely
  // on an active square before the move (`activeLanding`: it hit a bigger or
  // loose unit, came near the king, or sat on an outpost) and now loses
  // material there, because the moved unit now covers the square.
  {
    const fb = sideToMoveAs(fenBefore, them0(me));
    const fa = sideToMoveAs(fenAfter, them0(me));
    let quiet = true;
    try { quiet = !new Chess(fenBefore).move(san).captured; } catch { quiet = false; }
    if (quiet && fb && fa && !boardIsCheck(fenAfter)) {
      const seen = new Set<string>();
      for (const x of new Chess(fb).moves({ verbose: true })) {
        if (!['n', 'b', 'q'].includes(x.piece) || x.captured || x.san.includes('+')) continue;
        if (x.to === moved.to || seen.has(x.to + x.from) || out.some((o) => o.san === dot(x.san))) continue;
        const was = activeLanding(fenBefore, x.from, x.to);
        if (!was || (typeof was.hit === 'object' && was.hit.square === moved.from)) continue;
        let denied = false;
        try {
          const nb = new Chess(fa); nb.move({ from: x.from, to: x.to });
          denied = legalSeeGainFor(nb.fen(), x.to as Square, me) > 0 && nb.attackers(x.to as Square, me).includes(moved.to as Square);
        } catch { denied = false; }
        if (!denied) continue;
        seen.add(x.to + x.from);
        const theirs = mine ? 'their' : 'your';
        const lander = `${theirs} ${NAME[x.piece] ?? 'piece'} on ${x.from}`;
        const would = landingWords(was, mine);
        out.push({ kind: 'landing', san: dot(x.san), would: `would put ${lander} on ${x.to}, where it ${would}`, clause: `takes ${x.to} from ${lander}, where it ${would}`, squares: [x.to, x.from, ...(typeof was.hit === 'object' ? [was.hit.square] : was.hit === 'king' ? [was.king] : [])] });
      }
    }
  }
  // THEIR CAPTURE, STOPPED WITHOUT TOUCHING THE TARGET (his "Bb5 is
  // prophylaxis against …fxe5"): a capture of theirs that wins material
  // before the move (the legal exchange) and wins nothing after it, where the
  // move neither moved the target nor attacks its square: it pinned, blocked
  // or tied a piece of the exchange instead.
  {
    const fb = sideToMoveAs(fenBefore, them0(me));
    const fa = sideToMoveAs(fenAfter, them0(me));
    if (fb && fa && !boardIsCheck(fenAfter)) {
      const seenSq = new Set<string>();
      const V: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 99 };
      const caps = new Chess(fb).moves({ verbose: true }).filter((y) => y.captured).sort((a, b) => V[a.piece] - V[b.piece]);
      for (const x of caps) {
        if (x.to === moved.from || x.to === moved.to || seenSq.has(x.to)) continue;
        if (out.some((o) => o.san === dot(x.san))) continue;
        if (legalSeeGainFor(fenBefore, x.to as Square, them0(me)) < 1) continue;
        const nb = new Chess(fa);
        if (nb.attackers(x.to as Square, me).includes(moved.to as Square)) continue;
        if (legalSeeGainFor(fenAfter, x.to as Square, them0(me)) >= 1) continue;
        // The move did it: it now hits one of their pieces that took part in
        // the exchange on that square (the pin of a recapturer, Bb5 on c6) —
        // never a stop that happened by accident elsewhere on the board.
        const pb = new Chess(fb);
        if (!pb.attackers(x.to as Square, them0(me)).some((s2) => nb.attackers(s2, me).includes(moved.to as Square))) continue;
        seenSq.add(x.to);
        const victim = new Chess(fenBefore).get(x.to as Square);
        const would = `would win ${own} ${NAME[victim?.type ?? ''] ?? 'piece'} on ${x.to}`;
        out.push({ kind: 'capture', san: dot(x.san), would, clause: `stops ${dot(x.san)}, which ${would}`, squares: [x.to, x.from] });
      }
    }
  }
  // A SQUARE TAKEN FROM THEIR KNIGHT ("e5 prevents Nf6", "takes c6 away from
  // the knight"): a knight still at home, its natural square now hit by the
  // mover's pawn and not before. Only a pawn move takes a square for good.
  const them: Color = me === 'w' ? 'b' : 'w';
  const boardBefore = new Chess(fenBefore);
  const boardNow = new Chess(fenAfter);
  // The pawn must stay where it went: one they win straight back (dxe4, Nxe4)
  // takes no square for good.
  if (boardBefore.get(moved.from as Square)?.type === 'p' && legalSeeGainFor(fenAfter, moved.to as Square, them) <= 0) {
    for (const [home, sq] of KNIGHT_SQUARES[them]) {
      const k = boardNow.get(home as Square);
      if (!k || k.type !== 'n' || k.color !== them) continue;
      const on = boardNow.get(sq as Square);
      if (on && on.color === them) continue;
      if (pawnHits(fenBefore, sq).length > 0 || pawnHits(fenAfter, sq).length === 0) continue;
      const theirs = mine ? 'their' : 'your';
      out.push({ kind: 'square', san: dot(`N${sq}`), would: `takes ${sq} away from ${theirs} knight on ${home}`, clause: `takes ${sq} away from ${theirs} knight on ${home}`, squares: [sq, home] });
    }
  }
  // A DEVELOPING SQUARE TAKEN FROM THEIR MINOR AT HOME (video 4: …Qd6 keeps
  // the bishop on c1 off f4, where …Rxf4 Nxf4 …Qxf4 now wins material): a
  // knight or bishop of theirs still on its starting square could step safely
  // to a square in its third rank or beyond before the move; after it, that
  // square loses material, and the moved unit is one of the attackers.
  {
    const fb = sideToMoveAs(fenBefore, them);
    const fa = sideToMoveAs(fenAfter, them);
    let quiet = true;
    try { quiet = !new Chess(fenBefore).move(san).captured; } catch { quiet = false; }
    // A pawn's cover is the knight-square block's job above; this is a piece's.
    const pieceMoved = boardBefore.get(moved.from as Square)?.type !== 'p';
    if (quiet && pieceMoved && fb && fa && !boardIsCheck(fenAfter)) {
      const homes: Record<string, string[]> = them === 'w' ? { n: ['b1', 'g1'], b: ['c1', 'f1'] } : { n: ['b8', 'g8'], b: ['c8', 'f8'] };
      for (const x of new Chess(fb).moves({ verbose: true })) {
        if ((x.piece !== 'n' && x.piece !== 'b') || !homes[x.piece].includes(x.from) || x.captured || x.san.includes('+')) continue;
        const rel = them === 'w' ? Number(x.to[1]) : 9 - Number(x.to[1]);
        if (rel < 3 || out.some((o) => o.san === dot(x.san))) continue;
        let safeBefore = false; let lost = false; let hitters: Square[] = [];
        try {
          const nb = new Chess(fb); nb.move({ from: x.from, to: x.to });
          safeBefore = legalSeeGainFor(nb.fen(), x.to as Square, me) <= 0;
          const na = new Chess(fa); na.move({ from: x.from, to: x.to });
          const asMe = sideToMoveAs(na.fen(), me);
          if (asMe) {
            hitters = new Chess(asMe).attackers(x.to as Square, me);
            lost = legalSeeGainFor(na.fen(), x.to as Square, me) > 0 && hitters.includes(moved.to as Square);
          }
        } catch { lost = false; }
        if (!safeBefore || !lost) continue;
        const theirs = mine ? 'their' : 'your';
        const ownWho = mine ? 'your' : 'their';
        const by = hitters.map((h) => `${ownWho} ${NAME[boardNow.get(h)?.type ?? ''] ?? 'piece'} on ${h}`);
        const nm = NAME[x.piece] ?? 'piece';
        out.push({ kind: 'square', san: dot(x.san), would: `would put ${theirs} ${nm} on ${x.to}, where it now loses material`, clause: `takes ${x.to} from ${theirs} ${nm} on ${x.from}: ${dot(x.san)} would now lose material to ${by.length === 1 ? by[0] : `${by.slice(0, -1).join(', ')} and ${by[by.length - 1]}`}`, squares: [x.to, x.from, ...hitters] });
      }
    }
  }
  // A THREAT ANSWERED INDIRECTLY (mirror -FRuDd_oXz4 #330, "Re6 uses indirect
  // defence"): a move of theirs that lands safely and hits a piece of the
  // mover's worth more than the piece that moves. The piece hit is neither
  // moved nor given a new guard, the threat is still on the board, yet it now
  // runs into a check after which the piece that made it is taken, whatever
  // they answer — and that answer was not there before the move.
  const themFen = sideToMoveAs(fenAfter, them);
  const themBefore = sideToMoveAs(fenBefore, them);
  if (themFen && themBefore) {
    const guardsOf = (b: Chess, sq: string): number => b.attackers(sq as Square, me).length;
    let handed: Chess | null;
    try { handed = new Chess(themFen); } catch { handed = null; }
    for (const t of handed ? handed.moves({ verbose: true }) : []) {
      if (t.captured || t.promotion || t.san.includes('+') || t.san.includes('#')) continue;
      const afterT = new Chess(themFen);
      afterT.move(t.san);
      const hitNow = (sq: Square): boolean => afterT.attackers(sq, them).includes(t.to);
      const hitBefore = (sq: Square): boolean => handed!.attackers(sq, them).includes(t.from);
      const victims: Array<{ square: Square; piece: string }> = [];
      for (const row of afterT.board()) for (const cell of row) {
        if (!cell || cell.color !== me || cell.type === 'p' || cell.type === 'k') continue;
        if ((MATERIAL_VALUE[cell.type] ?? 0) <= (MATERIAL_VALUE[t.piece] ?? 0)) continue;
        if (hitNow(cell.square) && !hitBefore(cell.square)) victims.push({ square: cell.square, piece: cell.type });
      }
      if (victims.length === 0 || victims.some((v) => v.square === moved.to)) continue;
      // It lands safely: taking it on the spot wins nothing.
      if (legalSeeGainFor(afterT.fen(), t.to, me) > 0) continue;
      // The same threat stood before the move, and no victim got a new guard.
      let was: Chess;
      try { was = new Chess(themBefore); } catch { continue; }
      if (!was.moves({ verbose: true }).some((x) => x.from === t.from && x.to === t.to)) continue;
      if (victims.some((v) => guardsOf(boardNow, v.square) > guardsOf(boardBefore, v.square))) continue;
      const now = checkThenTakes(themFen, t.from, t.to, me);
      if (!now || checkThenTakes(themBefore, t.from, t.to, me)) continue;
      const [vi] = victims;
      const said = victims.map((v, k) => seatPieceWords(fenBefore, v.square, own, `${own} ${NAME[v.piece] ?? 'piece'} on ${v.square}`).replace(k > 0 ? new RegExp(`^${own} `) : /^$/, ''));
      const pieceI = said.length === 1 ? said[0] : `${said.slice(0, -1).join(', ')} and ${said[said.length - 1]}`;
      const untouched = victims.length === 1 ? `the ${NAME[vi.piece] ?? 'piece'} is not moved and gets no new guard` : victims.length === 2 ? 'neither is moved or given a new guard' : 'none of them is moved or given a new guard';
      const mineDot = (s2: string): string => (me === 'b' ? `…${s2}` : s2);
      const takes = now.take ? `${mineDot(now.take)} takes the ${NAME[t.piece] ?? 'piece'} that made the threat` : `the ${NAME[t.piece] ?? 'piece'} on ${t.to} is taken next`;
      const how = `${mineDot(now.check)} is check, and whatever ${mine ? 'they' : 'you'} answer, ${takes}`;
      out.push({ kind: 'indirect', san: dot(t.san), would: `would hit ${pieceI}, but now ${how}`, clause: `defends ${pieceI} indirectly: ${untouched}, but after ${dot(t.san)}, ${how}`, squares: [t.to, ...victims.map((v) => v.square), moved.to] });
      break;
    }
  }
  return out;
}

/** The squares a knight on `to` jumps to that are holes in `me`'s half: empty
 *  or held by `me`, and no pawn of `me` can ever cover them. */
function knightHoles(fen: string, to: string, me: Color): string[] {
  const b = new Chess(fen);
  const out: string[] = [];
  const f = to.charCodeAt(0) - 97; const r = Number(to[1]);
  for (const [dx, dy] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
    const x = f + dx; const y = r + dy;
    if (x < 0 || x > 7 || y < 1 || y > 8) continue;
    const sq = `${String.fromCharCode(97 + x)}${y}`;
    const rel = me === 'w' ? y : 9 - y;
    if (rel < 3 || rel > 4) continue;
    const p = b.get(sq as Square);
    if (p && p.color !== me) continue;
    if (noPawnCanChallenge(b, sq, them0(me))) out.push(sq);
  }
  return out.sort();
}

function them0(c: Color): Color { return c === 'w' ? 'b' : 'w'; }

/** What a piece landing on a square would do there. */
export interface ActiveLanding {
  /** A unit it hits (bigger than it, or loose), the king it comes near, or an outpost. */
  hit: { square: string; piece: string } | 'king' | 'outpost';
  /** The king it comes near ('king'). */
  king: string;
}

/** WHERE A PIECE WANTS TO GO (one predicate, read by `moveStops` — a square
 *  the move takes away — and by `whyNotMove` — a square a try hands over):
 *  the knight, bishop, rook or queen on `from` (either side; it moves as if on
 *  turn) lands on `to` safely and, there, hits a unit of the other side worth
 *  more than it or left loose, comes within two squares of the other king,
 *  or stands on an outpost in the other side's half. Null otherwise. */
export function activeLanding(fen: string, from: string, to: string): ActiveLanding | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const p = b.get(from as Square);
  if (!p || !['n', 'b', 'r', 'q'].includes(p.type)) return null;
  const side = p.color; const other = them0(side);
  const rel = side === 'w' ? Number(to[1]) : 9 - Number(to[1]);
  // A rook works down a file from its own back ranks; the minors and the
  // queen are active only past their second rank.
  if (rel <= 2 && p.type !== 'r') return null;
  const f = sideToMoveAs(fen, side);
  if (!f) return null;
  let land: Chess;
  try { land = new Chess(f); const m = land.move({ from, to }); if (!m || m.captured || m.san.includes('+')) return null; } catch { return null; }
  if (legalSeeGainFor(land.fen(), to as Square, other) > 0) return null;
  const kingSq = land.board().flat().find((c) => c && c.type === 'k' && c.color === other)?.square ?? '';
  const v = MATERIAL_VALUE[p.type] ?? 0;
  const before = new Chess(f);
  const hitBefore = new Set<string>();
  for (const row of before.board()) for (const c of row) if (c && c.color === other && before.attackers(c.square, side).includes(from as Square)) hitBefore.add(c.square);
  for (const row of land.board()) for (const c of row) {
    if (!c || c.color !== other || c.type === 'k' || hitBefore.has(c.square)) continue;
    if (!land.attackers(c.square, side).includes(to as Square)) continue;
    // A queen only counts where it hits a loose piece (it is the biggest unit).
    if (p.type === 'q' && (c.type === 'p' || legalSeeGainFor(land.fen(), c.square, side) <= 0)) continue;
    if ((MATERIAL_VALUE[c.type] ?? 0) > v || legalSeeGainFor(land.fen(), c.square, side) > 0) return { hit: { square: c.square, piece: c.type }, king: kingSq };
  }
  // Coming at the king counts only against a castled king (an uncastled one
  // has every square around it hit in the opening) and never for the queen.
  if (kingSq && p.type !== 'q' && 'abcgh'.includes(kingSq[0]) && kingSq[1] === (other === 'w' ? '1' : '8')) {
    for (let df = -2; df <= 2; df += 1) for (let dr = -2; dr <= 2; dr += 1) {
      const fc = kingSq.charCodeAt(0) + df; const rr = Number(kingSq[1]) + dr;
      if (fc < 97 || fc > 104 || rr < 1 || rr > 8 || (df === 0 && dr === 0)) continue;
      const sq = `${String.fromCharCode(fc)}${rr}` as Square;
      if (land.attackers(sq, side).includes(to as Square) && !new Chess(f).attackers(sq, side).includes(from as Square) && Math.abs(df) <= 1 && Math.abs(dr) <= 1) return { hit: 'king', king: kingSq };
    }
    // A knight or bishop that steps within two squares of the king.
    const d = Math.max(Math.abs(to.charCodeAt(0) - kingSq.charCodeAt(0)), Math.abs(Number(to[1]) - Number(kingSq[1])));
    if (d <= 2) return { hit: 'king', king: kingSq };
    // A knight one hop from a check (his "Ng4 … Nf6+").
    if (p.type === 'n') {
      const kf = kingSq.charCodeAt(0); const kr = Number(kingSq[1]);
      for (const [a, c] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
        const fc = to.charCodeAt(0) + a; const rr = Number(to[1]) + c;
        if (fc < 97 || fc > 104 || rr < 1 || rr > 8) continue;
        const hop = `${String.fromCharCode(fc)}${rr}`;
        const checks = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]].some(([x, y]) => fc + x === kf && rr + y === kr);
        if (!checks || land.get(hop as Square)?.color === side) continue;
        // the check lands safely
        const again = sideToMoveAs(land.fen(), side);
        try {
          const h = new Chess(again ?? ''); const hm = h.move({ from: to, to: hop });
          if (hm && legalSeeGainFor(h.fen(), hop as Square, other) <= 0) return { hit: 'king', king: kingSq };
        } catch { /* the hop is not legal */ }
      }
    }
  }
  if (p.type !== 'q' && rel >= 4 && rel <= 6 && isOutpost(land, to, side, false)) return { hit: 'outpost', king: kingSq };
  return null;
}

/** "would hit your queen on d8" / "would come at your king on g8" /
 *  "would sit on an outpost", from the seat of the side the piece is against.
 *  `mine`: the words speak to the student as the side the piece is against. */
export function landingWords(l: ActiveLanding, mine: boolean): string {
  const own = mine ? 'your' : 'their';
  if (typeof l.hit === 'object') return `would hit ${own} ${NAME[l.hit.piece] ?? 'piece'} on ${l.hit.square}`;
  if (l.hit === 'king') return `would come at ${own} king on ${l.king}`;
  return 'would sit on an outpost no pawn can kick it from';
}

/** The knights' natural squares, by their home square. */
const KNIGHT_SQUARES: Record<Color, ReadonlyArray<readonly [string, string]>> = {
  w: [['g1', 'f3'], ['b1', 'c3']],
  b: [['g8', 'f6'], ['b8', 'c6']],
};

/** THEIR BREAK, STOPPED (his "a5, stopping b4", "Nc6 hinders d4"): the pawn
 *  break their side plays in master games from here (`breakSan` on
 *  `breakSquare`) worked before the move — legal, and not losing the pawn —
 *  and after it the push is gone or now loses material. Null when it still
 *  works, or never did. */
export function stopsBreak(fenBefore: string, san: string, breakSan: string, mine: boolean): MoveStop | null {
  let me: Color; let fenAfter: string;
  try { const c = new Chess(fenBefore); me = c.turn(); c.move(san); fenAfter = c.fen(); } catch { return null; }
  const them: Color = me === 'w' ? 'b' : 'w';
  const push = (fen: string): { ok: boolean; to: string } | null => {
    const f = sideToMoveAs(fen, them);
    if (!f) return null;
    try { const b = new Chess(f); const m = b.move(breakSan.replace(/^…/, '')); if (!m) return { ok: false, to: '' }; return { ok: legalSeeGainFor(b.fen(), m.to, me) <= 0, to: m.to }; } catch { return { ok: false, to: '' }; }
  };
  const was = push(fenBefore);
  if (!was || !was.ok) return null;
  const now = push(fenAfter);
  if (!now || now.ok) return null;
  const dot = (s: string): string => (them === 'b' ? `…${s.replace(/^…/, '')}` : s.replace(/^…/, ''));
  const theirs = mine ? 'their' : 'your';
  const would = now.to ? 'would now lose a pawn' : "can't be played now";
  return { kind: 'break', san: dot(breakSan), would, clause: `stops ${dot(breakSan)}, ${theirs} break in master games from here: it ${would}`, squares: [was.to] };
}

/** THEIR QUIET PUSH, STOPPED (danya b3 match, AtNlFBWBWPw#26: "a4 is the
 *  corner pawn push that stops …b5 from working"; "…a5 prevents b4"). The
 *  wanted-move source widened with the engine: a quiet pawn push of the other
 *  side that the engine's other lines on the board play (their reply in a
 *  line the mover did not choose, or their move on the passed board), safe
 *  before the move and losing material after it. A push that hits a unit of
 *  the mover's is a kick or a break, read above; this is the advance. */
export function pushesStopped(fenBefore: string, san: string, before: readonly AnalysisLine[], passBefore: readonly AnalysisLine[]): MoveStop[] {
  let c: Chess; let m;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return []; }
  if (c.inCheck()) return [];
  const me: Color = m.color; const them: Color = them0(me);
  const played = `${m.from}${m.to}`;
  const pushesIn = (fen: string, lines: readonly AnalysisLine[], theirPly: number[]): Set<string> => {
    const out = new Set<string>();
    for (const l of lines) {
      try {
        const b = new Chess(fen);
        (l.moves ?? []).slice(0, Math.max(...theirPly) + 1).forEach((u, k) => {
          const x = b.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
          if (theirPly.includes(k) && x.piece === 'p' && !x.captured) out.add(`${x.from}${x.to}`);
        });
      } catch { /* the legal prefix */ }
    }
    return out;
  };
  const pass = asIfToMove(fenBefore, them);
  const wanted = new Set<string>([
    ...pushesIn(fenBefore, before.filter((l) => l.moves?.[0] !== played), [1, 3]),
    ...(pass ? pushesIn(pass, passBefore, [0]) : []),
  ]);
  const pb = asIfToMove(fenBefore, them); const pa = asIfToMove(c.fen(), them);
  if (!pb || !pa) return [];
  const dot = (x: string): string => (them === 'b' ? `…${x}` : x);
  for (const u of wanted) {
    const from = u.slice(0, 2) as Square; const to = u.slice(2, 4) as Square;
    let gainBefore = 0; let gainAfter = 0; let pushSan = '';
    try { const b = new Chess(pb); b.move({ from, to }); gainBefore = legalSeeGainFor(b.fen(), to, me); } catch { continue; }
    try {
      const a = new Chess(pa); const pm = a.move({ from, to }); pushSan = pm.san;
      gainAfter = legalSeeGainFor(a.fen(), to, me);
      const fileOf = to.charCodeAt(0); const ahead = Number(to[1]) + (them === 'w' ? 1 : -1);
      if ([fileOf - 1, fileOf + 1].some((fc) => { const sq = `${String.fromCharCode(fc)}${ahead}`; const p = fc >= 97 && fc <= 104 && ahead >= 1 && ahead <= 8 ? a.get(sq as Square) : null; return !!p && p.color === me && sq !== m.to; })) continue;
    } catch { continue; }
    if (gainBefore > 0 || gainAfter < 1 || /[+#]/.test(pushSan)) continue;
    const lost = gainAfter >= 3 ? 'a piece' : gainAfter === 1 ? 'a pawn' : `${gainAfter} pawns`;
    const would = `just loses ${lost} now`;
    return [{ kind: 'push', san: dot(pushSan), would, clause: `is there to stop ${dot(pushSan)}: after it, ${dot(pushSan)} just loses ${lost}`, squares: [to] }];
  }
  return [];
}
