// situationLesson — THE LESSON A STATE OF THE BOARD TEACHES (Danya build,
// Builder A, 2026-12-08; gaps-r2-lessons, games 6–10).
//
// His principles and practical points are triggered by a STATE we already
// compute: a material lead and its size, a mate threat, a battery and the
// order of its pieces, a pin and whether it can be broken, a loose piece, a
// king walk with castling still in hand, the bishop pair on an open board, a
// locked centre, a knight that would block its own c-pawn, an early queen
// move that wins something. One table of lessons, each keyed on a computed
// condition read from the existing computers (materialBalance, midTradeSquare,
// mateThreatsAgainst, detectTactics' pins / batteries / forks,
// findLoosePieces). Every lesson returns DATA naming this board's pieces and
// squares; the sentence is written by `teachingSentence.renderSituationLesson`.
//
// Fires with no "only when new" rule (the bench measures what fires
// naturally; the WHEN rules come from data later). Pure: chess.js and the
// reads it imports.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { materialBalance, MATERIAL_VALUE } from './pieceValues';
import { midTradeSquare, mateThreatsAgainst, sideToMoveAs } from './threatOut';
import { detectTactics } from './tacticsDetector';
import { findLoosePieces } from './loosePieces';
import { unpin } from './purposeIdeas';

export interface PieceAt { square: Square; piece: PieceSymbol }

export type SituationLesson =
  /** A small, clean lead (one or two pawns, nothing else unequal): keep it simple. */
  | { id: 'pawn-up-simple'; leader: Color; pawns: number; ownPawns: number; theirPawns: number; undeveloped: PieceAt[] }
  /** A lead of a piece or more: convert by trading or by attack; the trailing side's pieces to trade off. */
  | { id: 'far-ahead-convert'; leader: Color; lead: string; theirPieces: PieceAt[] }
  /** A lead of four points or more: giving a pawn back for something is fine; getting material back is the trailer's goal. */
  | { id: 'far-ahead-give-back'; leader: Color; lead: string; pawnsAttacked: Square[] }
  /** The side that moved threatens mate: it comes first, other threats need judgment. */
  | { id: 'mate-threat-first'; attacker: Color; piece: PieceAt; mateOn: Square[]; backer: PieceAt | null }
  /** A queen and bishop on one diagonal into the enemy king's zone, and their order. */
  | { id: 'battery-order'; owner: Color; order: 'queen-front' | 'bishop-front' | 'queen-would-go-behind'; bishop: Square; queen: Square; aim: Square }
  /** Loose pieces (no defender) that are attacked. */
  | { id: 'loose-pieces'; loose: Array<PieceAt & { color: Color }> }
  /** A pin (on the board, or one move away) that the pinned side can break for a tempo. */
  | { id: 'pin-breakable'; pinnerSide: Color; pinner: PieceAt; pinned: PieceAt; behind: PieceAt; how: 'castle' | 'step-off' | 'block'; threat: boolean; via: Square | null }
  /** The king, with castling rights, in check on a line or walking: a king move gives castling up. */
  | { id: 'king-walk'; owner: Color; king: Square; to: Square | null; line: 'file' | 'rank' | 'diagonal' | null; lineName: string | null; blocks: Square[]; checker: PieceAt | null }
  /** The bishop pair against fewer bishops, with the centre files open. */
  | { id: 'bishops-open-board'; owner: Color; bishops: Square[]; openFiles: string[] }
  /** Centre pawns locked head-on; the breaks each side has. */
  | { id: 'locked-centre'; pair: [Square, Square]; whiteBreaks: Square[]; blackBreaks: Square[] }
  /** A queen's-pawn structure where Nc3/…Nc6 would block the unmoved c-pawn. */
  | { id: 'c-pawn-blocked'; owner: Color; knight: Square; cPawn: Square; blockSquare: Square; breakSquare: Square }
  /** An early queen move, minors still home, that forks or pins: the develop-first rule broken for a reason. */
  | { id: 'early-queen-tactic'; owner: Color; queen: Square; home: PieceAt[]; targets: PieceAt[]; motif: 'fork' | 'pin' };

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const MINOR_HOME: Record<Color, Square[]> = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] };

