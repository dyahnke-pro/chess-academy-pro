// THE MISTAKE LADDER (docs/danya-build/MISTAKE-LADDER.md, COACH-PERSONA.md §4,
// David 2026-12-17: "build it").
//
// A mistake is a teaching moment, not a verdict. The coach climbs only as far
// as the student needs:
//   0. their move first — what the opponent's last move did, and why;
//   1. what your move allowed — the consequence, with the line on the board;
//   2. what the better move would do — its job and its why, never its name;
//   3. where to look — ONE board fact that points at the answer without naming
//      the move or the square it lands on;
//   4. try again (the page's take-back: a different move on a looked-back board);
//   5. the answer and its line — only on Show me, or a second miss;
//   6. the habit — fixed words, chosen by the KIND of mistake.
//
// Every rung is a computed fact with its board (G0): rungs 0–3 and 6 are about
// the board the mistake was played from or the line after it; nothing here is
// written by a model. PURE: no Dexie, no engine — the page hands the reads it
// already has (the same ones `learnMistakeTurn` reads).
import { Chess, type Color, type Square, type PieceSymbol } from 'chess.js';
import { errorWhy, errorWhySentence, type ErrorWhy, type PriorMove } from './inaccuracyCall';
import { correctionHabit, type HabitNeed } from './methodBeat';
import { theirMoveChanged } from './moveInsight';
import type { MistakeLesson } from './mistakeLesson';
import { threatsFor, threatsOn } from './processPraise';

/** The four kinds of mistake (COACH-PERSONA §4), each fixed differently. */
export type MistakeKind = 'didnt-check' | 'didnt-know' | 'miscalculated' | 'wrong-order';

/** One short fixed line per kind (never rotated: the same kind is named the
 *  same way every time, so the student learns to tell them apart). About the
 *  move and the process, never the person. */
export const MISTAKE_KIND_LINE: Readonly<Record<MistakeKind, string>> = {
  'didnt-check': 'That was hope chess: the move went in without checking their reply.',
  'didnt-know': 'This one is a pattern to know, not a slip of attention.',
  miscalculated: 'The idea was there; the line breaks further down.',
  'wrong-order': 'Right idea, wrong order or wrong square.',
};

/** The habit per kind, where the kind's own fix is not one `correctionHabit`
 *  already words (didn't check → the blunder check / their threat first;
 *  didn't know → the forcing scan or the candidates). Fixed words. */
export const KIND_HABIT: Readonly<Partial<Record<MistakeKind, string>>> = {
  miscalculated: 'The habit that catches this: play the line out to its quiet end, against their best reply, not their natural one, before you commit.',
  'wrong-order': 'The habit that catches this: once you have the idea, ask which move has to come first and which square does the job best.',
};

export type LadderRungId = 0 | 1 | 2 | 3 | 5 | 6;
export interface LadderRung {
  rung: LadderRungId;
  text: string;
  /** The board the words are about and how: the board before the mistake
   *  (`now` on a looked-back board / `past`), or the line after it. */
  board: { fen: string; relation: 'now' | 'past' | 'line' | 'try' };
  squares: string[];
  /** A line to draw (rung 1: what the move allowed; rung 5: the answer). */
  line?: { fen: string; uci: string[] };
}

export interface MistakeLadder {
  kind: MistakeKind;
  kindLine: string;
  /** Which way the miss points: a threat of theirs played past, or a chance
   *  of the student's own walked past. The seat flips the words. */
  direction: 'their-threat' | 'own-chance';
  fenBefore: string;
  playedSan: string;
  bestSan: string | null;
  /** The lesson's repair (what to do now that it has happened), said with
   *  rung 1 — a fact about the game from here, not a rung. */
  repair: string | null;
  rungs: LadderRung[];
}

export type ErrorArgs = Omit<Parameters<typeof errorWhy>[0], 'namesBetterMove'>;

export interface LadderInput {
  errorArgs: ErrorArgs;
  /** errorWhy as the surface already read it (namesBetterMove false). */
  ew: ErrorWhy;
  /** The composed lesson (`composeMistakeLesson`): rungs 1 and 2 are its slots. */
  lesson: MistakeLesson;
  priorMove: PriorMove;
  /** The engine's lines on the board before the move (first moves, UCI). */
  candidateUci: readonly string[];
  habitNeed: HabitNeed;
}

const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

