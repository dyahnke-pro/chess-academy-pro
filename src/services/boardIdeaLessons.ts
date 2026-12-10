// boardIdeaLessons — BOARD IDEAS THE LABELLER FOUND NO COMPUTER SAYS (Danya
// build, Builder b19, 2026-12-09; work-b19: games 31–34, round r7).
//
// Each lesson is a state of the board read from chess.js alone, returned as
// DATA naming this board's pieces and squares, carried by `situationLesson`
// (one more row of its table, the event in the claim key) and worded by
// `teachingSentence.renderBoardIdeaLesson`. A lesson reads the board after
// the move for the side to move (its next decision) and for the side that
// just moved (what its move sets up), as the existing lessons do.
//
//  - king-decoy: a capture-check on the pawn beside their king that only the
//    king can take back, with the queens facing (or about to face) each
//    other: the decoy that drags the king off its queen. Not yet (the line is
//    shut or another piece still guards the queen) or it works (OE2p #29,
//    #41–#44).
//  - bishop-squares: a bishop still at home in the opening with exactly two
//    active squares (each hits something), or the last minor at home with
//    four or more safe squares (OE2p #22, OMpu #53).
//  - f-lever: the f-pawn on its fourth rank, the next push offered to an
//    enemy pawn, their king castled short and a rook ready on the f-file:
//    the push opens the file toward the king (OE2p #90, #94, #178).
//  - h-pawn-sac: their castled king behind a pawn on h6 (h3) guarded by the
//    g-pawn alone, a bishop already aimed at it, and the queen behind the
//    bishop (ready) or one quiet move from getting there (prepare)
//    (OMpu #81, #83, QVw8 #177, QJ3Y #39).
//  - stop-push: a pawn push whose whole job is to stop an enemy pawn's push
//    that would hit one of the mover's pieces (QVw8 #167).
//
// Pure: chess.js and the reads it imports.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { sideToMoveAs, checkThenMateAgainst } from './threatOut';
import { legalSeeGainFor, asIfToMove } from './positionReadingService';
import { isOutpost } from './outpost';
import { rawFiring } from './firingSwitch';

export interface IdeaPiece { square: Square; piece: PieceSymbol }

export type BoardIdeaLesson =
  /** A capture-check on the pawn beside their king, only the king able to take back: the decoy off the queen. */
  | { id: 'king-decoy'; event: 'not-yet' | 'works'; owner: Color; decoy: string; take: string; piece: IdeaPiece; pawn: Square; king: Square; queen: Square; myQueen: Square; guards: IdeaPiece[]; stillGuards: IdeaPiece[]; blockers: Square[]; stepUp: Square[] }
  /** A bishop at home in the opening: two active squares to choose between, or many squares as the last minor home. */
  | { id: 'bishop-squares'; event: 'choice' | 'many'; owner: Color; bishop: Square; squares: Square[]; active: Array<{ square: Square; hits: IdeaPiece[] }> }
  /** The f-pawn on its fourth rank, the push offered to an enemy pawn, opening the f-file toward a king castled short. */
  | { id: 'f-lever'; event: 'plan'; owner: Color; pawn: Square; push: Square; takers: Square[]; king: Square; rook: Square | null; castle: boolean }
  /** Their castled king behind an h-pawn on its third rank guarded by the g-pawn alone, a bishop aimed at it, the queen behind it or one move away. */
  | { id: 'h-pawn-sac'; event: 'ready' | 'prepare'; owner: Color; pawn: Square; guard: Square; king: Square; bishop: Square; queen: Square; via: Square[]; cover: Array<{ san: string; piece: IdeaPiece }> }
  /** THE MOVE ORDER: take the guard first, then recapture. The other order (recapture first) lets the guard
   *  take back and win material; with the guard taken first, the recapture is safe. Played (the move took the
   *  guard first) or available (the side to move has that order in front of it). */
  | { id: 'unmask-bishop'; event: 'played' | 'available' | 'when-free'; owner: Color; pawn: Square; push: Square; bishop: Square; sees: Square[]; king: Square; blocker: IdeaPiece | null }
  | { id: 'kick-route'; event: 'played'; owner: Color; pawn: Square; knight: Square; via: Square; reaches: Square[]; king: Square }
  /** One side's pieces much more passive than the other's (legal piece moves, knights to queens), with the
   *  passive side's stuck pieces named and, when three or more of them sit together on their back two ranks,
   *  said to be clumped (OMpu #75/#234, QVw8 #181). */
  | { id: 'passive-side'; event: 'stands'; owner: Color; stuck: IdeaPiece[]; clumped: boolean; theirMoves: number; ownMoves: number }
  /** The move just played leaves the side to move a check after which every answer allows mate in one (OE2p #118). */
  | { id: 'allows-mate'; event: 'two'; owner: Color; check: string; checkFrom: Square; reply: string; mate: string; mateOn: Square }
  /** A knight still on its own back two ranks with a two-move road to a square in the other half by the other
   *  king that no enemy pawn hits: the road, what it hits there, and what covers the square for now (QJ3Y #15/#16). */
  | { id: 'knight-road'; event: 'road'; owner: Color; knight: Square; via: Square[]; to: Square; hits: IdeaPiece[]; covered: IdeaPiece[]; king: Square }
  /** Read from the moves before (b19 r3): a capture made earlier took the guard of a square, so the other
   *  capture could follow (QJ3Y #65/#66). */
  | { id: 'past-guard'; event: 'past'; owner: Color; first: string; then: string; guard: IdeaPiece; square: Square; answer: string }
  /** Read from the moves before: a bishop came to a square where it pinned a piece to the queen or king, and a
   *  later move took that piece (QJ3Y #64). */
  | { id: 'pin-purpose'; event: 'cashed' | 'standing'; owner: Color; arrival: string; bishop: Square; pinned: IdeaPiece; behind: IdeaPiece; take: string | null }
  /** Read from the moves before: the side's last pawn move cleared its home bishop's diagonal (OE2p #136). */
  | { id: 'diagonal-opened'; event: 'opened'; owner: Color; move: string; bishop: Square; reach: Square }
  /** A knight still on its home square past the opening: the squares it can reach in two moves (and the
   *  farther ones in three) that no enemy pawn hits — its roads back into the game (OMpu #238). */
  | { id: 'home-knight-roads'; event: 'home'; owner: Color; knight: Square; two: Square[]; three: Square[] }
  /** On the board the move is played from: a knight of the side waiting (not to move) on a central outpost no
   *  pawn of the mover's can ever chase, not yet guarded by a pawn, and its own pawn push that would cement it
   *  (OMpu #215/#216). */
  | { id: 'knight-outpost'; event: 'fine'; owner: Color; knight: Square; cement: string[] }
  /** THE SAME TRICK WITH THE KING UNCASTLED (QVw8 #147): the side to move's capture run (capture, take back,
   *  capture, take back, take back) would come with check if the other king still stood on e1 (e8) — read on
   *  that hypothetical board — but with it castled there is no check, and at the run's end the other side wins
   *  a piece back. */
  | { id: 'castled-trick'; event: 'fails'; owner: Color; line: string[]; checks: string[]; wins: string; home: Square }
  /** THE SAME BOARD WITH A PIECE STILL HOME (OE2p #160–#162): an enemy knight or bishop off its home square
   *  stands between one of the side to move's pieces and the enemy king; put back home (read on that
   *  hypothetical board), a move of that piece would be check, the queen would have to block, and taking it
   *  wins the queen back — with the piece where it is, none of that works. */
  | { id: 'home-piece-blocks'; event: 'counterfactual'; owner: Color; blocker: IdeaPiece; home: Square; check: string; block: string; take: string; still: string | null }
  /** The move takes a piece off the only guard of a square by its own king that an enemy knight can now jump
   *  to, no pawn able to hit it there (QJ3Y #31). */
  /** The capture takes off the guard of an enemy unit the mover hits: after the recapture (none taking the
   *  guard's place) the unit is attacked more than defended and falls (OMpu #43: "Bxf3 removes the defender
   *  of the pawn"). */
  /** The move hits the lone guard of an enemy unit the mover already attacks (a king by check, or any guard
   *  it attacks), and whatever they answer the unit is left undefended and falls (J4W #120–#127: a bishop
   *  guarded only by the king; Nd7+ drives the king off). */
  /** A promotion to a rook, bishop or knight that mates (D7sb #139: "do not be afraid to promote to a rook when
   *  it is mate"): `queenToo` when a queen would have mated as well. */
  | { id: 'opens-king-diagonal'; event: 'played'; owner: Color; move: string; king: Square; opened: Square; checks: string[] }
  /** A bishop on a long diagonal (a1–h8 or h1–a8) whose first unit along it is an enemy pawn guarded by a
   *  pawn: it "bites on granite" (25w #4: "c3 means the bishop on g7 bites on granite against d4").
   *  `played`: the move made the guard or the bishop's arrival; `standing` otherwise (raw firing only). */
  /** A pawn move onto the colour of the mover's only bishop that takes squares from it (3XUh #94: "f4
   *  pushes the pawn to a dark square"): `lost` are the squares the bishop reached before and no longer does. */
  | { id: 'pawn-on-bishop-colour'; event: 'played'; owner: Color; move: string; pawn: Square; bishop: Square; dark: boolean; lost: Square[] }
  | { id: 'granite-bishop'; event: 'played' | 'standing'; owner: Color; bishop: Square; pawn: Square; guards: Square[] }
  | { id: 'underpromote-mate'; event: 'played'; owner: Color; piece: PieceSymbol; square: Square; queenToo: boolean }
  | { id: 'dislodge-guard'; event: 'played'; owner: Color; guard: IdeaPiece; target: IdeaPiece; take: string }
  | { id: 'removes-defender'; event: 'played'; owner: Color; guard: IdeaPiece; target: IdeaPiece; recapture: string | null }
  | { id: 'gives-up-square'; event: 'played'; owner: Color; piece: IdeaPiece; square: Square; knight: Square; king: Square; shield: number }
  | { id: 'guard-first'; event: 'played' | 'available'; owner: Color; first: string; then: string; guard: IdeaPiece; square: Square; answer: string; wins: number }
  /** A pawn push whose job is to stop an enemy pawn push that would hit the mover's piece. */
  | { id: 'stop-push'; event: 'played'; owner: Color; pawn: Square; stops: string; enemy: Square; target: Square; threatened: IdeaPiece };

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const FILES = 'abcdefgh';
const fileOf = (s: string): number => FILES.indexOf(s[0]);
const rankOf = (s: string): number => Number(s[1]) - 1;
const sqAt = (f: number, r: number): Square | null => (f < 0 || f > 7 || r < 0 || r > 7 ? null : `${FILES[f]}${r + 1}` as Square);
/** The rank counted from `col`'s own back rank (0 = home rank). */
const relRank = (col: Color, s: string): number => (col === 'w' ? rankOf(s) : 7 - rankOf(s));
const fwd = (col: Color): number => (col === 'w' ? 1 : -1);
const near = (a: string, b: string): boolean => a !== b && Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b))) === 1;
const fullMove = (fen: string): number => Number(fen.split(' ')[5] ?? 99);

