// OPENING THEORY, CALCULATED (David 2026-11-12: "I want opening theory to be
// calculated" → "I want the gap filled"). The ideas a theory page states about
// a move — is it the main move, what else is played here and what each aims
// for, what the other side answers, how it scores — read off the masters'
// games at the board and the board itself. Sources (Wikibooks, Wikipedia) are
// training and reference only: no sentence of theirs is spoken.
//
// Gap list A2 (main move), A3 (expected reply), A4 (alternatives with their
// aims), A5 (results). Pure: the masters' table is read synchronously; no
// engine, no fetch. G3: every move named is one masters played here.
import { Chess, type Color } from 'chess.js';
import { masterMovesCachedSync, type LocalDbMove } from './masterPlayLookup';
import { moveJob, MINE, THEIRS } from './bookMoveWhy';
import { NO_FOLLOW } from './exchangeLedger';
import { castlePrepClaim } from './thoughtReads';
import { BOOK_JOB_IDEA, moveClaim, ideaClaim } from './ideaKind';
import { shareAdverb } from '../utils/shareWords';
import { scoreWords } from './explorerTranslate';
import { rotateStem, stemKeyOf } from '../utils/rotateStem';
import { andList } from '../utils/andList';

/** Fewer master games than this and the board has no theory to state. */
export const THEORY_MIN_GAMES = 40;
/** A move this share of the games or more is one of the board's main moves. */
export const MAIN_SHARE = 15;
/** Another move at this share or more is a real alternative, said with its
 *  aim. Measured on the Wikibooks pages (2,528 alternatives they name): 15%
 *  and up caught 373, 10% adds 53 more; below that the pages name moves
 *  masters barely play — refutations, which are the known-mistake index's. */
export const ALT_SHARE = 10;
/** A move below this share is a sideline worth saying so. */
export const RARE_SHARE = 5;
/**
 * THEORY LEAVES NO REAL CHOICE at this share, with every rival under
 * `FORCED_RUNNER` (2026-12-04, WO-DANYA-BENCH-01 phase 2). Measured: after
 * 1.e4 c5 2.Nf3 Nc6 3.Nc3 g6 4.g3, …Bg7 is 98% of 89 master games and the
 * whole field behind it is one move at 2% — and we said "masters almost always
 * play it", a percentage adverb, where Danya says "fianchettoing the bishop
 * here should make sense independent of what Sicilian you play": the move is
 * the setup's own next step, not a popular choice. A share is the wrong SHAPE
 * of statement for a board with one move on it.
 */
export const FORCED_SHARE = 90;
export const FORCED_RUNNER = 5;
/** A score this far from even, over enough games, is worth saying. */
export const SCORE_EDGE = 0.05;
export const SCORE_MIN_GAMES = 100;

export type TheoryFactKind = 'book-standing' | 'book-alternatives' | 'book-reply' | 'book-score';

export interface TheoryFact {
  kind: TheoryFactKind;
  /** Said as the turn's lead, after the move's intro: "is the main move here". */
  clause: string;
  /** Said behind another line on the move: "It's the main move here." */
  sentence: string;
  /** Squares the fact is about: the played move's, an alternative's, the reply's. */
  squares: string[];
  /** The moves it names (SAN), for the say-once claim. */
  names: string[];
  /**
   * 🔴 THE CLAIMS THE LEAD BORROWED, so one claim is still said once
   * (2026-12-04). Once the standing leads with the move's JOB, it makes the
   * same claim the move-job fact makes, and the turn said it twice — the exact
   * incident `moveThoughtFacts.test.ts` already pins for two producers ("the
   * move's job said 'clears the way to castle next move' and its purpose said
   * it again — one claim, two computers, two keys"), arriving from a third.
   * A borrowed clause carries its lender's keys, so the ONE say-once ledger
   * collapses them instead of a fourth producer needing its own fix.
   */
  claims?: string[];
}

interface Read { san: string; games: number; pct: number; score: number | null; to: string }

