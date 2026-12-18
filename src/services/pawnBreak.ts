// pawnBreak — THE PAWN BREAK AND WHAT IT IS FOR (2026-11-05, the teaching move
// S-BREAK in `teachingMoves.ts`). A strong coach names a break as a break and
// says what it is for: the pawn it strikes (the base of their chain, their
// centre), the file it opens for the rooks, the diagonal it frees for a
// bishop, the file it opens toward their king. The app knew a move was a
// break (`isPawnBreak`, read by the games' plans) and never said what for.
//
// Read on the board, both seats, exactly (chess.js, no engine): a break that
// takes a pawn, or a break their pawn can take. What it is for is read twice:
// on the pawn it strikes, as the board stands (the base of a pawn chain — a
// pawn that holds another and that no pawn holds; a centre pawn); and on the
// board after the trade, against the board with the break pawn still
// standing, so nothing the push itself did is credited to the trade — a file
// with no pawn of the mover's left on it (the rooks' file, toward their king
// when it runs beside their king) and a bishop that sees at least three more
// squares. Null when it is for none of these: a break that strikes nothing
// that matters and opens nothing is a pawn move, not a lesson.
//
// Measured on the moves of his games (2026-11-05, his tagged speedruns, 7,333
// game moves): the reader fires on 34 of the 85 moves where his words name the
// break (40%) and on 3.4% of the other moves — twelve times as often where he
// names it. Every fire elsewhere is a real break; on most of them he talked
// about the plan behind it instead. (The WIP's first cut — a rook already on
// the file, from move 8 — fired on 8%.)
//
// PURE: chess.js and the proof shape.
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { legalLineProof, type Proof } from './proof';
import { exchangeEnd } from './material';
import { isChainBase } from './chainBase';
import { andList, orList } from '../utils/andList';
import { openSentence } from '../utils/openSentence';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';
import { occupant } from '../utils/occupant';
import { withMover } from '../utils/sideToMove';

/** A pawn move that STARTS a fight with an enemy pawn: it takes one that has
 *  stood its ground, attacks one, or lands where one attacks it. Taking what
 *  the opponent's last move put there — a recapture, or the lever they just
 *  pushed, en passant included — answers their break; it is not one
 *  (2026-10-29: "the axb4 break", played in every game, was the recapture of
 *  …cxb4; the Najdorf's "…dxe5 break" took the e5 pawn White had just pushed).
 *  `lastTo` is the square the opponent's last move landed on, null at the
 *  start. THE ONE DEFINITION — the games' plans (`computedPlan`) read it here. */
export function isPawnBreak(fenBefore: string, san: string, lastTo: string | null): boolean {
  const c = new Chess(fenBefore);
  let mv;
  try { mv = c.move(san); } catch { return false; }
  if (mv.piece !== 'p') return false;
  if (mv.captured && (mv.to === lastTo || mv.isEnPassant())) return false;
  if (mv.captured === 'p') return true;
  const them = mv.color === 'w' ? 'b' : 'w';
  const file = mv.to.charCodeAt(0);
  const rank = Number(mv.to[1]);
  const ahead = mv.color === 'w' ? rank + 1 : rank - 1;
  for (const df of [-1, 1]) {
    const f = String.fromCharCode(file + df);
    if (f < 'a' || f > 'h') continue;
    const hits = c.get(`${f}${ahead}` as Square);
    if (hits && hits.type === 'p' && hits.color === them) return true;
  }
  return c.attackers(mv.to, them).some((sq) => c.get(sq)?.type === 'p');
}

const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const FILES = 'abcdefgh';
/** The first moves are the opening's own pawn moves (the Open Sicilian's d4,
 *  the Queen's Gambit's …c5 — the opening's story and its book moves say
 *  those); a break is named from here. Measured on his moves: from move 6 it
 *  keeps 34 of the 38 breaks he names that it reads at all, and drops 193 of
 *  its 438 fires where he named none. */
const BREAK_FROM_MOVE = 6;
/** How many more squares a bishop must see for the trade to have freed it. */
const FREED_SQUARES = 3;
const CENTRE = new Set(['d4', 'e4', 'd5', 'e5']);

export interface PawnBreak {
  text: string;
  /** The break, the pawn it strikes, and the pieces the trade opens lines for. */
  squares: string[];
  /** The break and the capture that trades the pawns, played from the board. */
  proof: Proof | null;
  key: string;
}