function pieces(c: Chess, color: Color): PieceAt[] {
  const out: PieceAt[] = [];
  for (const row of c.board()) for (const p of row) if (p && p.color === color) out.push({ square: p.square, piece: p.type });
  return out;
}

function count(c: Chess, color: Color): Record<PieceSymbol, number> {
  const n: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  for (const p of pieces(c, color)) n[p.piece] += 1;
  return n;
}

/** The lead in words from the piece counts: "a rook and a pawn" when every
 *  difference favours the leader, else the points of material. */
export function leadWords(c: Chess, leader: Color, points: number): string {
  const a = count(c, leader); const b = count(c, other(leader));
  const diff = { q: a.q - b.q, r: a.r - b.r, minor: a.n + a.b - b.n - b.b, p: a.p - b.p };
  if (Object.values(diff).every((d) => d >= 0)) {
    const words: string[] = [];
    const say = (k: number, one: string, many: string): void => { if (k === 1) words.push(one); else if (k > 1) words.push(`${k === 2 ? 'two' : k === 3 ? 'three' : String(k)} ${many}`); };
    say(diff.q, 'a queen', 'queens'); say(diff.r, 'a rook', 'rooks'); say(diff.minor, 'a piece', 'pieces'); say(diff.p, 'a pawn', 'pawns');
    if (words.length && words.length <= 3) return words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
  }
  return `${points} points of material`;
}

/** The material balance (White minus Black, in pawns) once a trade the move
 *  started completes (`midTradeSquare`): the piece that took is counted lost. */
function settledBalance(fenBefore: string, san: string, after: string): number {
  let bal = materialBalance(after);
  try {
    const c = new Chess(fenBefore); const m = c.move(san);
    if (m && midTradeSquare(after, m.color, { fenBefore, san })) {
      const v = MATERIAL_VALUE[m.promotion ?? m.piece] ?? 0;
      bal += m.color === 'w' ? -v : v;
    }
  } catch { /* the plain balance */ }
  return bal;
}

function squareOf(f: number, r: number): Square | null {
  return f >= 0 && f < 8 && r >= 0 && r < 8 ? (`${String.fromCharCode(97 + f)}${r + 1}` as Square) : null;
}
const fileOf = (s: string): number => s.charCodeAt(0) - 97;
const rankOf = (s: string): number => Number(s[1]) - 1;

function kingZone(c: Chess, color: Color): Set<string> {
  const k = pieces(c, color).find((p) => p.piece === 'k');
  const out = new Set<string>();
  if (!k) return out;
  for (let df = -1; df <= 1; df += 1) for (let dr = -1; dr <= 1; dr += 1) { const s = squareOf(fileOf(k.square) + df, rankOf(k.square) + dr); if (s) out.add(s); }
  return out;
}

// ── the lessons ──────────────────────────────────────────────────────────────

function materialLessons(fenBefore: string, san: string, c: Chess): SituationLesson[] {
  const bal = settledBalance(fenBefore, san, c.fen());
  if (bal === 0) return [];
  const leader: Color = bal > 0 ? 'w' : 'b';
  const pts = Math.abs(bal);
  const a = count(c, leader); const b = count(c, other(leader));
  const out: SituationLesson[] = [];
  const onlyPawns = a.q === b.q && a.r === b.r && a.n + a.b === b.n + b.b && a.p > b.p;
  if (onlyPawns && pts <= 2) {
    const undeveloped = pieces(c, leader).filter((p) => (p.piece === 'n' || p.piece === 'b') && MINOR_HOME[leader].includes(p.square));
    out.push({ id: 'pawn-up-simple', leader, pawns: pts, ownPawns: a.p, theirPawns: b.p, undeveloped });
  }
  if (pts >= 3) {
    const theirPieces = pieces(c, other(leader)).filter((p) => p.piece !== 'p' && p.piece !== 'k')
      .sort((x, y) => MATERIAL_VALUE[y.piece] - MATERIAL_VALUE[x.piece]);
    if (theirPieces.length) out.push({ id: 'far-ahead-convert', leader, lead: leadWords(c, leader, pts), theirPieces });
  }
  if (pts >= 4) {
    const pawnsAttacked = pieces(c, leader).filter((p) => p.piece === 'p' && c.attackers(p.square, other(leader)).length > 0).map((p) => p.square);
    out.push({ id: 'far-ahead-give-back', leader, lead: leadWords(c, leader, pts), pawnsAttacked });
  }
  return out;
}