function pieces(c: Chess, col: Color): IdeaPiece[] {
  const out: IdeaPiece[] = [];
  for (const row of c.board()) for (const x of row) if (x && x.color === col) out.push({ square: x.square, piece: x.type });
  return out;
}
const kingAt = (c: Chess, col: Color): Square | null => pieces(c, col).find((p) => p.piece === 'k')?.square ?? null;
const hasQueen = (c: Chess, col: Color): boolean => pieces(c, col).some((p) => p.piece === 'q');
function asSide(fen: string, col: Color): Chess | null {
  const f = sideToMoveAs(fen, col);
  if (!f) return null;
  try { return new Chess(f); } catch { return null; }
}
const at = (c: Chess, s: Square): IdeaPiece | null => { const p = c.get(s); return p ? { square: s, piece: p.type } : null; };

/** The squares strictly between two squares on one file, rank or diagonal; null when they share no line. */
function between(a: string, b: string): Square[] | null {
  const df = fileOf(b) - fileOf(a); const dr = rankOf(b) - rankOf(a);
  if (!(df === 0 || dr === 0 || Math.abs(df) === Math.abs(dr)) || (df === 0 && dr === 0)) return null;
  const sf = Math.sign(df); const sr = Math.sign(dr);
  const out: Square[] = [];
  for (let f = fileOf(a) + sf, r = rankOf(a) + sr; f !== fileOf(b) || r !== rankOf(b); f += sf, r += sr) out.push(sqAt(f, r)!);
  return out;
}
const isDiagonal = (a: string, b: string): boolean => a !== b && Math.abs(fileOf(a) - fileOf(b)) === Math.abs(rankOf(a) - rankOf(b));
const isStraight = (a: string, b: string): boolean => a !== b && (fileOf(a) === fileOf(b) || rankOf(a) === rankOf(b));
/** A pawn on its own starting rank. */
const pawnHome = (c: Chess, s: Square): boolean => { const p = c.get(s); return !!p && p.type === 'p' && relRank(p.color, s) === 1; };

// ── king-decoy ──

/** On `x` (owner to move): the decoy capture-check off their queen. */
function kingDecoyOn(x: Chess, owner: Color): BoardIdeaLesson | null {
  if (x.inCheck()) return null;
  const foe = other(owner);
  const king = kingAt(x, foe);
  const queen = pieces(x, foe).find((p) => p.piece === 'q');
  const mine = pieces(x, owner).find((p) => p.piece === 'q');
  if (!king || !queen || !mine || !near(king, queen.square)) return null;
  const line = between(mine.square, queen.square);
  if (!line) return null;
  // The queens must be able to meet along that line (a queen slides both ways).
  if (!isDiagonal(mine.square, queen.square) && !isStraight(mine.square, queen.square)) return null;
  // An untouched home pawn between them: the files have not even started to open.
  if (line.some((s) => pawnHome(x, s))) return null;
  for (const m of x.moves({ verbose: true })) {
    if (m.captured !== 'p' || (m.piece !== 'b' && m.piece !== 'n') || !m.san.includes('+')) continue;
    if (!near(m.to, king)) continue;
    const d = new Chess(x.fen()); d.move(m.san);
    const takers = d.attackers(m.to as Square, foe);
    if (takers.length !== 1 || takers[0] !== king) continue;
    const kx = d.moves({ verbose: true }).find((r) => r.piece === 'k' && r.to === m.to);
    if (!kx) continue;
    const e = new Chess(d.fen()); e.move(kx.san);
    const guards = x.attackers(queen.square, foe).flatMap((s) => { const p = at(x, s); return p ? [p] : []; });
    const stillGuards = e.attackers(queen.square, foe).filter((s) => s !== m.to).flatMap((s) => { const p = at(e, s); return p ? [p] : []; });
    const kingStill = near(m.to, queen.square);
    const blockers = line.filter((s) => !!e.get(s));
    const works = !blockers.length && !stillGuards.length && !kingStill;
    const stepUp = works ? d.moves({ verbose: true }).filter((r) => r.piece === 'k' && r.to !== m.to && near(r.to, queen.square)).map((r) => r.to as Square) : [];
    return { id: 'king-decoy', event: works ? 'works' : 'not-yet', owner, decoy: m.san, take: kx.san, piece: { square: m.from as Square, piece: m.piece }, pawn: m.to as Square, king, queen: queen.square, myQueen: mine.square, guards, stillGuards, blockers, stepUp };
  }
  return null;
}

function kingDecoyLesson(c: Chess): BoardIdeaLesson | null {
  const toMove = c.turn();
  const now = kingDecoyOn(c, toMove);
  if (now) return now;
  // The side that just moved: what its move sets up for its next turn.
  const pass = asSide(c.fen(), other(toMove));
  return pass ? kingDecoyOn(pass, other(toMove)) : null;
}

// ── bishop-squares ──

const BISHOP_HOME: Record<Color, Square[]> = { w: ['c1', 'f1'], b: ['c8', 'f8'] };
const MINOR_HOME: Record<Color, Square[]> = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] };

/** What a bishop on `to` hits on `d`: their pieces (not the king), and a pawn beside their king that only the king guards. */
function bishopHits(d: Chess, to: Square, owner: Color): IdeaPiece[] {
  const foe = other(owner);
  const king = kingAt(d, foe);
  const out: IdeaPiece[] = [];
  for (const p of pieces(d, foe)) {
    if (p.piece === 'k') continue;
    if (!d.attackers(p.square, owner).includes(to)) continue;
    if (p.piece === 'p') {
      if (!king || !near(p.square, king)) continue;
      const guards = d.attackers(p.square, foe);
      if (guards.length !== 1 || guards[0] !== king) continue;
    }
    out.push(p);
  }
  return out;
}