function uciOf(m: { from: string; to: string; promotion?: string }): string { return `${m.from}${m.to}${m.promotion ?? ''}`; }
function playUci(c: Chess, u: string): ReturnType<Chess['move']> | null {
  try { return c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); } catch { return null; }
}
function cap(s: string): string { return s && !/^[a-h][1-8x]/.test(s) ? s.charAt(0).toUpperCase() + s.slice(1) : s; }
/** Learn names the student's move "your move", never "it" at a sentence start. */
function yourMove(s: string): string { return s.replace(/^It\b/, 'Your move'); }

const OWN_CHANCE = new Set(['missed-win', 'missed-mate', 'compensation-lost', 'technique-broken', 'passer-handed', 'stalemate']);
const ALLOWED = new Set(['allowed-mate', 'allowed-tactic', 'allowed-capture', 'allowed-threat', 'left-hanging', 'abandoned-defender',
  'abandoned-fork-square', 'walks-into-fork', 'answered-by-check', 'ignored-threat', 'king-hunt', 'took-guarded', 'eyed-guarded']);

/** THE KIND OF MISTAKE, read off the board and the lines — never the person.
 *  Order: the right idea in the wrong order or on the wrong square first (the
 *  move is a real piece of the plan), then a real candidate whose line fails
 *  deeper, then a reply-at-once punishment (didn't check), else didn't know. */