function mateLesson(c: Chess, mover: Color): SituationLesson | null {
  if (c.isGameOver()) return null;
  const t = mateThreatsAgainst(c.fen(), other(mover));
  if (!t.moves.length) return null;
  const by = t.moves[0];
  const at = c.get(by.from as Square);
  if (!at) return null;
  const mateOn = [...new Set(t.moves.filter((m) => m.from === by.from).map((m) => m.to as Square))];
  // the piece behind it on the same line, backing the mate square
  let backer: PieceAt | null = null;
  const line = lineKind(by.from, by.to);
  if (line) {
    const df = Math.sign(fileOf(by.to) - fileOf(by.from)); const dr = Math.sign(rankOf(by.to) - rankOf(by.from));
    for (let f = fileOf(by.from) - df, r = rankOf(by.from) - dr, s = squareOf(f, r); s; f -= df, r -= dr, s = squareOf(f, r)) {
      const p = c.get(s);
      if (!p) continue;
      const slides = line === 'diagonal' ? p.type === 'b' || p.type === 'q' : p.type === 'r' || p.type === 'q';
      if (p.color === mover && slides) backer = { square: s, piece: p.type };
      break;
    }
  }
  return { id: 'mate-threat-first', attacker: mover, piece: { square: by.from as Square, piece: at.type }, mateOn, backer };
}

const DIAGS: Array<[number, number]> = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

function batteryLesson(c: Chess, mover: Color): SituationLesson | null {
  const zone = kingZone(c, other(mover));
  const own = pieces(c, mover);
  const queen = own.find((p) => p.piece === 'q');
  if (!queen) return null;
  for (const bishop of own.filter((p) => p.piece === 'b')) {
    for (const [df, dr] of DIAGS) {
      // the bishop's ray forward to the enemy king zone
      let f = fileOf(bishop.square) + df; let r = rankOf(bishop.square) + dr; let aim: Square | null = null; let queenFront = false;
      for (let s = squareOf(f, r); s; f += df, r += dr, s = squareOf(f, r)) {
        const p = c.get(s);
        if (zone.has(s)) { aim = s; if (!p || p.color !== mover) break; }
        if (p) {
          if (p.color === mover && p.type === 'q' && !queenFront) { queenFront = true; continue; }
          if (!zone.has(s)) break;
          break;
        }
      }
      if (!aim) continue;
      if (queenFront) return { id: 'battery-order', owner: mover, order: 'queen-front', bishop: bishop.square, queen: queen.square, aim };
      // behind the bishop: the queen there, or a quiet queen move onto it
      let bf = fileOf(bishop.square) - df; let br = rankOf(bishop.square) - dr;
      const behind: Square[] = [];
      for (let s = squareOf(bf, br); s; bf -= df, br -= dr, s = squareOf(bf, br)) {
        const p = c.get(s);
        if (p) { if (p.color === mover && p.type === 'q') return { id: 'battery-order', owner: mover, order: 'bishop-front', bishop: bishop.square, queen: queen.square, aim }; break; }
        behind.push(s);
      }
      const asMover = sideToMoveAs(c.fen(), mover);
      if (!asMover) continue;
      const reach = new Chess(asMover).moves({ square: queen.square, verbose: true }).find((m) => !m.captured && behind.includes(m.to as Square));
      if (reach) return { id: 'battery-order', owner: mover, order: 'queen-would-go-behind', bishop: bishop.square, queen: reach.to as Square, aim };
    }
  }
  return null;
}

