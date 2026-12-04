// ONE IDEA VOCABULARY (WO-ONE-COACH-01). The computers that say what a move
// does each name the idea in their own words and their own enum — the book
// job's `stopsPin`, the fundamentals' `prophylaxis`, the board teacher's
// "takes g4 away from their bishop" — so a composer could not tell that three
// lines on h3 were one idea (the Danya bench: "keeps their bishop off g4",
// "takes the g4 square away from their bishop", "denying their bishop the g4
// square"), nor that "it keeps their bishop off g4" and "it makes luft" are two
// jobs of one move. Every producer maps its own kind here, by a `Record`, so a
// new kind fails to compile until someone says which idea it is.
import type { BookJobKind } from './bookMoveWhy';
import type { MoveFundamentalId } from './moveFundamentals';
import { sameClaim } from './factSelector';

export type IdeaKind =
  | 'mate' | 'win-material' | 'trade' | 'recapture' | 'rescue' | 'guard' | 'threat' | 'pressure'
  | 'tactic' | 'check' | 'prevent' | 'prepare' | 'unpin' | 'develop' | 'castle' | 'king-safety'
  | 'attack-king' | 'center' | 'space' | 'outpost' | 'file' | 'diagonal' | 'passed-pawn' | 'promote'
  | 'weakness' | 'tempo' | 'king-activity' | 'route' | 'set-up'
  /** The moves you'd weigh, and why each falls short (the choices step). */
  | 'choice'
  /** Move order: "not yet — first this, and take after". */
  | 'order'
  /** A choice between plans: the engine's two best lines carry two. */
  | 'plan'
  /** The position's standing in words — who is better and the board's reason
   *  ("you're a little better — their king is the more exposed"; "a pawn down,
   *  but level: two pieces ahead in development"). */
  | 'eval'
  /** Opening theory, calculated: the main move, the other tries, the reply, the score (`openingTheory`). */
  | 'theory'
  /** The pawn structure by name with its plans (`namedStructure`). */
  | 'structure'
  /** 🔴 WHAT A SIDE KEEPS DOING, and the procedure that finds it next time —
   *  the habit step's own idea (`theirHabit`, `yourHabit`, the method beat).
   *
   *  These carried `plan` until 2026-12-04, and a habit is not a plan: measured
   *  over 286 notes of the bench, 19 habit facts were HELD as `same-idea`
   *  behind a plan fact, so the sentence that teaches the procedure was dropped
   *  in favour of one describing the position. G4.5.15 step 6 says the habit
   *  closes the turn — it is never the same claim as the plan it follows. */
  | 'habit';

export const BOOK_JOB_IDEA: Record<BookJobKind, IdeaKind> = {
  rescue: 'rescue', guard: 'guard', stopsPin: 'prevent', stopsPush: 'prevent', tempo: 'tempo',
  prepares: 'prepare', castle: 'castle', develop: 'develop', center: 'center', recapture: 'recapture',
  capture: 'win-material', fork: 'tactic', attack: 'threat',
};

export const FUNDAMENTAL_IDEA: Record<MoveFundamentalId, IdeaKind> = {
  'king-safety': 'castle',
  outpost: 'outpost',
  development: 'develop',
  center: 'center',
  'open-file': 'file',
  'king-activity': 'king-activity',
  promotion: 'promote',
  'passed-pawn': 'passed-pawn',
  luft: 'king-safety',
  space: 'space',
  prophylaxis: 'prevent',
  'open-diagonal': 'prepare',
  tempo: 'tempo',
  'attack-defender': 'pressure',
  // A piece a pawn kicked, stepping out of its reach: the rescue the move's
  // job says ("takes your bishop out of reach of their pawn on f4"), so the
  // two are one idea, said once — as 'develop' it was said twice on 189 of
  // 259 such moves in his games, and its stock phrase was keyed as develop's.
  'keep-working': 'rescue',
  'prepare-break': 'prepare',
  'development-complete': 'develop',
  'rook-behind-pawn': 'file',
  'queen-off-file': 'file',
  'pile-on-pin': 'pressure',
  'remove-guard': 'tactic',
};

