// Board reads for the "challenged bishop" research walk.
// Pure chess.js. No engine, no recall. Every bucket is computed from the position.
import { Chess } from 'chess.js';

const FILES = 'abcdefgh';
export const sq = (f, r) => FILES[f] + (r + 1); // f,r are 0-indexed; r=0 is rank 1
export const parseSq = (s) => [FILES.indexOf(s[0]), Number(s[1]) - 1];
const at = (board, f, r) => (f < 0 || f > 7 || r < 0 || r > 7 ? null : board[7 - r][f]);
const other = (c) => (c === 'w' ? 'b' : 'w');
const squareIsDark = (f, r) => (f + r) % 2 === 0;

/** Squares holding a pawn of `byColor` that attacks (f,r). */
function pawnAttackersOf(board, f, r, byColor) {
  const dr = byColor === 'w' ? -1 : 1; // white pawns come from the rank below
  const out = [];
  for (const df of [-1, 1]) {
    const p = at(board, f + df, r + dr);
    if (p && p.type === 'p' && p.color === byColor) out.push(sq(f + df, r + dr));
  }
  return out;
}

/**
 * Can a pawn of `byColor` attack (f,r) after ONE pawn move?
 * Board geometry only — pushes, double pushes and captures onto the two
 * squares a pawn would hit (f,r) from. Pins and checks are NOT consulted, so
 * this slightly over-counts; it is a "can a pawn come at it" read, and the
 * findings doc says so. Kept move-generation-free: it runs on every bishop of
 * every one of ~160k positions.
 */
function pawnCanAttackNext(board, f, r, byColor) {
  const dir = byColor === 'w' ? 1 : -1;  // direction byColor's pawns travel
  const dr = byColor === 'w' ? -1 : 1;   // a byColor pawn attacking (f,r) stands here
  const them = other(byColor);
  for (const df of [-1, 1]) {
    const wf = f + df, wr = r + dr;      // the square the pawn must reach
    if (wf < 0 || wf > 7 || wr < 0 || wr > 7) continue;
    const occupant = at(board, wf, wr);
    // a push or double push onto an EMPTY wanted square
    if (!occupant) {
      const one = at(board, wf, wr - dir);
      if (one && one.type === 'p' && one.color === byColor) return true;
      const startRank = byColor === 'w' ? 1 : 6;
      if (wr - 2 * dir === startRank) {
        const two = at(board, wf, startRank);
        const between = at(board, wf, wr - dir);
        if (two && two.type === 'p' && two.color === byColor && !between) return true;
      }
    } else if (occupant.color === them) {
      // a pawn capture onto the wanted square
      for (const cdf of [-1, 1]) {
        const cf = wf + cdf, cr = wr - dir;
        if (cf < 0 || cf > 7 || cr < 0 || cr > 7) continue;
        const p = at(board, cf, cr);
        if (p && p.type === 'p' && p.color === byColor) return true;
      }
    }
  }
  return false;
}

const KNIGHT_HOPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];

function knightAttacks(from) {
  const [f, r] = parseSq(from);
  const out = [];
  for (const [df, dr] of KNIGHT_HOPS) {
    const nf = f + df, nr = r + dr;
    if (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7) out.push(sq(nf, nr));
  }
  return out;
}

function kingSquare(board, color) {
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = at(board, f, r);
    if (p && p.type === 'k' && p.color === color) return sq(f, r);
  }
  return null;
}

function kingZone(board, color) {
  const k = kingSquare(board, color);
  if (!k) return { king: null, zone: new Set() };
  const [f, r] = parseSq(k);
  const zone = new Set([k]);
  for (let df = -1; df <= 1; df++) for (let dr = -1; dr <= 1; dr++) {
    const nf = f + df, nr = r + dr;
    if (nf >= 0 && nf <= 7 && nr >= 0 && nr <= 7) zone.add(sq(nf, nr));
  }
  return { king: k, zone };
}

const CASTLED = new Set(['g1', 'c1', 'b1', 'h1', 'g8', 'c8', 'b8', 'h8']);

/** Blocked pawn pairs: a pawn with an enemy pawn directly in front of it. */
function pawnLock(board) {
  let centre = 0, all = 0;
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = at(board, f, r);
    if (!p || p.type !== 'p' || p.color !== 'w') continue;
    const front = at(board, f, r + 1);
    if (front && front.type === 'p' && front.color === 'b') {
      all++;
      if (f >= 2 && f <= 5) centre++; // files c-f
    }
  }
  return { centreBlockedPairs: centre, blockedPairs: all };
}

