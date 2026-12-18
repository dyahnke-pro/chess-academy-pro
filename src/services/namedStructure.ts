// THE PAWN STRUCTURE BY NAME, WITH ITS PLAN (gap D1, David 2026-11-12: "I
// want that done"). Theory names the structure an opening reaches and teaches
// its plans by it — "this is a Carlsbad structure: White's plan is the
// minority attack". The isolani and the hanging pawns are named by
// `nextPlans`; this names the other classical structures, each read off the
// exact pawns on the board (never the opening's name), with the plans every
// strong player knows for it (the mainstream understanding, said in our
// words: Capablanca / Nimzowitsch / Kmoch on chains, bases and breaks).
//
// Said only when the move CREATES the structure (it was not on the board
// before), from the student's seat. Pure (chess.js).
import { Chess, type Color } from 'chess.js';
import { openSentence } from '../utils/openSentence';

export type StructureName =
  | 'carlsbad' | 'french-chain' | 'kid-chain' | 'maroczy' | 'stonewall' | 'hedgehog' | 'benoni' | 'scheveningen' | 'dragon';

export interface NamedStructure {
  name: StructureName;
  /** The structure's name as said ("the Carlsbad structure"). */
  title: string;
  /** Whose pawns make the shape it is named from: 'w' / 'b'. */
  owner: Color;
  /** The pawns the reading rests on, lit while it is said. */
  squares: string[];
  /** Each side's plan, from that side ("the minority attack, b4 and b5"). */
  plan: Record<Color, string>;
  /** A side's planned pawn break that is HELD on this board (mirror of
   *  -FRuDd_oXz4 #36, "c5 can never work"): the square, and the pawns of the
   *  other side that cover it while no pawn of the side can back the push. */
  held?: Partial<Record<Color, { square: string; guards: string[] }>>;
  /** with its plan's break held: the side's break on the other wing, when the pawns give it one — the push and the fixed pawn it hits */
  instead?: Partial<Record<Color, { square: string; hits: string }>>;
  /** one side's planned break is held and the other's can still be played (a pawn of its own stands behind the square, and the break is not held): that other side */
  freer?: Color;
  /** WHAT THE NAME MEANS (mirror PmStO-m1Eu4 #218): each side's pawns the
   *  shape is read from, the files whose pawns are gone, and the opening the
   *  board's pawns show it came from, when the rule knows one. */
  basis: { pawns: Record<Color, string[]>; gone: ReadonlyArray<readonly [Color, string]>; from: string | null };
}

type Pawns = Record<Color, Set<string>>;

function pawnsOf(fen: string): Pawns | null {
  let b: Chess;
  try { b = new Chess(fen); } catch { return null; }
  const out: Pawns = { w: new Set(), b: new Set() };
  for (const row of b.board()) for (const c of row) if (c && c.type === 'p') out[c.color].add(c.square);
  return out;
}

const fileHas = (set: Set<string>, file: string): boolean => [...set].some((sq) => sq[0] === file);
const has = (set: Set<string>, ...sqs: string[]): boolean => sqs.every((sq) => set.has(sq));

/** Every rule: the shape, read for one side as `owner` (the side whose pawns
 *  name it), and the two plans. Read for both colours where the shape can be
 *  either side's (the Stonewall). */
interface Rule {
  name: StructureName;
  title: string;
  match: (p: Pawns) => { owner: Color; squares: string[] } | null;
  plan: Record<Color, string>;
  /** The square of each side's planned pawn break, where the plan names one. */
  lever?: Partial<Record<Color, string>>;
  /** The files whose pawns must be gone for the shape, by side: what the name
   *  means besides the pawns that stand (the Scheveningen: Black's c-pawn and
   *  White's d-pawn). */
  gone: ReadonlyArray<readonly [Color, string]>;
  /** The opening the pawns show the shape came from, when the gone pawns
   *  settle it (no c-pawn of Black's and no d-pawn of White's with e4: the
   *  open Sicilian). */
  from: string | null;
  /** THE SHAPE ALONE (mirror PmStO-m1Eu4 #59, #61, #227): the owner's half of
   *  the structure, and the other side's pawns it also needs. When the owner's
   *  half stands and one needed pawn stands elsewhere on its file, the shape
   *  is named with the pawn that is missing. */
  shape?: { side: Color; pawns: string[]; noFile: string; needs: string[] };
}

