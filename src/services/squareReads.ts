// squareReads — WHAT A SQUARE DOES FOR A PIECE, WHAT A PAWN MOVE LEAVES, AND
// WHERE THE KING STANDS (Danya gold, 2026-12-06: piece-square, weakness, trade
// and king-safety ideas no computer carried).
//
// Pure chess.js reads, no engine, no words: each returns the board facts and
// `teachingSentence` writes the sentence. Every read is general — it reads the
// geometry of the move or the board, never an opening or a game.
//
//   squareGuards    a minor piece's new square guards own units (Be6: d5 and f7),
//                   on a modest square, a retreat, or for a unit under attack
//   ownSquareTaken  the move takes the best square of an own knight still at
//                   home (…Bd7 takes d7 from the b8 knight; …f6 from g8)
//   vacatedFor      the move clears its square for the mover's next piece (Bd3, Nc4)
//   rimSquare       a pawn move hands a knight a guarded rim square that still
//                   eyes a square no enemy pawn can cover (…b6: a5, eyeing c4)
//   knightReroute   a knight stepped back to a square that sees nothing ahead;
//                   the one hop on that does (Ne2, then g3)
//   queenAdrift     a queen in the other half with nothing loose to hit and few
//                   safe squares to go back to
//   bishopLeft      a capture of a bishop: the colour it leaves unopposed, or the
//                   bad bishop it leaves the other side
//   guardLost       a pawn move leaves an own pawn with no pawn to guard it
//   overextended    a pawn pushed up the board with nothing guarding it, which an
//                   enemy pawn can hit with one push
//   chainRelief     a pawn that pressed a chain's base steps past it
//   luftChoice      the castled king with no flight square: which pawn makes luft
//   kingStuck       a king left in the middle with its pieces at home
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { noPawnCanChallenge, isOutpost, relativeRank } from './outpost';

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const fileOf = (s: string): number => s.charCodeAt(0) - 97;
const rankOf = (s: string): number => Number(s[1]);
/** The rank counted from `side`'s own edge (1 = its back rank). */
const relRank = (s: string, side: Color): number => (side === 'w' ? rankOf(s) : 9 - rankOf(s));
const sq = (f: number, r: number): Square | null => (f >= 0 && f < 8 && r >= 1 && r <= 8 ? (`${String.fromCharCode(97 + f)}${r}` as Square) : null);
export const isLightSquare = (s: string): boolean => (fileOf(s) + rankOf(s)) % 2 === 0;
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const KNIGHT: ReadonlyArray<readonly [number, number]> = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
/** Distance from the four centre squares (0 on d4/e4/d5/e5). */
const offCentre = (s: string): number => Math.max(Math.abs(fileOf(s) * 2 - 7), Math.abs((rankOf(s) - 1) * 2 - 7)) / 2 - 0.5;

function played(fenBefore: string, san: string): { before: Chess; after: Chess; m: ReturnType<Chess['move']> } | null {
  try {
    const before = new Chess(fenBefore);
    const after = new Chess(fenBefore);
    const m = after.move(san);
    return m ? { before, after, m } : null;
  } catch { return null; }
}

/** The same placement with `side` to move (no castling, no en passant), or null. */
function asSide(board: Chess, side: Color): Chess | null {
  try { return new Chess([board.fen().split(' ')[0], side, '-', '-', '0', '1'].join(' ')); } catch { return null; }
}

function cells(board: Chess): Array<{ square: Square; type: PieceSymbol; color: Color }> {
  return board.board().flat().filter((c): c is NonNullable<typeof c> => !!c);
}

const pawnGuards = (board: Chess, s: Square, side: Color): Square[] => board.attackers(s, side).filter((a) => board.get(a)?.type === 'p');
const knightHops = (s: string): Square[] => KNIGHT.map(([df, dr]) => sq(fileOf(s) + df, rankOf(s) + dr)).filter((x): x is Square => !!x);

/** Can a pawn of `by` attack `s` now or after one push (a double step from home included)? */
function pawnCanHitSoon(board: Chess, s: Square, by: Color): boolean {
  if (pawnGuards(board, s, by).length > 0) return true;
  const dir = by === 'w' ? 1 : -1;
  // The squares a `by` pawn would attack `s` from.
  for (const df of [-1, 1]) {
    const from = sq(fileOf(s) + df, rankOf(s) - dir);
    if (!from || board.get(from)) continue;
    const one = sq(fileOf(from), rankOf(from) - dir);
    const p1 = one ? board.get(one) : null;
    if (p1 && p1.type === 'p' && p1.color === by) return true;
    if (one && !p1) {
      const two = sq(fileOf(from), rankOf(from) - 2 * dir);
      const p2 = two ? board.get(two) : null;
      if (two && p2 && p2.type === 'p' && p2.color === by && relRank(two, by) === 2) return true;
    }
  }
  return false;
}

/** Moves of the piece on `s` with its side to move. */
function movesFrom(board: Chess, s: Square): Array<{ to: Square; captured?: PieceSymbol }> {
  const p = board.get(s);
  if (!p) return [];
  const b = asSide(board, p.color);
  if (!b) return [];
  try { return b.moves({ square: s, verbose: true }).map((m) => ({ to: m.to as Square, captured: m.captured as PieceSymbol | undefined })); } catch { return []; }
}

// ───────────── squareGuards ─────────────
export interface SquareGuardsRead {
  piece: PieceSymbol; from: Square; to: Square; mover: Color;
  /** Own units the piece guards from its new square that it did not guard before. */
  guards: Square[];
  /** Each guarded unit's attacker, where an enemy piece or pawn hits it. */
  hitBy: Partial<Record<Square, Square>>;
  /** A square with clearly more room the piece could have gone to instead. */
  quieter: { square: Square; room: number; altRoom: number } | null;
  retreat: boolean;
}