function looseLesson(c: Chess, fenBefore: string, san: string): SituationLesson | null {
  let trade: string | null = null;
  try { const m = new Chess(fenBefore).move(san); trade = m ? midTradeSquare(c.fen(), m.color, { fenBefore, san }) : null; } catch { /* */ }
  const loose = findLoosePieces(c).filter((x) => x.attacked && x.type !== 'p' && x.square !== trade)
    .map((x) => ({ square: x.square, piece: x.type, color: x.color }));
  return loose.length ? { id: 'loose-pieces', loose } : null;
}

const PINS = (fen: string): Array<{ side: Color; sq: [Square, Square, Square] }> =>
  detectTactics(fen).tactics.filter((t) => t.type === 'pin' && t.beneficiary && t.involvedSquares.length >= 3)
    .map((t) => ({ side: t.beneficiary as Color, sq: t.involvedSquares.slice(0, 3) as [Square, Square, Square] }));

/** Does the pinned side have a move (not moving the pinned piece) after which
 *  the pin is gone: castling, the back piece stepping off, a block. */
function pinBreak(fen: string, owner: Color, pin: [Square, Square, Square], toKing: boolean): { how: 'castle' | 'step-off' | 'block'; via: Square } | null {
  const asOwner = sideToMoveAs(fen, owner);
  if (!asOwner) return null;
  const c = new Chess(asOwner);
  const between = new Set<string>();
  {
    const [a, , b] = pin; const df = Math.sign(fileOf(b) - fileOf(a)); const dr = Math.sign(rankOf(b) - rankOf(a));
    for (let f = fileOf(a) + df, r = rankOf(a) + dr, s = squareOf(f, r); s && s !== b; f += df, r += dr, s = squareOf(f, r)) if (s !== pin[1]) between.add(s);
  }
  const tries = c.moves({ verbose: true }).filter((m) => m.from !== pin[1] && !m.captured && (m.san.startsWith('O-O') || (m.from === pin[2] && !toKing) || between.has(m.to)));
  const order = (m: { san: string; from: string }): number => (m.san.startsWith('O-O') ? 0 : m.from === pin[2] ? 1 : 2);
  for (const m of tries.sort((x, y) => order(x) - order(y))) {
    const n = new Chess(asOwner); const mv = n.move(m.san);
    // Castling and the back piece stepping off are judged by the ONE unpin read
    // (purposeIdeas.unpin, 2026-12-08 dedupe); a block is this lesson's own case.
    const blocks = between.has(m.to);
    if (!blocks) {
      const u = unpin(new Chess(asOwner), n, mv);
      if (u && u.kind === 'unpin' && u.pinned.square === pin[1]) return { how: m.san.startsWith('O-O') ? 'castle' : 'step-off', via: m.to as Square };
      continue;
    }
    const still = PINS(n.fen()).some((p) => p.sq[0] === pin[0] && p.sq[1] === pin[1]);
    if (!still && n.get(pin[1])) return { how: 'block', via: m.to as Square };
  }
  return null;
}