export function mistakeKind(i: {
  fenBefore: string; playedSan: string; bestSan: string | null; bestLineUci: readonly string[];
  replyLineUci: readonly string[]; candidateUci: readonly string[]; causeKind: string;
}): MistakeKind {
  let played: ReturnType<Chess['move']> | null = null;
  let best: ReturnType<Chess['move']> | null = null;
  let mover: Color = 'w';
  try {
    const c = new Chess(i.fenBefore); mover = c.turn();
    played = c.move(i.playedSan);
    if (i.bestSan) best = new Chess(i.fenBefore).move(i.bestSan);
  } catch { /* unreadable board */ }
  if (played && best) {
    // WRONG SQUARE: the same piece, the same job's road, a different landing.
    if (played.from === best.from && played.to !== best.to && played.piece !== 'p' && !played.captured && !best.captured) return 'wrong-order';
    // WRONG ORDER: the move the student played is the student's own move later
    // in the best line — the right move, one step too early.
    const pu = uciOf(played);
    for (let k = 2; k < i.bestLineUci.length; k += 2) if (i.bestLineUci[k] === pu) return 'wrong-order';
  }
  if (played) {
    const pu = uciOf(played);
    // MISCALCULATED: a move the engine itself weighed (a real candidate), or a
    // forcing move whose refutation lands only after their first reply.
    const candidate = i.candidateUci.slice(1).includes(pu);
    const forcing = !!played.captured || /[+#]/.test(played.san);
    const refutedLate = forcing && firstStudentLossPly(i.fenBefore, i.playedSan, i.replyLineUci, mover) >= 2;
    if (candidate || refutedLate) return 'miscalculated';
  }
  if (ALLOWED.has(i.causeKind)) return 'didnt-check';
  return 'didnt-know';
}

/** The ply (0 = their first reply) on which the reply line first takes a
 *  piece of the mover's for good, or Infinity. */
function firstStudentLossPly(fenBefore: string, playedSan: string, reply: readonly string[], mover: Color): number {
  try {
    const c = new Chess(fenBefore);
    if (!c.move(playedSan)) return Infinity;
    for (let k = 0; k < reply.length; k += 1) {
      const m = playUci(c, reply[k]);
      if (!m) return Infinity;
      if (m.captured && m.color !== mover && VALUE[m.captured] >= 1) return k;
    }
  } catch { /* fall through */ }
  return Infinity;
}

/** RUNG 1 FOR A CHANCE WALKED PAST, when the error computer has no words for
 *  it: what the best line would have won, by the piece, never its square. */
export function chanceSlipped(fenBefore: string, bestLineUci: readonly string[]): string | null {
  try {
    const c = new Chess(fenBefore); const me = c.turn();
    for (const u of bestLineUci) {
      const m = playUci(c, u);
      if (!m) return null;
      if (m.color === me && m.captured && VALUE[m.captured] >= 3) {
        return `Your move let a chance slip: there was ${m.captured === 'q' ? 'their queen' : `a ${NAME[m.captured]}`} to win.`;
      }
      if (m.color === me && c.isCheckmate()) return 'Your move let a chance slip: there was a mate on the board.';
    }
  } catch { /* unreadable */ }
  return null;
}

/** RUNG 0's THREAT: the threat their last move made that was not on the
 *  board before it — a mate in one, or a capture that wins material — said
 *  from the piece that makes it. */
export function newThreatWords(prior: { fenBefore: string; san: string }, fenBefore: string): { text: string; squares: string[] } | null {
  try {
    const had = new Set(threatsFor(prior.fenBefore).map((t) => `${t.to}`));
    const fresh = threatsOn(fenBefore).filter((t) => !had.has(t.to));
    if (fresh.length === 0) return null;
    const t = fresh.find((x) => x.mate) ?? fresh[0];
    const c = new Chess(fenBefore);
    const p = c.get(t.from as Square); const v = c.get(t.to as Square);
    if (!p) return null;
    const m = new Chess(prior.fenBefore).move(prior.san);
    const opener = m && m.to === t.from ? `Their ${NAME[p.type]} move` : `Their last move`;
    const text = t.mate
      ? `${opener} set up a mate: their ${NAME[p.type]} on ${t.from} can mate on ${t.to}.`
      : `${opener} made a threat: their ${NAME[p.type]} on ${t.from} now hits your ${v ? NAME[v.type] : 'piece'} on ${t.to}.`;
    return { text, squares: [t.from, t.to] };
  } catch { return null; }
}

/** A rung's words never hand over the answer: not its SAN, not the square it
 *  lands on, not the move written plain ("g7-g6"). */
export function namesAnswer(text: string, bestSan: string | null, fenBefore: string): boolean {
  if (!bestSan) return false;
  const bare = bestSan.replace(/[+#!?]/g, '');
  if (new RegExp(`(?:^|[^A-Za-z0-9])…?${bare.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`).test(text)) return true;
  try {
    const m = new Chess(fenBefore).move(bestSan);
    if (m && new RegExp(`\\b${m.to}\\b`).test(text)) return true;
  } catch { /* no move */ }
  return false;
}

/** RUNG 3 — WHERE TO LOOK: one board fact that points at the answer and names
 *  neither the move nor its square. Tried in order, the first true one wins. */
export function whereToLook(fenBefore: string, bestSan: string | null, bestLineUci: readonly string[]): { text: string; squares: string[] } | null {
  if (!bestSan) return null;
  let start: Chess; let bm: ReturnType<Chess['move']>; let me: Color; let them: Color;
  try {
    start = new Chess(fenBefore); me = start.turn(); them = me === 'w' ? 'b' : 'w';
    bm = new Chess(fenBefore).move(bestSan);
  } catch { return null; }
  if (!bm) return null;
  const files = 'abcdefgh';
  const at = (f: number, r: number): Square | null => (f < 0 || f > 7 || r < 1 || r > 8 ? null : `${files[f]}${r}` as Square);
  const fx = (s: string): number => files.indexOf(s[0]);
  const rx = (s: string): number => Number(s[1]);
  const cands: Array<{ text: string; squares: string[] }> = [];

  // (a) THE LINE TO BLOCK: the answer lands between one of their sliders and a
  // piece of yours it bears on (the worked example: their queen b1 → h7, …g6).
  for (const row of start.board()) for (const p of row) {
    if (!p || p.color !== them || !['b', 'r', 'q'].includes(p.type)) continue;
    const df = Math.sign(fx(bm.to) - fx(p.square)); const dr = Math.sign(rx(bm.to) - rx(p.square));
    const straight = df === 0 || dr === 0; const diag = Math.abs(fx(bm.to) - fx(p.square)) === Math.abs(rx(bm.to) - rx(p.square));
    if (!(straight || diag) || (df === 0 && dr === 0)) continue;
    if (straight && p.type === 'b') continue;
    if (diag && !straight && p.type === 'r') continue;
    let f = fx(p.square) + df; let r = rx(p.square) + dr; let clear = true; let passed = false; let target: Square | null = null;
    for (let s = at(f, r); s; f += df, r += dr, s = at(f, r)) {
      if (s === bm.to) { passed = true; continue; }
      const q = start.get(s);
      if (!passed) { if (q) { clear = false; break; } continue; }
      if (q) { if (q.color === me) target = s; break; }
    }
    if (clear && passed && target && bm.piece !== 'k' && !bm.captured) {
      cands.push({ text: `Trace the line from their ${NAME[p.type]} on ${p.square} to ${target}: one of your ${NAME[bm.piece]}s can step onto it.`, squares: [p.square, target] });
    }
  }
  // (b) THE PIECE UNDER FIRE: the answer moves a piece of yours that is attacked.
  if (start.attackers(bm.from, them).length > 0 && bm.piece !== 'p' && !bm.captured) {
    cands.push({ text: `Your ${NAME[bm.piece]} on ${bm.from} is under attack. Before anything else, find it a safe square.`, squares: [bm.from] });
  }
  // (c) THE MATE: the answer starts a forced mate — their king's squares.
  const last = (() => { const c = new Chess(fenBefore); let m = null; for (const u of bestLineUci) { m = playUci(c, u); if (!m) return null; } return c.isCheckmate() ? c : null; })();
  if (last) {
    const k = start.findPiece({ type: 'k', color: them })[0];
    if (k) cands.push({ text: `Look at their king on ${k}: count the squares it can run to, and start with the checks.`, squares: [k] });
  }
  // (d) THE TARGET THE LINE WINS: the first piece of theirs the best line
  // takes, on a square the answer does not land on.
  {
    const c = new Chess(fenBefore);
    for (let k = 0; k < bestLineUci.length; k += 1) {
      const before = c.fen();
      const m = playUci(c, bestLineUci[k]);
      if (!m) break;
      if (m.color === me && m.captured && m.to !== bm.to && VALUE[m.captured] >= 3) {
        const guards = new Chess(before).attackers(m.to as Square, them).length;
        cands.push({ text: `Their ${NAME[m.captured]} on ${m.to} is the target${guards <= 1 ? ', and it has at most one guard' : ''}. Work out how to get at it.`, squares: [m.to] });
        break;
      }
    }
  }
  // (e) THE ATTACKER TO REMOVE: the answer captures a piece that is hitting
  // one of yours — named by kind, never by its square (the square is the answer).
  if (bm.captured && bm.captured !== 'p') {
    cands.push({ text: `Look at their ${NAME[bm.captured]}: can it simply be taken?`, squares: [] });
  }
  // (f) THE PIECE THAT HAS IT: the answer is a move of this piece.
  cands.push({ text: `The answer is a ${NAME[bm.piece]} move. Look at what each of your ${NAME[bm.piece]}s can reach.`, squares: [] });
  return cands.find((x) => !namesAnswer(x.text, bestSan, fenBefore)) ?? null;
}

/** THE LADDER, all its rungs, for the student's mistake. Null when the lesson
 *  said nothing (no cause, below the floor) — there is nothing to climb. */
export function mistakeLadder(i: LadderInput): MistakeLadder | null {
  const a = i.errorArgs;
  const fallback1 = errorWhySentence(i.ew, 'past') ?? chanceSlipped(a.fenBefore, a.bestLineUci ?? []);
  if ((!i.lesson.slots.lesson && !fallback1) || !a.bestSan) return null;
  const causeKind = i.ew.cause.kind;
  const direction: MistakeLadder['direction'] = OWN_CHANCE.has(causeKind) ? 'own-chance' : 'their-threat';
  let mover: Color = 'w';
  try { mover = new Chess(a.fenBefore).turn(); } catch { return null; }
  const kind = mistakeKind({
    fenBefore: a.fenBefore, playedSan: a.playedSan, bestSan: a.bestSan, bestLineUci: a.bestLineUci ?? [],
    replyLineUci: a.replyLineUci ?? [], candidateUci: i.candidateUci, causeKind,
  });
  const rungs: LadderRung[] = [];
  const pastBoard = { fen: a.fenBefore, relation: 'past' as const };

  // 0 — THEIR MOVE FIRST.
  if (i.priorMove) {
    // What their move threatens leads (it must be answered); else what it changed.
    const threat = newThreatWords(i.priorMove, a.fenBefore);
    const ch = threat ?? theirMoveChanged(i.priorMove.fenBefore, i.priorMove.san, mover);
    if (ch && !namesAnswer(ch.text, a.bestSan, a.fenBefore)) {
      rungs.push({ rung: 0, text: ch.text, board: { fen: i.priorMove.fenBefore, relation: 'past' }, squares: ch.squares });
    }
  }
  // 1 — WHAT YOUR MOVE ALLOWED (or let slip): the lesson's own cause and
  // consequence, with the line that proves it.
  {
    const s = i.lesson.slots;
    // The lesson's own words; where its recipe has no slot for the cause, the
    // error computer's own sentence (the same cause, said plain).
    const text = s.lesson ? [s.lesson, s.consequence].filter((x): x is string => !!x).join(' ') : yourMove(fallback1 ?? '');
    const line = i.ew.allowedReasonLine ?? i.ew.missedReasonLine ?? null;
    if (text && !namesAnswer(text, a.bestSan, a.fenBefore)) {
      rungs.push({ rung: 1, text, board: pastBoard, squares: i.ew.failedSquares, ...(line ? { line: { fen: line.fen, uci: [...line.uci] } } : {}) });
    }
  }
  // 2 — WHAT THE BETTER MOVE WOULD DO, never its name.
  {
    const job = i.lesson.slots.better;
    const named = errorWhy({ ...a, namesBetterMove: true });
    const reason = named.reason ? `There was a better move here: ${named.reason.replace(/^it\b/, 'it').replace(/\.?$/, '.')}` : null;
    const pick = [job, reason, i.ew.positional].find((x): x is string => !!x && !namesAnswer(x, a.bestSan, a.fenBefore));
    const text = pick ?? (a.costCp !== null && a.costCp >= 100
      ? `There was a calmer move that kept about ${Math.round(a.costCp / 100)} pawn${Math.round(a.costCp / 100) === 1 ? '' : 's'} more than this.`
      : 'There was a move here that kept everything you had.');
    rungs.push({ rung: 2, text, board: pastBoard, squares: [] });
  }
  // 3 — WHERE TO LOOK.
  {
    const cue = whereToLook(a.fenBefore, a.bestSan, a.bestLineUci ?? []);
    if (cue) rungs.push({ rung: 3, text: cue.text, board: { fen: a.fenBefore, relation: 'now' }, squares: cue.squares });
  }
  // 5 — THE ANSWER AND ITS LINE (only on Show me, or a second miss).
  {
    const named = errorWhy({ ...a, namesBetterMove: true });
    const text = named.better ?? `${a.bestSan} was the move.`;
    const line = a.bestLineUci && a.bestLineUci.length > 0 ? { fen: a.fenBefore, uci: [...a.bestLineUci] } : undefined;
    rungs.push({ rung: 5, text: cap(text), board: { fen: a.fenBefore, relation: 'line' }, squares: [], ...(line ? { line } : {}) });
  }
  // 6 — THE HABIT, by the kind.
  {
    const own = KIND_HABIT[kind];
    const h = own ? { text: own } : correctionHabit({
      bestSan: a.bestSan, cpLossCp: a.costCp ?? 0, ignoredThreat: causeKind === 'ignored-threat',
      slip: null, allowed: kind === 'didnt-check', habitNeed: i.habitNeed,
    });
    if (h) rungs.push({ rung: 6, text: h.text, board: pastBoard, squares: [] });
  }
  return { kind, kindLine: MISTAKE_KIND_LINE[kind], direction, fenBefore: a.fenBefore, playedSan: a.playedSan, bestSan: a.bestSan, repair: i.lesson.slots.repair ?? null, rungs };
}

export function rungOf(l: MistakeLadder, id: LadderRungId): LadderRung | null {
  return l.rungs.find((r) => r.rung === id) ?? null;
}

/** THE CORRECTION TURN'S WORDS: rungs 0 and 1, the kind, and the habit last —
 *  every correction closes on its habit. Rungs 2, 3 and 5 wait for the tap. */
export function correctionTurnText(l: MistakeLadder): string {
  const parts = [rungOf(l, 0)?.text, rungOf(l, 1)?.text, l.repair, l.kindLine, rungOf(l, 6)?.text];
  return parts.filter((x): x is string => !!x).join(' ');
}

/** THE NEXT RUNG A TAP CLIMBS TO: 2, then 3, then the answer (Show me). */
export function nextRung(l: MistakeLadder, climbed: number): LadderRung | null {
  for (const id of [2, 3, 5] as const) if (id > climbed) { const r = rungOf(l, id); if (r) return r; }
  return null;
}

/** A rung's line as SAN, for the board's line walker. */
export function lineSans(fen: string, uci: readonly string[]): string[] {
  const out: string[] = [];
  try { const c = new Chess(fen); for (const u of uci) { const m = playUci(c, u); if (!m) break; out.push(m.san); } } catch { /* partial */ }
  return out;
}

/** HELP AFTER REPEATED MISSES (COACH-PERSONA §4; Razzaq & Heffernan 2010 —
 *  proactive help after repeated errors helps the students who would not
 *  ask): after two corrections in a row of the same kind this game, the next
 *  one of that kind says the where-to-look cue with the move, before any tap. */
export function cueUnasked(previousKinds: readonly MistakeKind[], kind: MistakeKind): boolean {
  const n = previousKinds.length;
  return n >= 2 && previousKinds[n - 1] === kind && previousKinds[n - 2] === kind;
}