/** The claim an idea makes on its squares — the say-once key. */
/** ONE FILE OPENED, ONE CLAIM (prod Review 2026-11-21: "C-pawn takes d5:
 *  it half-opens the c-file … You played c-pawn takes d5 — it half-opens the
 *  c-file"): every computer that says a move opens a file claims it under this
 *  one key, so the composer keeps the best of them and the rest stay quiet. */
export function fileClaim(file: string): string {
  return `opens-file:${file}`;
}

/** 🔴 ONE KEY FOR A SPEED-RUN CLAUSE, WHICHEVER DOOR IT CAME THROUGH
 *  (2026-12-03). `thinkAloud.depthClauses` now reaches a turn two ways: through
 *  `positionFacts` (Learn's door, Play's tapped answer, chat) and through the
 *  move's own fact pool (`moveThoughtFacts` — Review, the lessons, and Learn
 *  since David asked for it there too). A clause that names its own `claim`
 *  keys the same on both paths and the say-once ledger dedupes it; one with NO
 *  claim of its own had a key on the `positionFacts` path only, so the second
 *  door could say it again. Both paths key it HERE, so the duplicate is
 *  impossible rather than merely unlikely — the composer's `same-idea` hold is
 *  a backstop, and a gate that fires means the wrong thing was still
 *  expressible. Keyed on the board (pieces + side) so the same read on a later
 *  board is a new fact, exactly as `clauseClaims` always did. */
export function depthClaim(kind: string, squares: readonly string[], fen: string): string {
  const where = squares.length > 0 ? [...squares].sort().join(',') : '';
  return `pf:${kind}:${where}@${fen.split(' ').slice(0, 2).join(' ')}`;
}

/** Does a fact claim a file opened (`fileClaim`)? */
export function claimsFile(claims: readonly string[] | undefined): boolean {
  return (claims ?? []).some((c) => c.startsWith('opens-file:'));
}

/** 🔴 TWO LABELS, ONE CLAIM (2026-12-03). "This move hits their pawn on c2" is
 *  the same claim whether the producer called it a `threat` or `pressure` — the
 *  words are a register choice, not a different fact. Keyed on the exact kind,
 *  they were two claims, and the sicilianClosed turn said both: "From there it
 *  hits their pawns on c2 and h2." … "It also attacks their pawn on c2."
 *  (`intoTheirCamp` claims its hits as `pressure`, the move's job as `threat`).
 *
 *  Only these two are joined, deliberately. Their whole `attack` family would
 *  be too wide — a mate, a check and a tempo gain on one square are genuinely
 *  different claims, and collapsing them would silence a mate because a tempo
 *  was mentioned. Enough to fix the duplicate, narrow enough not to delete a
 *  threat (the square bar tried the wide version and deleted two: PLAN.md
 *  "RULED OUT, with numbers").
 *
 *  🔴 `tempo` JOINS THEM (2026-12-04). A tempo gain on a square IS the attack
 *  on the piece standing there — `thoughtReads` already says so in its own
 *  words ("a TEMPO is a claim about the piece it hits, whoever says it"), and
 *  keyed apart the Caro Advance said both registers of one mechanism: "You go
 *  g4, which attacks their bishop on f5 — the main move here." then "It also
 *  kicks their bishop off f5, gaining time."
 *
 *  Still narrow, and deliberately not the family: `mate`, `check` and
 *  `attack-king` stay their own claims, so a mate is never silenced because a
 *  tempo was mentioned — the fear that ruled out the wide version. The key
 *  carries the SQUARES, so only a tempo and a threat on the same square
 *  collapse, and which one speaks is the stakes' decision, not this table's. */
const CLAIM_AS: Partial<Record<IdeaKind, IdeaKind>> = { pressure: 'threat', tempo: 'threat' };

export function ideaClaim(kind: IdeaKind, squares: readonly string[]): string {
  return `idea:${CLAIM_AS[kind] ?? kind}:${[...new Set(squares)].sort().join(',')}`;
}