/** IS THE BREAK HELD? The push to `sq` is covered by a pawn of the other side
 *  and no pawn of `side` stands where it could back it (an adjacent file, at
 *  or behind the supporting rank) — so the push just gives the pawn up. Not
 *  held when the pawn already stands there, or the side has no pawn left on
 *  the file to push. */
function heldBreak(p: Pawns, side: Color, sq: string): { square: string; guards: string[] } | null {
  const them: Color = side === 'w' ? 'b' : 'w';
  if (p[side].has(sq)) return null;
  const f = sq.charCodeAt(0); const r = Number(sq[1]); const dir = side === 'w' ? 1 : -1;
  const behind = (rank: number, lim: number): boolean => (side === 'w' ? rank <= lim : rank >= lim);
  if (![...p[side]].some((x) => x[0] === sq[0] && behind(Number(x[1]), r - dir))) return null;
  const adj = [f - 1, f + 1].filter((c) => c >= 97 && c <= 104).map((c) => String.fromCharCode(c));
  const guards = adj.map((a) => `${a}${r + dir}`).filter((x) => p[them].has(x));
  if (guards.length === 0) return null;
  const backed = [...p[side]].some((x) => adj.includes(x[0]) && behind(Number(x[1]), r - dir));
  return backed ? null : { square: sq, guards: guards.sort() };
}

/** THE BREAK ON THE OTHER WING (mirror -FRuDd_oXz4 #35, #36): with the plan's
 *  own break held, a pawn of `side` on the other half of the board (e–h when
 *  the held square is on a–d, and the reverse) that can step — one square, or
 *  two from its home rank over an empty square — to where it hits a pawn of
 *  theirs fixed head to head by a pawn of `side`, and that push is not itself
 *  held. The pawn nearest the centre first. */
function otherWingBreak(p: Pawns, side: Color, heldSq: string): { square: string; hits: string } | null {
  const them: Color = side === 'w' ? 'b' : 'w';
  const dir = side === 'w' ? 1 : -1;
  const far = heldSq[0] <= 'd' ? 'efgh' : 'dcba';
  const any = (sq: string): boolean => p.w.has(sq) || p.b.has(sq);
  for (const file of far) {
    for (const pawn of [...p[side]].filter((x) => x[0] === file)) {
      const r = Number(pawn[1]);
      const home = side === 'w' ? 2 : 7;
      const steps = r === home ? [1, 2] : [1];
      for (const n of steps) {
        const to = `${file}${r + n * dir}`;
        if (any(to)) break;
        const f = file.charCodeAt(0);
        const hits = [f - 1, f + 1].filter((c) => c >= 97 && c <= 104).map((c) => `${String.fromCharCode(c)}${r + (n + 1) * dir}`)
          .find((x) => p[them].has(x) && p[side].has(`${x[0]}${Number(x[1]) - dir}`));
        if (hits && !heldBreak(p, side, to)) return { square: to, hits };
      }
    }
  }
  return null;
}

