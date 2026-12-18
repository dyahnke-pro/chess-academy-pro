// squareRole — WHAT A SQUARE IS FOR (David 2026-10-15: "Start replacing
// descriptions with teachings. That is how we keep narrations from running
// away"). "The knight now fights for d5" says what a piece touches; the
// teaching is why that square matters, read on the board:
//   - their pawn's next step       → "holding back their d-pawn"
//   - a hole no pawn of theirs can cover → "a square no pawn of theirs can cover"
//   - a square their piece wants   → "keeping their knight off it"
//   - your own pawn's next step     → "backing your d-pawn's push there"
// No role → no clause: a square without a reason is scenery, and is not said.
// Leaf: chess.js and the shared piece values.
import type { Chess, Color, Square } from 'chess.js';
import { noPawnCanChallenge } from './outpost';
import { CAPTURE_VALUE } from './pieceValues';
import { occupant } from '../utils/occupant';

const NAME: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const NONE: ReadonlySet<string> = new Set<string>();

/** `owner` is how the OTHER side's pieces are said from the speaker's seat:
 *  'their' to the student about the opponent, 'your' about the student, 'the'
 *  where the line names no seat. Required, so a caller decides its seat. */
export function squareRole(
  chess: Chess,
  sq: Square,
  me: Color,
  owner: 'their' | 'your' | 'the',
  piece: 'covers' | 'stands',
  named: ReadonlySet<string> = NONE,
): string | null {
  return squareRoleWords(chess, sq, me, owner, piece, named)?.full ?? null;
}

/** A square's role two ways: `full`, said after the square ("d5, holding back
 *  their d-pawn"), and `bare`, said with no square at all ("holding back their
 *  d-pawn") — for a sentence that already has its squares on the board and
 *  must not read a third one out (David 2026-11-05). */
interface RoleWords {
  full: string;
  bare: string;
  /** The same job of several squares, said once with its count ("aiming at two
   *  squares no pawn of yours can cover"). A job with no `many` said by several
   *  squares is said once as it is. */
  many?: (n: number) => string;
  /** A job said with its squares, gathered by the piece it is about ("keeping
   *  their rook off d6 and e5"): several squares of one job are one clause. */
  group?: { key: string; say: (squares: readonly string[]) => string };
}

const COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const countOf = (n: number): string => COUNT[n] ?? String(n);