function bishopSquaresFor(after: Chess, owner: Color): BoardIdeaLesson | null {
  const x = owner === after.turn() ? after : asSide(after.fen(), owner);
  if (!x || x.inCheck()) return null;
  const foe = other(owner);
  const out: BoardIdeaLesson[] = [];
  for (const home of BISHOP_HOME[owner]) {
    const b = x.get(home);
    if (!b || b.type !== 'b' || b.color !== owner) continue;
    const safe: Square[] = [];
    const active: Array<{ square: Square; hits: IdeaPiece[] }> = [];
    for (const m of x.moves({ verbose: true })) {
      if (m.from !== home || m.captured) continue;
      const d = new Chess(x.fen()); d.move(m.san);
      const to = m.to as Square;
      if (d.attackers(to, foe).some((s) => d.get(s)?.type === 'p')) continue;
      if (legalSeeGainFor(d.fen(), to, foe) > 0) continue;
      safe.push(to);
      const hits = bishopHits(d, to, owner);
      if (hits.length) active.push({ square: to, hits });
    }
    if (active.length === 2) out.push({ id: 'bishop-squares', event: 'choice', owner, bishop: home, squares: safe, active });
    else if (safe.length >= 4) {
      const otherHome = MINOR_HOME[owner].filter((s) => s !== home).some((s) => { const p = x.get(s); return !!p && p.color === owner && (p.type === 'n' || p.type === 'b'); });
      if (!otherHome) out.push({ id: 'bishop-squares', event: 'many', owner, bishop: home, squares: safe, active });
    }
  }
  return out[0] ?? null;
}

function bishopSquaresLessons(c: Chess): BoardIdeaLesson[] {
  if (fullMove(c.fen()) > 15 || !hasQueen(c, 'w') || !hasQueen(c, 'b')) return [];
  const out: BoardIdeaLesson[] = [];
  for (const owner of [c.turn(), other(c.turn())] as Color[]) {
    const l = bishopSquaresFor(c, owner);
    if (l) out.push(l);
  }
  return out;
}

// ── f-lever ──

function fLeverFor(c: Chess, owner: Color): BoardIdeaLesson | null {
  const foe = other(owner);
  const pawn = owner === 'w' ? 'f4' : 'f5';
  const push = owner === 'w' ? 'f5' : 'f4';
  const p = c.get(pawn as Square);
  if (!p || p.type !== 'p' || p.color !== owner || c.get(push as Square)) return null;
  const king = kingAt(c, foe);
  if (!king || relRank(foe, king) !== 0 || fileOf(king) < 5) return null;
  // The enemy pawns that can take on the push square.
  const takers = (['e', 'g'] as const).flatMap((f) => {
    const s = `${f}${rankOf(push) + 1 + fwd(owner)}` as Square;
    const q = c.get(s);
    return q && q.type === 'p' && q.color === foe ? [s] : [];
  });
  if (!takers.length) return null;
  // A rook of the owner on the f-file behind the pawn, nothing between; or the right to castle short.
  let rook: Square | null = null;
  for (let r = rankOf(pawn) - fwd(owner); r >= 0 && r <= 7; r -= fwd(owner)) {
    const s = sqAt(5, r)!;
    const q = c.get(s);
    if (!q) continue;
    if (q.type === 'r' && q.color === owner) rook = s;
    break;
  }
  const rights = c.fen().split(' ')[2] ?? '-';
  const castle = !rook && rights.includes(owner === 'w' ? 'K' : 'k');
  if (!rook && !castle) return null;
  return { id: 'f-lever', event: 'plan', owner, pawn: pawn as Square, push: push as Square, takers, king, rook, castle };
}

function fLeverLesson(c: Chess): BoardIdeaLesson | null {
  return fLeverFor(c, other(c.turn())) ?? fLeverFor(c, c.turn());
}

// ── h-pawn-sac ──

function hPawnSacFor(c: Chess, owner: Color): BoardIdeaLesson | null {
  const foe = other(owner);
  const king = kingAt(c, foe);
  if (!king || relRank(foe, king) !== 0 || fileOf(king) < 6) return null;
  const pawn = sqAt(7, foe === 'b' ? 5 : 2)!;
  const guard = sqAt(6, foe === 'b' ? 6 : 1)!;
  const hp = c.get(pawn); const gp = c.get(guard);
  if (!hp || hp.type !== 'p' || hp.color !== foe || !gp || gp.type !== 'p' || gp.color !== foe) return null;
  // The g-pawn alone guards it (the king may stand beside it on h7/h2: then it is no sacrifice target).
  const guards = c.attackers(pawn, foe);
  if (guards.length !== 1 || guards[0] !== guard) return null;
  const bishop = c.attackers(pawn, owner).find((s) => c.get(s)?.type === 'b');
  if (!bishop) return null;
  // The line from h6 through the bishop, beyond it: where the queen stands behind the bishop.
  const sf = Math.sign(fileOf(bishop) - fileOf(pawn)); const sr = Math.sign(rankOf(bishop) - rankOf(pawn));
  const behind: Square[] = [];
  for (let f = fileOf(bishop) + sf, r = rankOf(bishop) + sr; ; f += sf, r += sr) {
    const s = sqAt(f, r);
    if (!s) break;
    behind.push(s);
  }
  const queen = pieces(c, owner).find((p) => p.piece === 'q');
  if (!queen) return null;
  // Ready: the queen on that line with nothing between it and the bishop.
  const qi = behind.indexOf(queen.square);
  if (qi >= 0 && behind.slice(0, qi).every((s) => !c.get(s))) {
    return { id: 'h-pawn-sac', event: 'ready', owner, pawn, guard, king, bishop, queen: queen.square, via: [], cover: [] };
  }
  // Prepare: one quiet, safe queen move onto that line with nothing between it and the bishop.
  const x = owner === c.turn() ? c : asSide(c.fen(), owner);
  if (!x || x.inCheck()) return null;
  const via: Square[] = [];
  for (const m of x.moves({ verbose: true })) {
    if (m.piece !== 'q' || m.captured) continue;
    const i = behind.indexOf(m.to as Square);
    if (i < 0) continue;
    const d = new Chess(x.fen()); d.move(m.san);
    if (!behind.slice(0, i).every((s) => !d.get(s))) continue;
    if (legalSeeGainFor(d.fen(), m.to as Square, foe) > 0) continue;
    via.push(m.to as Square);
  }
  if (!via.length) return null;
  return { id: 'h-pawn-sac', event: 'prepare', owner, pawn, guard, king, bishop, queen: queen.square, via, cover: sacTooEarly(x, bishop, pawn, guard, owner) };
}

/** THE ORDER OF THE SACRIFICE: Bxh6 before the battery. After Bxh6 gxh6 (the queen not yet behind the
 *  bishop), the defender's quiet moves that guard h6 in time — the reason the battery comes first. */
function sacTooEarly(x: Chess, bishop: Square, pawn: Square, guard: Square, owner: Color): Array<{ san: string; piece: IdeaPiece }> {
  const foe = other(owner);
  const d = new Chess(x.fen());
  const take = d.moves({ verbose: true }).find((m) => m.from === bishop && m.to === pawn);
  if (!take) return [];
  d.move(take.san);
  const back = d.moves({ verbose: true }).find((m) => m.from === guard && m.to === pawn);
  if (!back) return [];
  d.move(back.san);
  const f = asSide(d.fen(), foe);
  if (!f) return [];
  const out: Array<{ san: string; piece: IdeaPiece }> = [];
  for (const m of f.moves({ verbose: true })) {
    if (m.captured || m.piece === 'p' || m.piece === 'k') continue;
    const e = new Chess(f.fen()); e.move(m.san);
    if (!e.attackers(pawn, foe).includes(m.to as Square)) continue;
    out.push({ san: m.san, piece: { square: m.from as Square, piece: m.piece } });
  }
  return out;
}

function hPawnSacLesson(c: Chess): BoardIdeaLesson | null {
  return hPawnSacFor(c, c.turn()) ?? hPawnSacFor(c, other(c.turn()));
}

// ── stop-push ──