const RULES: readonly Rule[] = [
  {
    // White: d4, no c-pawn; Black: c6 + d5, no e-pawn (the Queen's Gambit
    // Exchange). Plans: White's minority attack; Black's play in the centre
    // and on the kingside (…Ne4, …f5, the e-file).
    name: 'carlsbad', title: 'the Carlsbad structure',
    match: (p) => (p.w.has('d4') && !fileHas(p.w, 'c') && p.b.has('d5') && (p.b.has('c6') || p.b.has('c7')) && !fileHas(p.b, 'e') && fileHas(p.w, 'e') ? { owner: 'w', squares: ['d4', 'd5'] } : null),
    gone: [['w', 'c'], ['b', 'e']], from: null,
    plan: { w: 'push b4 and b5, the minority attack, to leave a weak pawn on c6', b: 'play in the centre and on the kingside, with a knight to e4 and sometimes …f5' },
  },
  {
    // The French chain: White d4 + e5, Black d5 + e6.
    name: 'french-chain', title: 'the French pawn chain',
    match: (p) => (has(p.w, 'd4', 'e5') && has(p.b, 'd5', 'e6') ? { owner: 'w', squares: ['d4', 'e5', 'd5', 'e6'] } : null),
    gone: [], from: null,
    plan: { w: 'use the space the chain gives on the kingside and attack there with f4 and f5', b: 'hit the chain at its base with …c5, then at its head with …f6' },
    lever: { b: 'c5' },
  },
  {
    // The King's Indian chain: White d5 + e4, Black d6 + e5.
    name: 'kid-chain', title: "the King's Indian pawn chain",
    match: (p) => (has(p.w, 'd5', 'e4') && has(p.b, 'd6', 'e5') ? { owner: 'b', squares: ['d5', 'e4', 'd6', 'e5'] } : null),
    gone: [], from: null,
    plan: { w: 'open the queenside with c5 against the base on d6', b: 'attack on the kingside with …f5 and a pawn storm' },
    lever: { w: 'c5', b: 'f5' },
  },
  {
    // The Maróczy bind: White c4 + e4, no d-pawn; Black has no c-pawn.
    name: 'maroczy', title: 'the Maróczy bind',
    match: (p) => (has(p.w, 'c4', 'e4') && !fileHas(p.w, 'd') && !fileHas(p.b, 'c') && fileHas(p.b, 'd') ? { owner: 'w', squares: ['c4', 'e4'] } : null),
    gone: [['w', 'd'], ['b', 'c']], from: null,
    plan: { w: 'keep …b5 and …d5 from ever working and squeeze', b: 'wait for the right moment for …b5 or …d5, which frees the game' },
  },
  {
    // The Stonewall: c3 + d4 + e3 + f4 (or c6 + d5 + e6 + f5).
    name: 'stonewall', title: 'the Stonewall',
    match: (p) => (has(p.w, 'c3', 'd4', 'e3', 'f4') ? { owner: 'w', squares: ['c3', 'd4', 'e3', 'f4'] }
      : has(p.b, 'c6', 'd5', 'e6', 'f5') ? { owner: 'b', squares: ['c6', 'd5', 'e6', 'f5'] } : null),
    gone: [], from: null,
    plan: { w: 'put a knight on e5 and attack on the kingside, minding the hole on e4', b: 'put a knight on e4 and attack on the kingside, minding the hole on e5' },
  },
  {
    // The Hedgehog: Black a6 + b6 + d6 + e6, no c-pawn; White c4 + e4.
    name: 'hedgehog', title: 'the Hedgehog',
    match: (p) => (has(p.b, 'a6', 'b6', 'd6', 'e6') && !fileHas(p.b, 'c') && has(p.w, 'c4', 'e4') ? { owner: 'b', squares: ['a6', 'b6', 'd6', 'e6'] } : null),
    gone: [['b', 'c']], from: null,
    shape: { side: 'b', pawns: ['a6', 'b6', 'd6', 'e6'], noFile: 'c', needs: ['c4', 'e4'] },
    plan: { w: 'keep the bind and stop …b5 and …d5', b: 'wait behind the pawns, then strike with …b5 or …d5' },
  },
  {
    // The Modern Benoni: White d5, Black c5 + d6, no Black e-pawn.
    name: 'benoni', title: 'the Benoni structure',
    match: (p) => (p.w.has('d5') && has(p.b, 'c5', 'd6') && !fileHas(p.b, 'e') ? { owner: 'b', squares: ['d5', 'c5', 'd6'] } : null),
    gone: [['b', 'e']], from: null,
    plan: { w: 'break with e5 in the centre and aim a knight at d6 from c4', b: 'push the queenside majority with …b5 and use the long diagonal' },
  },
  {
    // The Scheveningen centre: Black d6 + e6, no c-pawn; White e4, no d-pawn.
    name: 'scheveningen', title: 'the Scheveningen centre',
    match: (p) => (has(p.b, 'd6', 'e6') && !fileHas(p.b, 'c') && p.w.has('e4') && !fileHas(p.w, 'd') ? { owner: 'b', squares: ['d6', 'e6', 'e4'] } : null),
    gone: [['b', 'c'], ['w', 'd']], from: 'the open Sicilian',
    plan: { w: 'attack on the kingside with f4 and g4, and break with e5', b: 'use the half-open c-file and break with …d5 or …b5' },
  },
  {
    // The Dragon: Black d6 + g6 with the e-pawn at home, no c-pawn; White e4,
    // no d-pawn (mirror
    // PmStO-m1Eu4 #247).
    name: 'dragon', title: 'the Dragon structure',
    match: (p) => (has(p.b, 'd6', 'g6', 'e7') && !fileHas(p.b, 'c') && p.w.has('e4') && !fileHas(p.w, 'd') ? { owner: 'b', squares: ['d6', 'g6', 'e4'] } : null),
    gone: [['b', 'c'], ['w', 'd']], from: 'the open Sicilian',
    plan: { w: 'attack the king with f3, g4 and h4', b: 'use the long diagonal and the half-open c-file, with …b5 against the queenside' },
  },
];