function squareRoleWords(
  chess: Chess,
  sq: Square,
  me: Color,
  owner: 'their' | 'your' | 'the',
  /** Does the piece COVER the square, or will it STAND on it? Required (prod
   *  walk 2026-10-19: a plan route said "on g6 it would be backing your
   *  g-pawn's push there" — a bishop standing on g6 blocks that push). */
  piece: 'covers' | 'stands',
  /** Squares of their pieces the sentence has already named ("with tempo,
   *  hitting the queen on d5"): no role re-describes them ("…d5, attacking the
   *  queen there, and e4, keeping the queen on d5 off it"). */
  named: ReadonlySet<string> = NONE,
): RoleWords | null {
  const them: Color = me === 'w' ? 'b' : 'w';
  const ownerWord = owner === 'the' ? 'the' : owner;
  // WITH NO SEAT the piece is named by its square ("holding back the pawn on
  // d7"), which the seat stamper turns into your/their — never "the enemy"
  // (lead 2026-10-20, Review noise walk: say your/their).
  // …and by its file, so the sentence reads out no third square (David
  // 2026-11-05): "holding back the d-pawn".
  const theirPawn = (at: string): string => (owner === 'the' ? `the ${at[0]}-pawn` : `${owner} ${file}-pawn`);
  const file = sq[0];
  const rank = Number(sq[1]);
  // AN ENEMY PIECE ON IT is the reason itself (ship #72: "Nf3 attacks the
  // e5 pawn" was lost when occupied squares were dropped); your own piece on
  // it is only guarded — no reason, not said.
  const on = chess.get(sq);
  // With no seat, the square already says which piece: "attacking the pawn there".
  if (on) {
    if (on.color !== them || on.type === 'k' || named.has(sq)) return null;
    const attacking = `attacking ${ownerWord} ${NAME[on.type]} there`;
    const hitting = `hitting ${ownerWord} ${on.type === 'p' ? `${file}-pawn` : NAME[on.type]}`;
    // A PIECE ONLY ITS KING GUARDS is the classic target (P4: the Italian's
    // written note — "f7, the only square near Black's king defended by
    // nothing but the king"; the computed line said only "attacking their
    // pawn there"). Read on the board: its one guard is the king.
    const guards = chess.attackers(sq, them);
    const kingOnly = guards.length === 1 && chess.get(guards[0])?.type === 'k';
    // A HIT IS A THREAT, OR IT IS NOT A REASON (David 2026-11-05: "Quiet
    // moves should get something … I don't want 'it attacks x'"; the Colle
    // read, 5…Nc6: "attacking your pawn there" of a d4 pawn three pieces
    // guard). Said only when the attackers outnumber its guards, the cheapest
    // attacker is worth less than it, or only its king guards it.
    const hits = chess.attackers(sq, me);
    // A king is an attacker that can never be the cheaper one (CAPTURE_VALUE k).
    const cheapest = Math.min(...hits.map((s) => CAPTURE_VALUE[chess.get(s)?.type ?? 'k']));
    const pressed = guards.length === 0 || hits.length > guards.length || cheapest < CAPTURE_VALUE[on.type];
    if (!pressed && !kingOnly) return null;
    const only = kingOnly ? `, which only ${owner === 'the' ? 'its' : owner} king guards` : '';
    return { full: `${attacking}${only}`, bare: `${hitting}${only}` };
  }
  // THEIR PAWN'S NEXT STEP: a pawn of theirs one square behind (or two, from
  // its start rank with the way clear).
  const back = them === 'w' ? -1 : 1;
  const one = `${file}${rank + back}` as Square;
  const p1 = chess.get(one);
  const heldBack = { full: '', bare: `holding back ${ownerWord} ${file}-pawn` };
  // HELD BACK ONLY WHEN THE PUSH WOULD LOSE THE PAWN (Review prod audit
  // 2026-11-16, Giri–Carlsen 6.Be2: "bears down on c4, holding back your
  // c-pawn" with the d5 pawn guarding c4): covered more often than guarded.
  const holds = chess.attackers(sq, me).length > chess.attackers(sq, them).length;
  const two = `${file}${rank + 2 * back}` as Square;
  const p2 = chess.get(two);
  const startRank = them === 'w' ? 2 : 7;
  const pusher = p1 && p1.type === 'p' && p1.color === them ? one
    : !p1 && p2 && p2.type === 'p' && p2.color === them && Number(two[1]) === startRank ? two : null;
  if (pusher) return holds ? { ...heldBack, full: `holding back ${theirPawn(pusher)}` } : null;
  // YOUR PAWN'S PUSH: a square your own pawn steps to next (one step, or two
  // from its start rank) — a piece covering it backs the advance.
  const fwd = me === 'w' ? -1 : 1;
  const own1 = chess.get(`${file}${rank + fwd}` as Square);
  const own2 = chess.get(`${file}${rank + 2 * fwd}` as Square);
  const ownStart = me === 'w' ? 2 : 7;
  // With no seat, the push says whose: a piece backs its own side's advance.
  const mine = owner === 'their' ? 'your' : owner === 'your' ? 'their' : 'the';
  if (piece === 'covers' && ((own1 && own1.type === 'p' && own1.color === me) || (!own1 && own2 && own2.type === 'p' && own2.color === me && rank + 2 * fwd === ownStart))) {
    return { full: `backing ${mine} ${file}-pawn's push there`, bare: `backing ${mine} ${file}-pawn's push` };
  }
  // A HOLE: no pawn of theirs on a neighbouring file can ever reach a square
  // that attacks it — the one hole test (`noPawnCanChallenge`).
  const coverable = !noPawnCanChallenge(chess, sq, me);
  // A hole is a square in the middle of the board: the back ranks are never
  // covered by pawns, and saying so teaches nothing.
  // A hole has no square to name its owner by, so with no seat it is not said.
  if (!coverable && rank >= 3 && rank <= 6 && owner !== 'the') {
    const whose = owner === 'your' ? 'yours' : 'theirs';
    const hole = `a square no pawn of ${whose} can cover`;
    return { full: hole, bare: `aiming at ${hole}`, many: (n) => `aiming at ${countOf(n)} squares no pawn of ${whose} can cover` };
  }
  // A SQUARE THEIR PIECE WANTS: one of their minor or major pieces reaches it.
  // The piece that wants it most leads (mirror 26ZXZEiudhA #129: …c5 covers
  // d4, and the square is the knight's on b3, not the rook's that passes
  // through it): a knight before a bishop before a heavy piece.
  const WANT_ORDER: Record<string, number> = { n: 0, b: 1, r: 2, q: 3 };
  const wantsAt = chess.attackers(sq, them)
    .filter((s) => { const p = chess.get(s); return !!p && p.type !== 'p' && p.type !== 'k' && !named.has(s); })
    .sort((a, b) => WANT_ORDER[occupant(chess, a).type] - WANT_ORDER[occupant(chess, b).type])[0];
  const wants = wantsAt ? chess.get(wantsAt) : null;
  if (wants && wantsAt) {
    // SAID WITH ITS SQUARE (prod Learn audit 2026-11-11: "keeping their rook
    // off a square it wants" — which square? David 2026-11-07: "I want
    // specificity"): the job names where the piece is kept out.
    const who = `${ownerWord} ${NAME[wants.type]}`;
    return {
      full: owner === 'the' ? `keeping the ${NAME[wants.type]} on ${wantsAt} off it` : `keeping ${owner} ${NAME[wants.type]} off it`,
      bare: `keeping ${who} off ${sq}`,
      group: {
        key: `wants:${wantsAt}`,
        say: (sqs) => (sqs.length <= 2 ? `keeping ${who} off ${joinAnd([...sqs])}` : `keeping ${who} off ${countOf(sqs.length)} squares, ${sqs[0]} among them`),
      },
    };
  }
  return null;
}