/**
 * The bad-bishop read. The raw count of own pawns on the bishop's own colour
 * is useless in the opening (every side starts with four of each), so the
 * band is built on FIXED pawns: own pawns on the bishop's colour whose front
 * square is occupied, and the subset of those in the centre (files c-f).
 */
function complexRead(board, color, dark) {
  const dir = color === 'w' ? 1 : -1;
  let onComplex = 0, fixed = 0, fixedCentre = 0;
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = at(board, f, r);
    if (!p || p.type !== 'p' || p.color !== color) continue;
    if (squareIsDark(f, r) !== dark) continue;
    onComplex++;
    const front = at(board, f, r + dir);
    if (front) { fixed++; if (f >= 2 && f <= 5) fixedCentre++; }
  }
  return { onComplex, fixed, fixedCentre };
}

function pawnsOnComplex(board, color, dark) {
  let n = 0;
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = at(board, f, r);
    if (p && p.type === 'p' && p.color === color && squareIsDark(f, r) === dark) n++;
  }
  return n;
}

function countPieces(board) {
  const c = { w: { b: 0, n: 0, p: 0, r: 0, q: 0 }, b: { b: 0, n: 0, p: 0, r: 0, q: 0 } };
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = at(board, f, r);
    if (p && p.type !== 'k') c[p.color][p.type]++;
  }
  return c;
}

/**
 * After BxN: does a pawn recapture double the defender's pawns on that file,
 * and — the read the sources turn on — is that doubling FORCED or can the
 * defender take back with a piece instead? In the Trompowsky after 2...e6 3.e4
 * h6, Bxf6 Qxf6 doubles nothing, so the structural point of the trade is gone;
 * in the QGD with the knight on c3 the same trade can be met by gxf6 or Qxf6.
 * `doublingForced` is the case the trade is actually played for.
 */
const NONE = { pawnRecapture: false, doubles: false, recaptureSan: null, recaptureTypes: [], doublingForced: false, doublingAvoidable: false, anyRecapture: false };

function captureDoublesPawns(chess, bishopFrom, knightSq) {
  let probe;
  try {
    probe = new Chess(chess.fen());
    const mv = probe.moves({ verbose: true }).find((m) => m.from === bishopFrom && m.to === knightSq);
    if (!mv) return { ...NONE };
  } catch { return { ...NONE }; }
  probe = new Chess(chess.fen());
  probe.move({ from: bishopFrom, to: knightSq, promotion: 'q' });
  const defender = probe.turn();
  const allCaps = probe.moves({ verbose: true }).filter((m) => m.to === knightSq);
  const recaptureTypes = [...new Set(allCaps.map((m) => m.piece))];
  const nonPawnRecapture = allCaps.some((m) => m.piece !== 'p');
  const extra = { recaptureTypes, anyRecapture: allCaps.length > 0 };
  const pawnCaps = allCaps.filter((m) => m.piece === 'p');
  if (!pawnCaps.length) return { ...NONE, ...extra };
  // pick the recapture that doubles, if any; report the first otherwise
  for (const cap of pawnCaps) {
    const after = new Chess(probe.fen());
    after.move({ from: cap.from, to: cap.to, promotion: 'q' });
    const [kf] = parseSq(knightSq);
    let onFile = 0;
    const board = after.board();
    for (let r = 0; r < 8; r++) {
      const p = at(board, kf, r);
      if (p && p.type === 'p' && p.color === defender) onFile++;
    }
    if (onFile >= 2) return {
      pawnRecapture: true, doubles: true, recaptureSan: cap.san, ...extra,
      doublingForced: !nonPawnRecapture,
      doublingAvoidable: nonPawnRecapture,
    };
  }
  return { pawnRecapture: true, doubles: false, recaptureSan: pawnCaps[0].san, ...extra, doublingForced: false, doublingAvoidable: false };
}

/**
 * Every bishop of the side to move that an enemy pawn attacks (`attacked`),
 * or that an enemy pawn could attack after one pawn move (`pending`).
 */
export function challengedBishops(chess, { pending = true } = {}) {
  const board = chess.board();
  const me = chess.turn();
  const them = other(me);
  const out = [];
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = at(board, f, r);
    if (!p || p.type !== 'b' || p.color !== me) continue;
    const here = sq(f, r);
    const byPawn = pawnAttackersOf(board, f, r, them);
    const willBe = byPawn.length ? false : (pending && pawnCanAttackNext(board, f, r, them));
    if (!byPawn.length && !willBe) continue;
    out.push({ square: here, state: byPawn.length ? 'attacked' : 'pending', challengers: byPawn });
  }
  return out;
}