function structuresOn(fen: string): NamedStructure[] {
  const p = pawnsOf(fen);
  return p ? structuresOfPawns(p) : [];
}

function structuresOfPawns(p: Pawns): NamedStructure[] {
  const out: NamedStructure[] = [];
  for (const r of RULES) {
    const m = r.match(p);
    if (!m) continue;
    const held: NamedStructure['held'] = {};
    const instead: NonNullable<NamedStructure['instead']> = {};
    for (const side of ['w', 'b'] as const) {
      const sq = r.lever?.[side];
      const h = sq ? heldBreak(p, side, sq) : null;
      if (h) { held[side] = h; const o = otherWingBreak(p, side, h.square); if (o) instead[side] = o; }
    }
    // WHOSE PLAN IS EASIER (mirror -FRuDd_oXz4 #361, #362): one break held, the other free to come.
    let freer: Color | undefined;
    for (const side of ['w', 'b'] as const) {
      const o: Color = side === 'w' ? 'b' : 'w';
      const sq = r.lever?.[side];
      if (!sq || !held[o] || held[side] || p[side].has(sq)) continue;
      const lim = Number(sq[1]);
      if ([...p[side]].some((x) => x[0] === sq[0] && (side === 'w' ? Number(x[1]) < lim : Number(x[1]) > lim))) freer = side;
    }
    const basis = { pawns: { w: m.squares.filter((x) => p.w.has(x)), b: m.squares.filter((x) => p.b.has(x)) }, gone: r.gone, from: r.from };
    out.push({ name: r.name, title: r.title, owner: m.owner, squares: m.squares, plan: r.plan, basis, ...(freer ? { freer } : {}), ...(Object.keys(held).length ? { held } : {}), ...(Object.keys(instead).length ? { instead } : {}) });
  }
  return out;
}

/** The named structure the move creates, or null when none appears with it. */
export function namedStructureFormed(fenBefore: string, san: string): NamedStructure | null {
  let fenAfter: string;
  try { const c = new Chess(fenBefore); c.move(san); fenAfter = c.fen(); } catch { return null; }
  const had = new Set(structuresOn(fenBefore).map((s) => s.name));
  return structuresOn(fenAfter).find((s) => !had.has(s.name)) ?? null;
}

/** The named structure standing on the board after the move (formed earlier
 *  or now): he names a structure on later boards too ("this structure belongs
 *  to the King's Indian", -FRuDd #239, nine moves after it formed). Read only
 *  with the WHEN rules lifted; the once-a-game rule is fitted later. */
