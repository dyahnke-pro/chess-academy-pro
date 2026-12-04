// THE ONE IDEA VOCABULARY THE BENCHMARK SCORES IN (2026-12-04).
//
// 🔴 WHY THIS IS A MODULE. The benchmark standard (CLAUDE.md) asks, per idea a
// strong player states, whether we CALCULATE it and whether we SAY it. That
// question only has an answer if his ideas and ours are named in the SAME
// vocabulary, and this is that vocabulary: 34 kinds, a lexicon that finds each
// one in a sentence, the kinds whose point is a target, and the bridge from
// the composer's own `IdeaKind` to them.
//
// It lived inside `danyaBench.measure.test.ts`, private to it. A second
// measurement (`reviewPoolWiring.measure.test.ts`, asking which unwired
// computers would cover his unpooled ideas) had to name the same kinds, and
// reaching for the nearest public thing — `thoughtKey(f).idea`, an `IdeaKind`
// — scored every candidate at ZERO: `IdeaKind` says `threat`/`pressure`/
// `route` where this vocabulary says `attack`/`activity`, so nothing could
// ever match and the measure read "no computer would help." That is the
// enum-split failure CLAUDE.md calls fatal rather than cosmetic, caught in the
// instrument instead of the product. One module, both readers, no drift.
import type { IdeaKind } from './ideaKind';

/** The kinds an idea can be, his and ours alike. */
export type Kind =
  | 'develop' | 'castle' | 'center' | 'space' | 'break' | 'attack' | 'defend' | 'pin' | 'fork' | 'skewer'
  | 'discovered' | 'trade' | 'capture' | 'prevent' | 'prepare' | 'tempo' | 'king-safety' | 'weakness'
  | 'structure' | 'outpost' | 'file' | 'diagonal' | 'activity' | 'plan' | 'alternative' | 'order'
  | 'line' | 'habit' | 'theory' | 'mate' | 'material' | 'endgame' | 'trap' | 'rescue';