export function squareGuards(fenBefore: string, san: string): SquareGuardsRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const { before, after, m } = p;
  if (m.captured || (m.piece !== 'n' && m.piece !== 'b') || after.inCheck()) return null;
  const me = m.color; const them = other(me);
  const guards: Square[] = [];
  const hitBy: Partial<Record<Square, Square>> = {};
  for (const c of cells(after)) {
    if (c.color !== me || c.type === 'k' || c.square === m.to) continue;
    if (!after.attackers(c.square, me).includes(m.to as Square)) continue;
    if (before.attackers(c.square, me).includes(m.from as Square)) continue;
    const hit = after.attackers(c.square, them);
    if (hit.length > 0) { guards.push(c.square); hitBy[c.square] = hit[0]; continue; }
    if (pawnGuards(after, c.square, me).length === 0) guards.push(c.square);
  }
  const anyHit = Object.keys(hitBy).length > 0;
  // A piece running from an attack is not stepping back to defend.
  if (before.attackers(m.from as Square, them).length > 0) return null;
  if (guards.length < 2 && !anyHit) return null;
  const retreat = relRank(m.to, me) < relRank(m.from, me);
  const room = movesFrom(after, m.to as Square).length;
  let quieter: SquareGuardsRead['quieter'] = null;
  for (const alt of before.moves({ square: m.from as Square, verbose: true })) {
    if (alt.to === m.to || alt.captured) continue;
    const c = new Chess(fenBefore);
    try { c.move({ from: alt.from, to: alt.to }); } catch { continue; }
    if (c.attackers(alt.to as Square, them).length > 0) continue;
    const altRoom = movesFrom(c, alt.to as Square).length;
    if (altRoom >= 2 * room && altRoom >= room + 3 && (!quieter || altRoom > quieter.altRoom)) quieter = { square: alt.to as Square, room, altRoom };
  }
  // Said for a modest square or a step back to defend; a forward move that
  // happens to guard something says its own job first.
  if (!quieter && !(retreat && guards.length > 0)) return null;
  return { piece: m.piece, from: m.from as Square, to: m.to as Square, mover: me, guards: guards.sort(), hitBy, quieter, retreat };
}

// ───────────── ownSquareTaken ─────────────
export interface OwnSquareTakenRead { mover: Color; to: Square; moved: PieceSymbol; knight: Square; left: Square[] }

const KNIGHT_HOME: Record<Color, readonly Square[]> = { w: ['b1', 'g1'], b: ['b8', 'g8'] };

/** Where the knight on `s` can go, off squares an enemy pawn hits. */
function knightRoom(board: Chess, s: Square, side: Color): Square[] {
  return knightHops(s).filter((t) => !board.get(t) && pawnGuards(board, t, other(side)).length === 0);
}

export function ownSquareTaken(fenBefore: string, san: string): OwnSquareTakenRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const { before, after, m } = p;
  const me = m.color;
  // A pawn move in the opening shapes the structure first (…c6 in the Caro):
  // a pawn taking a knight's square is the point only once pieces are out.
  if (m.piece === 'p' && Number(fenBefore.split(' ')[5] ?? '0') < 10) return null;
  for (const home of KNIGHT_HOME[me]) {
    if (home === m.from) continue;
    const n = after.get(home);
    if (!n || n.type !== 'n' || n.color !== me) continue;
    const was = knightRoom(before, home, me);
    const now = knightRoom(after, home, me);
    if (!was.includes(m.to as Square) || now.includes(m.to as Square) || now.length > 2) continue;
    // The square taken was its best: nearer the centre than every one left.
    if (!now.every((s) => offCentre(s) > offCentre(m.to))) continue;
    return { mover: me, to: m.to as Square, moved: m.piece, knight: home, left: now.sort() };
  }
  return null;
}

// ───────────── the board: a home knight's square sat on by its own bishop ─────────────
export interface SquareSatOnRead { side: Color; knight: Square; square: Square; bishop: Square; left: Square[] }

/** THE BISHOP ON THE KNIGHT'S SQUARE, as the board stands (his "that bishop
 *  stops the knight from reaching a square, and it is not a good square for
 *  it": …Bd7 with the knight still on b8): a knight of `side` at home, one of
 *  its squares held by its own bishop, and two squares or fewer left to it
 *  (off squares an enemy pawn hits). `ownSquareTaken` reads the move that
 *  does it; this reads the board it leaves, moves later. */
export function squareSatOn(fen: string, side: Color): SquareSatOnRead | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  for (const home of KNIGHT_HOME[side]) {
    const n = b.get(home);
    if (!n || n.type !== 'n' || n.color !== side) continue;
    const now = knightRoom(b, home, side);
    if (now.length > 2) continue;
    for (const t of knightHops(home)) {
      // The b-knight's d-square (…Bd7 before …Nbd7): the classic one. A
      // g-knight with its bishop on e2 still has f3, its own square.
      if (t[0] !== 'd') continue;
      const p = b.get(t);
      if (!p || p.color !== side || p.type !== 'b' || pawnGuards(b, t, other(side)).length > 0) continue;
      return { side, knight: home, square: t, bishop: t, left: now.sort() };
    }
  }
  return null;
}

// ───────────── vacatedFor ─────────────
export interface VacatedRead { mover: Color; square: Square; piece: PieceSymbol; from: Square;
  /** WHEN THE PIECE ARRIVES, by the engine's line — the one part of this read
   *  that is not a board fact: `next` (the mover's very next move), `later` (a
   *  move or two after that), `null` (the line does not bring it there; the
   *  read then stands on `relieved` alone and no arrival is claimed). */
  arrives: 'next' | 'later' | null; nextSan: string | null;
  /** THE WEAK PAWN STEPS OFF ITS SQUARE (mirror -FRuDd_oXz4 #83): the mover is a
   *  pawn no pawn guarded on the square it leaves, the piece named was one of
   *  its guards, and on its new square a pawn guards it. A BOARD FACT: it does
   *  not depend on which line the engine prefers. */
  relieved?: { to: Square; guard: Square } }

/** How many of the mover's own moves into the line an arrival still counts. */
const ARRIVES_WITHIN = 3;

/** The square the move leaves, for another piece of the mover's. Two grounds,
 *  kept apart (David 2026-12-15: a board fact must not vanish because the
 *  engine's preferred line changed): the ENGINE's line brings a piece there
 *  within its next moves (`line`: the reply first, then the mover's next move),
 *  or the BOARD shows a weak pawn stepping off the square its one guard can
 *  now use. With neither, nothing is read. */