function readBoard(fen: string, mover: Color): { total: number; moves: Read[] } | null {
  const raw: LocalDbMove[] | null = masterMovesCachedSync(fen);
  if (!raw || raw.length === 0) return null;
  const total = raw.reduce((s, m) => s + m.games, 0);
  if (total < THEORY_MIN_GAMES) return null;
  const moves: Read[] = [];
  for (const m of [...raw].sort((a, b) => b.games - a.games)) {
    let to = '';
    try { to = new Chess(fen).move(m.san).to; } catch { continue; }
    const decided = (m.white ?? 0) + (m.draws ?? 0) + (m.black ?? 0);
    const won = mover === 'w' ? (m.white ?? 0) : (m.black ?? 0);
    const score = decided > 0 ? (won + 0.5 * (m.draws ?? 0)) / decided : null;
    moves.push({ san: m.san, games: m.games, pct: (100 * m.games) / total, score, to });
  }
  return { total, moves };
}

const clean = (s: string): string => s.replace(/[+#!?]+$/, '');
const dotted = (san: string, mover: Color): string => (mover === 'b' ? `…${san}` : san);

/** What a move aims for, as a clause ("which prepares d4"), from the board. */
function aimOf(fen: string, san: string, mover: Color, mine: boolean): { clause: string; claims: string[] } | null {
  try {
    const job = moveJob(fen, san, mover, mine ? MINE : THEIRS, null, NO_FOLLOW);
    if (!job || !job.clause) return null;
    const mv = new Chess(fen).move(san);
    return {
      clause: job.clause.replace(/^it /, ''),
      // 🔴 THE BORROW CARRIES THE JOB'S OWN CLAIM, WHATEVER THE JOB IS
      // (2026-12-04). This read only the castle-prep key — the one incident
      // that prompted the mechanism — so for every OTHER job the standing
      // borrowed the clause and left the claim behind, and the turn said one
      // claim twice: "You go g4, which attacks their bishop on f5 — the main
      // move here." then "It also kicks their bishop off f5, gaining time."
      // (the composer had already held `moveJob`'s and `boardTeacher`'s own
      // copies as `same-idea`; the unclaimed borrow walked through).
      //
      // Both keys come from the one place each is derived — `moveClaim` and
      // `castlePrepClaim` — and the idea from the one job table
      // (`BOOK_JOB_IDEA`), the same three the move-job fact itself uses, so
      // there is no second spelling to drift.
      // BOTH FORMS, as `thoughtReads` writes them for a fact of its own: the
      // move-scoped key (`move:<uci>:idea:…`) and the BARE one (`idea:…`),
      // which means "this claim about these squares, by whoever says it". The
      // bare form is what the attacker/defender count on the same piece
      // carries, so with only the move-scoped key the count stepped straight
      // into the silenced kick's place and said f5 a second time anyway.
      claims: [
        ...(job.prepsCastle ? [castlePrepClaim(mv.from, mv.to)] : []),
        ...(job.kind in BOOK_JOB_IDEA && (job.squares ?? []).length > 0
          ? (() => {
            const idea = BOOK_JOB_IDEA[job.kind];
            const sq = (job.squares ?? []).filter((q) => q !== mv.from && q !== mv.to);
            return sq.length > 0 ? [moveClaim(mv.from, mv.to, idea, sq), ideaClaim(idea, sq)] : [moveClaim(mv.from, mv.to, idea, job.squares ?? [])];
          })()
          : []),
      ],
    };
  } catch { return null; }
}

/**
 * The theory facts for `san` played on `fenBefore`, in the mover's seat
 * (`mine`: the student moved). Each fact is said only where the masters'
 * games say something: a main move, a rare one, a real alternative, a firm
 * reply, a score away from even.
 */
export function openingTheoryFacts(fenBefore: string, san: string, mine: boolean): TheoryFact[] {
  let mover: Color;
  let fenAfter: string;
  let to: string;
  try { const c = new Chess(fenBefore); mover = c.turn(); const mv = c.move(san); to = mv.to; fenAfter = c.fen(); } catch { return []; }
  const here = readBoard(fenBefore, mover);
  if (!here) return [];
  const played = here.moves.find((m) => clean(m.san) === clean(san));
  const key = stemKeyOf(`${fenBefore}|${san}`);
  const out: TheoryFact[] = [];
  const who = mine ? 'you' : 'they';
  const Who = mine ? 'You' : 'They';

  // A2 — the move's standing among the masters' moves here.
  //
  // 🔴 THE MOVE'S JOB LEADS, THE STANDING FOLLOWS (2026-12-04). It used to be
  // the other way round, and on the Danya bench that made the popularity
  // statistic the whole turn: on three of five boards where he teaches what the
  // move DOES, `book-standing` was the only theory fact we produced, so the
  // student heard "You play Nf6: it is the main move here — masters almost
  // always play it" where he says "the first step is a knight to f6, of
  // course". The job was computed the whole time, three lines below, and spent
  // only on DEDUPING the alternatives' aims — a fact built and thrown away at
  // its own producer, which is reason 5 of the benchmark's five ("nothing reads
  // it"), not a missing computer. On that same board the job reads "it attacks
  // their pawn on e4".
  //
  // The share stays as the FALLBACK, for a board whose move has no computable
  // job: a thin statement beats a silent turn. What it no longer does is
  // outrank one.
  const ownAim = aimOf(fenBefore, san, mover, mine);
  // ONE IDEA A SENTENCE (the voice rule: no dash chains, no colon read aloud).
  // A job clause can carry its own elaboration — "prepares e5: after it, your
  // pawn can come to e5 and hold there" — and gluing the standing on after
  // that with an em-dash made a three-clause sentence out of a lead. The
  // standing rides the job's HEAD; the elaboration is the aim fact's own job
  // on its own step.
  const aimKey = (a: string): string => a.split(/[,—:]/)[0].trim();
  const top = here.moves[0];
  const topSaid = dotted(top.san, mover);
  const runnerUp = here.moves[1]?.pct ?? 0;
  if (played && clean(top.san) === clean(san) && played.pct >= MAIN_SHARE) {
    // "There is nothing else" is a statement about the BOARD; "masters usually
    // play it" is one about a population. Prefer the board's where it holds.
    const forced = played.pct >= FORCED_SHARE && runnerUp <= FORCED_RUNNER;
    const stand = forced ? 'and there is really nothing else here' : 'the main move here';
    const how = played.pct >= 45 ? `masters ${shareAdverb(played.pct)} play it` : 'masters play it most, though the field is split';
    const clause = ownAim ? `${aimKey(ownAim.clause)} — ${stand}` : forced ? 'is the main move here, and there is really nothing else' : `is the main move here — ${how}`;
    const sentence = ownAim
      ? rotateStem([`It ${aimKey(ownAim.clause)} — ${stand}.`, `That ${aimKey(ownAim.clause)}, and it's ${forced ? 'the only move here' : 'the main move'}.`], key)
      : rotateStem([`It's the main move here — ${forced ? 'there is really nothing else' : how}.`, `That's the main line: ${forced ? 'nothing else is played here' : how}.`], key);
    out.push({ kind: 'book-standing', clause, sentence, squares: [to], names: [san], ...(ownAim && ownAim.claims.length > 0 ? { claims: ownAim.claims } : {}) });
  } else if (played && played.pct >= MAIN_SHARE) {
    out.push({ kind: 'book-standing', clause: `is one of the main moves here, beside ${topSaid}`, sentence: `It's one of the main moves here, beside ${topSaid}.`, squares: [to, top.to], names: [san, top.san] });
  } else if (played && played.pct < RARE_SHARE) {
    out.push({ kind: 'book-standing', clause: `is a sideline — masters rarely play it, and ${topSaid} is the main move`, sentence: `It's a sideline — masters rarely play it here, and ${topSaid} is the main move.`, squares: [to, top.to], names: [san, top.san] });
  } else if (!played) {
    out.push({ kind: 'book-standing', clause: `leaves the masters' moves — ${topSaid} is the main move here`, sentence: `${Who} leave the masters' moves here: ${topSaid} is the main move.`, squares: [to, top.to], names: [san, top.san] });
  }

  // A4 — every other main move, each with what it aims for (a bar, never a cap).
  // An alternative that aims for what the move played aims for is said as
  // that ("Masters also play …Nc6 here, with the same idea") — never its aim
  // in the same words again (the voice gate, 2026-11-12: "d6 prepares e5 …
  // …Nc6, which prepares e5").
  // 🔴 TWO ALTERNATIVES THAT WANT THE SAME THING ARE ONE SENTENCE (2026-12-03,
  // the voice gate). The guard above stops an alternative repeating the PLAYED
  // move's aim; nothing stopped two alternatives repeating EACH OTHER, so the
  // Caro Advance said, in consecutive breaths: "Masters also play Nc3 here,
  // which adds one guard to your pawn on e4, which their d-pawn attacks.
  // Masters also play Nd2 here, which adds one guard to your pawn on e4, which
  // their d-pawn attacks." — the same sentence twice with one move swapped,
  // which is the reason-variety rule broken and a square named twice over.
  // Grouped by aim and listed, never truncated (G4.5: a long list that all
  // cleared is a PHRASING problem — use an andList).
  const byAim = new Map<string, { aim: string; moves: Array<{ san: string; to: string }> }>();
  for (const m of here.moves.filter((x) => clean(x.san) !== clean(san) && x.pct >= ALT_SHARE)) {
    const read = aimOf(fenBefore, m.san, mover, mine);
    if (!read) continue;
    const aim = read.clause;
    const k = aimKey(aim);
    const bucket = byAim.get(k);
    if (bucket) bucket.moves.push({ san: m.san, to: m.to });
    else byAim.set(k, { aim, moves: [{ san: m.san, to: m.to }] });
  }
  for (const { aim, moves } of byAim.values()) {
    const alts = andList(moves.map((m) => dotted(m.san, mover)));
    const same = ownAim !== null && aimKey(aim) === aimKey(ownAim.clause);
    // One move keeps the singular ("which adds a guard"); several share it
    // ("each adds a guard"), so the aim is still said in full, once.
    const does = moves.length > 1 ? `each ${aim}` : `which ${aim}`;
    const squares = moves.map((m) => m.to);
    const names = moves.map((m) => m.san);
    out.push(same
      ? { kind: 'book-alternatives', clause: `isn't the only main move — masters also play ${alts}, with the same idea`, sentence: `Masters also play ${alts} here, with the same idea.`, squares, names }
      : { kind: 'book-alternatives', clause: `isn't the only main move — masters also play ${alts}, ${does}`, sentence: `Masters also play ${alts} here, ${does}.`, squares, names });
  }

  // A5 — how it scores for the mover, where the games say it clearly.
  if (played && played.score !== null && played.games >= SCORE_MIN_GAMES && Math.abs(played.score - 0.5) >= SCORE_EDGE) {
    const forWho = who === 'you' ? 'you' : 'them';
    out.push({ kind: 'book-score', clause: `${scoreWords(played.score)} for ${forWho} in master games`, sentence: `In master games it ${scoreWords(played.score)} for ${forWho}.`, squares: [to], names: [san] });
  }

  // A3 — what the other side answers, when the masters agree.
  const them: Color = mover === 'w' ? 'b' : 'w';
  const next = readBoard(fenAfter, them);
  if (next && next.moves[0].pct >= 45) {
    const reply = next.moves[0];
    const r = dotted(reply.san, them);
    out.push({ kind: 'book-reply', clause: `is ${shareAdverb(reply.pct)} met by ${r} in master games`, sentence: `Masters ${shareAdverb(reply.pct)} answer with ${r}.`, squares: [reply.to], names: [reply.san] });
  }
  return out;
}
