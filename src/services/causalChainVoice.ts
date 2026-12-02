/**
 * causalChainVoice — renders a CausalChain (causalChain.ts) into spoken prose.
 * The engine COMPUTES the chain (G0); this only phrases it. Two registers,
 * rating-scaled depth, one perspective — nothing here decides chess.
 *
 * REGISTERS (§ two-register rule 2026-07-19):
 *  • 'review'  — retrospective, the student's own game ("his queen came out
 *                early, so the bishop was loose, and you won it").
 *  • 'learn'   — present-tense as a demo line plays out ("the queen's already
 *                out, so the bishop has no guard — that's the hook").
 *
 * PERSPECTIVE (§ 2026-08-28, LOCKED): the student is "you/your", the opponent is
 * "they/their". NEVER "we/our". Applied per NODE colour vs the student's colour,
 * so it reads correctly whether the student won the tactic or was the one
 * punished for the early queen.
 *
 * DEPTH (rating-scaled, David 2026-09-07): beginners hear every link; stronger
 * players hear the compressed 2–3 highest-leverage links.
 *
 * SILENT on a null chain — the flat ranked list stands (never a fabricated link).
 */
import { openSentence } from '../utils/openSentence';
import type { Color } from 'chess.js';
import type { CausalChain, CausalNode } from './causalChain';
import { DEFAULT_STUDENT_RATING } from './ratingBands';

export type CausalRegister = 'review' | 'learn';

interface RenderOptions {
  register: CausalRegister;
  /** The student's colour — decides you/their per node. */
  studentColor: Color;
  /** Rating scales the depth. Default 1500 (medium). */
  rating?: number;
}

type Depth = 'full' | 'medium' | 'tight';
/** How much of the chain gets SPOKEN. A SUPPORT decider (ratingBands
 *  ADAPTIVE_DECIDERS): it FALLS as the student improves — a beginner needs
 *  every link, a 2200 wants one line. Exported so the adaptive-decider gate can
 *  prove that direction against the code instead of taking the comment's word.
 *  Do NOT reconcile it with a CAPACITY decider (pvBandForRating,
 *  getTacticLookahead); they run the opposite way on purpose. */
export function causalChainDepth(rating: number): Depth {
  return depthFor(rating);
}

function depthFor(rating: number): Depth {
  if (rating < 1400) return 'full';
  if (rating <= 2000) return 'medium';
  return 'tight';
}

/** Possessive / subject for a node's side, from the student's POV. */
function poss(color: Color, student: Color): string { return color === student ? 'your' : 'their'; }
function subjCap(color: Color, student: Color): string { return color === student ? 'You' : 'They'; }

function cap(s: string): string { return openSentence(s); }

/** One sentence per node, in the chosen register + perspective. Returns '' for a
 *  node the register skips. `chain` carries the stance so the TACTIC node can be
 *  phrased as played / could-have-played (missed) / can-play (allowed). */