export function vacatedFor(fenBefore: string, san: string, line: readonly string[] | null): VacatedRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const { before, after, m } = p;
  if (m.captured || m.flags.includes('k') || m.flags.includes('q')) return null;
  const left = m.from as Square;
  // The engine half: the first of the mover's next moves that lands a piece
  // (not a pawn, not the king) on the square, by a piece that has not moved since.
  let arrival: { piece: PieceSymbol; from: Square; san: string; when: 'next' | 'later' } | null = null;
  if (line && line.length >= 2) {
    try {
      const c = new Chess(after.fen());
      for (let i = 0; i < line.length && i < ARRIVES_WITHIN * 2; i += 1) {
        const mv = c.move(line[i]);
        if (!mv) break;
        if (i % 2 === 0 || mv.to !== left) continue;
        const stood = after.get(mv.from as Square);
        if (mv.from !== m.to && mv.piece !== 'p' && mv.piece !== 'k' && stood && stood.type === mv.piece && stood.color === m.color) {
          arrival = { piece: mv.piece, from: mv.from as Square, san: mv.san, when: i === 1 ? 'next' : 'later' };
        }
        break;
      }
    } catch { arrival = null; }
  }
  // The board half: a pawn no pawn guarded, watched by a piece that can now use
  // its square, lands where a pawn guards it.
  let relieved: VacatedRead['relieved'];
  let watcher: { piece: PieceSymbol; from: Square } | null = null;
  if (m.piece === 'p' && pawnGuards(before, left, m.color).length === 0) {
    const guard = pawnGuards(after, m.to as Square, m.color)[0];
    const watchers = before.attackers(left, m.color).filter((s) => { const t = before.get(s)?.type; return t !== 'p' && t !== 'k'; });
    if (guard && arrival && watchers.includes(arrival.from)) relieved = { to: m.to as Square, guard };
    else if (guard && !arrival && watchers.length === 1 && pawnGuards(after, left, other(m.color)).length === 0) {
      // No line to lean on: the read stands only when the pawn had ONE piece
      // watching it, that piece can legally step onto the square, and no pawn
      // of theirs covers it.
      const w = watchers[0];
      const own = asSide(after, m.color);
      if (own && own.moves({ square: w, verbose: true }).some((x) => x.to === left)) {
        relieved = { to: m.to as Square, guard };
        watcher = { piece: (before.get(w)?.type ?? 'n'), from: w };
      }
    }
  }
  if (arrival) return { mover: m.color, square: left, piece: arrival.piece, from: arrival.from, arrives: arrival.when, nextSan: arrival.san, ...(relieved ? { relieved } : {}) };
  if (relieved && watcher) return { mover: m.color, square: left, piece: watcher.piece, from: watcher.from, arrives: null, nextSan: null, relieved };
  return null;
}

// ───────────── rimSquare ─────────────
export interface RimSquareRead { mover: Color; pawn: Square; knight: Square; square: Square; eyes: Square[] }

export function rimSquare(fenBefore: string, san: string): RimSquareRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const { before, after, m } = p;
  if (m.piece !== 'p' || m.captured) return null;
  const me = m.color; const them = other(me);
  const dir = me === 'w' ? 1 : -1;
  for (const df of [-1, 1]) {
    const s = sq(fileOf(m.to) + df, rankOf(m.to) + dir);
    if (!s || (s[0] !== 'a' && s[0] !== 'h') || after.get(s)) continue;
    if (pawnGuards(before, s, me).length > 0) continue;
    if (pawnCanHitSoon(after, s, them)) continue;
    for (const k of knightHops(s)) {
      const n = after.get(k);
      if (!n || n.type !== 'n' || n.color !== me) continue;
      const eyes = knightHops(s).filter((t) => relRank(t, me) >= 5 && after.get(t)?.color !== me && noPawnCanChallenge(after, t, me));
      if (eyes.length === 0) continue;
      return { mover: me, pawn: m.to as Square, knight: k, square: s, eyes: eyes.sort() };
    }
  }
  return null;
}

// ───────────── knightReroute ─────────────
export interface RerouteRead { mover: Color; at: Square; next: Square; eyes: Square[] }

const ahead = (s: string, side: Color): Square[] => knightHops(s).filter((t) => relRank(t, side) >= 5);

export function knightReroute(fenBefore: string, san: string): RerouteRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const { after, m } = p;
  if (m.piece !== 'n' || m.captured || after.inCheck()) return null;
  const me = m.color; const them = other(me);
  if (relRank(m.to, me) > relRank(m.from, me) || ahead(m.to, me).length > 0) return null;
  let best: RerouteRead | null = null;
  for (const t of knightHops(m.to)) {
    if (t === m.from || after.get(t) || relRank(t, me) < 3) continue;
    if (pawnCanHitSoon(after, t, them)) continue;
    // Safe: nothing hits it, or only pieces worth more than the knight while a pawn of ours guards it.
    const hit = after.attackers(t, them);
    if (hit.length > 0 && (pawnGuards(after, t, me).length === 0 || hit.some((a) => VALUE[after.get(a)?.type ?? 'p'] <= VALUE.n))) continue;
    const eyes = ahead(t, me).filter((x) => after.get(x)?.color !== me);
    if (eyes.length < 2) continue;
    if (!best || eyes.length > best.eyes.length || (eyes.length === best.eyes.length && offCentre(t) < offCentre(best.next))) best = { mover: me, at: m.to as Square, next: t, eyes: eyes.sort() };
  }
  return best;
}

// ───────────── queenAdrift ─────────────
export interface QueenAdriftRead { side: Color; queen: Square; safe: Square[]; /** a rook of the same side, out of its camp, that has no move at all: its own men stand on every square next to it */ boxedRook?: { square: Square; by: Array<{ piece: PieceSymbol; square: Square }> } }

/** A queen of `side` deep in the other half that hits nothing loose and has at
 *  most three safe squares. */