/** How each kind reads in a sentence. */
export const LEXICON: Record<Kind, RegExp> = {
  develop: /\b(develop(s|ed|ing|ment)?|bring(s|ing)? (out|into play)|fianchett\w*|open(s|ing)? (the|a) (diagonal|line|way) for (the|your|their|its) (\w+ )?(bishop|queen|rook))\b/,
  castle: /\b(castl(e|es|ed|ing)|o-o)\b/,
  center: /\b(cent(re|er|ral|res|ers))\b/,
  space: /\b(space|clamp|gain(s|ing)? ground|cramp(s|ed)?)\b/,
  break: /\b(break|break(s|ing)? up|base of the (pawn )?chain|strike(s|ing)? at|undermin\w*|lever)\b/,
  attack: /\b(attack(s|ing|ed)?|attackers?|kick(s|ed|ing)?|trains? on|in(to)? the attack|hit(s|ting)?|pressure|eye(s|ing)?|target(s|ing)?|threat\w*|go(es)? after|aim(s|ed|ing)? at|pil(e|es|ed|ing) (up )?(on|onto)|lean(s|ing)? on|bear(s|ing)? down|put(s|ting)? the question to)\b/,
  defend: /\b(defen(d|ds|ded|ding|ce|se|der)|protect\w*|guard\w*|support\w*|shield\w*|cover(s|ed|ing)?)\b/,
  pin: /\b(pin(s|ned|ning)?)\b/,
  fork: /\bfork\w*/,
  skewer: /\bskewer\w*/,
  discovered: /\bdiscover\w*/,
  trade: /\b(trad(e|es|ed|ing)|exchang\w*|swap\w*)\b/,
  capture: /\b(captur\w*|take(s)? (back|on)|recaptur\w*|win(s|ning)? (a|the) (pawn|piece|knight|bishop|rook|queen|exchange)|grab\w*(?! the [a-h][1-8]-square))\b/,
  prevent: /\b((refus\w*|not|never|without|won't|doesn't|does not) (to )?(walk\w* into|allow\w*)|avoiding|keep(s|ing)? \w+ (\w+ )?from|can no longer|prevent\w*|stop(s|ping)?|deny|denies|denying|take(s)? away|keep(s|ing)? \w+ (\w+ )?(off|out)|prophyla\w*|rule(s)? out|so that \w+ (can't|cannot)|restrain\w*|restrict\w*|blockad\w*)\b/,
  prepare: /\b(prepar\w*|make(s)? room|clear(s|ing)? the way|open(s|ing)? the way|ready to|so that|in order to|paving|set(s|ting)? up|invit(e|es|ing))\b/,
  tempo: /\b(tempo|tempi|kick(s|ing)?|chase(s|d)?|gain(s|ing)? (a )?time|put(s|ting)? the question to)\b/,
  'king-safety': /\b(tuck\w* (\w+ )?king|king\w* tucks?|king (\w+ )?(to )?safe(ty|ly)|king safety|safe king|exposed|luft|shelter|escape square|attack(ing)? the king|king('s)? (is )?(safe|exposed|stuck))\b/,
  weakness: /\b(concede(s|d)? (the|a) [\w-]+|gives? up control|weak(ness|nesses|en|ens|ened|ening)?|isolat\w*|doubled|backward|hole(s)?)\b/,
  structure: /\b(pawn structure|pawn chain|structure|chain)\b/,
  outpost: /\boutpost\w*/,
  file: /\b(open file|half-open|semi-open|[a-h]-file|the file)\b/,
  diagonal: /\b(diagonal\w*|fianchett\w*)/,
  activity: /\b(on the rim|stranded|misplaced|swing(s|ing)?|activ(e|ity|ate|ates|ating)|improv(e|es|ing)|rerout\w*|manoeuv\w*|maneuv\w*|redeploy\w*|worst piece|head(s|ing)? (for|to|toward)|on (its|the) way to|by way of|transit|send(s|ing)? the (knight|bishop|rook|queen|king) (on )?to|then (the )?(knight|bishop|rook|queen|king) (to|on to|goes|heads|comes))\b/,
  plan: /\b(plan(s)?|the idea|idea is|aim(s|ing)?|goal|want(s)? to|looking to|intend\w*)\b/,
  alternative: /\b(instead|rather than|would be|too (passive|slow|early|risky|committal)|the problem with|doesn't work|does not work|fails?|failed|why not|not good|wrong)\b/,
  order: /\b(first(?! time)|before|not yet|move order|only then|after that|premature|too early|wait(s)?)\b/,
  line: /\bif\b[^.]{0,120}(\bthen\b|,)/,
  habit: /\b((?<!almost )always|whenever|never|rule of thumb|principle|remember|habit|ask yourself|get used to|in general|typical(ly)?)\b/,
  theory: /\b(transpos\w*|masters (also |almost always |usually |rarely |mostly )?(play|answer)\w*|main ?line|theory|theoretical|book|popular|most common|the masters|classical|standard|mainstream|rarely played|seldom played|(main|usual|normal) move|master (play|games?|practice)|(better|superior|good|poor|bad) record|top[- ]level|grandmasters?)\b/,
  mate: /\b(mate|checkmate|mating)\b/,
  material: /\b(material|pawn up|piece up|up a (pawn|piece)|down a (pawn|piece)|extra pawn|exchange up|sacrific\w*|gambit\w*|for the pawn|a pawn down|pawn for|win(s|ning)? (a|the|two) (pawn|piece|knight|bishop|rook|queen|exchange)s?|win(s|ning)? (it|\w+) back|regain\w*|free (pawn|piece))\b/,
  endgame: /\b(endgame|ending|promot\w*|passed pawn|passer|opposition|queening)\b/,
  trap: /\btrap(s|ped|ping)?\b/,
  // A RESCUE (Build 5): his "retreats", "steps away", "saves the …" had no kind
  // at all (382 notes), so neither his rescues nor the coach's were seen.
  rescue: /\b(scurr\w*|(goes|comes|falls|heads|retreats?) back|retreat\w*|step(s|ping)? (back|away|out of)|drops? back|goes back|out of (the )?(attack|danger|reach|check)|get(s|ting)? (\w+ )?(\w+ )?out of|escap\w*|sav(e|es|ed|ing) (the|your|their|its|a))\b/,
};

export const ALL_KINDS = Object.keys(LEXICON) as Kind[];
/** Kinds whose point is a TARGET: the coach must name the same square. */
export const TARGETED: ReadonlySet<Kind> = new Set<Kind>(['break', 'attack', 'defend', 'pin', 'fork', 'skewer', 'discovered', 'capture', 'prevent', 'outpost', 'file', 'diagonal', 'weakness']);

/** The composer's structured idea, in the tagger's kinds — so a fact can be
 *  scored by the idea its producer SAID it states, never by reading its words. */
export const IDEA_AS_KINDS: Record<IdeaKind, Kind[]> = {
  mate: ['mate'], 'win-material': ['capture', 'material'], trade: ['trade'], recapture: ['capture', 'trade'],
  rescue: ['defend', 'rescue'], guard: ['defend'], threat: ['attack'], pressure: ['attack'], tactic: ['fork', 'pin', 'skewer', 'discovered', 'attack'],
  check: ['attack'], prevent: ['prevent'], prepare: ['prepare'], unpin: ['pin'], develop: ['develop'], castle: ['castle'],
  'king-safety': ['king-safety', 'castle'], 'attack-king': ['king-safety', 'attack'], center: ['center', 'break'], space: ['space'],
  outpost: ['outpost'], file: ['file'], diagonal: ['diagonal'], 'passed-pawn': ['endgame'], promote: ['endgame'],
  weakness: ['weakness', 'structure'], tempo: ['tempo'], 'king-activity': ['endgame', 'activity'], route: ['activity', 'plan'],
  'set-up': ['prepare', 'line', 'attack'], choice: ['alternative'], order: ['order'], plan: ['plan'], eval: ['material'],
  // Opening theory, calculated: the main move, the other tries, the reply, the score.
  theory: ['theory', 'alternative'],
  structure: ['structure', 'plan'],
  habit: ['habit'],
};

/** An idea: its kind, and the squares it is about. */
export interface Idea { kind: Kind; squares: ReadonlySet<string> }

/** 🔴 OUR SIDE'S IDEAS COME FROM THE PRODUCER, NOT FROM READING OUR PROSE
 *  (David 2026-12-04: "We aren't going word for word").
 *
 *  The benchmark reads HIS ideas out of his words — it has nothing else. For
 *  OURS it was doing the same thing, running `LEXICON` over the sentence the
 *  composer wrote, which scores the WORDING his own standard says not to
 *  score. His "aimed down the long diagonal at White's centre" against our
 *  "You put the bishop on g7, on the long diagonal. Your bishop joins the
 *  knight on c6 against their knight on d4" read as a MISSED `center` idea:
 *  same claim, same squares, and we never type the word.
 *
 *  So a fact is scored by the idea its producer SAYS it states — `IdeaKind`,
 *  already bridged by `IDEA_AS_KINDS` — anchored to the squares the fact
 *  carries. The regex stays as the OTHER half: a sentence can state an idea no
 *  single fact labels (a line, a habit), and the two are unioned, never
 *  swapped. MEASURED over 286 notes of nine speedruns: the lesson column goes
 *  48% → 57% of his 780 ideas, +66 we already say — `structure` +14,
 *  `alternative` +13, `material` +12. Every one of those would have had a
 *  computer built for a thing the coach says today, which is the hole the
 *  `capture`/SAN note above was the first instance of. */
export function factIdeas(
  facts: ReadonlyArray<{ idea: IdeaKind; squares: readonly string[] }>,
  moveTo: string,
): Idea[] {
  return facts.flatMap((f) => {
    const squares: ReadonlySet<string> = new Set(f.squares.length > 0 ? f.squares : [moveTo]);
    return IDEA_AS_KINDS[f.idea].map((kind) => ({ kind, squares }));
  });
}

const SQUARE = /\b[a-h][1-8]\b/g;

/** A text's sentences — the unit an idea is read in. */
export function sentencesOf(text: string): string[] {
  return text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z…"“])/).map((s) => s.trim()).filter(Boolean);
}

/** THE PROSE HALF of the scoring: every idea a text NAMES, per sentence, each
 *  anchored to the squares that sentence names (a sentence naming none is about
 *  the move itself). This is the ONLY way his ideas can be read — his words are
 *  all we have of them. For OURS it is the companion to `factIdeas`, never the
 *  whole of it. It lived in the bench; it belongs with the lexicon it reads. */
export function ideasInText(text: string, moveTo: string): Idea[] {
  const out: Idea[] = [];
  for (const s of sentencesOf(text)) {
    const low = s.toLowerCase();
    const named = new Set(low.match(SQUARE) ?? []);
    const squares = named.size > 0 ? named : new Set([moveTo]);
    const sanMoves = (s.match(/\b(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8])/g) ?? []).length;
    for (const k of ALL_KINDS) {
      if (LEXICON[k].test(low)) out.push({ kind: k, squares });
    }
    // 🔴 A SAN CAPTURE *IS* A CAPTURE IDEA, WHATEVER WORD FOLLOWS IT (2026-12-03).
    // The `capture` lexicon wants the word — "captures", "takes on", "grabs" —
    // so "They play Bxe5 — it trades the bishop for the knight" scored `trade`
    // and never `capture`, though the SAN states the capture outright. Measured
    // over the four Sicilian videos: 16 of his 41 unpooled `capture` ideas were
    // this, a scoring hole, not a gap in the app — and every one would have had
    // a computer built for a thing Review already says. The other 25 are real.
    // Text-grounded on purpose: the credit comes from a capture NAMED in the
    // sentence, on the square it lands on, so it cannot credit a capture the
    // sentence never mentions.
    for (const m of s.matchAll(/\b(?:[KQRBN][a-h]?[1-8]?|[a-h])x([a-h][1-8])/g)) {
      out.push({ kind: 'capture', squares: new Set([m[1].toLowerCase()]) });
    }
    if (sanMoves >= 2 && !out.some((i) => i.kind === 'line')) out.push({ kind: 'line', squares });
  }
  return out;
}

/** Does the coach's set of ideas cover his one? A kind match, and for a
 *  TARGETED kind a shared square — his point is that square, so a fact about
 *  another one is a different claim, however well it reads. */
export function covers(coach: readonly Idea[], d: Idea): boolean {
  return coach.some((c) => c.kind === d.kind && (!TARGETED.has(d.kind) || [...d.squares].some((s) => c.squares.has(s))));
}

/** His kinds, counted once a note: a general kind once, a targeted kind once
 *  per square set. */
export function distinctIdeas(ideas: readonly Idea[]): Idea[] {
  const seen = new Set<string>();
  const out: Idea[] = [];
  for (const i of ideas) {
    const key = TARGETED.has(i.kind) ? `${i.kind}:${[...i.squares].sort().join(',')}` : i.kind;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(i);
  }
  return out;
}