/** Everything the board says about one challenged bishop. No engine. */
export function readChallenge(chess, bishop) {
  const board = chess.board();
  const me = chess.turn();
  const them = other(me);
  const [bf, br] = parseSq(bishop.square);
  const dark = squareIsDark(bf, br);

  const bishopMoves = chess.moves({ verbose: true }).filter((m) => m.from === bishop.square);
  const knightTargets = bishopMoves.filter((m) => m.captured === 'n');
  const pawnTargets = bishopMoves.filter((m) => m.captured === 'p');
  const retreats = bishopMoves.filter((m) => !m.captured);

  const lock = pawnLock(board);
  const pieces = countPieces(board);
  const theirKing = kingZone(board, them);
  const myKing = kingZone(board, me);

  const knight = knightTargets[0] || null;
  let knightRead = null;
  if (knight) {
    const guards = knightAttacks(knight.to).filter((s) => theirKing.zone.has(s));
    const dbl = captureDoublesPawns(chess, bishop.square, knight.to);
    knightRead = {
      square: knight.to,
      san: knight.san,
      guardsOwnKingZone: guards,
      defenderCastled: theirKing.king ? CASTLED.has(theirKing.king) : false,
      guardsCastledKing: (theirKing.king ? CASTLED.has(theirKing.king) : false) && guards.length > 0,
      ...dbl,
    };
  }

  const retreatRead = retreats.map((m) => {
    const [tf, tr] = parseSq(m.to);
    const hitNow = pawnAttackersOf(board, tf, tr, them).length > 0;
    const hitNext = hitNow ? true : pawnCanAttackNext(board, tf, tr, them);
    return { to: m.to, san: m.san, hitByPawnNow: hitNow, hitByPawnNext: hitNext };
  });
  const cleanRetreats = retreatRead.filter((r) => !r.hitByPawnNext);

  return {
    bishopSquare: bishop.square,
    state: bishop.state,
    challengers: bishop.challengers,
    complex: dark ? 'dark' : 'light',
    // --- buckets, all board-derived ---
    centreBlockedPairs: lock.centreBlockedPairs,
    blockedPairs: lock.blockedPairs,
    centre: lock.centreBlockedPairs >= 2 ? 'locked' : lock.centreBlockedPairs === 1 ? 'semi' : 'open',
    ...(() => {
      const c = complexRead(board, me, dark);
      return {
        ownPawnsOnOwnComplex: c.onComplex,
        fixedOwnPawnsOnOwnComplex: c.fixed,
        fixedCentreOwnPawnsOnOwnComplex: c.fixedCentre,
        // the bad-bishop band: own FIXED pawns standing on its own colour
        complexBand: c.fixed >= 3 ? 'clogged' : c.fixed === 2 ? 'mid' : 'free',
      };
    })(),
    hasBishopPair: pieces[me].b >= 2,
    theyHaveBishopPair: pieces[them].b >= 2,
    myMinors: pieces[me].b + pieces[me].n,
    theirMinors: pieces[them].b + pieces[them].n,
    myKingCastled: myKing.king ? CASTLED.has(myKing.king) : false,
    theirKingCastled: theirKing.king ? CASTLED.has(theirKing.king) : false,
    knight: knightRead,
    knightAvailable: !!knightRead,
    canTakeChallengingPawn: pawnTargets.map((m) => m.san),
    retreats: retreatRead,
    retreatBand: retreatRead.length === 0 ? 'none' : cleanRetreats.length ? 'clean' : 'harried',
    ply: null,
  };
}

/** What did the mover do about the challenged bishop? */
export function classifyMove(chess, bishopSquare, san) {
  let m;
  try {
    const probe = new Chess(chess.fen());
    m = probe.moves({ verbose: true }).find((x) => x.san === san);
  } catch { return null; }
  if (!m) return null;
  if (m.from !== bishopSquare) return { kind: 'hold', to: null, san };
  if (m.captured === 'n') return { kind: 'take_knight', to: m.to, san };
  if (m.captured === 'p') return { kind: 'take_pawn', to: m.to, san };
  if (m.captured) return { kind: 'take_other', to: m.to, san };
  return { kind: 'retreat', to: m.to, san };
}