export function queenAdrift(fen: string, side: Color): QueenAdriftRead | null {
  let board: Chess;
  try { board = new Chess(fen); } catch { return null; }
  const them = other(side);
  const q = cells(board).find((c) => c.type === 'q' && c.color === side);
  // No man's land: one rank past the middle, not inside their camp, where a queen dominates.
  if (!q || relRank(q.square, side) !== 5) return null;
  const moves = movesFrom(board, q.square);
  if (moves.length === 0) return null;
  // Something loose to take is a target, not a stranded queen.
  if (moves.some((mv) => mv.captured && board.attackers(mv.to, them).length === 0)) return null;
  const safe: Square[] = [];
  for (const mv of moves) {
    if (mv.captured) continue;
    const c = asSide(board, side);
    if (!c) return null;
    try { c.move({ from: q.square, to: mv.to }); } catch { continue; }
    if (c.attackers(mv.to, them).length === 0) safe.push(mv.to);
  }
  if (safe.length > 3) return null;
  // THE ROOK STUCK BESIDE IT (mirror -FRuDd_oXz4 #135): a rook of the same side past its own
  // second rank with no move at all, every neighbouring square on its lines held by its own men.
  let boxedRook: QueenAdriftRead['boxedRook'];
  for (const r of cells(board).filter((c) => c.type === 'r' && c.color === side && relRank(c.square, side) >= 3)) {
    if (movesFrom(board, r.square).length) continue;
    const f = r.square.charCodeAt(0); const rk = Number(r.square[1]);
    const next = [[f - 1, rk], [f + 1, rk], [f, rk - 1], [f, rk + 1]].filter(([x, y]) => x >= 97 && x <= 104 && y >= 1 && y <= 8).map(([x, y]) => `${String.fromCharCode(x)}${y}` as Square);
    const by = next.map((sq) => ({ sq, at: board.get(sq) })).filter((x) => x.at && x.at.color === side).map((x) => ({ piece: (x.at as { type: PieceSymbol }).type, square: x.sq }));
    if (by.length === next.length && by.length >= 2) { boxedRook = { square: r.square, by }; break; }
  }
  return { side, queen: q.square, safe: safe.sort(), ...(boxedRook ? { boxedRook } : {}) };
}

// ───────────── bishopLeft ─────────────
export interface BishopLeftRead {
  kind: 'unopposed' | 'bad';
  /** The side that lost the bishop. */
  loser: Color;
  light: boolean;
  /** unopposed: the winner's bishop of that colour; bad: the loser's last bishop. */
  bishop: Square;
  /** unopposed: enemy pawns beside their king it bears on; bad: its own pawns on its colour. */
  squares: Square[];
}

export function bishopLeft(fenBefore: string, san: string): BishopLeftRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const { after, m } = p;
  if (m.captured !== 'b' || after.isCheckmate()) return null;
  const me = m.color; const loser = other(me);
  const light = isLightSquare(m.to);
  const bishops = cells(after).filter((c) => c.type === 'b');
  const theirs = bishops.filter((b) => b.color === loser);
  const mine = bishops.filter((b) => b.color === me && isLightSquare(b.square) === light && b.square !== m.to);
  if (m.piece !== 'b' && theirs.every((b) => isLightSquare(b.square) !== light) && mine.length === 1) {
    const king = cells(after).find((c) => c.type === 'k' && c.color === loser)?.square;
    const near = king ? cells(after).filter((c) => c.color === loser && c.type === 'p' && Math.max(Math.abs(fileOf(c.square) - fileOf(king)), Math.abs(rankOf(c.square) - rankOf(king))) === 1
      && after.attackers(c.square, me).includes(mine[0].square)).map((c) => c.square) : [];
    return { kind: 'unopposed', loser, light, bishop: mine[0].square, squares: near.sort() };
  }
  if (theirs.length === 1 && isLightSquare(theirs[0].square) !== light) {
    const b = theirs[0];
    const own = cells(after).filter((c) => c.color === loser && c.type === 'p' && isLightSquare(c.square) === isLightSquare(b.square));
    if (own.length < 4) return null;
    // Shut in: every forward diagonal meets its own pawn within two steps.
    const fwd = loser === 'w' ? 1 : -1;
    const blockers: Square[] = [];
    for (const df of [-1, 1]) {
      let blocked = false;
      for (let k = 1; k <= 2; k++) {
        const t = sq(fileOf(b.square) + df * k, rankOf(b.square) + fwd * k);
        if (!t) { blocked = true; break; }
        const x = after.get(t);
        if (x) { if (x.color === loser && x.type === 'p') { blocked = true; blockers.push(t); } break; }
      }
      if (!blocked) return null;
    }
    // A bishop behind unmoved pawns is undeveloped, not bad: a pawn that has
    // moved onto its colour is what shuts it in.
    const homeRank = loser === 'w' ? 2 : 7;
    if (!blockers.some((s) => rankOf(s) !== homeRank)) return null;
    return { kind: 'bad', loser, light: isLightSquare(b.square), bishop: b.square, squares: blockers.sort() };
  }
  return null;
}

// ───────────── pawn moves: guardLost, overextended, chainRelief ─────────────
export interface GuardLostRead { mover: Color; pawn: Square; left: Square; piece: PieceSymbol; queenTo?: Square | null; /** the mover's king stands next to the pawn left behind and guards it */ king?: Square; /** their queen, rook or bishop lined up on the piece with only pawns between (one or two) */ xray?: { from: Square; piece: PieceSymbol; through: Square[]; /** nothing of the mover's guards the piece at all */ loose: boolean } }

