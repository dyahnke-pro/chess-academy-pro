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
import { legalSeeGainFor } from './positionReadingService';
import { PIECE_NAMES } from '../types/tacticTypes';
import { seatPieceWords } from './pieceRef';
import { isOutpost } from './outpost';
import { MATERIAL_VALUE } from './pieceValues';

export interface MoveStop {
  /** `square`: a development square taken from their knight. `break`: their
   *  masters' pawn break, which would now lose material. */
  kind: 'pin' | 'kick' | 'fork' | 'check' | 'square' | 'break' | 'mate' | 'attack' | 'landing' | 'push';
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
      const again = sideToMoveAs(b.fen(), them);
      if (again) {
        try {
          for (const x of new Chess(again).moves({ square: m.to, verbose: true })) {
            if (!x.captured || x.captured === 'k') continue;
            if (legalSeeGainFor(b.fen(), x.to, them) > 0) { hit = { square: x.to, piece: x.captured }; break; }
          }
        } catch { /* no board with them to move again: no second hit */ }
      }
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
        if (!stopped) continue;
        const would = `would hit ${own} ${NAME[hit.piece] ?? 'piece'} on ${hit.square}`;
        out.push({ kind: 'attack', san: dot(x.san), would, clause: `stops ${dot(x.san)}, which ${would}`, squares: [x.to, hit.square] });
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
    out.push(...pushesMet(boardBefore, boardNow, moved, me, mine));
  }
  return out;
}

/** THEIR PAWN ROLL, MET BY A PAWN (his "…a5 is the natural answer to stop
 *  b4", "…a6 makes b4 harmless", "If a3, …a5 makes b4 hard to arrange"): the
 *  pawn just moved now hits a square on the path of one of their pawns — one
 *  or two steps ahead, the path clear — that no pawn of the mover's hit
 *  before, and their pawn is heading for a lever: from that square, or one
 *  step on, it would hit a pawn of the mover's. So the push no longer goes in
 *  for free: it is taken, or traded off. */
function pushesMet(before: Chess, now: Chess, moved: { from: string; to: string }, me: Color, mine: boolean): MoveStop[] {
  const them = them0(me);
  const dir = them === 'w' ? 1 : -1;
  const out: MoveStop[] = [];
  const at = (f: number, r: number): Square | null => (f < 0 || f > 7 || r < 1 || r > 8 ? null : (`${'abcdefgh'[f]}${r}` as Square));
  const myPawnHits = (b: Chess, sq: Square): boolean => b.attackers(sq, me).some((x) => b.get(x)?.type === 'p');
  const hitsMyPawn = (sq: Square): boolean => {
    const f = sq.charCodeAt(0) - 97; const r = Number(sq[1]) + dir;
    return [at(f - 1, r), at(f + 1, r)].some((x) => { const p = x && x !== moved.to ? now.get(x) : null; return !!p && p.type === 'p' && p.color === me; });
  };
  const mf = moved.to.charCodeAt(0) - 97; const mr = Number(moved.to[1]);
  for (const tf of [mf - 1, mf + 1]) {
    const t = at(tf, mr - (me === 'w' ? -1 : 1)); // the square the moved pawn now hits
    if (!t || now.get(t) || myPawnHits(before, t) || !myPawnHits(now, t)) continue;
    // their pawn on the same file, one or two steps behind t, path clear
    for (const back of [1, 2]) {
      const p = at(tf, Number(t[1]) - dir * back);
      if (!p) continue;
      const pc = now.get(p);
      if (!pc || pc.type !== 'p' || pc.color !== them) { if (pc) break; continue; }
      if (back === 2 && Number(p[1]) !== (them === 'w' ? 2 : 7)) break;
      const next = at(tf, Number(t[1]) + dir);
      // a roll, not a lever: the push itself hits nothing, the step after it would
      if (hitsMyPawn(t) || !(next && !now.get(next) && hitsMyPawn(next))) break;
      const push = them === 'b' ? `…${t}` : t;
      const take = `${me === 'b' ? '…' : ''}${moved.to[0]}x${t}`;
      const supported = now.attackers(t, them).some((x) => now.get(x)?.type === 'p');
      let drops = false;
      const f = sideToMoveAs(now.fen(), them);
      if (f) { try { const b = new Chess(f); b.move({ from: p, to: t }); drops = legalSeeGainFor(b.fen(), t, me) > 0; } catch { break; } }
      if (!drops && !supported) break;
      const theirs = mine ? 'their' : 'your';
      const would = !drops ? `would now be met by ${take}, so ${theirs} pawns can't roll forward without a trade` : `would now just drop the pawn to ${take}`;
      out.push({ kind: 'push', san: push, would, clause: `stops ${push} for free: it ${would}`, squares: [t, p, moved.to] });
      break;
    }
  }
  return out;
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
 *  the knight, bishop or queen on `from` (either side; it moves as if on
 *  turn) lands on `to` safely and, there, hits a unit of the other side worth
 *  more than it or left loose, comes within two squares of the other king,
 *  or stands on an outpost in the other side's half. Null otherwise. */
export function activeLanding(fen: string, from: string, to: string): ActiveLanding | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const p = b.get(from as Square);
  if (!p || !['n', 'b', 'q'].includes(p.type)) return null;
  const side = p.color; const other = them0(side);
  const rel = side === 'w' ? Number(to[1]) : 9 - Number(to[1]);
  if (rel <= 2) return null;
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