function stopPushLesson(fenBefore: string, san: string, c: Chess): BoardIdeaLesson | null {
  let m: ReturnType<Chess['move']> | null;
  try { m = new Chess(fenBefore).move(san); } catch { return null; }
  if (!m || m.piece !== 'p' || m.captured || m.promotion) return null;
  const owner = m.color; const foe = other(owner);
  const to = m.to as Square;
  // The moved pawn hits no enemy unit: its job is not an attack.
  const hit = [fileOf(to) - 1, fileOf(to) + 1].map((f) => sqAt(f, rankOf(to) + fwd(owner))).filter((s): s is Square => !!s);
  if (hit.some((s) => { const p = c.get(s); return !!p && p.color === foe; })) return null;
  for (const target of hit) {
    // An enemy pawn that could push onto `target` (one step, or two from home).
    const one = sqAt(fileOf(target), rankOf(target) - fwd(foe));
    const two = sqAt(fileOf(target), rankOf(target) - 2 * fwd(foe));
    let enemy: Square | null = null;
    const p1 = one ? c.get(one) : null;
    if (one && p1 && p1.type === 'p' && p1.color === foe) enemy = one;
    else if (one && !p1 && two) { const p2 = c.get(two); if (p2 && p2.type === 'p' && p2.color === foe && relRank(foe, two) === 1) enemy = two; }
    if (!enemy) continue;
    // Before the move, that push was not already covered by the owner's pawns, and from `target` it would hit a piece of the owner.
    const before = new Chess(fenBefore);
    if (before.attackers(target, owner).some((s) => before.get(s)?.type === 'p')) continue;
    const victims = [fileOf(target) - 1, fileOf(target) + 1].map((f) => sqAt(f, rankOf(target) + fwd(foe))).filter((s): s is Square => !!s)
      .flatMap((s) => { const p = c.get(s); return p && p.color === owner && p.type !== 'p' && p.type !== 'k' ? [{ square: s, piece: p.type }] : []; });
    if (!victims.length) continue;
    return { id: 'stop-push', event: 'played', owner, pawn: to, stops: `${foe === 'b' ? '…' : ''}${target}`, enemy, target, threatened: victims[0] };
  }
  return null;
}

// ── guard-first (the move order) ──

/** On `x` (owner to move): the owner's capture `first` of an enemy piece that is the guard of a square where
 *  the owner's other capture `then` would otherwise be taken back at a loss. Tested on the board: `then` at
 *  once lets the guard win material there; after `first` (the owner moving again), `then` is safe. */
function guardFirstOn(x: Chess, owner: Color, onlyFirst: string | null): { first: string; then: string; guard: IdeaPiece; square: Square; answer: string; wins: number } | null {
  const foe = other(owner);
  if (x.inCheck()) return null;
  const moves = x.moves({ verbose: true });
  for (const f of moves) {
    if (!f.captured || f.captured === 'p' || (onlyFirst && f.san !== onlyFirst)) continue;
    const guardSq = f.to as Square;
    for (const y of moves) {
      if (!y.captured || y.to === guardSq || y.from === f.from) continue;
      const t = y.to as Square;
      // The other order: `then` at once, and the guard takes back at a profit.
      const a = new Chess(x.fen()); a.move(y.san);
      if (!a.attackers(t, foe).includes(guardSq)) continue;
      const lose = legalSeeGainFor(a.fen(), t, foe);
      if (lose <= 0) continue;
      const answer = a.moves({ verbose: true }).find((r) => r.from === guardSq && r.to === t);
      if (!answer) continue;
      // This order: the guard taken first, then the capture is safe.
      const b = new Chess(x.fen()); b.move(f.san);
      const bx = asSide(b.fen(), owner);
      if (!bx) continue;
      const again = bx.moves({ verbose: true }).find((r) => r.from === y.from && r.to === y.to);
      if (!again) continue;
      const c = new Chess(bx.fen()); c.move(again.san);
      if (legalSeeGainFor(c.fen(), t, foe) > 0) continue;
      const g = at(x, guardSq);
      if (!g) continue;
      return { first: f.san, then: y.san, guard: g, square: t, answer: answer.san, wins: lose };
    }
  }
  return null;
}

function guardFirstLesson(fenBefore: string, san: string, c: Chess): BoardIdeaLesson | null {
  const before = new Chess(fenBefore);
  const owner = before.turn();
  const played = guardFirstOn(before, owner, san);
  if (played) return { id: 'guard-first', event: 'played', owner, ...played };
  const avail = guardFirstOn(c, c.turn(), null);
  return avail ? { id: 'guard-first', event: 'available', owner: c.turn(), ...avail } : null;
}

// ── unmask-bishop ──

/** The squares around `col`'s king (its own square excluded). */
function kingRing(c: Chess, col: Color): Square[] {
  const k = kingAt(c, col);
  if (!k) return [];
  const out: Square[] = [];
  for (let df = -1; df <= 1; df += 1) for (let dr = -1; dr <= 1; dr += 1) { const s = sqAt(fileOf(k) + df, rankOf(k) + dr); if (s && s !== k) out.push(s); }
  return out;
}

/** OMpu #90, OE2p #185: a pawn standing on its own bishop's diagonal toward the other king; its push opens
 *  the bishop onto squares around that king it did not see. Played (the move was that push), available (the
 *  side to move can push), or when-free (an enemy piece stands on the push square). */
function unmaskBishopFor(c: Chess, owner: Color): BoardIdeaLesson | null {
  const foe = other(owner);
  const king = kingAt(c, foe);
  if (!king) return null;
  const ring = new Set(kingRing(c, foe));
  for (const b of pieces(c, owner).filter((p) => p.piece === 'b')) {
    for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      // walk to the first unit on this diagonal: an own pawn, pointing toward the king's side.
      let f = fileOf(b.square) + df; let r = rankOf(b.square) + dr; let pawn: Square | null = null;
      for (; f >= 0 && f <= 7 && r >= 0 && r <= 7; f += df, r += dr) { const s = sqAt(f, r)!; if (c.get(s)) { pawn = s; break; } }
      if (!pawn) continue;
      const pp = c.get(pawn);
      if (!pp || pp.type !== 'p' || pp.color !== owner) continue;
      // squares the bishop would see past the pawn, stopping at the first unit
      const sees: Square[] = [];
      for (let g = f + df, q = r + dr; g >= 0 && g <= 7 && q >= 0 && q <= 7; g += df, q += dr) { const s = sqAt(g, q)!; sees.push(s); if (c.get(s)) break; }
      const near = sees.filter((s) => ring.has(s) || s === king);
      if (!near.length) continue;
      const push = sqAt(fileOf(pawn), rankOf(pawn) + fwd(owner));
      if (!push || sees.includes(push)) continue;
      const on = c.get(push);
      if (on && on.color === foe && on.type !== 'p') return { id: 'unmask-bishop', event: 'when-free', owner, pawn, push, bishop: b.square, sees: near, king, blocker: { square: push, piece: on.type } };
      if (!on && owner === c.turn()) return { id: 'unmask-bishop', event: 'available', owner, pawn, push, bishop: b.square, sees: near, king, blocker: null };
    }
  }
  return null;
}

function unmaskBishopLesson(fenBefore: string, san: string, c: Chess): BoardIdeaLesson | null {
  // Played: the move was a pawn push off the bishop's diagonal — read on the board before.
  const before = new Chess(fenBefore);
  const m = before.move(san);
  if (m && m.piece === 'p' && !m.captured) {
    const owner = m.color; const foe = other(owner);
    const king = kingAt(c, foe);
    const ring = new Set(kingRing(c, foe));
    const was = new Chess(fenBefore);
    for (const b of pieces(c, owner).filter((p) => p.piece === 'b')) {
      const seenBefore = new Set(kingRing(was, foe).filter((s) => was.attackers(s, owner).includes(b.square)));
      const nowSees = [...ring].filter((s) => c.attackers(s, owner).includes(b.square) && !seenBefore.has(s));
      if (king && nowSees.length && between(b.square, m.from)?.every((s) => !c.get(s)) && isDiagonal(b.square, m.from)) {
        return { id: 'unmask-bishop', event: 'played', owner, pawn: m.from as Square, push: m.to as Square, bishop: b.square, sees: nowSees, king, blocker: null };
      }
    }
  }
  return unmaskBishopFor(c, c.turn()) ?? unmaskBishopFor(c, other(c.turn()));
}

// ── kick-route ──

const KNIGHT_STEPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const;
const knightFrom = (s: string): Square[] => KNIGHT_STEPS.flatMap(([df, dr]) => { const t = sqAt(fileOf(s) + df, rankOf(s) + dr); return t ? [t] : []; });
const dist = (a: string, b: string): number => Math.max(Math.abs(fileOf(a) - fileOf(b)), Math.abs(rankOf(a) - rankOf(b)));

/** QVw8 #200/#201: a pawn push kicks a knight; its road from there — the retreat square from which it reaches
 *  squares next door to the kicker's king (within two), safe from the kicker's pawns. Said as what the kick
 *  sends the knight toward, so the kicker sees the road coming. */