export function guardLost(fenBefore: string, san: string): GuardLostRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const { before, after, m } = p;
  if (m.piece !== 'p' || m.captured) return null;
  const me = m.color; const them = other(me);
  for (const c of cells(after)) {
    if (c.color !== me || c.type !== 'p' || c.square === m.to) continue;
    if (!pawnGuards(before, c.square, me).includes(m.from as Square) || pawnGuards(after, c.square, me).length > 0) continue;
    const openFile = !cells(after).some((x) => x.color === them && x.type === 'p' && x.square[0] === c.square[0]);
    if (!openFile && after.attackers(c.square, them).length === 0) continue;
    // THE KING DOES THE PAWN'S JOB (mirror -FRuDd_oXz4 #44): the mover's own
    // king guards the pawn left behind.
    const king = after.attackers(c.square, me).find((g) => after.get(g)?.type === 'k');
    return { mover: me, pawn: m.to as Square, left: c.square, piece: 'p', ...(king ? { king } : {}) };
  }
  // …or a knight or bishop that leaned on it (his "drawback of b6: the c6
  // knight loses its pawn guard"), one their pieces already hit.
  for (const c of cells(after)) {
    if (c.color !== me || (c.type !== 'n' && c.type !== 'b')) continue;
    if (!pawnGuards(before, c.square, me).includes(m.from as Square) || pawnGuards(after, c.square, me).length > 0) continue;
    let queenTo: Square | null = null;
    if (after.attackers(c.square, them).length === 0) {
      // or their queen can hit it next move from a square it is safe on
      const parts = after.fen().split(' '); parts[1] = them; parts[3] = '-';
      try {
        const tb = new Chess(parts.join(' '));
        for (const q of tb.moves({ verbose: true })) {
          if (q.piece !== 'q' || q.captured) continue;
          const nb = new Chess(tb.fen()); nb.move({ from: q.from, to: q.to });
          if (nb.attackers(q.to, me).length > 0) continue;
          if (nb.attackers(c.square, them).includes(q.to)) { queenTo = q.to; break; }
        }
      } catch { queenTo = null; }
      if (!queenTo) {
        // …or a line piece of theirs is already aimed at it with only pawns
        // between (mirror -FRuDd_oXz4 #72–#76: f4 takes the guard from the
        // bishop on e3 their queen looks at down the e-file).
        const xray = linedUpOn(after, c.square, them);
        if (!xray) continue;
        return { mover: me, pawn: m.to as Square, left: c.square, piece: c.type, queenTo: null, xray: { ...xray, loose: after.attackers(c.square, me).length === 0 } };
      }
    }
    return { mover: me, pawn: m.to as Square, left: c.square, piece: c.type, queenTo };
  }
  return null;
}

/** A queen, rook or bishop of `by` on a line with `target`, every square
 *  between holding a pawn or nothing, one or two pawns in all. */
function linedUpOn(board: Chess, target: Square, by: Color): { from: Square; piece: PieceSymbol; through: Square[] } | null {
  for (const u of cells(board)) {
    if (u.color !== by || !'qrb'.includes(u.type)) continue;
    const df = fileOf(target) - fileOf(u.square); const dr = rankOf(target) - rankOf(u.square);
    const straight = df === 0 || dr === 0; const diag = Math.abs(df) === Math.abs(dr);
    if (!(straight && u.type !== 'b') && !(diag && u.type !== 'r')) continue;
    const sf = Math.sign(df); const sr = Math.sign(dr);
    const through: Square[] = [];
    let ok = true;
    for (let f = fileOf(u.square) + sf, r = rankOf(u.square) + sr; !(f === fileOf(target) && r === rankOf(target)); f += sf, r += sr) {
      const at = sq(f, r); const p = at ? board.get(at) : null;
      if (!at) { ok = false; break; }
      if (!p) continue;
      if (p.type !== 'p') { ok = false; break; }
      through.push(at);
    }
    if (ok && through.length >= 1 && through.length <= 2) return { from: u.square, piece: u.type, through };
  }
  return null;
}

// ───────────── kingGuard: what a king move guards, and what it leaves ─────────────
/** A KING MOVE AND ITS GUARD DUTY (mirror -FRuDd_oXz4 #349 "Kg2: the rook on
 *  h1 is now protected", #341 "the downside of Kf1: the rook on h1 gave up
 *  its defender"). `gains`: pieces of the mover's (no pawns) that nothing
 *  guarded and the king now guards; `loses`: pieces the king guarded that have
 *  no guard now (`cut`: another guard whose line the king now blocks). Castling is not read. */
/** A piece the king guarded that is left with exactly ONE guard, while an enemy queen, rook or bishop looks at it
 *  through a single unit in between (mirror -FRuDd_oXz4 #341: after Kf1 the rook on h1 is held by the queen alone,
 *  with their queen behind the knight on h3). */
export interface KingGuardThin { square: Square; piece: PieceSymbol; guard: { square: Square; piece: PieceSymbol }; eyed: { square: Square; piece: PieceSymbol }; through: { square: Square; piece: PieceSymbol; mine: boolean } }
/** An enemy slider aimed at `target` with exactly one unit in between. */
function eyedThrough(b: Chess, target: Square, by: Color): { eyed: { square: Square; piece: PieceSymbol }; through: { square: Square; piece: PieceSymbol; color: Color } } | null {
  const F = 'abcdefgh'; const f0 = F.indexOf(target[0]); const r0 = Number(target[1]);
  for (const [df, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    let mid: { square: Square; piece: PieceSymbol; color: Color } | null = null;
    for (let k = 1; k < 8; k += 1) {
      const f = f0 + df * k; const r = r0 + dr * k;
      if (f < 0 || f > 7 || r < 1 || r > 8) break;
      const s2 = `${F[f]}${r}` as Square; const x = b.get(s2);
      if (!x) continue;
      if (!mid) { if (x.type === 'k') break; mid = { square: s2, piece: x.type, color: x.color }; continue; }
      const fits = x.type === 'q' || (x.type === 'r' && (df === 0 || dr === 0)) || (x.type === 'b' && df !== 0 && dr !== 0);
      if (x.color === by && fits) return { eyed: { square: s2, piece: x.type }, through: mid };
      break;
    }
  }
  return null;
}
export interface KingGuardRead { mover: Color; from: Square; to: Square; gains: Array<{ square: Square; piece: PieceSymbol }>; loses: Array<{ square: Square; piece: PieceSymbol; /** another guard the king's new square now stands in the way of */ cut?: { square: Square; piece: PieceSymbol } }>; thins: KingGuardThin[] }
export function kingGuard(fenBefore: string, san: string): KingGuardRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const { before, after, m } = p;
  if (m.piece !== 'k' || m.flags.includes('k') || m.flags.includes('q')) return null;
  const me = m.color;
  const gains: KingGuardRead['gains'] = []; const loses: KingGuardRead['loses'] = [];
  for (const c of cells(after)) {
    if (c.color !== me || c.type === 'p' || c.type === 'k') continue;
    const was = before.attackers(c.square, me); const now = after.attackers(c.square, me);
    if (was.length === 0 && now.length === 1 && now[0] === m.to) gains.push({ square: c.square, piece: c.type });
    if (was.includes(m.from as Square) && now.length === 0) {
      const blocked = was.find((g) => g !== m.from);
      const bp = blocked ? after.get(blocked) : null;
      loses.push({ square: c.square, piece: c.type, ...(blocked && bp ? { cut: { square: blocked, piece: bp.type } } : {}) });
    }
  }
  const thins: KingGuardThin[] = [];
  for (const c of cells(after)) {
    if (c.color !== me || c.type === 'p' || c.type === 'k') continue;
    const was = before.attackers(c.square, me); const now = after.attackers(c.square, me);
    if (!was.includes(m.from as Square) || was.length < 2 || now.length !== 1) continue;
    const g = after.get(now[0]); const e = eyedThrough(after, c.square, other(me));
    // The unit in between must be a piece: a pawn on the line is a wall, not a screen that steps aside or is taken
    // (read in the firing sample: "looks at it through the pawn on d6" was true and said nothing).
    if (!g || !e || e.through.piece === 'p') continue;
    thins.push({ square: c.square, piece: c.type, guard: { square: now[0], piece: g.type }, eyed: e.eyed, through: { square: e.through.square, piece: e.through.piece, mine: e.through.color === me } });
  }
  return gains.length || loses.length || thins.length ? { mover: me, from: m.from as Square, to: m.to as Square, gains, loses, thins } : null;
}