export function namedStructureStanding(fenBefore: string, san: string): NamedStructure | null {
  try { const c = new Chess(fenBefore); c.move(san); return structuresOn(c.fen())[0] ?? null; } catch { return null; }
}

/** The sentence, from the student's seat: "This is the Carlsbad structure:
 *  your plan is …; theirs is …". */
export function namedStructureLine(s: NamedStructure, student: Color, standing = false): string {
  const them: Color = student === 'w' ? 'b' : 'w';
  const and = (xs: string[]): string => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
  const part = (side: Color): string => {
    const mine = side === student;
    const h = s.held?.[side];
    const o = s.instead?.[side];
    const dot = side === 'b' ? '…' : '';
    if (!h) return `${mine ? 'Your plan is' : 'Theirs is'} to ${s.plan[side]}`;
    const guards = `${mine ? 'their' : 'your'} ${h.guards.length === 1 ? 'pawn' : 'pawns'} on ${and(h.guards)} ${h.guards.length === 1 ? 'covers' : 'cover'} it`;
    return `${mine ? 'Your plan would be' : 'Theirs would be'} to ${s.plan[side]}, but ${dot}${h.square} is held for now: ${guards} and no pawn of ${mine ? 'yours' : 'theirs'} can back the push${o ? `. So ${mine ? 'your' : 'their'} break is on the other wing: ${dot}${o.square}, against ${mine ? 'their' : 'your'} pawn on ${o.hits}` : ''}`;
  };
  const heldSide: Color | null = s.freer ? (s.freer === 'w' ? 'b' : 'w') : null;
  const heldName = heldSide && s.held?.[heldSide] ? `${heldSide === 'b' ? '…' : ''}${s.held[heldSide].square}` : '';
  const easier = s.freer ? `. ${s.freer === student ? `Your break can still be played and their ${heldName} cannot, so yours` : `Their break can still be played and your ${heldName} cannot, so theirs`} is the easier plan for now: what counts is whose plan can be carried out, not who has more space` : '';
  return `${standing ? 'This is' : 'That makes it'} ${s.title}. ${part(student)}. ${part(them)}${easier}`;
}