function kickRouteLesson(fenBefore: string, san: string, c: Chess): BoardIdeaLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || m.piece !== 'p' || m.captured) return null;
  const owner = m.color; const foe = other(owner);
  const king = kingAt(c, owner);
  if (!king) return null;
  const hit = [fileOf(m.to) - 1, fileOf(m.to) + 1].map((f) => sqAt(f, rankOf(m.to) + fwd(owner))).filter((s): s is Square => !!s)
    .find((s) => { const p = c.get(s); return !!p && p.type === 'n' && p.color === foe; });
  if (!hit) return null;
  const pawnHits = (b: Chess, s: Square): boolean => b.attackers(s, owner).some((q) => b.get(q)?.type === 'p');
  const x = c.turn() === foe ? c : asSide(c.fen(), foe);
  if (!x) return null;
  let best: { via: Square; reaches: Square[] } | null = null;
  for (const r of x.moves({ verbose: true })) {
    if (r.from !== hit || r.captured) continue;
    const d = new Chess(x.fen()); d.move(r.san);
    if (pawnHits(d, r.to as Square) || legalSeeGainFor(d.fen(), r.to as Square, owner) > 0) continue;
    const reaches = knightFrom(r.to).filter((t) => t !== hit && dist(t, king) <= 2 && !pawnHits(d, t) && (!d.get(t) || d.get(t)!.color === owner));
    if (reaches.length && (!best || reaches.length > best.reaches.length)) best = { via: r.to as Square, reaches };
  }
  if (!best) return null;
  return { id: 'kick-route', event: 'played', owner, pawn: m.to as Square, knight: hit, via: best.via, reaches: best.reaches, king };
}

// ── passive-side ──

/** `col`'s pieces (knights to queens) and how many legal moves each has. */
function mobility(c: Chess, col: Color): Array<{ p: IdeaPiece; moves: number }> | null {
  const x = col === c.turn() ? c : asSide(c.fen(), col);
  if (!x) return null;
  const count = new Map<string, number>();
  for (const m of x.moves({ verbose: true })) if ('nbrq'.includes(m.piece)) count.set(m.from, (count.get(m.from) ?? 0) + 1);
  return pieces(x, col).filter((p) => 'nbrq'.includes(p.piece)).map((p) => ({ p, moves: count.get(p.square) ?? 0 }));
}

function passiveSideLesson(c: Chess): BoardIdeaLesson | null {
  // WHEN (danyaFiring): move 8 on, queens on, news for the side that just
  // moved. Under the raw switch the fact is read on every board, queens off
  // too and for the side to move (Nd2 #128, "Black is totally paralyzed").
  const raw = rawFiring();
  if (c.inCheck() || (!raw && (fullMove(c.fen()) < 8 || !hasQueen(c, 'w') || !hasQueen(c, 'b')))) return null;
  const w = mobility(c, 'w'); const b = mobility(c, 'b');
  if (!w || !b) return null;
  const sum = (a: Array<{ moves: number }>): number => a.reduce((t, x) => t + x.moves, 0);
  const [mw, mb] = [sum(w), sum(b)];
  const passive: Color | null = mw >= 1.35 * mb && mw - mb >= 9 ? 'b' : mb >= 1.35 * mw && mb - mw >= 9 ? 'w' : null;
  // News for the side that just moved: its move left it this passive.
  if (!passive || (!raw && passive === c.turn())) return null;
  const mine = passive === 'w' ? w : b;
  const theirs = passive === 'w' ? b : w;
  const stuck = mine.filter((x) => x.p.piece !== 'q' && x.moves <= 2).map((x) => x.p);
  // News, not a count: two or more stuck pieces, and two more than the active side has.
  const activeStuck = theirs.filter((x) => x.p.piece !== 'q' && x.moves <= 2).length;
  if (stuck.length < 2 || stuck.length - activeStuck < 2) return null;
  const back = stuck.filter((p) => relRank(passive, p.square) <= 1);
  const files = back.map((p) => fileOf(p.square));
  const clumped = back.length >= 3 && Math.max(...files) - Math.min(...files) <= 4;
  return { id: 'passive-side', event: 'stands', owner: passive, stuck, clumped, theirMoves: passive === 'w' ? mb : mw, ownMoves: passive === 'w' ? mw : mb };
}

function allowsMateLesson(c: Chess): BoardIdeaLesson | null {
  if (c.inCheck() || c.isGameOver()) return null;
  const owner = c.turn();
  const r = checkThenMateAgainst(c.fen(), other(owner));
  if (!r) return null;
  return { id: 'allows-mate', event: 'two', owner, check: r.check.san, checkFrom: r.check.from as Square, reply: r.reply, mate: r.mate.san, mateOn: r.mate.to as Square };
}

// ── knight-road ──

function knightRoadFor(c: Chess, owner: Color): BoardIdeaLesson | null {
  const foe = other(owner);
  const king = kingAt(c, foe);
  if (!king) return null;
  const pawnHit = (s: Square): boolean => c.attackers(s, foe).some((q) => c.get(q)?.type === 'p');
  let best: BoardIdeaLesson | null = null; let bestScore = -1;
  for (const n of pieces(c, owner).filter((p) => p.piece === 'n' && relRank(owner, p.square) <= 1)) {
    const one = new Set(knightFrom(n.square));
    const roads = new Map<Square, Square[]>();
    for (const i of one) {
      const at1 = c.get(i);
      if ((at1 && at1.color === owner) || pawnHit(i)) continue;
      for (const t of knightFrom(i)) {
        if (t === n.square || one.has(t) || relRank(owner, t) < 4 || dist(t, king) > 3) continue;
        const at2 = c.get(t);
        if ((at2 && at2.color === owner) || pawnHit(t)) continue;
        roads.set(t, [...(roads.get(t) ?? []), i]);
      }
    }
    for (const [t, via] of roads) {
      const hits = knightFrom(t).flatMap((h) => { const p = c.get(h); return p && p.color === foe && p.type !== 'k' ? [{ square: h, piece: p.type }] : []; });
      const covered = c.attackers(t, foe).flatMap((q) => { const p = at(c, q); return p && p.piece !== 'p' ? [p] : []; });
      const score = hits.length * 2 + (dist(t, king) <= 1 ? 1 : 0);
      // It must reach the king: at least one unit it hits stands beside their king.
      if (!hits.some((h) => dist(h.square, king) === 1) || score <= bestScore) continue;
      bestScore = score;
      best = { id: 'knight-road', event: 'road', owner, knight: n.square, via, to: t, hits, covered, king };
    }
  }
  return best;
}

function homeKnightRoadsFor(c: Chess, owner: Color): BoardIdeaLesson | null {
  const foe = other(owner);
  const homes: Square[] = owner === 'w' ? ['b1', 'g1'] : ['b8', 'g8'];
  const pawnHit = (s: Square): boolean => c.attackers(s, foe).some((q) => c.get(q)?.type === 'p');
  const open = (s: Square): boolean => { const p = c.get(s); return (!p || p.color === foe) && !pawnHit(s); };
  for (const h of homes) {
    const n = c.get(h);
    if (!n || n.type !== 'n' || n.color !== owner) continue;
    const one = knightFrom(h).filter((s) => !c.get(s) && !pawnHit(s));
    const twoSet = new Set<Square>();
    for (const i of one) for (const t of knightFrom(i)) if (t !== h && !one.includes(t) && open(t) && relRank(owner, t) >= 2 && relRank(owner, t) <= 4) twoSet.add(t);
    const three = new Set<Square>();
    for (const t of twoSet) for (const u of knightFrom(t)) if (!twoSet.has(u) && u !== h && !one.includes(u) && open(u) && relRank(owner, u) === 4) three.add(u);
    if (twoSet.size >= 2) return { id: 'home-knight-roads', event: 'home', owner, knight: h, two: [...twoSet], three: [...three] };
  }
  return null;
}

function knightOutpostLesson(fenBefore: string): BoardIdeaLesson | null {
  const b = new Chess(fenBefore);
  const owner = other(b.turn());
  for (const n of pieces(b, owner).filter((p) => p.piece === 'n')) {
    if (!'cdef'.includes(n.square[0]) || !isOutpost(b, n.square, owner, false) || relRank(owner, n.square) > 4) continue;
    if (b.attackers(n.square, owner).some((s) => b.get(s)?.type === 'p')) continue;
    // its own pawn steps that would guard it
    const cement: string[] = [];
    for (const df of [-1, 1]) {
      const g = sqAt(fileOf(n.square) + df, rankOf(n.square) - fwd(owner));
      if (!g || b.get(g)) continue;
      for (const back of [1, 2]) {
        const from = sqAt(fileOf(g), rankOf(g) - back * fwd(owner));
        if (!from) continue;
        const p = b.get(from);
        if (p && p.type === 'p' && p.color === owner && (back === 1 || (relRank(owner, from) === 1 && !b.get(sqAt(fileOf(g), rankOf(g) - fwd(owner))!)))) { cement.push(`${owner === 'b' ? '…' : ''}${g}`); break; }
        if (p) break;
      }
    }
    if (cement.length) return { id: 'knight-outpost', event: 'fine', owner, knight: n.square, cement };
  }
  return null;
}