export interface OverextendedRead { mover: Color; pawn: Square; hitFrom: string }

export function overextended(fenBefore: string, san: string): OverextendedRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const { after, m } = p;
  if (m.piece !== 'p' || m.captured || relRank(m.to, m.color) < 4) return null;
  const me = m.color; const them = other(me);
  if (after.attackers(m.to as Square, me).length > 0) return null;
  // Overextended, not just forward: past the middle, or holding up a pawn of its own further on.
  const fwd = me === 'w' ? 1 : -1;
  const holds = [-1, 1].some((df) => { const t = sq(fileOf(m.to) + df, rankOf(m.to) + fwd); const x = t ? after.get(t) : null; return !!x && x.type === 'p' && x.color === me; });
  if (relRank(m.to, me) < 5 && !holds) return null;
  // Their pawn that hits it with one push: the push itself.
  const b = asSide(after, them);
  if (!b) return null;
  for (const mv of b.moves({ verbose: true })) {
    if (mv.piece !== 'p' || mv.captured) continue;
    const c = new Chess(b.fen());
    try { c.move({ from: mv.from, to: mv.to }); } catch { continue; }
    if (c.attackers(m.to as Square, them).includes(mv.to as Square)) return { mover: me, pawn: m.to as Square, hitFrom: mv.san };
  }
  return null;
}

export interface ChainReliefRead { mover: Color; pawn: Square; base: Square; head: Square }

export function chainRelief(fenBefore: string, san: string): ChainReliefRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const { before, after, m } = p;
  if (m.piece !== 'p' || m.captured) return null;
  const me = m.color; const them = other(me);
  for (const c of cells(before)) {
    if (c.color !== them || c.type !== 'p') continue;
    if (!pawnGuards(before, c.square, me).includes(m.from as Square) || pawnGuards(after, c.square, me).length > 0) continue;
    // The base of a chain: its own pawn stands diagonally ahead of it.
    const fwd = them === 'w' ? 1 : -1;
    const head = [-1, 1].map((df) => sq(fileOf(c.square) + df, rankOf(c.square) + fwd)).find((t) => t && after.get(t)?.type === 'p' && after.get(t)?.color === them);
    if (!head) continue;
    return { mover: me, pawn: m.to as Square, base: c.square, head };
  }
  return null;
}

// ───────────── the king: luftChoice, kingStuck ─────────────
export interface LuftRead { side: Color; king: Square; push: string; flight: Square; instead: { push: string; flight: Square; bishop: Square } | null; weakened: 'light' | 'dark' | null }

/** The castled king (g-file) behind three unmoved pawns, its pieces out, the
 *  enemy holding a rook or queen: the luft move, and which pawn makes it. */
export function luftChoice(fen: string, side: Color): LuftRead | null {
  let board: Chess;
  try { board = new Chess(fen); } catch { return null; }
  if (board.turn() !== side || board.inCheck()) return null;
  const them = other(side);
  const back = side === 'w' ? 1 : 8; const second = side === 'w' ? 2 : 7; const third = side === 'w' ? 3 : 6;
  const king = `g${back}` as Square;
  if (board.get(king)?.type !== 'k' || board.get(king)?.color !== side) return null;
  for (const f of ['f', 'g', 'h']) {
    const x = board.get(`${f}${second}` as Square);
    if (!x || x.type !== 'p' || x.color !== side) return null;
  }
  if (board.get(`g${third}` as Square) || board.get(`h${third}` as Square)) return null;
  const all = cells(board);
  if (!all.some((c) => c.color === them && (c.type === 'r' || c.type === 'q'))) return null;
  // Every minor piece out: the last safety step, not the first.
  if (all.some((c) => c.color === side && (c.type === 'n' || c.type === 'b') && rankOf(c.square) === back)) return null;
  const theirBishops = all.filter((c) => c.color === them && c.type === 'b');
  const hFlight = `h${second}` as Square; const gFlight = `g${second}` as Square;
  const onColour = (s: Square) => theirBishops.find((b) => isLightSquare(b.square) === isLightSquare(s));
  const hCover = onColour(hFlight);
  const gCover = onColour(gFlight);
  if (hCover && !gCover) {
    return { side, king, push: `g${third}`, flight: gFlight, instead: { push: `h${third}`, flight: hFlight, bishop: hCover.square }, weakened: isLightSquare(gFlight) ? 'light' : 'dark' };
  }
  if (!hCover) return { side, king, push: `h${third}`, flight: hFlight, instead: null, weakened: null };
  return null;
}