function sentenceFor(node: CausalNode, i: number, register: CausalRegister, student: Color, chain: CausalChain): string {
  const p = poss(node.color, student);
  const P = cap(p);
  const stance = chain.stance;
  switch (node.kind) {
    case 'premature-piece': {
      const pc = String(node.data.piece);
      const sq = String(node.data.square);
      return register === 'review'
        ? `${P} ${pc} came out early to ${sq} — right onto the natural square for ${p} own knight.`
        : `${P} ${pc} is already out on ${sq}, sitting on the knight's natural square.`;
    }
    case 'blocked-square': {
      const b = String(node.data.blocker);
      const sq = String(node.data.square);
      return register === 'review'
        ? `${P} ${b} is planted on ${sq}, the knight's developing square.`
        : `${P} ${b} is on ${sq} — the knight's square.`;
    }
    case 'displaced-defender': {
      const ks = String(node.data.knightSquare);
      const ideal = String(node.data.idealSquare);
      const t = String(node.data.target);
      return register === 'review'
        ? `So the knight had to develop to ${ks} instead of ${ideal}, and from ${ks} it can't guard ${t}.`
        : `So the knight goes to ${ks}, not ${ideal} — and from there it can't cover ${t}.`;
    }
    case 'loose-piece': {
      const piece = String(node.data.piece);
      const sq = String(node.data.square);
      return register === 'review'
        ? `That left ${p} ${piece} on ${sq} with nothing defending it.`
        : `${P} ${piece} on ${sq} has no defender now.`;
    }
    case 'discovered-attack': {
      const from = String(node.data.from);
      const to = String(node.data.to);
      const unv = String(node.data.unveiler);
      const tp = String(node.data.targetPiece);
      const tsq = String(node.data.target);
      const who = subjCap(node.color, student);        // beneficiary (the mover)
      const move = String(node.data.move);
      if (stance === 'missed') {
        // Frame = before the shot; the target IS still on tsq (they didn't take it).
        return `${subjCap(node.color, student)} could have played ${move} — the knight to ${to} uncovers the piece on ${unv}, a discovered double attack that wins the ${tp} on ${tsq}.`;
      }
      if (stance === 'allowed') {
        return `${who} can play ${move} — the knight to ${to} uncovers the piece on ${unv}, a discovered double attack winning the ${tp} on ${tsq}.`;
      }
      return register === 'review'
        ? `${who} played the knight to ${to}, and vacating ${from} uncovered the piece on ${unv} — a discovered double attack on the ${tp} on ${tsq}. With no guard, it dropped.`
        : `That's the hook: the knight jumps to ${to}, and leaving ${from} uncovers the piece on ${unv} — a discovered double attack on the ${tp} on ${tsq}, and it wins.`;
    }
    case 'won-loose-piece': {
      const tp = String(node.data.targetPiece);
      const tsq = String(node.data.target);
      const who = subjCap(node.color, student);
      const move = String(node.data.move);
      // Said as counted: unguarded, or attacked more often than guarded.
      const guards = Number(node.data.guards ?? 0);
      const outnumbered = guardsLine(Number(node.data.attackers ?? 0), guards);
      // THE COUNTS ARE SAID ONCE PER CHAIN, BY THE CAUSE — on every stance
      // (review walk of his own speedrun game, 2026-12-02, ply 26, 13…Nxd4):
      // "Your Nxd4 pulled the knight off c6, one of the guards on b4 — two
      // pieces attacked it and only one guarded it. They can win the bishop
      // on b4 with Bxb4 — two pieces attack it and only one guards it." One
      // count about one square, twice, one sentence apart. The rule was
      // already here and scoped to the PLAYED branch only, so the `allowed`
      // and `missed` chains — the ones a review turn is mostly made of —
      // repeated it.
      const causeSaidIt = chain.nodes.some((x) => x.kind === 'defender-removed' && Number(x.data.guards ?? 0) > 0);
      if (stance === 'missed') {
        // Frame = before the capture; the target IS still on tsq.
        return `${who} could have won the ${tp} on ${tsq} with ${move}${guards === 0 ? ' — nothing was guarding it' : causeSaidIt ? '' : ` — ${outnumbered}`}.`;
      }
      if (stance === 'allowed') {
        return `${who} can win the ${tp} on ${tsq} with ${move}${guards === 0 ? ' — nothing is guarding it' : causeSaidIt ? '' : ` — ${outnumbered}`}.`;
      }
      // Played — frame-safe: tsq now holds the capturer, never "the <piece> on tsq".
      return register === 'review'
        ? `${who} won the ${tp} on ${tsq}${guards === 0 ? ' — nothing was left guarding it' : causeSaidIt ? '' : ` — ${guardsLine(Number(node.data.attackers ?? 0), guards, true)}`}.`
        : guards === 0 ? `Nothing guards the ${tp} now — taking on ${tsq} wins it.` : `Taking on ${tsq} wins the ${tp} — ${outnumbered}.`;
    }
    case 'defender-removed': {
      const gp = String(node.data.guardPiece);
      const from = String(node.data.from);
      const tp = String(node.data.targetPiece);
      const tsq = String(node.data.target);
      const P = cap(poss(node.color, student));
      // Frame-safe: on the post-capture board tsq holds the capturer, so never
      // say "the <tp> on tsq". Name the guard leaving + the square it guarded.
      void tp;
      const guards = Number(node.data.guards ?? 0);
      // THE GUARD LEFT ON AN EARLIER MOVE (WO-DEPTH-01): said as when it went,
      // so the cause is heard as the cause, not as the move just played.
      const earlier = Number(node.data.movesEarlier ?? 0);
      const EARLIER = ['', 'A move earlier', 'Two moves earlier', 'Three moves earlier'];
      const when = earlier > 0 ? `${EARLIER[earlier] ?? `${earlier} moves earlier`}, ` : '';
      const subject = when ? `${when}${poss(node.color, student)}` : P;
      if (guards > 0) {
        const left = guardsLine(Number(node.data.attackers ?? 0), guards, register === 'review');
        return register === 'review'
          ? `${subject} ${node.data.move} pulled the ${gp} off ${from}, one of the guards on ${tsq} — ${left}.`
          : `${P} ${gp} leaves ${from}, one of the guards on ${tsq} — ${left}.`;
      }
      return register === 'review'
        ? `${subject} ${node.data.move} pulled the ${gp} off ${from} — the only piece guarding ${tsq}.`
        : earlier > 0 ? `${P} ${gp} left ${from} ${earlier === 1 ? 'a move ago' : `${earlier} moves ago`}, and it was the only guard on ${tsq}.` : `${P} ${gp} leaves ${from}, the only guard on ${tsq}.`;
    }
    default:
      void i;
      return '';
  }
}