/** THE CLAIM A MOVE'S IDEA ON SQUARES CARRIES (`move:<from><to>:idea:<kind>:<squares>`),
 *  so a registry read, the briefing's own line and a clause BORROWED from the
 *  move's job are one claim.
 *
 *  🔴 ONE SPELLING (2026-12-04). It was written out in three places —
 *  `boardComputers.moveIdeaClaim`, `thoughtReads`'s fact builder, and nowhere
 *  in `openingTheory`, which is how the standing came to borrow the job's
 *  CLAUSE without its CLAIM and the turn said one claim twice ("You go g4,
 *  which attacks their bishop on f5" then "It also kicks their bishop off
 *  f5"). A key spelled in each caller is the duplicated-constant rot this repo
 *  fixes with a single source, not a fourth copy. */
export function moveClaim(from: string, to: string, kind: IdeaKind, squares: readonly string[]): string {
  return `move:${from}${to}:${ideaClaim(kind, squares.filter((q) => q !== from && q !== to))}`;
}

/** WHAT KIND OF JOB AN IDEA IS — the move's material (it wins, trades, takes
 *  back or saves something), an attack, a defence, where a piece now stands,
 *  the pawns, or the thinking (the choices, the order, the plan). Exhaustive:
 *  a new idea fails to compile until it is placed. */
export type IdeaFamily = 'material' | 'attack' | 'defence' | 'placement' | 'pawns' | 'thinking';
export const IDEA_FAMILY: Record<IdeaKind, IdeaFamily> = {
  'win-material': 'material', trade: 'material', recapture: 'material', rescue: 'material',
  mate: 'attack', threat: 'attack', pressure: 'attack', tactic: 'attack', check: 'attack', 'attack-king': 'attack',
  tempo: 'attack', 'set-up': 'attack',
  guard: 'defence', prevent: 'defence', unpin: 'defence', castle: 'defence', 'king-safety': 'defence',
  develop: 'placement', center: 'placement', space: 'placement', outpost: 'placement', file: 'placement',
  diagonal: 'placement', route: 'placement', 'king-activity': 'placement', prepare: 'placement',
  'passed-pawn': 'pawns', promote: 'pawns', weakness: 'pawns',
  choice: 'thinking', order: 'thinking', plan: 'thinking', eval: 'thinking', theory: 'thinking', structure: 'thinking',
  // What a side keeps doing, and the procedure that finds it: thinking, like
  // the plan it closes — and NOT the same claim as it (`IdeaKind.habit`).
  habit: 'thinking',
};

/** A BY-PRODUCT, NOT A SECOND JOB (round 3, M-TWO-JOBS): when a move wins,
 *  trades, takes back or saves material, that is why it is played — where the
 *  piece now stands is what came with it ("Qxa1+ wins a rook. It also takes
 *  aim at the center"). His second jobs behind a material move are concrete
 *  ones: "takes a pawn and attacks a rook". Measured on his tagged speedruns
 *  (7,333 moves of his games, 130 he calls two jobs): holding it takes a
 *  second job off 4 of his 130 and 272 of the other 7,203, the same on either
 *  half of his videos (lift 1.38 / 1.39). */
export function isByProduct(lead: IdeaKind, second: IdeaKind): boolean {
  return IDEA_FAMILY[lead] === 'material' && IDEA_FAMILY[second] === 'placement';
}

/** ONE IDEA, TWO SENTENCES: the same kind on overlapping squares (or, where
 *  either names no square beyond the move, the same kind) is the same idea —
 *  said once, by whichever computer leads it. A different kind on the same
 *  squares is a second job of the move. */
export function sameIdea(a: { idea: IdeaKind; squares: readonly string[] }, b: { idea: IdeaKind; squares: readonly string[] }): boolean {
  if (a.idea !== b.idea) return false;
  // A RESCUE IS THE MOVED PIECE'S: a move saves one piece, whatever square
  // each line names beside it — the attacker it leaves ("out of reach of their
  // pawn on a6") or what it keeps hitting ("keeps the pressure on the knight
  // on c6"). Ba4 said both (round 3).
  if (a.idea === 'rescue') return true;
  if (a.squares.length === 0 || b.squares.length === 0) return true;
  return sameClaim({ sq: a.squares, family: a.idea }, { sq: b.squares, family: b.idea }, 'one-move');
}