export interface KingStuckRead { side: Color; king: Square; home: Square[]; blocksCastle: { square: Square; piece: PieceSymbol } | null }

/** A king still in the middle (d-, e- or f-file, its first two ranks) while
 *  the other king is castled, with pieces still at home. */
export function kingStuck(fen: string, side: Color): KingStuckRead | null {
  let board: Chess;
  try { board = new Chess(fen); } catch { return null; }
  const them = other(side);
  const all = cells(board);
  const k = all.find((c) => c.type === 'k' && c.color === side);
  const ek = all.find((c) => c.type === 'k' && c.color === them);
  if (!k || !ek || !'def'.includes(k.square[0]) || relRank(k.square, side) > 2) return null;
  // Past the opening: a king in the middle at move eight is still normal.
  if (Number(fen.split(' ')[5] ?? '0') < 12) return null;
  if (relRank(ek.square, them) !== 1 || !'abcgh'.includes(ek.square[0])) return null;
  const back = side === 'w' ? 1 : 8;
  const home = all.filter((c) => c.color === side && rankOf(c.square) === back
    && ((c.type === 'b' && 'cf'.includes(c.square[0])) || (c.type === 'n' && 'bg'.includes(c.square[0])) || (c.type === 'r' && 'ah'.includes(c.square[0])))).map((c) => c.square);
  if (!home.some((s) => board.get(s)?.type !== 'r')) return null;
  const rights = fen.split(' ')[2] ?? '-';
  const short = side === 'w' ? 'K' : 'k';
  const blockSq = rights.includes(short) && k.square[0] === 'e' ? (['f', 'g'].map((f) => `${f}${back}` as Square).find((s) => board.get(s) && board.get(s)?.color === side) ?? null) : null;
  const blocks = blockSq ? { square: blockSq, piece: board.get(blockSq)?.type ?? 'p' } : null;
  return { side, king: k.square, home: home.sort(), blocksCastle: blocks };
}

// ───────────── the board: castling short onto a side with no f-pawn ─────────────
export interface CastleShornRead { side: Color; king: Square; castleTo: Square; file: 'f' }

/** CASTLING INTO A THINNER SIDE (his "when Black castles kingside, that king
 *  side is not as safe as it used to be", after …fxe6): a king still on its
 *  home square with the right to castle short, whose f-pawn has left the
 *  f-file (no pawn of its own on it), while the other side still has its
 *  queen — the short side it would castle to has lost a cover pawn. */
export function castleShorn(fen: string, side: Color): CastleShornRead | null {
  let board: Chess;
  try { board = new Chess(fen); } catch { return null; }
  const rights = fen.split(' ')[2] ?? '-';
  if (!rights.includes(side === 'w' ? 'K' : 'k')) return null;
  const back = side === 'w' ? 1 : 8;
  const all = cells(board);
  if (!all.some((c) => c.type === 'k' && c.color === side && c.square === `e${back}`)) return null;
  if (!all.some((c) => c.type === 'q' && c.color === other(side))) return null;
  if (all.some((c) => c.type === 'p' && c.color === side && c.square[0] === 'f')) return null;
  // The g- and h-pawns still home: the f-pawn alone is what has gone.
  if (!all.some((c) => c.type === 'p' && c.color === side && c.square === `g${side === 'w' ? 2 : 7}`)) return null;
  return { side, king: `e${back}` as Square, castleTo: `g${back}` as Square, file: 'f' };
}

// ───────────── fileTarget ─────────────
export interface FileTargetRead { mover: Color; pawn: Square; heavy: Square }

/** A pawn push to a square where no pawn of its side can ever guard it, on a
 *  file with no enemy pawn where an enemy rook or queen already bears on it
 *  (…f6 under the doubled rooks: a new target). */
export function fileTarget(fenBefore: string, san: string): FileTargetRead | null {
  const p = played(fenBefore, san);
  if (!p) return null;
  const { after, m } = p;
  if (m.piece !== 'p' || m.captured) return null;
  const me = m.color; const them = other(me);
  const all = cells(after);
  // Can ever be guarded: a pawn of its own on a next file, behind it.
  const guardable = all.some((c) => c.color === me && c.type === 'p' && Math.abs(fileOf(c.square) - fileOf(m.to)) === 1 && relRank(c.square, me) < relRank(m.to, me));
  if (guardable) return null;
  if (all.some((c) => c.color === them && c.type === 'p' && c.square[0] === m.to[0])) return null;
  const heavy = after.attackers(m.to as Square, them).find((a) => { const t = after.get(a)?.type; return (t === 'r' || t === 'q') && a[0] === m.to[0]; });
  return heavy ? { mover: me, pawn: m.to as Square, heavy } : null;
}

// ───────────── the board: an outpost a knight can jump to ─────────────
export interface OutpostWatchRead { side: Color; knight: Square; square: Square; pawn: Square; watcher: { square: Square; piece: PieceSymbol } | null;
  /** Every other knight or bishop of theirs on the square too (mirror PmStO-m1Eu4 #95: the b7 bishop AND the f6 knight watch d5). */
  alsoWatch: Array<{ square: Square; piece: PieceSymbol }> }

/** THE OUTPOST TO WATCH (his "a Black outpost on d4 is a positional risk that
 *  White must fight", "if White trades on d4 the knight is replaced by a very
 *  annoying pawn"): a knight of `side`, not already on an outpost, is one hop
 *  from an empty central square (files c–f) in the other side's half (its
 *  fifth or sixth rank) that a pawn of `side` guards and no pawn of the other
 *  side can ever attack (`outpost.isOutpost`, pawn support required).
 *  `watcher` is a knight or bishop of the other side that covers the square
 *  now: trading it for the knight there brings the guarding pawn onto it. */