function pinLesson(c: Chess): SituationLesson | null {
  const fen = c.fen();
  const make = (side: Color, sq: [Square, Square, Square], threat: boolean, on: Chess): SituationLesson | null => {
    const [a, b, k] = sq.map((s) => on.get(s));
    if (!a || !b || !k) return null;
    // a pin worth breaking: a piece (not a pawn), no dearer than its pinner,
    // and guarded (an unguarded pinned piece is simply lost)
    if (b.type === 'p' || MATERIAL_VALUE[b.type] > MATERIAL_VALUE[a.type]) return null;
    if (on.attackers(sq[1], b.color).length === 0) return null;
    const br = pinBreak(on.fen(), other(side), sq, k.type === 'k');
    if (!br) return null;
    return { id: 'pin-breakable', pinnerSide: side, pinner: { square: sq[0], piece: a.type }, pinned: { square: sq[1], piece: b.type }, behind: { square: sq[2], piece: k.type }, how: br.how, threat, via: br.via };
  };
  for (const p of PINS(fen)) { const l = make(p.side, p.sq, false, c); if (l) return l; }
  // one move away: a quiet slider move of the side to move that makes a new pin
  const now = new Set(PINS(fen).map((p) => `${p.sq[0]}${p.sq[1]}`));
  const mover = c.turn();
  for (const m of c.moves({ verbose: true })) {
    if (m.captured || !['b', 'r', 'q'].includes(m.piece) || m.san.includes('+')) continue;
    const n = new Chess(fen); n.move(m.san);
    for (const p of PINS(n.fen())) {
      if (p.side !== mover || p.sq[0] !== m.to || now.has(`${p.sq[0]}${p.sq[1]}`)) continue;
      if (n.attackers(m.to as Square, other(mover)).length > 0) continue;
      const l = make(p.side, p.sq, true, n);
      if (l) return l;
    }
  }
  return null;
}

function lineKind(a: string, b: string): 'file' | 'rank' | 'diagonal' | null {
  if (a[0] === b[0]) return 'file';
  if (a[1] === b[1]) return 'rank';
  return Math.abs(fileOf(a) - fileOf(b)) === Math.abs(rankOf(a) - rankOf(b)) ? 'diagonal' : null;
}

function kingWalkLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const before = new Chess(fenBefore);
  const m = new Chess(fenBefore).move(san);
  if (!m) return null;
  const rights = (fen: string, color: Color): boolean => { const cr = fen.split(' ')[2] ?? '-'; return color === 'w' ? /[KQ]/.test(cr) : /[kq]/.test(cr); };
  const describeCheck = (board: Chess, owner: Color): { king: Square; checker: PieceAt | null; line: ReturnType<typeof lineKind>; blocks: Square[] } | null => {
    const k = pieces(board, owner).find((p) => p.piece === 'k');
    if (!k) return null;
    const att = board.attackers(k.square, other(owner));
    if (att.length !== 1) return { king: k.square, checker: null, line: null, blocks: [] };
    const cp = board.get(att[0]);
    const line = cp && ['b', 'r', 'q'].includes(cp.type) ? lineKind(att[0], k.square) : null;
    const blocks: Square[] = [];
    if (line) {
      const df = Math.sign(fileOf(k.square) - fileOf(att[0])); const dr = Math.sign(rankOf(k.square) - rankOf(att[0]));
      for (let f = fileOf(att[0]) + df, r = rankOf(att[0]) + dr, s = squareOf(f, r); s && s !== k.square; f += df, r += dr, s = squareOf(f, r)) blocks.push(s);
    }
    return { king: k.square, checker: cp ? { square: att[0], piece: cp.type } : null, line, blocks };
  };
  const lineName = (line: ReturnType<typeof lineKind>, a: string, b: string): string | null =>
    line === 'file' ? `${a[0]}-file` : line === 'rank' ? `${a[1]}th rank` : line === 'diagonal' ? `${a}–${b} diagonal` : null;
  // 1) the move gives check to a king that can still castle
  const owner = other(m.color);
  if (c.inCheck() && rights(c.fen(), owner) && c.moves().some((x) => /^K/.test(x))) {
    const d = describeCheck(c, owner);
    if (d && d.checker && d.line) return { id: 'king-walk', owner, king: d.king, to: null, line: d.line, lineName: lineName(d.line, d.checker.square, d.king), blocks: d.blocks, checker: d.checker };
  }
  // 2) the move is a king walk (not castling) by a side that could castle
  if (m.piece === 'k' && !m.san.startsWith('O-O') && rights(fenBefore, m.color)) {
    const d = before.inCheck() ? describeCheck(before, m.color) : null;
    return { id: 'king-walk', owner: m.color, king: m.from as Square, to: m.to as Square, line: d?.line ?? null, lineName: d?.checker && d.line ? lineName(d.line, d.checker.square, d.king) : null, blocks: d?.blocks ?? [], checker: d?.checker ?? null };
  }
  return null;
}