const andList = (xs: string[]): string => (xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const pawnsWord = (n: number): string => (n === 1 ? 'pawn' : 'pawns');

/** WHAT THE NAME MEANS (mirror PmStO-m1Eu4 #218), from the student's seat:
 *  "The Scheveningen centre is your pawns on d6 and e6 against their pawn on
 *  e4, with your c-pawn and their d-pawn gone, as in the open Sicilian." Read
 *  off the pawns the structure was matched on, so it is true on the board. */
export function namedStructureBasisLine(s: NamedStructure, student: Color): string {
  const them: Color = student === 'w' ? 'b' : 'w';
  const mine = s.basis.pawns[student]; const theirs = s.basis.pawns[them];
  const first = s.owner === student ? `your ${pawnsWord(mine.length)} on ${andList(mine)}` : `their ${pawnsWord(theirs.length)} on ${andList(theirs)}`;
  const otherSq = s.owner === student ? theirs : mine;
  const other = otherSq.length === 0 ? '' : ` against ${s.owner === student ? 'their' : 'your'} ${pawnsWord(otherSq.length)} on ${andList(otherSq)}`;
  const gone = s.basis.gone.map(([side, file]) => `${side === student ? 'your' : 'their'} ${file}-pawn`);
  const title = openSentence(s.title);
  return `${title} is ${first}${other}${gone.length ? `, with ${andList(gone)} gone` : ''}${s.basis.from ? `, as in ${s.basis.from}` : ''}.`;
}

/** A structure's own shape on the board with one needed pawn of the other
 *  side standing elsewhere on its file (mirror PmStO-m1Eu4 #59, #61, #227:
 *  the Hedgehog's four pawns while White's c-pawn is still on c2). */
export interface NamedShape {
  name: StructureName;
  title: string;
  owner: Color;
  /** The owner's pawns that make the shape. */
  pawns: string[];
  /** 'elsewhere': one needed pawn of the other side stands elsewhere on its
   *  file; 'trade': the shape waits on the trade of the gone pawns, one of
   *  each side still on its file (mirror PmStO-m1Eu4 #15, #247: …e6 with the
   *  c-pawn still on c5 sets up the Scheveningen). */
  kind: 'elsewhere' | 'trade';
  /** 'elsewhere': the square the needed pawn would stand on, and where it stands. */
  missing: string;
  stands: string;
  /** 'trade': the files whose pawns, one each side, the trade takes off. */
  traded: ReadonlyArray<readonly [Color, string]>;
  /** With that pawn on `missing`: the structures the board would then hold
   *  (the shape's own first), each with the pawns it is read from. */
  would: Array<{ name: StructureName; title: string; pawns: Record<Color, string[]> }>;
}

const CENTRE = new Set(['d4', 'd5', 'e4', 'e5']);

/** CAN THE TWO PAWNS MEET? On adjacent files, one of them hits a centre
 *  square on the other's file that the other reaches in at most two pushes
 *  over empty squares (the Sicilian's …c5 against d2-d4). */
function tradeReady(p: Pawns, a: string, b: string): boolean {
  if (Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) !== 1) return false;
  const colorOf = (sq: string): Color => (p.w.has(sq) ? 'w' : 'b');
  const occupied = (sq: string): boolean => p.w.has(sq) || p.b.has(sq);
  const meets = (hitter: string, mover: string): boolean => {
    const hc = colorOf(hitter); const mc = colorOf(mover);
    const target = `${mover[0]}${Number(hitter[1]) + (hc === 'w' ? 1 : -1)}`;
    const dir = mc === 'w' ? 1 : -1;
    for (let n = 0, r = Number(mover[1]); n <= 2; n++, r += dir) {
      const at = `${mover[0]}${r}`;
      if (n > 0 && occupied(at)) return false;
      if (at === target) {
        // …and the hitter takes it with no pawn of the mover's side to take
        // back: a piece recaptures, so both pawns are gone (…cxd4 Nxd4).
        const back = [-1, 1].map((d) => `${String.fromCharCode(target.charCodeAt(0) + d)}${Number(target[1]) - dir}`);
        return CENTRE.has(target) && !back.some((x) => p[mc].has(x));
      }
    }
    return false;
  };
  return meets(a, b) || meets(b, a);
}

function shapesOfPawns(p: Pawns): NamedShape[] {
  const out: NamedShape[] = [];
  const have = new Set(structuresOfPawns(p).map((x) => x.name));
  for (const r of RULES) {
    const sh = r.shape;
    if (!sh || have.has(r.name)) continue;
    const other: Color = sh.side === 'w' ? 'b' : 'w';
    if (!has(p[sh.side], ...sh.pawns) || fileHas(p[sh.side], sh.noFile)) continue;
    const lacking = sh.needs.filter((x) => !p[other].has(x));
    if (lacking.length !== 1) continue;
    const missing = lacking[0];
    const onFile = [...p[other]].filter((x) => x[0] === missing[0]);
    if (onFile.length !== 1) continue;
    const stands = onFile[0];
    const hypo: Pawns = { w: new Set(p.w), b: new Set(p.b) };
    hypo[other].delete(stands); hypo[other].add(missing);
    const then = structuresOfPawns(hypo);
    const own = then.find((x) => x.name === r.name);
    if (!own) continue;
    // What the moved pawn would make for its own side, besides the shape.
    const would = [own, ...then.filter((x) => x.name !== r.name && !have.has(x.name) && x.owner === other)].map((x) => ({ name: x.name, title: x.title, pawns: x.basis.pawns }));
    out.push({ name: r.name, title: r.title, owner: sh.side, kind: 'elsewhere', pawns: sh.pawns, missing, stands, traded: [], would });
  }
  // THE SET-UP BEFORE THE TRADE: a rule whose gone pawns are one of each side,
  // each still alone on its file; with both taken off, the rule matches.
  for (const r of RULES) {
    if (have.has(r.name) || out.some((x) => x.name === r.name)) continue;
    const sides = new Set(r.gone.map(([c]) => c));
    if (r.gone.length !== 2 || sides.size !== 2) continue;
    const ends = r.gone.map(([c, file]) => [...p[c]].filter((x) => x[0] === file));
    if (ends.some((x) => x.length !== 1)) continue;
    if (!tradeReady(p, ends[0][0], ends[1][0])) continue;
    const hypo: Pawns = { w: new Set(p.w), b: new Set(p.b) };
    hypo[r.gone[0][0]].delete(ends[0][0]); hypo[r.gone[1][0]].delete(ends[1][0]);
    const own = structuresOfPawns(hypo).find((x) => x.name === r.name);
    if (!own) continue;
    out.push({ name: r.name, title: r.title, owner: own.owner, kind: 'trade', pawns: own.basis.pawns[own.owner], missing: '', stands: '', traded: r.gone, would: [{ name: own.name, title: own.title, pawns: own.basis.pawns }] });
  }
  return out;
}