export function outpostWatch(fen: string, side: Color): OutpostWatchRead | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const them = other(side);
  const hops: ReadonlyArray<readonly [number, number]> = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
  let best: OutpostWatchRead | null = null;
  for (const c of cells(b)) {
    if (c.color !== side || c.type !== 'n') continue;
    // Already ON an outpost in their half: nothing to jump to. A knight on its
    // own fourth rank (d4 with their c- and e-pawns gone) is safe from pawns,
    // but it is not deep in their camp — the square ahead still is (Builder C,
    // r5, J4Wz Nd4 eyeing c6).
    if (relativeRank(c.square, side) >= 5 && isOutpost(b, c.square, side, false)) continue;
    for (const [df, dr] of hops) {
      const f = c.square.charCodeAt(0) - 97 + df; const r = Number(c.square[1]) - 1 + dr;
      if (f < 2 || f > 5 || r < 0 || r > 7) continue;
      const to = `${String.fromCharCode(97 + f)}${r + 1}` as Square;
      const rel = relativeRank(to, side);
      if (rel < 5 || rel > 6 || b.get(to)) continue;
      if (!isOutpost(b, to, side, true)) continue;
      const pawn = b.attackers(to, side).find((a) => b.get(a)?.type === 'p');
      if (!pawn) continue;
      const ws = b.attackers(to, them).filter((a) => { const t = b.get(a)?.type; return t === 'n' || t === 'b'; });
      const w = ws[0];
      const read: OutpostWatchRead = { side, knight: c.square, square: to, pawn, watcher: w ? { square: w, piece: b.get(w)!.type } : null, alsoWatch: ws.slice(1).map((x) => ({ square: x, piece: b.get(x)!.type })) };
      if (!best || (read.watcher && !best.watcher)) best = read;
    }
  }
  return best;
}

/** EVERY READ OF ONE MOVE, and of the board it leaves — the registry's one call. */
// ───────────── the board: an advanced pawn's clamp on their development ─────────────
export interface PawnClampRead { side: Color; pawn: Square; taken: Array<{ square: Square; piece: PieceSymbol; from: Square }>;
  /** The clamp pawn is under attack: the units of theirs hitting it and of
   *  `side` guarding it (null when nothing hits it). */
  hit: { by: Array<{ square: Square; piece: PieceSymbol }>; guards: Array<{ square: Square; piece: PieceSymbol }> } | null }

/** THE PAWN THAT CLAMPS (his "e5 takes f6 from the knight and d6 from the
 *  bishop", "the e5 pawn clamps Black"): a pawn of `side` on its fifth rank
 *  hits two empty squares that minors of theirs still at home would develop
 *  to. */
export function pawnClamp(fen: string, side: Color): PawnClampRead | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const them = other(side);
  const fifth = side === 'w' ? '5' : '4';
  const home = them === 'w' ? '1' : '8';
  const flip = fen.split(' '); flip[1] = them; flip[3] = '-';
  let tb: Chess;
  try { tb = new Chess(flip.join(' ')); } catch { return null; }
  const dev = tb.moves({ verbose: true }).filter((m) => (m.piece === 'n' || m.piece === 'b') && m.from[1] === home && !m.captured);
  for (const c of cells(b)) {
    if (c.color !== side || c.type !== 'p' || c.square[1] !== fifth) continue;
    const taken: PawnClampRead['taken'] = [];
    for (const df of [-1, 1]) {
      const f = c.square.charCodeAt(0) + df;
      if (f < 97 || f > 104) continue;
      const t = `${String.fromCharCode(f)}${Number(fifth) + (side === 'w' ? 1 : -1)}` as Square;
      if (b.get(t)) continue;
      const d = dev.find((m) => m.to === t);
      if (d) taken.push({ square: t, piece: d.piece, from: d.from });
    }
    if (taken.length >= 2) {
      const units = (sqs: Square[]): Array<{ square: Square; piece: PieceSymbol }> => sqs.map((q) => ({ square: q, piece: b.get(q)!.type }));
      const by = b.attackers(c.square, them);
      return { side, pawn: c.square, taken, hit: by.length ? { by: units(by), guards: units(b.attackers(c.square, side)) } : null };
    }
  }
  return null;
}

export function squareReads(fenBefore: string, san: string, line: readonly string[] | null): {
  guards: SquareGuardsRead | null; taken: OwnSquareTakenRead | null; vacated: VacatedRead | null; rim: RimSquareRead | null;
  reroute: RerouteRead | null; bishop: BishopLeftRead | null; guardLost: GuardLostRead | null; overextended: OverextendedRead | null;
  fileTarget: FileTargetRead | null; relief: ChainReliefRead | null; kingGuard: KingGuardRead | null;
  board: { adrift: QueenAdriftRead[]; stuck: KingStuckRead[]; luft: LuftRead | null; clamp: PawnClampRead[]; outpost: OutpostWatchRead[]; shorn: CastleShornRead[]; satOn: SquareSatOnRead[] } | null;
} {
  let fenAfter: string | null = null;
  try { const c = new Chess(fenBefore); c.move(san); fenAfter = c.fen(); } catch { fenAfter = null; }
  const sides: Color[] = ['w', 'b'];
  return {
    guards: squareGuards(fenBefore, san), taken: ownSquareTaken(fenBefore, san), vacated: vacatedFor(fenBefore, san, line),
    rim: rimSquare(fenBefore, san), reroute: knightReroute(fenBefore, san), bishop: bishopLeft(fenBefore, san),
    guardLost: guardLost(fenBefore, san), overextended: overextended(fenBefore, san), fileTarget: fileTarget(fenBefore, san),
    relief: chainRelief(fenBefore, san), kingGuard: kingGuard(fenBefore, san),
    board: fenAfter ? {
      adrift: sides.map((s) => queenAdrift(fenAfter as string, s)).filter((x): x is QueenAdriftRead => !!x),
      stuck: sides.map((s) => kingStuck(fenAfter as string, s)).filter((x): x is KingStuckRead => !!x),
      luft: luftChoice(fenAfter, new Chess(fenAfter).turn()),
      clamp: sides.map((s) => pawnClamp(fenAfter as string, s)).filter((x): x is PawnClampRead => !!x),
      outpost: sides.map((s) => outpostWatch(fenAfter as string, s)).filter((x): x is OutpostWatchRead => !!x),
      shorn: sides.map((s) => castleShorn(fenAfter as string, s)).filter((x): x is CastleShornRead => !!x),
      satOn: sides.map((s) => squareSatOn(fenAfter as string, s)).filter((x): x is SquareSatOnRead => !!x),
    } : null,
  };
}