/** How many squares the piece on `sq` attacks on `board`. */
function reach(board: Chess, sq: Square, color: Color): number {
  let n = 0;
  for (const f of FILES) {
    for (let r = 1; r <= 8; r += 1) {
      const s = `${f}${r}` as Square;
      if (s !== sq && board.attackers(s, color).includes(sq)) n += 1;
    }
  }
  return n;
}

function pawnsOnFile(board: Chess, file: string, color: Color): number {
  let n = 0;
  for (let r = 1; r <= 8; r += 1) {
    const p = board.get(`${file}${r}` as Square);
    if (p && p.type === 'p' && p.color === color) n += 1;
  }
  return n;
}

/** The squares a pawn of `color` on `sq` attacks. */
function pawnHits(sq: string, color: Color): Square[] {
  const f = sq.charCodeAt(0);
  const r = Number(sq[1]) + (color === 'w' ? 1 : -1);
  if (r < 1 || r > 8) return [];
  return [-1, 1].map((df) => String.fromCharCode(f + df)).filter((x) => x >= 'a' && x <= 'h').map((x) => `${x}${r}` as Square);
}

/** Where the mover's rooks stand. */
function rooksOf(board: Chess, color: Color): string[] {
  const out: string[] = [];
  for (const row of board.board()) for (const cell of row) if (cell && cell.color === color && cell.type === 'r') out.push(cell.square);
  return out;
}

/**
 * The pawn break `san` on `fenBefore`, read for what it is for. `whose` words
 * it from the mover's seat ('your' when the student moved). `lastTo` — the
 * square the opponent's last move landed on (a recapture is no break).
 * `namesStudentMove` — REQUIRED: false on Learn's own seat, where the move the
 * student just played is "your move", never its name (David 2026-11-09: "the
 * user knows that, they see it play out"; the prod Learn audit 2026-11-18
 * heard "E-pawn takes d5 is a pawn break in the centre"). Their move and every
 * surface that names moves (Review, lessons, an asked read) pass true.
 */
