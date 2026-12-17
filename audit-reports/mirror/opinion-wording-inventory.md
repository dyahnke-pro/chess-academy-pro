# Opinion wording in the coach's computers — inventory (Builder 28, 2026-12-17 UTC)

Test: docs/danya-build/OPINION-TEST.md. David 2026-12-16 7:41 PM CT: no opinion is said, in either
direction; a sentence keeps its checkable half only. Line numbers are on base `4f2666a0` (+ the
danya-build-r1 video-4 merge for the last block). "Done" = removed at the source in `danya-build28`.

## Removed (52 wordings in 8 files)

| file:line | opinion wording | why opinion | checkable half kept |
|---|---|---|---|
| teachingSentence.ts:408 (speculative) | "…keeps it simpler" | taste | the engine prefers X |
| teachingSentence.ts:1267-1269 (convert habit, 3 stems) | "simplest wins", "let the flashy line go", "do not hunt for the brilliancy", "keeps it simple", "spectacular try is where won games get thrown away" | style / maxim | look for the material-winning move first, bring the pieces in |
| teachingSentence.ts:2943 (standing, pleasant tier) | "a very pleasant position" | feeling | "clearly better" (the tier's eval band) |
| teachingSentence.ts:2971-2972 (verdict practical) | "a good practical move", "a sound practical choice" | practicality | keeps the game where it was / holds the score; engine prefers X by N |
| teachingSentence.ts:2978 (verdict simplest) | "but it is the simplest" | taste | the capture keeps the game won (spoken v2 #126, v3) |
| teachingSentence.ts:2981, 2988, 2989 (clear-best/good castle, develop) | "the natural move", "the natural, best move", "Castling is the natural move here" | human practicality | the best move here / castles and gets the king safe |
| teachingSentence.ts:3216 (plan-held) | "A move made with one plan in mind does not bind you to it: the plan can change with the reply." | maxim, no board content | Ng1 made f4 possible, h4 first, the break still there |
| teachingSentence.ts:3312 (practical-move) | "a fair plan" (also the v4 "worth the small loosening" form) | judgement | what the move does + engine price; the loosening named as a fact |
| teachingSentence.ts:4669-4673 (ahead-check, 2 shapes) | "the simple, sound move is enough", "before anything sharp", "this is when players relax", "where most players slip, so before you relax", "you need sound moves, not brilliant calculation" | feelings / practicality | ask what is loose and what they threaten; nothing of yours is loose / X is loose |
| teachingSentence.ts:4731 (grab-or-simple) | "the play gets sharp", "keeps it simple", "in a fast game, one pawn is not always worth the complications" | style / practicality | the grab, its engine rate, where the piece stands, what the alternative gives up |
| teachingSentence.ts:4736-4737 (plain-move) | "the plain move… looks more spectacular… the simple move is enough", "No need for fireworks… beats a spectacular one" | taste / maxim | the engine rates the flashy try N worse |
| teachingSentence.ts:4744-4745 (looks-scary) | "looks under fire… not by how it looks", "it looks scary… before you panic" | feeling | count the concrete threats (method habit naming a board check): the engine's verdict |
| teachingSentence.ts:4778-4779 (think-budget) | "pick the safest, simplest one rather than calculating the sharpest", "a complicated position, worth a long think before you commit" | practicality | the moves that keep it; the capture count |
| teachingSentence.ts:4798 (punish-many) | "choose the one you can calculate to the end" | practicality (v1 key) | both punish, the strongest named |
| teachingSentence.ts:4808 (break-too-soon) | "A good idea still has to be timed." | maxim (v1 key) | the engine's order and the price |
| teachingSentence.ts:4811 (attacker-traded) | "Each attacker traded makes the defence easier." | maxim (v1 key) | the trade line and what the bishop aimed at |
| teachingSentence.ts:4819 (won-not-simple) | "Practically it is far from simple." | difficulty | only X keeps the win; the price of the next move |
| teachingSentence.ts:4842 (quiet) | "Learn to play boards like this — the sharp ones build on them." | maxim | no capture wins anything; plans and placement |
| teachingSentence.ts:4986-4988 (autopilot, 2 stems) | "looks natural… not the first one that comes to mind", "the autopilot move… Unless time is short, always look for the strongest move." | mindset (v2 key #132) | the move gives up N: X was stronger |
| teachingSentence.ts:5068-5069 (promote, played) | "the simple way… players with a big lead often lose track of the simple win", "keeps it simple… hard to convert because players forget the simple way" | maxim / practicality | the lead and the pawn turning it into a queen |
| teachingSentence.ts:5143 (hit-piece forward) | "Never take it for granted that a knight that is hit has to go back" | maxim (v1 key) | Nf4 moves the knight forward and holds as well |
| teachingSentence.ts:5237 (fewer tricky lines) | "a sharp line to know by heart", "fewer tricky lines to learn" | difficulty (v3 key #2) | masters answer Ng5 hitting f7 twice; …Bc5 gives no forcing answer |
| teachingSentence.ts:5288-5299 (practical read, 6 stems) | "in practice it is far from simple", "not easy", "in practice this is dangerous", "a hard position to play at the board", "easy to miss", "hard to find" | difficulty for humans | only X keeps it + the measured miss rate at the rating (data) |
| teachingSentence.ts:5362-5363 (check block) | "looks scary but is a paper tiger", "No need to fear" | feeling | it is a check and the block answers it, nothing left loose |
| teachingSentence.ts:5459 (trade when up) | "simplify rather than risk it" | risk | the even trade (and queens off) |
| teachingSentence.ts:5471-5472 (develop over grab) | "keeps it simple", "nothing to work out yet", "nothing to calculate yet" | practicality (v3 key #21) | …Nxd4 is just as good and the pawn is still there after their reply |
| teachingSentence.ts:6098-6104 (ahead by pawns) | "no need to complicate it", "no need for anything fancy", "job is simple play", "A pawn won is no time to relax" | style / feeling (v3 key #55) | the pawn count, finish development / trade toward the ending |
| teachingSentence.ts:6115-6127 (far ahead, convert) | "takes the risk out", "easier than taking new risks", the won-ending slip lines ("on paper the rest is easy… skill of its own… many players do not know how") | risk / practicality | trade pieces or attack; which pieces to trade |
| teachingSentence.ts:6333-6339 (gambit) | "keep the play sharp", "has a shelf life, so use it", "aim for sharp play" | style (v2 key #15) | develop fast; the compensation lasts until they finish developing |
| teachingSentence.ts:6345-6346 (queens off early) | "a quiet position it did not want", "good for a player who wanted calm, uncomfortable for one who…" | taste / player's wishes | the queens are off by move N |
| teachingSentence.ts:6354-6355 (slow setup) | "patience pays", "no hurry; develop calmly" | mindset | no quick win on offer, no pawn can take anything, pieces to bring out |
| teachingSentence.ts:7520 (empty threat) | "it is not a scary threat" | feeling | X meets it and the score stays |
| teachingSentence.ts:3747 (check-taken try) | "looks dangerous, but" | impression (v1 key ×2) | "is a check, but X just takes the queen" |
| namedStructure.ts:225 | "so theirs is the easier plan for now: what counts is whose plan can be carried out, not who has more space" | maxim | their break can be played, your c5 cannot |
| reviewMoveTeaching.ts:853 | "a highway straight into their position" | metaphor/taste (v3 key ×2) | takes the open e-file |
| principleVoice.ts:568, 678-680 | "An open file is a highway", "rushed", "keeps it simple", "Convert with patience", "the calm move", "needs care, not haste" | metaphor / mindset | puts a rook on the open file first; the move throws away N; X holds / kept it |
| conceptEngine.ts:843-844 | "is a highway", "cramps the enemy" | metaphor | hits pawns from behind; rooks reach the enemy camp |
| reviewConcepts.ts:376-377 | "highway", "Open files belong to rooks. This is how they get into the game.", "your own rooks stay passive" | metaphor / maxim | the one open file into their position; contest the file |
| moveOrder.ts:466-469 (from the v4 merge) | "the order is what decides", "the idea is sound; the timing is what decides" | maxim (coordinator) | the order and its engine price |
| teachingSentence.ts renderMoveOrder (v4 merge) | "The idea was right; the timing decides." | maxim | the line played right away and what it loses |
| teachingSentence.ts practical-stop (v4 merge, 2 stems) | "an unpleasant one to face", "looks modest… annoying to meet" | feeling | what it stops and the engine price |

## Reviewed and kept (checkable, or a method habit that names a board check)
- "so the pin is no worry" (teachingSentence pin kick): the reason is the board fact (the pawn hits the bishop, it must trade or go back); "no worry" there states that verdict. Kept; borderline.
- "Spot the undefended pieces first… A capture that uncovers an x-ray is always worth calculating… Work it out to the end" (x-ray scan): a method habit naming a board check (OPINION-TEST keeps these).
- "go through each one for its tactics before you choose" (think-budget captures, v4): method habit naming a board check.
- "A piece that has to go spends itself on the way, and the engine rates that about a pawn above any retreat": the engine read carries it.
- "King and queen on one line is always a tactical danger: a pin or a skewer along it": geometry.
- "Their attacking chances are greater than yours: three of their pieces…": counted.

## Seen and NOT changed this pass (open — strict reading says opinion; not spoken on videos 1-3)
- teachingSentence.ts:1599-1765 situation strategy lines ("keep it messy", "keep it complicated", "trade down and keep it simple", "defend calmly", "always give their king somewhere to go") — a strategy-advice table, not on the mirrored videos.
- teachingSentence.ts:4863-4866 opening character ("sound base to learn", "risks are few", "double-edged") — opening character, its own map (setAsideBy opinion).
- teachingSentence.ts:5570-5574 clock lines ("play fast", "keep it simple", "keep the position complicated and make them find moves") — clock practicality.
- teachingSentence.ts:2985-2986 retreat/again ("A retreat is not a bad move by itself", "a lost move matters little when nothing can punish it") — maxim halves beside a checkable verdict.
- teachingSentence.ts:4776 "A pawn on the rim is a fair price for holding the centre"; 4840 "a stock move with no bite… the move with a point"; 4922 "Look twice at a move that seems impossible: the plain capture is often the trap"; 4774 "the sharpest answer… Dodging the main line…"; 4900 "a pattern that wins a lot of games in practice" (data-backed); 4702 "trusting judgement over calculation"; 2939-2942 standing ("crushing… not much to discuss", "driver's seat").
- groundedAnswer.ts:1579 'Well ahead — take the simplest road home.'; exchangeIdeas.ts:583 "X is the simplest"; methodBeat.ts:400 "is the natural move"; moveInsight.ts:695 "the autopilot move"; safetyHabits autopilotGuard wording; queenVsPawn "stalemate is no worry" (checkable: pawns can move).
- coachPrompts.ts (LLM example prose), thinking lessons, fundamentalLessons.ts (hand-written lesson text, out of scope like src/data/lessons).

## Restored beside its reason, David 2026-12-17
David 9:57 AM CT: "i want to have some opinion in my app! i regret removing as much as we did." Rule: an
opinion may be said when it rides WITH its checkable reason, never instead of it, and never false on the board.
Opinion ideas still do not count in the mirror percentage.

Done on branch `danya-finish` by reversing the source edits of `6815f213` and the three v4-merge removals of
`76faba4f`, keeping every later change to the same sentences (the centre-grab verdict, the captures band of
think-budget, the loosening named in the practical-move plan). Every one of the 52 removals had its checkable half
in the same sentence or the sentence before it, so none stands alone as the reason; all 52 are back, with their
original rotations (`rotateStem`, keyed on the board, where the source had two or three stems):

| wording restored | rides with |
|---|---|
| "keeps it simpler" (speculative) | after the best defence the attack doesn't cover the material |
| convert habit 3 stems ("simplest wins…", "do not hunt for the brilliancy…", "keeps it simple… the spectacular try…") | win material first, bring every piece in |
| "a very pleasant position" | nothing of yours is under fire (the pleasant tier is the eval band) |
| "a good practical move" / "a sound practical choice" | the game stays where it was; the engine prefers X by N |
| "but it is the simplest" | the capture keeps the game won |
| "the natural move" / "the natural, best move" / "Castling is the natural move here" | the best move here; gets the king safe |
| "A move made with one plan in mind does not bind you to it…" | the held break and the move that comes first |
| "a fair plan" (+ "worth the small loosening") | what the move does, the loosening square, the engine price |
| ahead-check: "the simple, sound move is enough", "before anything sharp", "this is when players relax", "where most players slip", "sound moves, not brilliant calculation" | nothing loose / X is loose; ask what is loose and what they threaten |
| grab-or-simple: "the play gets sharp", "keeps it simple", "in a fast game…" | the grab's engine rate, the piece's square, the alternative's price |
| plain-move: "looks more spectacular… the simple move is enough", "No need for fireworks…" | the flashy try is N worse |
| looks-scary: "looks under fire… not by how it looks", "looks scary… before you panic" | count the concrete threats: the engine's verdict |
| think-budget: "pick the safest, simplest one…", "a complicated position, worth a long think…" | the moves that keep it; the capture count |
| punish-many: "choose the one you can calculate to the end" | both punish, the strongest named |
| break-too-soon: "A good idea still has to be timed." | the engine's order and the price |
| attacker-traded: "Each attacker traded makes the defence easier." | the trade line and the square the piece aimed at |
| won-not-simple: "Practically it is far from simple." | only X keeps the win; the next move's price |
| quiet: "Learn to play boards like this — the sharp ones build on them." | no capture wins anything |
| autopilot 2 stems | X was stronger by N |
| promote 2 stems ("the simple way…", "keeps it simple…") | the lead and the pawn that queens |
| hit-piece forward: "Never take it for granted…" | the forward move holds as well |
| "a sharp line to know by heart" / "fewer tricky lines to learn" | masters answer Ng5 hitting f7 twice; …Bc5 gives no forcing answer |
| practical read 6 stems ("far from simple", "not easy", "dangerous", "hard to play", "easy to miss", "hard to find") | only X keeps it + the measured miss rate |
| check block: "a paper tiger", "No need to fear" | the block answers the check, nothing loose |
| "simplify rather than risk it" | the even trade (queens off) |
| develop over grab: "keeps it simple… nothing to work out / calculate yet" | …Nxd4 is just as good and the pawn is still there |
| ahead by pawns: "no need to complicate it", "no need for anything fancy", "job is simple play", "no time to relax" | the pawn count, the tally, the plan home |
| far ahead convert: "takes the risk out", "easier than taking new risks", the won-ending slip lines | trade pieces or attack; which pieces |
| gambit: "keep the play sharp", "shelf life", "aim for sharp play" | develop fast; the compensation lasts until they develop |
| queens off early: "a quiet position it did not want", "good for a player who wanted calm…" | the queens are off by move N |
| slow setup: "patience pays", "no hurry; develop calmly" | no quick win, no pawn takes anything, pieces to bring out |
| "it is not a scary threat" | X meets it and the score stays |
| "looks dangerous, but" (check-taken try) | X just takes the queen |
| namedStructure "theirs is the easier plan for now: what counts is…" | their break can be played, yours cannot |
| "a highway straight into their position" (reviewMoveTeaching) | takes the open e-file |
| principleVoice "An open file is a highway", "rushed", "keeps it simple", "Convert with patience", "the calm move", "needs care, not haste" | the rook on the open file; the move throws away N; X holds |
| conceptEngine "is a highway", "cramps the enemy" | hits pawns from behind; rooks reach the enemy camp |
| reviewConcepts "highway", "Open files belong to rooks…", "your own rooks stay passive" | the one open file into their position; contest it |
| moveOrder "the order is what decides" / "the idea is sound; the timing is what decides" | the order and its engine price (said only where the swap costs under 1.5 pawns, evaluation only) |
| renderMoveOrder "The idea was right; the timing decides." | the line played right away and what it loses |
| practical-stop "a plain move, but an unpleasant one to face" / "looks modest… annoying to meet" | what it stops and the engine price |

Re-removed after the coordinator's check (10:30 AM CT: restore only where the opinion rides beside its checkable
reason IN THE SAME SENTENCE). These are whole sentences with no board fact of their own, so they stay out:
- "A move made with one plan in mind does not bind you to it: the plan can change with the reply." (plan-held)
- "Learn to play boards like this — the sharp ones build on them." (quiet)
- "A good idea still has to be timed." (break-too-soon)
- "Each attacker traded makes the defence easier." (attacker-traded)
- "Practically it is far from simple." (won-not-simple)
- "With a lead like this you need sound moves, not brilliant calculation." (ahead-check)
- "When you are winning, the simple move is enough." / "A plain move that gets the job done beats a spectacular one." (plain-move)
- "Look for the strongest move every time, not the first one that comes to mind — unless the clock is short." / "Unless time is short, always look for the strongest move." (autopilot; the "looks natural" / "the autopilot move" lead-ins stay)
- "Far ahead, use your pawns — players with a big lead often lose track of the simple win." / "A big lead is often hard to convert because players forget the simple way to win." (promote; "the simple way" / "keeps it simple" lead-ins stay)
- "Both moves belong in the plan; the order is what decides." / "The idea is sound; the timing is what decides." (moveOrder) and "The idea was right; the timing decides." (renderMoveOrder)
- "The compensation has a shelf life, so use it before they catch up." (gambit, stem 1; stem 2's "that has a shelf life: once your pieces are out, the extra material simply counts" stays — the fact rides with it)
- "A side that wanted an attack, a gambit player above all, is left in a quiet position it did not want." (queens off early, stem 1)
- the won-ending slip lines ("On paper the rest is easy… skill of its own…", "The rest looks easy, yet…") (far ahead convert)
- "A pawn won is no time to relax: keep checking each move before playing it." (ahead by pawns)
- "The spectacular try is where won games get thrown away." (convert habit, stem 3)
- "Open files belong to rooks. This is how they get into the game." (reviewConcepts)
The same sentences are stripped from the key texts of all six videos (mirror--<video>.json).
Keys of videos 1–3: the judged mirror files (`mirror--<video>.json`) take back the texts `fe66814a` changed
(24 + 5 + 7 ideas, incl. the three opinion ideas #241 #334 of video 1 and #155 of video 2, keyed again; they
still do not count), and the entries are regenerated (`mirror-key-entries.py`). Tests back to their opinion
words: planIdeas.loosens, moveOrder.timing; habitMoments.wonMany.b1 passes as written.
