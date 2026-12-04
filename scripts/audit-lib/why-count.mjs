// WHY STATEMENTS ARE PREVALENT AND NUMEROUS (David 2026-10-13: "Make sure that
// the why statements are prevalent and numerous in these next two walks").
// A WHY is a sentence that gives a reason or a consequence, not a bare
// description. One reader for every walk, so Learn, Review and Play are
// measured the same way.
const WHY = new RegExp([
  String.raw`\bbecause\b`, String.raw`\bso (?:that|it|there|nothing|no|avoid|the|your|their|you|they)\b`, String.raw`\bsince\b`,
  String.raw`\bwhich (?:means|lets|leaves|keeps|stops|wins|costs|gives|takes|opens|blocks)\b`,
  String.raw`\bthat'?s why\b`, String.raw`\bthe point\b`, String.raw`\bthe idea\b`,
  String.raw`\bit (?:let|lets|would|will|wins|costs|leaves|keeps|stops|gives|takes|opens|blocks|hits|attacks|threatens)\b`,
  String.raw`\b(?:this|that|the move) (?:lets|let|leaves|left|keeps|stops|wins|costs|gives|opens|blocks|hits|threatens)\b`,
  String.raw`\bin order to\b`, String.raw`\bto (?:stop|keep|win|free|open|close|guard|defend|attack|prepare|meet|cover)\b`,
  String.raw`\bfalls\b`, String.raw`\bcan'?t (?:run|move|step|escape)\b`, String.raw`\bwould (?:cost|lose|win|leave|let|drop|hang)\b`,
  String.raw`\b(?:wins|win|lose|loses|lost|won) (?:a|the|your|their|it)\b`, String.raw`\bmate\b`,
  String.raw`\bwhich would\b`, String.raw`\bprepares?\b`, String.raw`\b(?:takes?|kicks?|chases?|traps?) it\b`,
  String.raw`\b(?:gets?|got|is) trapped\b`, String.raw`\bpoisoned\b`, String.raw`\bcosting\b`, String.raw`\bfor free\b`,
  String.raw`\bif (?:you|they|it|the|your|their)\b`, String.raw`\bonce (?:it|they|you)\b`, String.raw`\bbefore (?:it|they|you)\b`,
  String.raw`\bnothing'?s? (?:is )?defending\b`, String.raw`\bnothing (?:defends|guards)\b`, String.raw`\bundefended\b`, String.raw`\bhangs?\b`,
  String.raw`\b(?:a|the) rule\b`, String.raw`\bremember\b`,
  String.raw`\byou come out (?:ahead|behind)\b`, String.raw`\b(?:you|they) give up (?:a|an|the|two|three)\b`, String.raw`\bthe price\b`, String.raw`\bthe danger\b`, String.raw`\bso while\b`,
  String.raw`\bcan'?t be (?:taken back|undone)\b`,
  String.raw`\bmatters? more than\b`, String.raw`\bwould (?:just )?be taken\b`, String.raw`\bdoesn'?t work\b`, String.raw`\b(?:often )?decides\b`,
  String.raw`\bgives? up (?:its|their|your) guard\b`, String.raw`\bonly (?:one|a single) \w+ (?:shields|guards|defends)\b`, String.raw`\bcan be taken\b`,
  String.raw`\byou'?re (?:losing|winning|clearly worse|clearly better|worse|better) — they'?re up\b`,
  String.raw`\bwhere (?:they|you) (?:hold|have)\b`, String.raw`\bunveils\b`, String.raw`\bthey win\b`, String.raw`\byou win\b`,
  // EFFECT WORDINGS (David 2026-10-14: "Agreed"): a consequence counts only
  // when it names what it acts on — "which attacks your knight on c6", not a
  // bare "which attacks". DESCRIPTIONS_NOT_WHY in the test is the negative
  // control that keeps this from turning into a wording reward.
  String.raw`\b(?:which|and) (?:attacks|hits|pins|forks|traps|guards|defends|blocks|undermines|threatens) (?:your|their|the|its) \w+`,
  String.raw`\bgives? up (?:the|your|their|its) \w+`, String.raw`\bhas no (?:escape|square|retreat|way out)\b`,
  String.raw`\b(?:a|the) guard does not help\b`, String.raw`\btakes \w+ away from (?:your|their) \w+`,
  String.raw`\blifts the pressure\b`, String.raw`\bis worth (?:less|more) than\b`, String.raw`\btakes (?:moves|time|tempi) to\b`,
  String.raw`\bneeds? (?:a|an|the) [\w-]+(?: \w+)? to (?:reach|get|win|attack|break)\b`, String.raw`\b(?:is|are) stronger than\b`, String.raw`\bcan never (?:come|be (?:challenged|taken|kicked))\b`,
  String.raw`\bmakes them (?:commit|move|decide|spend)\b`, String.raw`\bremoves? (?:a|the|their|your) (?:defender|guard)\b`, String.raw`\bleaves (?:your|their) \w+ on [a-h][1-8] to be taken\b`,
  String.raw`\bcosts? (?:a little|about|more than|three or four|five) (?:half a |a |two )?points?\b`, String.raw`\bhas no (?:defender|guard)\b`,
  String.raw`\band (?:it (?:[\w -]+ when the \w+ goes to [a-h][1-8]|strips (?:a pawn|\d+ pawns) from your king's cover|leaves them a passed pawn on|plants an? \w+ on|opens the [a-h]-file)|a pawn promotes to)\b`, String.raw`\bit (?:forks|pins|skewers)\b`, String.raw`\bcosts? (?:them|you) (?:the |a |an )?\w+`,
  String.raw`\blet (?:them|you) in\b`, String.raw`\bis open to (?:your|their) \w+`, String.raw`\bcannot move at all\b`,
  // THE FILE TAKEN AND THE SQUARE NO PAWN CAN TOUCH (lead 2026-10-20, Najdorf
  // Zagreb): "Your Qb3 takes the open b-file", "c3 is a square no pawn of
  // theirs can cover" — the gain is named, and it is the reason.
  // WHAT A MOVE ASKS, OPENS UP OR LEAVES (lead 2026-10-20, Najdorf Zagreb —
  // the review's own consequence forms): "it needs an answer this move",
  // "clears the way to castle", "leaves it with no guard", "where …Nc6 hits
  // it", "wins time", "2 of your pieces on it against 1 defender".
  String.raw`\bneeds an answer\b`, String.raw`\bclears the way to\b`, String.raw`\bleaves (?:it|them) with no guard\b`,
  String.raw`\bwhere [^,.;]+ (?:hits|attacks|takes|forks|pins|checks) (?:it|them|your|their|the)\b`, String.raw`\bwins time\b`,
  String.raw`\b\d+ of (?:your|their) pieces on it against \d+ defenders?\b`, String.raw`\bthe more (?:they|you) \w+, the more\b`,
  String.raw`\btrades help the side\b`, String.raw`\breach either wing\b`, String.raw`\bout of reach of (?:your|their) \w+`,
  String.raw`\bgaining time\b`, String.raw`\bcannot join the fight\b`, String.raw`\brips open the [a-h]-file\b`,
  // WHAT A LINE ENDS IN, WHAT A CHECK DOES, WHAT A PLAN IS FOR (prod Review
  // audit 2026-11-11): "they play a1, making a queen", "it forces the king to
  // react", "Contest the file or your own rooks stay passive", "getting the
  // rook to a2 … to take the bishop" — each names what it acts on.
  String.raw`\bmaking a (?:new )?queen\b`, String.raw`\bforces (?:the|your|their) king to (?:react|move)\b`,
  String.raw`\bor (?:your|their) (?:own )?\w+ stays? (?:passive|stuck|shut in)\b`,
  String.raw`\bto take (?:the|your|their) (?:pawn|knight|bishop|rook|queen)\b`,
  String.raw`\btakes the (?:open|half-open) [a-h]-file\b`, String.raw`\bsquare (?:no pawn of (?:theirs|yours)|none of (?:their|your) pawns) can (?:cover|attack|chase)\b`,
  String.raw`\breach(?:es)? (?:their|your) camp\b`, String.raw`\bcloser to (?:a queen|promotion)\b`, String.raw`\bis open to attack\b`, String.raw`\bpawn can chase a piece off\b`,
  String.raw`\bkept (?:you|it) (?:on top|level|in it|alive)\b`, String.raw`\bfighting for the cent(?:er|re)\b`, String.raw`\bcomes? out (?:ahead|behind)\b`, String.raw`\bwins material\b`, String.raw`\bno (?:enemy )?pawn(?: of (?:theirs|yours))? can chase\b`,
  String.raw`\b(?:is|are) safe now\b`, String.raw`\bthe guard that holds\b`, String.raw`\bsaves (?:the \w+|it) from (?:your|their|the) \w+`,
  // THE TARGET NAMED FIRST (prod Review 2026-10-28): "adds one guard to their
  // pawn on e5, which your knight on f3 attacks", "steps out of the pawn's
  // reach" — the same consequence as "which attacks your pawn", word order
  // turned round, so the attacker is still named.
  String.raw`\bwhich (?:your|their) \w+(?: on [a-h][1-8])? (?:attacks|hits|pins|threatens)\b`, String.raw`\bout of (?:the|your|their) \w+'s reach\b`,
  // THE PIN'S HOLD, in Learn's rotated stems: "it cannot move until the pin is
  // broken", "would let your bishop take the queen on d8".
  String.raw`\bcannot move until\b`, String.raw`\bwould let (?:your|their) \w+ take (?:the|your|their) \w+`,
  // WHAT A MOVE SAVES, FREES OR DENIES, with what it acts on named (prod Learn
  // 2026-10-29, 13 lines the counter called whyless): "keeps your queen on e5
  // safe", "unpins your pawn on g7", "holding back your f-pawn", "keeping your
  // queen off it", "opens the e-file for the rooks", "could be taken", "loses
  // material", "steps out of the attack". The bare forms stay descriptions
  // (DESCRIPTIONS_NOT_WHY: "opens the e-file.", "unpins.").
  String.raw`\bkeeps (?:your|their) \w+(?: on [a-h][1-8])? (?:safe|guarded|defended)\b`, String.raw`\bunpins (?:your|their) \w+`,
  String.raw`\b(?:holding|holds|hold) back (?:your|their) [\w-]+`, String.raw`\bkeeping (?:your|their) \w+ off\b`,
  String.raw`\bopens the [a-h]-file for (?:the|your|their) \w+`, String.raw`\bcould be taken\b`, String.raw`\b(?:loses|lose) material\b`,
  String.raw`\bsteps? out of the attack\b`,
  String.raw`\blines up an x-ray at (?:your|their) \w+`, String.raw`\bno (?:enemy )?pawn(?: of (?:theirs|yours))? can ever challenge\b`,
  // 🔴 THE COUNTER'S OWN BLIND SPOTS, MEASURED (2026-12-04). Over the 16
  // masterclass main lines the fact pool produced 3,127 facts, 1,079 with no
  // separate proof, and the counter called 464 of those whyless. Reading all
  // 83 distinct sentences: 448 of the 464 STATE their reason and the counter
  // missed it — the sentence was right and the instrument was wrong, which is
  // the most expensive kind of miss, because it reads as the coach being
  // silent and sends the next session rewriting teaching that already works.
  // Only 16 were genuinely bare (`kingInCentre`, fixed at its producer).
  //
  // The proof the gap is a BUG and not a judgement: `whyCount.test.ts` has
  // asserted "a piece at home cannot join the fight" is a why since
  // 2026-10-15, and the app says "can't" — the same sentence, failing on an
  // apostrophe. Every pattern below still requires the consequence to NAME
  // what it acts on, and each one ships with the bare form of its own wording
  // in DESCRIPTIONS_NOT_WHY, so none of them can become a wording reward.
  //
  // A PURPOSE THAT NAMES ITS TARGET: "break with c4 to hit their pawn on b5"
  // (the plan computer's own form — `to (?:stop|keep|…)` above lists neither
  // `hit` nor an object).
  String.raw`\bto (?:hit|trade|chase|kick|undermine|challenge|plug|reach|take) (?:your|their|the|its) \w+`,
  String.raw`\bno pawn of its own in the way\b`,
  // A CONDITION AND ITS CONSEQUENCE, with a noun as the subject: "once their
  // knight moves, the bishop is pinned", "move the knight and the knight is
  // pinned" (`detectLatentDanger`, 15 of 15 — the existing `once (?:it|they|
  // you)` only took a pronoun).
  String.raw`\bonce (?:the|your|their) \w+ (?:moves|steps|goes|leaves|lands)\b`,
  String.raw`\bmove the \w+ and the \w+ is (?:pinned|lost|trapped|taken|loose)\b`,
  // WHAT A PUSH, A TRADE OR A MOVE COSTS: "every push leaves a hole beside
  // it", "move it or trade it and both come loose", "one defender is one
  // capture away from losing it", "only weakens it" (the habit and depth
  // clauses — 113 facts between them).
  String.raw`\bleaves a hole\b`, String.raw`\bcomes? loose\b`, String.raw`\bone capture away from\b`, String.raw`\bonly weakens\b`,
  String.raw`\b(?:cannot|can'?t) join the fight\b`,
  // WHAT A PIECE CANNOT DO, AND WHAT IT GIVES AWAY: "with almost nowhere to
  // go", "give the checking piece away", "shuts in their own bishop on e7",
  // "gives up castling", "squares the other can never contest".
  String.raw`\bnowhere to go\b`, String.raw`\bgives? (?:the|its|their|your) \w+(?: \w+)? away\b`,
  String.raw`\bshuts in (?:your|their|its) own \w+`, String.raw`\bgives? up castling\b`,
  String.raw`\bcan never (?:contest|be (?:won|traded|contested))\b`,
  // WHY A TRADE HELPS THE SIDE THAT IS UP: "trade pieces, keep the pawns, and
  // keep it simple — every trade makes your extra pawn count for more" (the
  // conversion plan; the object is named, so a bare "trade pieces" is not one).
  String.raw`\bmakes (?:your|their|the) [\w -]+ count for more\b`,
  // WHAT AN OUTPOST, AN ISOLANI AND A PASSER ARE WORTH — the plan computer's
  // own consequence forms, each naming what it acts on: "from there it presses
  // on everything around it", "don't drift into the endgame where it's a
  // target", "every trade makes it weaker", "still five pushes from queening"
  // (a count, which the proof rule names as evidence in its own right).
  String.raw`\bfrom there it (?:presses|hits|attacks|covers|controls|dominates)\b`,
  String.raw`\bwhere it'?s a (?:target|weakness|liability)\b`,
  String.raw`\bmakes (?:it|them|your \w+|their \w+) (?:weaker|stronger|worse|better)\b`,
  String.raw`\bpushes from (?:queening|promotion)\b`,
  // 🔴 THE REVIEW WALK'S OWN FORMS (2026-12-04, the second half of the same
  // measurement: 162 kept facts on the Carlsen–Caruana walk, 52 the counter
  // called whyless, and reading every one of them most were these). Each
  // names what it acts on; the bare form of each is a negative control.
  //
  // THE GERUND of a consequence already listed — "taking b4 away from your
  // pieces", "hitting your pawn on c3" beside "takes … away", "hits …".
  String.raw`\b(?:taking|hitting|leaving|giving|costing|freezing|plugging) (?:your|their|the|its|them|you) ?[\w-]*`,
  // WHAT A PIECE IS WORTH, IN SQUARES: "it has one square to go to", "it is
  // stuck on the rim", "reaches only four squares, against eight in the
  // centre", "a knight is worth the squares it reaches".
  String.raw`\bhas (?:one|two|three|only \w+) squares? to go to\b`, String.raw`\bstuck on the rim\b`,
  String.raw`\breaches only \w+ squares?\b`, String.raw`\bworth the squares it reaches\b`,
  // WHAT STANDS IN THE WAY, AND WHAT GUARDS WHAT: "the bishop on c8 and the
  // queen on e8 stand between them", "each one guards the other", "the only
  // piece guarding the pawn on e5".
  String.raw`\bstands? between\b`, String.raw`\beach one guards the other\b`,
  String.raw`\bthe only piece (?:guarding|defending|holding)\b`,
  // THE CONTRAST THAT IS THE REASON: "where h3 would have kept it defended",
  // "Be4 keeps it open", "and this move serves none of it. Be4 does".
  String.raw`\bwhere [\w.…]+ would have (?:kept|left|held|saved)\b`, String.raw`\bserves none of it\b`,
  String.raw`\bkeeps it (?:open|closed|defended|guarded)\b`,
  // WHAT A MOVE CLEARS OR FREES, and the rule a stock phrase carries:
  // "Now it is out of the way, and the pawn is safe there", "a king left in
  // the middle gets caught", "space is a slow, real edge", "a knight on the
  // rim is dim", "grabs space".
  String.raw`\bout of the way\b`, String.raw`\bgets caught the moment\b`, String.raw`\bis a slow, real edge\b`,
  String.raw`\bon the rim is dim\b`, String.raw`\bgrabs space\b`, String.raw`\bstakes? (?:out|a claim)\b`,
  // A COUNT AT A LINE'S END, and a mate said as one word: "three more are a
  // move away", "Three of theirs defend it", "they threaten Qh1, checkmate".
  String.raw`\b(?:are|is) a move away\b`, String.raw`\b\w+ of theirs defend\b`, String.raw`\bcheckmate\b`,
  // WHAT A PLAN WAS FOR, once it has landed: "That was your plan: getting the
  // bishop to h4, by way of g5".
  String.raw`\bthat was your plan\b`, String.raw`\bcan (?:go|come) after it\b`,
  String.raw`\bkeep (?:it|them) that way\b`, String.raw`\bcan keep working on\b`,
  // WHAT THE POSITION BECOMES: "expect opposite-side castling, which makes it
  // a race of pawn storms" — the kind of game it turns into is the reason the
  // statistic is worth saying.
  String.raw`\bwhich makes it a\b`,
].join('|'), 'i');