function bishopsLesson(c: Chess): SituationLesson | null {
  const centrePawns = pieces(c, 'w').concat(pieces(c, 'b')).filter((p) => p.piece === 'p' && (p.square[0] === 'd' || p.square[0] === 'e'));
  if (centrePawns.length > 2) return null;
  const openFiles = ['d', 'e'].filter((f) => !centrePawns.some((p) => p.square[0] === f)).map((f) => `${f}-file`);
  for (const owner of ['w', 'b'] as const) {
    const mine = pieces(c, owner).filter((p) => p.piece === 'b');
    const theirs = pieces(c, other(owner)).filter((p) => p.piece === 'b');
    const colours = new Set(mine.map((p) => (fileOf(p.square) + rankOf(p.square)) % 2));
    if (mine.length >= 2 && colours.size === 2 && theirs.length < 2) return { id: 'bishops-open-board', owner, bishops: mine.map((p) => p.square), openFiles };
  }
  return null;
}

function centreLesson(c: Chess): SituationLesson | null {
  for (const file of ['d', 'e']) {
    for (let r = 2; r <= 5; r += 1) {
      const w = `${file}${r}` as Square; const b = `${file}${r + 1}` as Square;
      const pw = c.get(w); const pb = c.get(b);
      if (!(pw && pw.type === 'p' && pw.color === 'w' && pb && pb.type === 'p' && pb.color === 'b')) continue;
      // an e-file pair is a closed centre only with a d-pawn advanced and
      // blocked (a chain); e4 against e5 with the d-pawns home is an open game
      if (file === 'e') {
        const chain = (['w', 'b'] as const).some((col) => pieces(c, col).some((p) => p.piece === 'p' && p.square[0] === 'd'
          && (col === 'w' ? rankOf(p.square) >= 3 : rankOf(p.square) <= 4) && !!c.get(squareOf(3, rankOf(p.square) + (col === 'w' ? 1 : -1)) as Square)));
        if (!chain) continue;
      }
      // no pawn capture between the centre pawns (c–f files) is on the board
      const pawnTakes = (color: Color): boolean => { const a = sideToMoveAs(c.fen(), color); return !!a && new Chess(a).moves({ verbose: true }).some((m) => m.piece === 'p' && !!m.captured && 'cdef'.includes(m.to[0]) && 'cdef'.includes(m.from[0])); };
      if (pawnTakes('w') || pawnTakes('b')) continue;
      const breaks = (color: Color): Square[] => {
        const a = sideToMoveAs(c.fen(), color);
        if (!a) return [];
        const n = new Chess(a);
        return n.moves({ verbose: true }).filter((m) => m.piece === 'p' && !m.captured && 'cdef'.includes(m.to[0])).filter((m) => {
          const t = new Chess(a); t.move(m.san);
          const f = fileOf(m.to); const rr = rankOf(m.to) + (color === 'w' ? 1 : -1);
          return [squareOf(f - 1, rr), squareOf(f + 1, rr)].some((s) => { const p = s ? t.get(s) : null; return !!p && p.type === 'p' && p.color !== color; });
        }).map((m) => m.to as Square);
      };
      return { id: 'locked-centre', pair: [w, b], whiteBreaks: [...new Set(breaks('w'))], blackBreaks: [...new Set(breaks('b'))] };
    }
  }
  return null;
}