/** `fen` with `col`'s castled king (and its rook) put back on their home squares, castling rights given back. */
function uncastled(fen: string, col: Color): { fen: string; home: Square } | null {
  const c = new Chess(fen);
  const r = col === 'w' ? '1' : '8';
  const k = c.get(`g${r}` as Square); const rk = c.get(`f${r}` as Square);
  if (!k || k.type !== 'k' || k.color !== col || !rk || rk.type !== 'r' || rk.color !== col) return null;
  if (c.get(`e${r}` as Square) || c.get(`h${r}` as Square)) return null;
  c.remove(`g${r}` as Square); c.remove(`f${r}` as Square);
  c.put({ type: 'k', color: col }, `e${r}` as Square); c.put({ type: 'r', color: col }, `h${r}` as Square);
  const parts = c.fen().split(' ');
  const rights = (parts[2] === '-' ? '' : parts[2]) + (col === 'w' ? 'K' : 'k');
  parts[2] = rights.split('').sort((a, b) => 'KQkq'.indexOf(a) - 'KQkq'.indexOf(b)).join('');
  parts[3] = '-';
  try { const f = parts.join(' '); new Chess(f); return { fen: f, home: `e${r}` as Square }; } catch { return null; }
}

function castledTrickLesson(c: Chess): BoardIdeaLesson | null {
  if (c.inCheck()) return null;
  const owner = c.turn(); const foe = other(owner);
  const h = uncastled(c.fen(), foe);
  if (!h) return null;
  const caps = (b: Chess): ReturnType<Chess['moves']> => b.moves({ verbose: true }).filter((m) => !!m.captured) as never;
  for (const x1 of caps(c) as unknown as Array<{ san: string; to: string }>) {
    const b1 = new Chess(c.fen()); b1.move(x1.san);
    for (const r1 of (caps(b1) as unknown as Array<{ san: string; to: string }>).filter((m) => m.to === x1.to)) {
      const b2 = new Chess(b1.fen()); b2.move(r1.san);
      for (const x2 of caps(b2) as unknown as Array<{ san: string; to: string; from: string }>) {
        const b3 = new Chess(b2.fen()); b3.move(x2.san);
        for (const r2 of (caps(b3) as unknown as Array<{ san: string; to: string }>).filter((m) => m.to === x2.to)) {
          const b4 = new Chess(b3.fen()); b4.move(r2.san);
          const x3 = (caps(b4) as unknown as Array<{ san: string; to: string }>).find((m) => m.to === x2.to);
          if (!x3) continue;
          const line = [x1.san, r1.san, x2.san, r2.san, x3.san];
          if (line.some((m) => m.includes('+'))) continue;
          // the same run on the board with their king back home
          const hb = new Chess(h.fen); const checks: string[] = []; let ok = true;
          for (const m of line) { const mm = hb.moves({ verbose: true }).find((q) => q.san.replace(/[+#]/, '') === m.replace(/[+#]/, '')); if (!mm) { ok = false; break; } hb.move(mm.san); if (hb.inCheck()) checks.push(mm.san); }
          if (!ok || !checks.length) continue;
          // castled, they win a piece back at the end
          const b5 = new Chess(b4.fen()); b5.move(x3.san);
          const win = b5.moves({ verbose: true }).find((m) => m.captured && 'nbrq'.includes(m.captured) && legalSeeGainFor(b5.fen(), m.to as Square, foe) >= 2);
          if (!win) continue;
          return { id: 'castled-trick', event: 'fails', owner, line, checks, wins: win.san, home: h.home };
        }
      }
    }
  }
  return null;
}

const VAL: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const MINOR_HOMES: Record<Color, Record<'n' | 'b', Square[]>> = { w: { n: ['b1', 'g1'], b: ['c1', 'f1'] }, b: { n: ['b8', 'g8'], b: ['c8', 'f8'] } };
/** A knight's natural first square from each home (the move that put it in the way). */
const KNIGHT_FIRST: Record<string, Square> = { b1: 'c3', g1: 'f3', b8: 'c6', g8: 'f6' };

function homePieceBlocksLesson(c: Chess): BoardIdeaLesson | null {
  if (c.inCheck()) return null;
  const owner = c.turn(); const foe = other(owner);
  const king = kingAt(c, foe);
  if (!king) return null;
  for (const x of c.moves({ verbose: true })) {
    if (x.san.includes('+') || !'bqr'.includes(x.piece)) continue;
    const line = between(x.to, king);
    if (!line) continue;
    if (x.piece === 'b' && !isDiagonal(x.to, king)) continue;
    if (x.piece === 'r' && !isStraight(x.to, king)) continue;
    const d = new Chess(c.fen()); d.move(x.san);
    const units = line.filter((s2) => !!d.get(s2));
    if (units.length !== 1) continue;
    const bp = d.get(units[0])!;
    if (bp.color !== foe || (bp.type !== 'n' && bp.type !== 'b')) continue;
    for (const home of MINOR_HOMES[foe][bp.type as 'n' | 'b']) {
      if (c.get(home)) continue;
      // only the knight that came out to its natural square from that home (OE2p #160: the c3 knight), never a bishop or a knight elsewhere
      if (bp.type !== 'n' || KNIGHT_FIRST[home] !== units[0]) continue;
      // the hypothetical board: the blocker back home
      const h = new Chess(c.fen());
      h.remove(units[0]); h.put({ type: bp.type, color: foe }, home);
      if (h.inCheck()) continue;
      const hx = h.moves({ verbose: true }).find((m) => m.from === x.from && m.to === x.to);
      if (!hx || !hx.san.includes('+')) continue;
      const g = new Chess(h.fen()); g.move(hx.san);
      for (const r of g.moves({ verbose: true })) {
        if (r.piece !== 'q' || r.captured) continue;
        const e = new Chess(g.fen()); e.move(r.san);
        const take = e.moves({ verbose: true }).find((m) => m.to === r.to && m.captured === 'q');
        if (!take || legalSeeGainFor(e.fen(), r.to as Square, owner) < 5) continue;
        return { id: 'home-piece-blocks', event: 'counterfactual', owner, blocker: { square: units[0], piece: bp.type }, home, check: hx.san, block: r.san, take: take.san, still: x.san };
      }
    }
  }
  return null;
}

// 25w#139 ("Playing f4 created a weakness along this diagonal"): a pawn move
// off the diagonal in front of its own king lets an enemy queen or bishop give
// check along it — through the square the pawn left — where it could not before.
function opensKingDiagonalLesson(fenBefore: string, san: string, c: Chess): BoardIdeaLesson | null {
  const b0 = new Chess(fenBefore);
  const m = b0.move(san);
  if (!m || m.piece !== 'p' || c.inCheck() || c.isGameOver()) return null;
  const king = kingAt(c, m.color);
  if (!king || !isDiagonal(m.from, king)) return null;
  const checks: string[] = [];
  for (const r of c.moves({ verbose: true })) {
    if ((r.piece !== 'q' && r.piece !== 'b') || !r.san.includes('+') || !isDiagonal(r.to, king)) continue;
    const line = between(r.to, king);
    if (!line || !line.includes(m.from as Square)) continue;
    checks.push(r.san);
  }
  if (!checks.length) return null;
  return { id: 'opens-king-diagonal', event: 'played', owner: m.color, move: m.san, king, opened: m.from as Square, checks };
}

// 25w#4 ("c3 means the bishop on g7 bites on granite against the d4 pawn"):
// a long-diagonal bishop whose first unit along that diagonal is an enemy pawn
// a pawn guards. Reads chess.js's attackers (the bishop attacks the pawn, so
// nothing stands between), never a ray walk of its own.
// 3XUh#94 ("f4 is more harmful than good because it pushes the pawn to a dark
// square"): the pawn lands on the colour of the mover's only bishop, and the
// bishop reaches fewer squares than before (chess.js moves on the board with
// the mover to move, before and after).
function pawnOnBishopColourLesson(fenBefore: string, san: string, c: Chess): BoardIdeaLesson | null {
  const b0 = new Chess(fenBefore);
  const m = b0.move(san);
  if (!m || m.piece !== 'p' || m.captured) return null;
  const bishops = c.board().flat().filter((x) => x && x.type === 'b' && x.color === m.color);
  if (bishops.length !== 1) return null;
  const bishop = bishops[0]!.square;
  const dark = (s: string): boolean => (fileOf(s) + rankOf(s)) % 2 === 0;
  if (dark(bishop) !== dark(m.to)) return null;
  const reach = (fen: string): Set<string> => {
    const f = asIfToMove(fen, m.color);
    if (!f) return new Set();
    return new Set(new Chess(f).moves({ square: bishop, verbose: true }).map((x) => x.to));
  };
  const before = reach(fenBefore);
  const after = reach(c.fen());
  const lost = [...before].filter((s) => !after.has(s)) as Square[];
  if (!lost.length) return null;
  return { id: 'pawn-on-bishop-colour', event: 'played', owner: m.color, move: m.san, pawn: m.to as Square, bishop, dark: dark(bishop), lost };
}

function graniteBishopLesson(fenBefore: string, san: string, c: Chess): BoardIdeaLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m) return null;
  const onA1H8 = (s: string): boolean => fileOf(s) === rankOf(s);
  const onH1A8 = (s: string): boolean => fileOf(s) + rankOf(s) === 7;
  for (const x of c.board().flat()) {
    if (!x || x.type !== 'b') continue;
    const longs = [onA1H8, onH1A8].filter((f) => f(x.square));
    if (!longs.length) continue;
    const foe: Color = x.color === 'w' ? 'b' : 'w';
    for (const y of c.board().flat()) {
      if (!y || y.type !== 'p' || y.color !== foe || !longs.some((f) => f(y.square))) continue;
      if (!c.attackers(y.square, x.color).includes(x.square)) continue;
      const guards = c.attackers(y.square, foe).filter((s) => c.get(s)?.type === 'p');
      if (!guards.length) continue;
      const played = guards.includes(m.to as Square) || m.to === x.square;
      if (!played && !rawFiring()) continue;
      return { id: 'granite-bishop', event: played ? 'played' : 'standing', owner: x.color, bishop: x.square, pawn: y.square, guards };
    }
  }
  return null;
}

function underpromoteMateLesson(fenBefore: string, san: string, c: Chess): BoardIdeaLesson | null {
  const b = new Chess(fenBefore);
  const m = b.move(san);
  if (!m || !m.promotion || m.promotion === 'q' || !c.isCheckmate()) return null;
  const q = new Chess(fenBefore); const qm = q.move({ from: m.from, to: m.to, promotion: 'q' });
  return { id: 'underpromote-mate', event: 'played', owner: m.color, piece: m.promotion as PieceSymbol, square: m.to as Square, queenToo: !!qm && q.isCheckmate() };
}

function dislodgeGuardLesson(fenBefore: string, san: string, c: Chess): BoardIdeaLesson | null {
  const before = new Chess(fenBefore);
  const m = before.move(san);
  if (!m) return null;
  const owner = m.color; const foe = other(owner);
  const b0 = new Chess(fenBefore);
  for (const y of pieces(b0, foe)) {
    if (y.piece === 'k' || y.piece === 'p') continue;
    const guards = b0.attackers(y.square, foe);
    if (guards.length !== 1 || !b0.attackers(y.square, owner).length) continue;
    if (legalSeeGainFor(fenBefore, y.square, owner) > 0) continue;            // not already winnable
    const g = guards[0];
    if (!c.attackers(g, owner).includes(m.to as Square)) continue;              // the move hits the guard
    const replies = c.moves({ verbose: true });
    if (!replies.length) continue;
    let all = true; let take = '';
    for (const r of replies) {
      const d = new Chess(c.fen()); d.move(r.san);
      const at = d.get(y.square);
      if (!at || at.color !== foe || legalSeeGainFor(d.fen(), y.square, owner) < 2) { all = false; break; }
      if (!take) { const t = d.moves({ verbose: true }).filter((x) => x.to === y.square).sort((a, z) => VAL[a.piece] - VAL[z.piece])[0]; if (t) take = t.san; }
    }
    if (!all || !take) continue;
    const gp = b0.get(g)!;
    return { id: 'dislodge-guard', event: 'played', owner, guard: { square: g, piece: gp.type }, target: { square: y.square, piece: y.piece }, take };
  }
  return null;
}

function removesDefenderLesson(fenBefore: string, san: string): BoardIdeaLesson | null {
  const before = new Chess(fenBefore);
  const m = before.move(san);
  if (!m || !m.captured || m.captured === 'p') return null;
  const owner = m.color; const foe = other(owner);
  const b0 = new Chess(fenBefore);
  for (const y of pieces(b0, foe)) {
    if (y.piece === 'k' || y.square === m.to) continue;
    if (!b0.attackers(y.square, foe).includes(m.to as Square)) continue;       // the captured unit guarded it
    if (!b0.attackers(y.square, owner).length) continue;                       // and the mover already hits it
    if (legalSeeGainFor(fenBefore, y.square, owner) > 0) continue;              // it was safe before
    // the reply: their best recapture on the square (or none)
    const after = new Chess(before.fen());
    const recs = after.moves({ verbose: true }).filter((r) => r.to === m.to && r.captured);
    let rec: string | null = null; let board = after;
    if (recs.length) {
      const r = recs.sort((x, z) => VAL[x.piece] - VAL[z.piece])[0];
      const d = new Chess(after.fen()); d.move(r.san); rec = r.san; board = d;
      if (board.attackers(y.square, foe).includes(r.to as Square)) continue;  // the recapturer takes over the guard
    }
    if (legalSeeGainFor(board.fen(), y.square, owner) <= 0) continue;
    return { id: 'removes-defender', event: 'played', owner, guard: { square: m.to as Square, piece: m.captured }, target: { square: y.square, piece: y.piece }, recapture: rec };
  }
  return null;
}

function givesUpSquareLesson(fenBefore: string, san: string, c: Chess): BoardIdeaLesson | null {
  const before = new Chess(fenBefore);
  const m = before.move(san);
  if (!m || m.piece === 'p' || m.piece === 'k') return null;
  const owner = m.color; const foe = other(owner);
  const king = kingAt(c, owner);
  if (!king) return null;
  const was = new Chess(fenBefore);
  for (const n of pieces(c, foe).filter((p) => p.piece === 'n')) {
    for (const s of knightFrom(n.square)) {
      if (c.get(s) || dist(s, king) > 3) continue;
      if (!was.attackers(s, owner).includes(m.from as Square) || c.attackers(s, owner).length) continue;
      if (c.attackers(s, owner).some((q) => c.get(q)?.type === 'p')) continue;
      const shield = [-1, 0, 1].map((df) => sqAt(fileOf(king) + df, rankOf(king) + fwd(owner))).filter((q): q is Square => !!q && c.get(q)?.type === 'p' && c.get(q)?.color === owner).length;
      return { id: 'gives-up-square', event: 'played', owner, piece: { square: m.to as Square, piece: m.piece }, square: s, knight: n.square, king, shield };
    }
  }
  return null;
}

function knightRoadLesson(c: Chess): BoardIdeaLesson | null {
  if (fullMove(c.fen()) < 6) return null;
  return knightRoadFor(c, c.turn());
}

// ── lessons read from the moves before (history) ──

/** The boards of `history` from the start, the last equal to `fenBefore` — or null when they do not lead there. */
function historyBoards(history: readonly string[], fenBefore: string): Array<{ fen: string; san: string; color: Color }> | null {
  if (!history.length) return null;
  const c = new Chess();
  const out: Array<{ fen: string; san: string; color: Color }> = [];
  try {
    for (const h of history) { const fen = c.fen(); const m = c.move(h); if (!m) return null; out.push({ fen, san: m.san, color: m.color }); }
  } catch { return null; }
  return c.fen().split(' ').slice(0, 4).join(' ') === fenBefore.split(' ').slice(0, 4).join(' ') ? out : null;
}

/** HOW FAR BACK a lesson about the moves before looks: four plies (the side's last two moves). */
const LOOK_BACK = 4;

function pastGuardLesson(boards: Array<{ fen: string; san: string; color: Color }>): BoardIdeaLesson | null {
  for (let k = boards.length - 1; k >= Math.max(0, boards.length - LOOK_BACK); k -= 1) {
    const b = boards[k];
    const g = guardFirstOn(new Chess(b.fen), b.color, b.san);
    if (g) return { id: 'past-guard', event: 'past', owner: b.color, first: g.first, then: g.then, guard: g.guard, square: g.square, answer: g.answer };
  }
  return null;
}

/** A bishop's arrival that pinned a piece (not a pawn) to the queen or king behind it on that line. */
function pinFrom(c: Chess, bishop: Square, owner: Color): { pinned: IdeaPiece; behind: IdeaPiece } | null {
  const foe = other(owner);
  for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const hit: IdeaPiece[] = [];
    for (let f = fileOf(bishop) + df, r = rankOf(bishop) + dr; f >= 0 && f <= 7 && r >= 0 && r <= 7; f += df, r += dr) {
      const s = sqAt(f, r)!; const p = c.get(s);
      if (!p) continue;
      if (p.color !== foe) break;
      hit.push({ square: s, piece: p.type });
      if (hit.length === 2) break;
    }
    if (hit.length === 2 && hit[0].piece !== 'p' && hit[0].piece !== 'k' && (hit[1].piece === 'q' || hit[1].piece === 'k')) return { pinned: hit[0], behind: hit[1] };
  }
  return null;
}

function pinPurposeLesson(boards: Array<{ fen: string; san: string; color: Color }>, fenBefore: string, san: string): BoardIdeaLesson | null {
  const all = [...boards, { fen: fenBefore, san, color: new Chess(fenBefore).turn() }];
  for (let k = all.length - 1; k >= Math.max(0, all.length - LOOK_BACK - 1); k -= 1) {
    const b = all[k];
    const c = new Chess(b.fen); const m = c.move(b.san);
    if (!m || m.piece !== 'b' || m.captured) continue;
    const pin = pinFrom(c, m.to as Square, m.color);
    if (!pin) continue;
    // A later move of the same side took the pinned piece with that bishop.
    let take: string | null = null;
    for (let j = k + 2; j < all.length; j += 2) {
      const d = new Chess(all[j].fen); const t = d.move(all[j].san);
      if (t && t.from === m.to && t.to === pin.pinned.square) { take = t.san; break; }
    }
    if (!take && k !== all.length - 1) continue;
    return { id: 'pin-purpose', event: take ? 'cashed' : 'standing', owner: m.color, arrival: m.san, bishop: m.to as Square, pinned: pin.pinned, behind: pin.behind, take };
  }
  return null;
}

const BISHOP_DOOR: Record<Square, { bishop: Square; df: number; dr: number }> = {
  d2: { bishop: 'c1', df: 1, dr: 1 }, e2: { bishop: 'f1', df: -1, dr: 1 }, d7: { bishop: 'c8', df: 1, dr: -1 }, e7: { bishop: 'f8', df: -1, dr: -1 },
} as Record<Square, { bishop: Square; df: number; dr: number }>;

function diagonalOpenedLesson(boards: Array<{ fen: string; san: string; color: Color }>, c: Chess): BoardIdeaLesson | null {
  for (let k = boards.length - 1; k >= Math.max(0, boards.length - 2); k -= 1) {
    const b = boards[k];
    const m = new Chess(b.fen).move(b.san);
    if (!m || m.piece !== 'p') continue;
    const door = BISHOP_DOOR[m.from as Square];
    if (!door) continue;
    const bp = c.get(door.bishop);
    if (!bp || bp.type !== 'b' || bp.color !== m.color) continue;
    let reach: Square | null = null;
    for (let f = fileOf(door.bishop) + door.df, r = rankOf(door.bishop) + door.dr; f >= 0 && f <= 7 && r >= 0 && r <= 7; f += door.df, r += door.dr) {
      const s = sqAt(f, r)!; reach = s;
      if (c.get(s)) break;
    }
    if (!reach || dist(reach, door.bishop) < 4) continue;
    return { id: 'diagonal-opened', event: 'opened', owner: m.color, move: m.san, bishop: door.bishop, reach };
  }
  return null;
}

/** Every board-idea lesson the board after `san` teaches. `history`: the moves from the start to `fenBefore`. */
export function boardIdeaLessons(fenBefore: string, san: string, c: Chess, history: readonly string[] = []): BoardIdeaLesson[] {
  const out: BoardIdeaLesson[] = [];
  const add = (l: BoardIdeaLesson | null): void => { if (l) out.push(l); };
  const guard = <T>(f: () => T): T | null => { try { return f(); } catch { return null; } };
  add(guard(() => kingDecoyLesson(c)));
  out.push(...(guard(() => bishopSquaresLessons(c)) ?? []));
  add(guard(() => fLeverLesson(c)));
  add(guard(() => hPawnSacLesson(c)));
  add(guard(() => stopPushLesson(fenBefore, san, c)));
  add(guard(() => guardFirstLesson(fenBefore, san, c)));
  add(guard(() => unmaskBishopLesson(fenBefore, san, c)));
  add(guard(() => kickRouteLesson(fenBefore, san, c)));
  add(guard(() => passiveSideLesson(c)));
  add(guard(() => allowsMateLesson(c)));
  add(guard(() => knightRoadLesson(c)));
  add(guard(() => knightOutpostLesson(fenBefore)));
  add(guard(() => castledTrickLesson(c)));
  add(guard(() => homePieceBlocksLesson(new Chess(fenBefore))));
  add(guard(() => givesUpSquareLesson(fenBefore, san, c)));
  add(guard(() => removesDefenderLesson(fenBefore, san)));
  add(guard(() => dislodgeGuardLesson(fenBefore, san, c)));
  add(guard(() => underpromoteMateLesson(fenBefore, san, c)));
  add(guard(() => opensKingDiagonalLesson(fenBefore, san, c)));
  add(guard(() => graniteBishopLesson(fenBefore, san, c)));
  add(guard(() => pawnOnBishopColourLesson(fenBefore, san, c)));
  if (fullMove(c.fen()) >= 10) add(guard(() => homeKnightRoadsFor(c, c.turn()) ?? homeKnightRoadsFor(c, other(c.turn()))));
  const boards = guard(() => historyBoards(history, fenBefore));
  if (boards) {
    add(guard(() => pastGuardLesson(boards)));
    add(guard(() => pinPurposeLesson(boards, fenBefore, san)));
    add(guard(() => diagonalOpenedLesson(boards, c)));
  }
  return out;
}

/** The squares a board-idea lesson names (its proof, and the board's marks). */
export function boardIdeaSquares(l: BoardIdeaLesson): Square[] {
  switch (l.id) {
    case 'king-decoy': return [l.piece.square, l.pawn, l.king, l.queen, ...l.guards.map((p) => p.square), ...l.blockers];
    case 'bishop-squares': return [l.bishop, ...(l.event === 'choice' ? l.active.map((a) => a.square) : l.squares)];
    case 'f-lever': return [l.pawn, l.push, ...l.takers, l.king, ...(l.rook ? [l.rook] : [])];
    case 'h-pawn-sac': return [l.pawn, l.guard, l.bishop, l.queen, l.king, ...l.via, ...l.cover.map((p) => p.piece.square)];
    case 'stop-push': return [l.pawn, l.target, l.enemy, l.threatened.square];
    case 'guard-first': return [l.guard.square, l.square];
    case 'past-guard': return [l.guard.square, l.square];
    case 'pin-purpose': return [l.bishop, l.pinned.square, l.behind.square];
    case 'diagonal-opened': return [l.bishop, l.reach];
    case 'knight-outpost': return [l.knight];
    case 'castled-trick': return [l.home];
    case 'home-piece-blocks': return [l.blocker.square, l.home];
    case 'gives-up-square': return [l.piece.square, l.square, l.knight, l.king];
    case 'removes-defender': return [l.guard.square, l.target.square];
    case 'dislodge-guard': return [l.guard.square, l.target.square];
    case 'underpromote-mate': return [l.square];
    case 'granite-bishop': return [l.bishop, l.pawn, ...l.guards];
    case 'pawn-on-bishop-colour': return [l.pawn, l.bishop, ...l.lost];
    case 'opens-king-diagonal': return [l.king, ...l.checks.map((x) => x.replace(/[+#]/g, '').slice(-2) as Square)];
    case 'home-knight-roads': return [l.knight, ...l.two, ...l.three];
    case 'knight-road': return [l.knight, ...l.via, l.to, ...l.hits.map((p) => p.square), ...l.covered.map((p) => p.square)];
    case 'allows-mate': return [l.checkFrom, l.mateOn];
    case 'passive-side': return l.stuck.map((p) => p.square);
    case 'kick-route': return [l.pawn, l.knight, l.via, ...l.reaches, l.king];
    case 'unmask-bishop': return [l.bishop, l.pawn, l.push, ...l.sees, ...(l.blocker ? [l.blocker.square] : [])];
  }
}