function shapesOn(fen: string): NamedShape[] {
  const p = pawnsOf(fen);
  return p ? shapesOfPawns(p) : [];
}

/** The shape the move makes (not on the board before it). */
export function namedShapeFormed(fenBefore: string, san: string): NamedShape | null {
  let fenAfter: string;
  try { const c = new Chess(fenBefore); c.move(san); fenAfter = c.fen(); } catch { return null; }
  const had = new Set(shapesOn(fenBefore).map((s) => s.name));
  return shapesOn(fenAfter).find((s) => !had.has(s.name)) ?? null;
}

/** The shape standing after the move (made now or earlier). */
export function namedShapeStanding(fenBefore: string, san: string): NamedShape | null {
  try { const c = new Chess(fenBefore); c.move(san); return shapesOn(c.fen())[0] ?? null; } catch { return null; }
}

/** "Your pawns on a6, b6, d6 and e6 make the shape of the Hedgehog, but their
 *  c-pawn stands on c2, not c4. With that pawn on c4, it would be the Hedgehog
 *  itself, and their pawns on c4 and e4 would make the Maróczy bind." */
export function namedShapeLine(s: NamedShape, student: Color): string {
  const whose = (side: Color): string => (side === student ? 'your' : 'their');
  const other: Color = s.owner === 'w' ? 'b' : 'w';
  if (s.kind === 'trade') {
    const tr = andList(s.traded.map(([side, file]) => `${whose(side)} ${file}-pawn`));
    return `${whose(s.owner) === 'your' ? 'Your' : 'Their'} ${pawnsWord(s.pawns.length)} on ${andList(s.pawns)} ${s.pawns.length === 1 ? 'sets' : 'set'} up ${s.title}: once ${tr} are traded, it stands.`;
  }
  const [own, ...more] = s.would;
  const extra = more.map((x) => {
    const side: Color = x.pawns.w.length >= x.pawns.b.length ? 'w' : 'b';
    const sq = x.pawns[side];
    return `, and ${whose(side)} ${pawnsWord(sq.length)} on ${andList(sq)} would make ${x.title}`;
  }).join('');
  return `${whose(s.owner) === 'your' ? 'Your' : 'Their'} pawns on ${andList(s.pawns)} make the shape of ${s.title}, but ${whose(other)} ${s.missing[0]}-pawn stands on ${s.stands}, not ${s.missing}. With that pawn on ${s.missing}, it would be ${own.title} itself${extra}.`;
}

/** The names of the structures standing on a board, and the shapes (with how
 *  each is incomplete): the population count (`structureStats`) reads the
 *  same rules the namer does, so a count and a name can never disagree. */
export function structureNamesOn(fen: string): StructureName[] {
  return structuresOn(fen).map((s) => s.name);
}
export function shapeNamesOn(fen: string): Array<{ name: StructureName; kind: NamedShape['kind']; stands: string }> {
  return shapesOn(fen).map((s) => ({ name: s.name, kind: s.kind, stands: s.stands }));
}