function cPawnLesson(c: Chess): SituationLesson | null {
  const owner = c.turn();
  const home = owner === 'w' ? { n: 'b1', c: 'c2', block: 'c3', brk: 'c4', d: 'd4', od: 'd5' } : { n: 'b8', c: 'c7', block: 'c6', brk: 'c5', d: 'd5', od: 'd4' };
  const is = (s: string, t: PieceSymbol, col: Color): boolean => { const p = c.get(s as Square); return !!p && p.type === t && p.color === col; };
  if (!is(home.n, 'n', owner) || !is(home.c, 'p', owner) || !is(home.d, 'p', owner) || !is(home.od, 'p', other(owner))) return null;
  if (!c.moves({ square: home.n as Square, verbose: true }).some((m) => m.to === home.block)) return null;
  return { id: 'c-pawn-blocked', owner, knight: home.n as Square, cPawn: home.c as Square, blockSquare: home.block as Square, breakSquare: home.brk as Square };
}

function earlyQueenLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || m.piece !== 'q') return null;
  if (Number(fenBefore.split(' ')[5] ?? 99) > 10) return null;
  const home = pieces(c, m.color).filter((p) => (p.piece === 'n' || p.piece === 'b') && MINOR_HOME[m.color].includes(p.square));
  if (home.length < 2) return null;
  const t = detectTactics(c.fen()).tactics.find((x) => x.type === 'fork' && x.beneficiary === m.color && x.involvedSquares[0] === m.to);
  if (!t) return null;
  const targets = t.involvedSquares.slice(1).map((s) => ({ square: s as Square, piece: c.get(s as Square)?.type ?? 'p' })).filter((p) => p.piece !== 'p');
  if (!targets.length) return null;
  return { id: 'early-queen-tactic', owner: m.color, queen: m.to as Square, home, targets, motif: 'fork' };
}

/** Every lesson the board after `san` teaches, in table order. */
export function situationLessons(fenBefore: string, san: string): SituationLesson[] {
  let c: Chess;
  try { c = new Chess(fenBefore); if (!c.move(san)) return []; } catch { return []; }
  const mover = other(c.turn());
  const out: SituationLesson[] = [];
  const add = (l: SituationLesson | null): void => { if (l) out.push(l); };
  const guard = <T>(f: () => T): T | null => { try { return f(); } catch { return null; } };
  out.push(...(guard(() => materialLessons(fenBefore, san, c)) ?? []));
  add(guard(() => mateLesson(c, mover)));
  add(guard(() => batteryLesson(c, mover)));
  add(guard(() => looseLesson(c, fenBefore, san)));
  add(guard(() => pinLesson(c)));
  add(guard(() => kingWalkLesson(fenBefore, san, c)));
  add(guard(() => bishopsLesson(c)));
  add(guard(() => centreLesson(c)));
  add(guard(() => cPawnLesson(c)));
  add(guard(() => earlyQueenLesson(fenBefore, san, c)));
  return out;
}

/** The squares a lesson names (its proof, and the board's marks). */
export function lessonSquares(l: SituationLesson): Square[] {
  switch (l.id) {
    case 'pawn-up-simple': return l.undeveloped.map((p) => p.square);
    case 'far-ahead-convert': return l.theirPieces.map((p) => p.square);
    case 'far-ahead-give-back': return l.pawnsAttacked;
    case 'mate-threat-first': return [l.piece.square, ...l.mateOn, ...(l.backer ? [l.backer.square] : [])];
    case 'battery-order': return [l.bishop, l.queen, l.aim];
    case 'loose-pieces': return l.loose.map((p) => p.square);
    case 'pin-breakable': return [l.pinner.square, l.pinned.square, l.behind.square];
    case 'king-walk': return [l.king, ...(l.to ? [l.to] : []), ...(l.checker ? [l.checker.square] : []), ...l.blocks];
    case 'bishops-open-board': return l.bishops;
    case 'locked-centre': return [...l.pair, ...l.whiteBreaks, ...l.blackBreaks];
    case 'c-pawn-blocked': return [l.knight, l.cPawn, l.blockSquare, l.breakSquare];
    case 'early-queen-tactic': return [l.queen, ...l.targets.map((p) => p.square), ...l.home.map((p) => p.square)];
  }
}