export function pawnBreak(fenBefore: string, san: string, whose: 'your' | 'their', lastTo: string | null, namesStudentMove: boolean): PawnBreak | null {
  if (Number(fenBefore.split(' ')[5] ?? '1') < BREAK_FROM_MOVE) return null;
  if (!isPawnBreak(fenBefore, san, lastTo)) return null;
  const before = new Chess(fenBefore);
  let after: Chess;
  let mv;
  try { after = new Chess(fenBefore); mv = after.move(san); } catch { return null; }
  // A check, a promotion or a capture of a piece has its own story (the
  // check, the new queen, the trade): a break is a pawn against a pawn.
  if (!mv || mv.promotion || after.inCheck() || (mv.captured && mv.captured !== 'p')) return null;
  const me = mv.color;
  const them: Color = me === 'w' ? 'b' : 'w';
  // THE TRADE: the break takes a pawn, or their pawn can take the break pawn.
  let traded: Chess;
  /** The board right after the first capture of the trade. */
  let first: Chess;
  /** A side had a choice of capturer on the way to `traded`. */
  let choice = false;
  let line: string[];
  let struck: string;
  // THE TRADE IS READ WHEN IT IS OVER (task 172: "b4 … if they take, it
  // half-opens the b-file" with the a-pawn taking back on b4 — it is the
  // a-file that opens). The board after the first capture lasts one move; what
  // the break opens is said of the board the exchange on that square ends on
  // (`material.exchangeEnd`).
  // WHEN A SIDE HAS A CHOICE OF CAPTURER the end board is one of several
  // (…dxe5 met by fxe5 or Nxe5: the f-file half-opens in one, the e-file in
  // the other), so a file or a bishop is named only when the board the first
  // capture leaves shows it too.
  const settled = (fenBefore2: string, capture: string, fallback: Chess): Chess => {
    const end = exchangeEnd(fenBefore2, capture);
    if (!end || end.sans.length === 0) return fallback;
    choice = !end.forced;
    try { return new Chess(end.fen); } catch { return fallback; }
  };
  if (mv.captured === 'p') {
    first = after;
    traded = settled(fenBefore, mv.san, after);
    line = [mv.san];
    struck = mv.to;
  } else {
    const take = after.moves({ verbose: true }).find((m) => m.piece === 'p' && m.to === mv.to);
    if (!take) {
      // No pawn of theirs can take: the break strikes a pawn it attacks.
      const hit = pawnHits(mv.to, me).find((s) => { const p = after.get(s); return !!p && p.type === 'p' && p.color === them; });
      if (!hit) return null;
      first = after;
      traded = after;
      line = [mv.san];
      struck = hit;
    } else {
      const took = new Chess(after.fen());
      took.move(take.san);
      first = took;
      traded = settled(after.fen(), take.san, took);
      line = [mv.san, take.san];
      struck = take.from;
    }
  }
  const tradeBoard = line.length === 2 || mv.captured === 'p';
  // WHAT IT STRIKES, on the board as it stood.
  const base = isChainBase(before, struck as Square, them);
  const centre = CENTRE.has(struck);
  // WHAT THE TRADE OPENS — against the board with the break pawn still
  // standing (the push's own board; the capture's, the board before it), so
  // a line the push itself opened is not credited to the trade.
  const standing = mv.captured === 'p' ? before : after;
  const opens: Array<{ text: string; squares: string[] }> = [];
  if (tradeBoard) {
    const rooks = rooksOf(traded, me);
    // Toward their king: a file beside a king that has left its home square
    // (castled or walked) — an uncastled king can still choose its side.
    const theirKing = traded.findPiece({ type: 'k', color: them })[0];
    const kingSettled = !!theirKing && theirKing !== (them === 'w' ? 'e1' : 'e8');
    // Every file a pawn of the mover's left over the trade (the break pawn's,
    // and the file of a pawn that took back).
    for (const f of 'abcdefgh') {
      if (pawnsOnFile(standing, f, me) === 0 || pawnsOnFile(traded, f, me) > 0) continue;
      if (choice && pawnsOnFile(first, f, me) > 0) continue;
      if (rooks.length === 0) continue;
      const onFile = rooks.filter((r) => r[0] === f);
      const open = pawnsOnFile(traded, f, them) === 0 && (!choice || pawnsOnFile(first, f, them) === 0);
      const toKing = kingSettled && Math.abs(theirKing.charCodeAt(0) - f.charCodeAt(0)) <= 1;
      // SQUARES NAMED LIKE A HUMAN (David 2026-11-05): the one square a break
      // is about is the pawn it strikes; the rook and the bishop are said in
      // words ("the rook already on that file", "your dark-squared bishop")
      // and their squares go on the board (`squares`).
      const forWhom = onFile.length ? `${whose} rook already on it` : rooks.length === 1 ? `${whose} rook` : `${whose} rooks`;
      opens.push({ text: `${open ? 'opens' : 'half-opens'} the ${f}-file for ${forWhom}${toKing ? `, toward ${whose === 'your' ? 'their' : 'your'} king` : ''}`, squares: onFile });
    }
    // THE FILE THEIR CAPTURING PAWN LEAVES: taking the break pawn walks their
    // pawn off its file, and with no pawn of the mover's there the file opens
    // for the mover's rook already on it (Danya gold r7, OMpu #170: d5 opens
    // the e-file for the rook on e1 once …exd5).
    for (const f of 'abcdefgh') {
      if (pawnsOnFile(standing, f, them) === 0 || pawnsOnFile(traded, f, them) > 0) continue;
      if (pawnsOnFile(traded, f, me) > 0 || (choice && pawnsOnFile(first, f, them) > 0)) continue;
      const onFile = rooksOf(traded, me).filter((r) => r[0] === f);
      if (!onFile.length || opens.some((o) => o.text.includes(` ${f}-file `))) continue;
      opens.push({ text: `opens the ${f}-file for ${whose} rook already on it`, squares: onFile });
    }
    for (const row of traded.board()) {
      for (const cell of row) {
        if (!cell || cell.color !== me || cell.type !== 'b') continue;
        // …a bishop that took back in the trade moved; it was not freed by it.
        const stood = standing.get(cell.square);
        if (!stood || stood.type !== 'b' || stood.color !== me) continue;
        if (choice && reach(first, cell.square, me) - reach(standing, cell.square, me) < FREED_SQUARES) continue;
        if (reach(traded, cell.square, me) - reach(standing, cell.square, me) >= FREED_SQUARES) {
          opens.push({ text: `frees ${whose} ${traded.squareColor(cell.square) === 'dark' ? 'dark' : 'light'}-squared ${NAME.b}`, squares: [cell.square] });
        }
      }
    }
  }
  // A CHOICE OF RECAPTURE THAT OPENS A FILE EITHER WAY (0ipL #161, …b5
  // against c4: "the point is to open the queenside" — cxb5 met by …axb5
  // half-opens the a-file, by …Bxb5 the b-file). Above, a file is named only
  // when every way of taking back opens it; here each way opens its own, so
  // the files are said with the take-back that opens each.
  const eachWay: string[] = [];
  if (opens.length === 0 && line.length === 2 && choice) {
    const backs = first.moves({ verbose: true }).filter((m) => m.to === mv.to);
    const rooksNow = rooksOf(first, me);
    for (const b of backs) {
      const nb = new Chess(first.fen()); nb.move(b.san);
      const fs = 'abcdefgh'.split('').filter((f) => pawnsOnFile(standing, f, me) > 0 && pawnsOnFile(nb, f, me) === 0);
      if (!fs.length || !rooksNow.length) { eachWay.length = 0; break; }
      eachWay.push(`the ${fs[0]}-file after ${me === 'b' ? '…' : ''}${b.san}`);
    }
    if (backs.length < 2) eachWay.length = 0;
  }
  // The centre names the target; on its own it is no reason (measured: a
  // centre strike that opens nothing fires 83 times where he names no break
  // for 3 where he does).
  if (opens.length === 0 && !base && !eachWay.length) return null;
  const lead = whose === 'your' && !namesStudentMove ? 'your move' : `${me === 'b' ? '…' : ''}${mv.san}`;
  const theirs = whose === 'your' ? 'their' : 'your';
  const target = `${theirs} pawn on ${struck}${base ? ', the base of the pawn chain' : centre ? ' in the centre' : ''}`;
  // Its verb by what the pawn does: attacks it, or stands where it can be
  // taken (an offer — d4 against …c5 strikes nothing, c5 strikes it).
  const attacks = pawnHits(mv.to, me).includes(struck as Square);
  const verb = attacks ? 'attacks' : 'offers a trade to';
  const what = andList(opens.map((o) => o.text));
  // A break that takes: the SAN already says the capture ("…dxc4" is "pawn
  // takes c4"), so the line says only what the pawn it took was and what the
  // trade opens — a capture is said once (`captureSaidOnce.gate`).
  const took = base ? ` at the base of ${theirs} pawn chain` : centre ? ' in the centre' : '';
  // One idea a sentence (the human voice, David 2026-11-08): the strike,
  // then what the trade opens; two phrasings rotated on the board.
  const strike = rotateStem([
    `${lead} is a pawn break: it ${verb} ${target}.`,
    `A pawn break: ${lead} ${verb} ${target}.`,
  ], stemKeyOf(fenBefore));
  // A KING'S COVER PAWN (Builder b2, r4, his "removing one of the pawns that
  // shields Black's king is a real benefit"): the struck pawn stands beside
  // or in front of their king, which has left its home square (castled or
  // walked), on that king's first three ranks.
  const theirKingNow = before.findPiece({ type: 'k', color: them })[0];
  const coverPawn = !!theirKingNow && theirKingNow !== (them === 'w' ? 'e1' : 'e8')
    && Math.abs(theirKingNow.charCodeAt(0) - struck.charCodeAt(0)) <= 1
    && Math.abs(Number(theirKingNow[1]) - Number(struck[1])) <= 2
    && (them === 'w' ? Number(struck[1]) <= 3 : Number(struck[1]) >= 6);
  const cover = coverPawn ? ` ${rotateStem([`The pawn on ${struck} is part of the cover in front of ${theirs} king on ${theirKingNow}.`, `The pawn on ${struck} shields ${theirs} king on ${theirKingNow}: break it and that king has one guard fewer.`], stemKeyOf(`${fenBefore}|cover`))}` : '';
  // THE ANSWER TO THE CAPTURE (Builder C, r5, his "if hxg6, just take back
  // with the h-pawn"): the break pawn can take the pawn it strikes next, and a
  // pawn of the struck side takes back. With two pawns to take back with, the
  // one named is the one that leaves no pawn of that side without the pawn
  // guarding it, and the other's cost is said.
  const answer = ((): string => {
    if (!attacks || mv.captured) return '';
    const partsFen = withMover(after.fen(), me) ?? '';
    let pass: Chess;
    try { pass = new Chess(partsFen); } catch { return ''; }
    const x = pass.moves({ verbose: true }).find((m) => m.from === mv.to && m.to === struck);
    if (!x) return '';
    const took = new Chess(pass.fen()); took.move(x.san);
    const guardedPawns = (b: Chess): Set<string> => {
      const out = new Set<string>();
      for (const row of b.board()) for (const c of row) if (c && c.type === 'p' && c.color === them && b.attackers(c.square, them).some((g) => b.get(g)?.type === 'p')) out.add(c.square);
      return out;
    };
    const was = guardedPawns(took);
    const recaps = took.moves({ verbose: true }).filter((m) => m.piece === 'p' && m.to === struck).map((m) => {
      const b = new Chess(took.fen()); b.move(m.san);
      const now = guardedPawns(b);
      const loose = [...was].filter((sq) => sq !== m.from && sq !== struck && b.get(sq as Square)?.type === 'p' && !now.has(sq));
      return { m, loose };
    });
    const good = recaps.filter((r) => r.loose.length === 0);
    if (good.length !== 1) return '';
    const pick = good[0];
    const bad = recaps.find((r) => r !== pick);
    const takes = whose === 'your' ? 'they take' : 'you take';
    const back = whose === 'your' ? 'they take back' : 'you take back';
    const owner = whose === 'your' ? 'their' : 'your';
    const dot = them === 'b' ? '…' : '';
    const pawnWord = `${pick.m.from[0]}-pawn`;
    const why = bad ? ` ${dot}${bad.m.san} would leave ${owner} pawn on ${bad.loose[0]} with no pawn guarding it.` : '';
    return ` ${rotateStem([`If ${me === 'b' ? '…' : ''}${x.san}, ${back} with the ${pawnWord}.${why}`, `Should ${takes === 'they take' ? 'you' : 'they'} take on ${struck}, ${owner === 'your' ? 'you' : 'they'} take back with the ${pawnWord}.${why}`], stemKeyOf(`${fenBefore}|answer`))}`;
  })();
  // THE SECOND LEVER ALREADY IN PLACE (6si_sctYAS0 #27, b3 then a4 against
  // …b5/…c4): when the break strikes the chain's base and another pawn of the
  // mover already hits the pawn that base holds, both ends of the chain are
  // under attack at once — the pawn method of taking a chain apart.
  const second = ((): string => {
    if (!base) return '';
    // A break that TAKES the base (axb5): the base was held by pieces only,
    // and the lever on the head is still there after they take back (his
    // "pieces are poor at keeping a pawn chain together").
    if (mv.captured === 'p' && mv.to === struck) {
      const guards = before.attackers(struck, them).map((g) => ({ g, p: occupant(before, g) }));
      if (guards.length === 0 || guards.some((x) => x.p.type === 'p' || x.p.type === 'k')) return '';
      for (const held of pawnHits(struck, them)) {
        const h = before.get(held);
        if (!h || h.type !== 'p' || h.color !== them) continue;
        const lever = before.attackers(held, me).find((a) => a !== mv.from && before.get(a)?.type === 'p');
        if (!lever) continue;
        return ` ${openSentence(theirs)} pawn on ${struck} had only pieces to guard it, ${andList(guards.map((x) => `the ${NAME[x.p.type]} on ${x.g}`))}, and pieces hold a pawn chain badly: whichever takes back, ${whose} pawn on ${lever} still takes ${theirs} pawn on ${held}, the head of the chain.`;
      }
      return '';
    }
    for (const held of pawnHits(struck, them)) {
      const h = before.get(held);
      if (!h || h.type !== 'p' || h.color !== them) continue;
      const lever = before.attackers(held, me).find((a) => a !== mv.from && before.get(a)?.type === 'p');
      if (!lever) continue;
      const dot = me === 'b' ? '…' : '';
      return ` ${openSentence(whose)} pawn on ${lever} already hits ${theirs} pawn on ${held}, which the pawn on ${struck} holds: with ${dot}${mv.san} both pawns of the chain are hit, and two pawn levers like these take a chain apart.`;
    }
    return '';
  })();
  const wing = struck < 'e' ? 'queenside' : 'kingside';
  const either = eachWay.length ? ` If ${whose === 'your' ? 'they take' : 'you take'}, a file opens on the ${wing} for ${whose} rooks whichever way ${whose === 'your' ? 'you take' : 'they take'} back: ${orList(eachWay)}. The pieces join the attack, not just the pawns.` : '';
  const text = `${line.length === 2
    ? `${strike}${what ? ` If ${whose === 'your' ? 'they take' : 'you take'}, it ${what}.` : either}`
    : mv.captured === 'p'
      ? `${lead} is a pawn break${took}${what ? `, and it ${what}` : ''}.`
      : `${strike}${what ? ` It also ${what}.` : ''}`}${second}${cover}${answer}`;
  return {
    text: openSentence(text),
    squares: [...new Set([mv.from, mv.to, struck, ...opens.flatMap((o) => o.squares)])],
    proof: legalLineProof(fenBefore, line, whose === 'your' ? 'you' : 'they'),
    key: `pawn-break:${mv.from}${mv.to}`,
  };
}