/** The compressed one-liner for strong players: root cause → the loose target →
 *  the tactic, in a single sentence. Board-true, no fabricated link. */
function tail(chain: CausalChain): string {
  if (chain.stance === 'missed' && chain.playedInstead) return ` You played ${chain.playedInstead} instead.`;
  if (chain.stance === 'allowed' && chain.avoidance) return ` ${chain.avoidance} would have avoided it.`;
  return '';
}

/** The compressed one-liner for strong players: root cause → the loose target →
 *  the tactic, in a single sentence. Board-true, no fabricated link. */
function tightLine(chain: CausalChain, student: Color): string {
  const root = chain.nodes[0];
  const loose = chain.nodes.find((n) => n.kind === 'loose-piece');
  const tactic = chain.nodes[chain.nodes.length - 1];
  const who = tactic.color === student ? 'you' : 'they';
  const canWin = chain.stance === 'missed' ? `${who} had` : chain.stance === 'allowed' ? `${who} can win` : `${who} won`;
  // Removed-defender chain (2 nodes) — its own tight one-liner.
  if (root.kind === 'defender-removed') {
    return `${cap(poss(root.color, student))} ${String(root.data.move)} left ${String(root.data.target)} unguarded — ${canWin} the ${String(root.data.targetPiece)}.${tail(chain)}`;
  }
  const rp = poss(root.color, student);
  const rootPhrase = root.kind === 'premature-piece'
    ? `${cap(rp)} early ${String(root.data.piece)} on ${String(root.data.square)}`
    : `${cap(rp)} ${String(root.data.blocker)} on ${String(root.data.square)}`;
  const loosePhrase = loose ? `the ${String(loose.data.piece)} on ${String(loose.data.square)} loose` : 'a piece loose';
  const tacticPhrase = chain.stance === 'played'
    ? (tactic.kind === 'discovered-attack' ? `${who} won it with the discovery` : `${who} took it`)
    : chain.stance === 'missed'
      ? `${who} could have won it with the discovery`
      : `${who} can win it with the discovery`;
  return `${rootPhrase} left ${loosePhrase} — ${tacticPhrase}.${tail(chain)}`;
}

/**
 * Render the chain to spoken sentences (one narration unit per element, so a
 * surface can reveal them sentence-by-sentence). Empty array when chain is null.
 */
export function renderCausalChain(chain: CausalChain | null, opts: RenderOptions): string[] {
  if (!chain || chain.nodes.length < 2) return [];
  const rating = opts.rating ?? DEFAULT_STUDENT_RATING;
  const depth = depthFor(rating);
  const student = opts.studentColor;

  if (depth === 'tight') return [tightLine(chain, student)];

  // full = every node; medium = drop the displaced-defender middle link.
  const nodesToSpeak = depth === 'full'
    ? chain.nodes
    : chain.nodes.filter((n) => n.kind !== 'displaced-defender');

  const out: string[] = [];
  nodesToSpeak.forEach((n, i) => {
    const s = sentenceFor(n, i, opts.register, student, chain);
    if (s) out.push(s);
  });
  const t = tail(chain).trim();
  if (t) out.push(t);
  return out;
}

const COUNT = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
/** "two pieces attack it and only one guards it" — the counts the chain proved. */
function guardsLine(attackers: number, guards: number, past = false): string {
  const n = (k: number): string => COUNT[k] ?? String(k);
  if (past) return `${n(attackers)} ${attackers === 1 ? 'piece' : 'pieces'} attacked it and only ${n(guards)} guarded it`;
  return `${n(attackers)} ${attackers === 1 ? 'piece attacks' : 'pieces attack'} it and only ${n(guards)} ${guards === 1 ? 'guards' : 'guard'} it`;
}