/** NOT TEACHING — greetings, the game's setup, whose move it is, the game
 *  intro. These are not measured: forcing a why onto "e4 — your move" makes
 *  filler. Opening names and book departures ARE teaching and are measured. */
const NOT_TEACHING = [
  /^(what are you working on|what's it going to be|good to see you|none of your games|want to )/i,
  /^you're (white|black) — play /i,
  /^[a-h1-8nbrqkox+#=-]+ — your move\.?$/i,
  // The game intro names the opening by who owns it ("in the Vienna") or who
  // faced it ("against the Najdorf") — or no opening at all; every form is setup.
  /^here's your game\b/i,
  /^(ready when you are|let's get to work)\b/i,
  // The move's own announcement and the session/drill prompts (2026-10-14):
  // "Check." says what their move was; "Back at the board…" and "Find their
  // targets — tap each one." ask the student to act. None is a lesson.
  /^check(mate)?[.!]?$/i,
  /^back at the board\b/i,
  /^find their targets\b/i,
  /^(find|tap) (every|each|your|the) /i,
  // The same prompt opened by its question ("Are you safe? Find each of your
  // pieces that is in danger.") and the session menu ("Your games are mapped.
  // … Want a lesson on one of them?") — both ask the student to act or choose.
  /^[^.!?]*\? (?:find|tap) (?:every|each|your|the) /i,
  /^your games are mapped\b/i,
  // A played-out line's opponent steps announce the move, like "e4 — your
  // move": "They answer Nf3." is the line, not a lesson.
  /^They (?:answer|take back with) [^.]+\.$/i,
  /^Here's the stronger line — [^.]+\.$/i,
  /\b(?:tap|find) (?:every|each) square it can go to\b/i,
  // A question on its own line is the first half of a question-and-answer
  // pair ("So what is the answer?" ‖ "Move it — …"); the answer is measured.
  /^[^.!]*\?$/,
  // The focus's fixed line before every game (§ LEARN FOCUS) is setup, like
  // the game intro — a fixed phrase on purpose, never a lesson.
  /^today's focus is /i,
];
export function isTeachingLine(t) { return !NOT_TEACHING.some((re) => re.test(String(t).trim())); }

/** Split a spoken line into sentences. */
function sentences(t) {
  return String(t).split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 3);
}

/** The share of teaching lines that must carry a why — a FLOOR, a regression
 *  alarm, not the goal (David 2026-10-14: "I like both plans" — 90% chased
 *  wording; the measures below chase teaching). */
export const WHY_SHARE_BAR = 0.8;

/** A sentence reduced to its FORMULA: pieces, squares, moves and seats
 *  blanked, so "your knight on d4 is attacked and nothing's defending it" and
 *  "your rook on h8 is attacked…" read as one template. */
function formulaOf(sentence) {
  return String(sentence).toLowerCase()
    .replace(/\b(?:your|their|the)\b/g, 'W')
    .replace(/\b(?:pawn|knight|bishop|rook|queen|king|piece)s?\b/g, 'P')
    .replace(/\b[a-h][1-8]\b/g, 'SQ')
    .replace(/\b[a-h]-(?:pawn|file)\b/g, 'F')
    .replace(/\b(?:one|two|three|four|five|six|seven|eight|\d+)\b/g, 'N')
    .replace(/\s+/g, ' ').trim();
}

/** REASON VARIETY: templates said more than `max` times in one game. Only
 *  sentences of six words or more — "Check." is not a formula. */
export function formulaRepeats(lines, max = 2) {
  const n = new Map();
  for (const t of lines) for (const sen of sentences(t)) {
    if (sen.split(/\s+/).length < 6) continue;
    const f = formulaOf(sen);
    n.set(f, (n.get(f) ?? 0) + 1);
  }
  return [...n.entries()].filter(([, c]) => c > max).map(([f, c]) => ({ formula: f, count: c }));
}

/** TURN LENGTH — an AVERAGE, never a limit (David 2026-10-15: "No hard word
 *  count caps. Set the cap as an average, not a hard limit"). A critical move
 *  may run long; the game as a whole may not — a 100-word turn needs a
 *  60-word one beside it. Counted on the spoken text the listener captured.
 *  Review only: Learn has no bar on how much it says, it adapts to the
 *  student and the audits report its length (David 2026-11-07). */
export const REVIEW_TURN_WORDS_MAX = 100;
export function turnLength(lines) {
  // TEACHING turns only — "e4 — your move", greetings and setup are 3–10
  // words each and would drag the average down until any game passed.
  const counts = lines.map(String).filter(isTeachingLine).map((t) => t.split(/\s+/).filter(Boolean).length).filter((n) => n > 0);
  const avg = counts.length ? counts.reduce((a, b) => a + b, 0) / counts.length : 0;
  return { turns: counts.length, avg, longest: counts.length ? Math.max(...counts) : 0 };
}

/** Does this sentence state a reason or consequence? */
export function isWhy(sentence) { return WHY.test(String(sentence)); }

/** The why tally over a tape. `studentMoves` is the denominator for "per move". */
export function whyTally(lines, studentMoves) {
  const ls = lines.map(String).filter((t) => t.trim().length > 0 && isTeachingLine(t));
  const withWhy = ls.filter((t) => sentences(t).some(isWhy));
  const whySentences = ls.flatMap(sentences).filter(isWhy).length;
  const share = ls.length ? withWhy.length / ls.length : 0;
  const perMove = studentMoves > 0 ? whySentences / studentMoves : 0;
  return {
    lines: ls.length, withWhy: withWhy.length, share, whySentences, perMove,
    whyless: ls.filter((t) => !sentences(t).some(isWhy)),
    // PREVALENT: the share FLOOR above. NUMEROUS: at least one why per student move.
    prevalent: share >= WHY_SHARE_BAR, numerous: perMove >= 1,
  };
}

// ── PLAN TEACHING (David 2026-10-15: "We need to be able to tell why the
// computer picked which plan" … "teach the user how to think for themselves").
// Every plan stated carries why it was chosen; the method (the three
// questions) is asked once a game. Counted across the tape: on Learn the think
// pause splits a question from its answer into two spoken lines.
const PLAN_STATED = /\bthe plan (?:from here is|changes here)\b|\bThe new plan is\b/i;
const PLAN_WHY = /\bWhy this one\b|\bWhy it matters\b|\bso it comes before\b|\bWhy in that order\?|\bWhy that (?:target|piece)\?/i;
const PLAN_METHOD = /\bHow do you find a plan\?/;
const PLAN_STEP = /\bwas (?:a step of the plan|the plan at work)\b/;
// A passed pawn to run or extra material to convert outranks the three
// questions, so the method is not asked before them (`planThread.methodOwns`).
const PLAN_WITHOUT_METHOD = /\bpassed pawn\b|\bpromoting\b|\bconvert your extra material\b/i;
export function planTally(lines) {
  const ls = lines.map(String);
  const statedLines = ls.filter((t) => PLAN_STATED.test(t));
  const stated = statedLines.length;
  const methodOwed = statedLines.filter((t) => !PLAN_WITHOUT_METHOD.test(t)).length;
  const why = ls.filter((t) => PLAN_WHY.test(t)).length;
  const method = ls.filter((t) => PLAN_METHOD.test(t)).length;
  const steps = ls.filter((t) => PLAN_STEP.test(t)).length;
  return { stated, methodOwed, why, method, steps, everyPlanHasWhy: why >= stated, methodAsked: methodOwed === 0 || method >= 1 };
}