/** The squares that HAVE a role, each with it, joined so each item keeps its
 *  own comma ("d4, holding back their d-pawn, and e5, …"). Null when none do:
 *  a list of squares without reasons is not said. */
export function namedSquares(chess: Chess, squares: readonly string[], me: Color, owner: 'their' | 'your' | 'the', named: ReadonlySet<string> = NONE): string | null {
  const parts = namedSquareParts(chess, squares, me, owner, named);
  if (!parts) return null;
  return parts.also.length ? `${parts.lead}, and also ${joinAnd(parts.also)}` : parts.lead;
}

const SQUARE_WORD = /\b[a-h][1-8]\b/;
const joinAnd = (xs: readonly string[]): string => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** `namedSquares` in two parts, for a caller that can end its sentence after
 *  the lead and say the rest in one of its own ("…for h2, attacking their pawn
 *  there, which only their king guards. It is also holding back their d-pawn
 *  and aiming at …" — one clause ran to 36 words). */
export function namedSquareParts(chess: Chess, squares: readonly string[], me: Color, owner: 'their' | 'your' | 'the', named: ReadonlySet<string> = NONE): { lead: string; also: string[] } | null {
  const items = squares.flatMap((sq) => { const role = squareRoleWords(chess, sq as Square, me, owner, 'covers', named); return role ? [{ sq, role }] : []; });
  if (!items.length) return null;
  const said = items.map((i) => `${i.sq}, ${i.role.full}`);
  if (said.length === 1) return { lead: said[0], also: [] };
  // TWO: the second by its job when its job says which square without naming
  // it (humanSquares 2026-11-12: "e6 adds its weight to d5, holding back your
  // d-pawn, and f5, backing their f-pawn's push there" — three squares in a
  // breath). Lit either way.
  if (said.length === 2) {
    const [a, b] = [items[0].role, items[1].role];
    // An attacked piece keeps its square: the target is the point ("e4,
    // attacking the pawn there"), never "hitting the e-pawn".
    if (SQUARE_WORD.test(b.bare) || b.full.startsWith('attacking')) return { lead: `${said[0]}, and ${said[1]}`, also: [] };
    // One job twice is one clause: "holding back the d-pawn and the e-pawn".
    const aw = a.full.split(' ');
    const bw = b.bare.split(' ');
    let k = 0;
    while (k < aw.length - 1 && k < bw.length - 1 && aw[k] === bw[k]) k += 1;
    const shared = a.full === a.bare && k >= 1 && /ing$/.test(aw[0]);
    return { lead: shared ? `${said[0]} and ${bw.slice(k).join(' ')}` : `${said[0]}, and ${b.bare}`, also: [] };
  }
  // THREE OR MORE: one square read out, the rest by what they do (David
  // 2026-11-05: "We still need to name squares. We just need to do it like a
  // human would") — every one still lit by the fact's squares. The piece it
  // attacks leads, the most concrete of them.
  const lead = items.find((i) => i.role.full.startsWith('attacking')) ?? items[0];
  // ONE JOB, SAID ONCE (prod focus audit 2026-11-09: "It is also aiming at a
  // square no pawn of yours can cover and aiming at a square no pawn of yours
  // can cover"): the squares the rest are by what they do, and two squares
  // with one job are one clause with their count.
  const groups = new Map<string, { role: RoleWords; sqs: string[] }>();
  for (const i of items) {
    if (i === lead) continue;
    const key = i.role.group?.key ?? i.role.bare;
    const g = groups.get(key);
    if (g) g.sqs.push(i.sq); else groups.set(key, { role: i.role, sqs: [i.sq] });
  }
  return {
    lead: `${lead.sq}, ${lead.role.full}`,
    also: [...groups.values()].map((g) => (g.role.group ? g.role.group.say(g.sqs) : g.sqs.length > 1 && g.role.many ? g.role.many(g.sqs.length) : g.role.bare)),
  };
}

/** The squares `namedSquares` says — the ones with a role, in its order. A
 *  fact marks and claims exactly these, never a square its sentence leaves out
 *  (G8.5: no marks without words). */
export function squaresWithRole(chess: Chess, squares: readonly string[], me: Color, owner: 'their' | 'your' | 'the', named: ReadonlySet<string> = NONE): string[] {
  return squares.filter((sq) => squareRole(chess, sq as Square, me, owner, 'covers', named) !== null);
}
