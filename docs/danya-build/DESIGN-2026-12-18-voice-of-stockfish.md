# The voice of Stockfish — design conversation, 2026-12-18 (8:49–10:01 PM CT)

David and Claude, after the day's build. Saved at David's request ("i want this entire conversation saved to reference later"). David's words are quoted; everything else is the design as agreed. The build plan that implements it is the "Next build" section of `README.md`.

## How it started — two Danya videos
- "Dealing With Annoying Pieces | Sicilian | Sensei Speedrun" (TGXiOtbbDLE). David: "In the first two minutes you can see how Danya interprets opening theory." … "he deduces what his opponent was trying to set up and all of his moves developed in a way that blocked white's main push in the center." This video's transcript was never pulled (it is on `danya-missing-transcripts.txt` in Drive); YouTube blocks this server, so it needs David's Mac.
- "Finding Powerful Squares!! | Rossolimo, Sicilian Defense | Top Theory Speedrun" (PACqm__Sne8). We have it: transcript in Drive (`danya-speedrun/PACqm__Sne8.en.vtt`), 96 tagged ideas on the build machine.

What the first 5 minutes of PACqm__Sne8 show (reference only, never quoted into the app):
1. He names the opening and gives it a character (the Rossolimo as the Ruy Lopez against the Sicilian; positional; often played at club level without knowing why).
2. Moves chosen for consistency with your system (…g6 for accelerated-Dragon players).
3. A principle, then the concrete reasons (capture away from the centre → the bishop's diagonal, the queen's d-file).
4. He predicts the opponent's typical idea and judges it (h3 to stop …Bg4; the pin isn't needed).
5. The plan before the moves (clamp the centre; pawn and bishop as one unit on d4/f4; …e5 in mind).
6. Move order as if-then (…Nf6 first; if Be3, the knight drops to d7 to hold c5 and back …e5).
7. He coaches the thinking itself ("you should immediately notice", "keep this move in mind").

David: **"he tells a story"** — and later: **"he also works out the roz in his head … you can see how he calculates out the openings."** The theory is reasoned from the board, not recited.

## The decisions, in order

**1. The story.** A goal set up early and paid off later; every move between is a step toward it (setting → goal → the opponent's counter → the steps → the payoff). Our coach gives each move its own true reason; the missing layer is the goal that lives across moves.

**2. The goal adapts.** David: "as the goal shifts so does the plan and piece placement. this is how people play. we just need to identify the goal and continue the story with it. chess is an adaptable game, our code needs to adapt with it. we can calculate goals from stockfish." The goal is read from what the engine's top lines AGREE on (the break played, the square reached, the target hit, the king attacked); no agreement → no goal. A shift counts when two reads in a row or most top lines show it, and it is told as the next beat with its cause from the board.

**3. Every judgment checks against Stockfish.** Descriptions (isolated pawn, open file, a pin) are board-true; judgments (weak, trapped, well placed, stops their plan, why a move is good) are spoken only when the position's one shared engine read confirms them. Point the existing board computers along the engine's lines instead of only at the board.

**4. The voice of Stockfish.** David: "you are noticing that the stockfish plan is our story line right" … "the voice of stockfish". The engine decides what happens, the computers name it, the user's moves are what the story is about. Only what the computers can name in players' words is told.

**5. The story is walked, not told.** David: "we do not speak the story for them. we wait for them to walk the path and then guide them how to find the storyline again when they lose it." Before a move (after the opening) the only words are the persona's process question at a real decision and the focus's ask; when a move leaves the plot, the ladder guides them back (what the move changed, the question that finds the thread — never the move). Review tells the whole story after the game; lessons/Watch tell it because the user asked.

**6. The opening story IS told before moves — as reasoning.** David: "i want to tell a story in the opening. that requires talking before moves." In the opening the coach thinks out loud the reasoning that finds each move, computed from the position and checked against the engine; the database and master games only confirm it lands on real theory. Tactics and only-moves are still left to find. (This changes two locked rules when built: "Learn names no move unasked" and "Learn says opening theory on a slip" — CLAUDE.md updates with the build.)

**7. The middlegame story is the pawn break.** David: "most of the time in the middle game it revolves around a pawn break" … "that is def a story topic." Each side's break, its steps, the race, the moves that stop the other's. No break available → the piece route toward one, or the attack on the king.

**8. The target, computed from Stockfish.** Walk the top lines; track where attackers keep rising, where pieces converge and settle, the king zone; the target is what the lines win or tie the defenders to; keep only what the lines agree on; prove it by letting the defender cover it once more and re-reading (the advantage shrinks → it was the reason); name it with existing computers; both sides' targets.

**9. The pressure sensor.** David: "we need a pressure sensor that can see the entire grid" … "the more pieces whose paths intersect or end the higher the pressure" … "pins need to be accounted for" … "pins are part of the story." One shared 64-square map per position: paths ending on a square (full weight), running through it (x-ray/battery), reaching it in one or two moves (less); cheaper pieces count more; netted per side; settled by the exchange count, not the raw count. Pins: pinned to the king → off-line paths count zero (it still gives check); pinned to a bigger piece → its paths cost what it would lose; the pinner's path runs through to the piece behind; a piece tied to a square counts like a pin; a path counts only if the piece can use it. A pin has its own arc: set up → built on → paid off or escaped (and the pin prevented, e.g. h3 against …Bg4).

**10. Each opening has its own pressure points.** David: "each opening has its own pressure points" … "oh my god what a brilliant observation!!" Computed by averaging the map over the master games at the opening's settled position (Sicilian d4/d5, Rossolimo d4/e5, Italian f7/d4, French chain base/e5, KID e5 then the kingside). The coach frames the opening by them and reasons each move by what it does to them.

**11. Endgames have pressure points too.** David: "pressure points within different end games." Pawn endings: key squares, opposition; rook endings: the seventh rank, behind the passer, the cut-off line; minor pieces: the blockade square, the bishop's colour complex; queen endings: the checking squares. Kings weigh heavily; ≤7 pieces the tablebase gives the exact answer, larger endings the engine's lines and master endings. One thread from the opening's pressure point to the ending's key square.

**12. Real time, and the blind spot.** David: "the coach can speak to their games in real time" … "like last week you played this opening and lost pressure on the same square you're about to lose it on again against me" … "if they keep losing from the same pressure then they have a blind spot and it needs to be pointed out. while keeping it in the confines of the story. we dont say it all the time. but its unique and shows the coach is actively involved in your history." Then: "i dont like that it cant happen each game. what if its needed. we should be teaching something each game." And: "it needs to relate to the story."
- Fires only when the story reaches it — this game's goal, target or break is that same pressure point (not whenever the square is attacked).
- Only on a real repeat in the user's own games; concrete (that game, that square); before the move as a cue that names no move.
- Every game the plot leads there; fades by the hold rate (red: the full line with the past game; amber: a short cue; green: silent). When they hold it, the coach says so.
- Replaces the 2026-10-28 "the record is never read back" rule, narrowly (generic recall stays out) — CLAUDE.md and the `coachNoRecall` gate change with the build.
- David: "this is where human like conditions should come into play" → "we already have this built. its tied to the record. but it needs to relate to the story." The story's beats go through the ONE door like every line, so the existing record-tied conditions (hold-rate fade, importance/contested, need, say-once, clock and streak reads, what else is live) decide when each beat speaks; those conditions read the story.

**13. The rematch.** David: "it would be cool if the coach would play a game the user played recently. like the same opening he lost, if they fall into the same position the coach could have a cool teaching moment." → "point out the fact he had this same position against x last week" → "we could do both. maybe offer in the opening statement picker. or if they asked for something specific like that."
- In Learn, when a recent loss still needs work, the coach plays the past opponent's moves while the user repeats theirs; any other move → normal play, the story goes on.
- When the position returns (matched by position): "you had this exact position against <opponent> last week" — inside the story, asking for the plan, naming no move. Found → the payoff; missed → the ladder with that game as the reference.
- Also offered at the start of Learn, and started on request ("replay my game against X").
- Strength stays the game's one number; Play stays silent.

**14. The personal lesson is played.** David: "can the coach give a personal lesson" → (Custom Lesson exists: weaknesses from the record → concept → drills of their own positions) → "i would prefer getting to the pressure points from playing openings, real games, maybe some positions could be set up, maybe mid opening? the coach could auto play a couple of moves to set up the opening that it will teach from" … "i like that last idea a lot" … "and it teaches about the pressure points within an opening and middle game. it could also then teach end game techniques."
- The coach auto-plays the opening up to a mid-opening position a few moves before the pressure point is decided, thinking out loud (the story set up, the pressure points named), then hands the board over; the user plays it out against the coach.
- The start comes from the user's own lost game (the move before they lost the square) or the master games' settled position; it moves earlier as the hold rate improves.
- One story through all three phases: opening pressure points → middlegame break and target → the endgame technique the structure leads to. Endgame lessons set up the same way, from the user's misplayed ending or a real master game of the same variation carried into its ending (never an invented ending).
- The rematch is the lesson's natural end; drills stay available, not the default.

**Guided lessons in the app today:** Learn with Coach walkthroughs ("teach me X"), the Openings pages (Watch/Learn/Practice/Play per variation, plans, traps), Kids' Guided Games, Custom Lesson. Held from release since 2026-11-06: the Campaign, the Coaches Library, "Learn how to think".

## Research on pressure points (2026-12-18, web)
"Pressure point" is not the standard term; the literature says key squares, strong points, control.
- Strategy weighs control of key squares and groups of squares alongside material, structure and king safety (Wikipedia, Chess strategy).
- Key squares shift as they are won or given up; teaching key squares makes the moves logical (chess.com forum, "The theory of key squares").
- A Lichess control heat map (jk_182, "Quantifying the Control over Squares"): pinned pieces don't count; to occupy a square you need one more attacker than the defender has; control split into offensive and defensive; the discussion splits control into immediate, current influence (by piece activity) and potential (future reach) — our path weights.
- Classical patterns to recognise by name: Nimzowitsch's overprotection; the blockade square in front of a passer (a knight's home); the promotion square and key squares in endings; f2/f7 in the opening; the squares around the king.
- Reference to check our patterns: Neil McDonald's book on pressure play (New in Chess).
- Caution: mostly blogs/forums; the ideas are classical, but our weights come from testing on real games.

## Open items from this conversation
- Pull the ~100 missing Danya transcripts (incl. TGXiOtbbDLE) through David's Mac.
- The completeness check (the list of needed computers is not proven complete) — after the usage reset or on next month's API credits.
- Build order: the pressure sensor → judgments checked against the engine → the goal/target from the engine's lines → the story (opening reasoning, middlegame break, endgame) → the blind spot and the rematch → the played personal lesson. Ship-check green on `danya-finish` first.

## Added 10:04–10:05 PM — key squares on the board
David: "we could have the coach light up the key squares during a game" … "it can pause and ask the user what the key square is, or tell it if they start walking away from the idea/story. maybe play a game with key squares always highlighted. that might be really nice for some beginners."
- A lit square is a hint, so a move to it counts as prompted (neither way on the record), and a chance the focus poses is never lit before the move.
- Opening: the pressure squares light as the coach names them. After the opening: only the story's target, once, when it becomes the target; the square they lose lights after the miss. Fades by hold rate (grey/red on, amber a flash, green none). Play stays dark.
- The pause-and-ask ("what's the key square here?") is its own recorded skill — recognising key squares — answered before any light shows; spaced like the focus's asks, never on a move where a tactic is the question.
- Walking away from the story → the ladder names the square after the move.
- A training-wheels game with the key squares always lit, for beginners: chosen by the student or offered from an empty/red record; its moves are prompted, so the lights fade out game by game as the asked-question record turns green.
- David 10:06 PM: "that would be a good drill! click on the key square." — A key-square drill: a real position, tap the key square. Positions come from the student's own games first (the move before they lost the square), then master games at an opening's settled position. Only positions where the engine's lines clearly agree on the square (an ambiguous board is never asked); any square in the agreed set is right. After the tap the coach shows why — the paths and pins on it, and the line that wins or loses it. Answers feed the same recognition row as the in-game ask.
- David 10:07 PM: "it could ask the user to do that mid game." — The in-game ask IS the tap: the coach pauses, "tap the key square", the student taps, then the why. Learn only (Play stays silent), spaced with the focus's asks, never when a tactic is the question, only on a board where the engine's lines agree, and Skip is always there.
- David 10:08 PM: "it can explain why and then ask why they would move their knight away from defending it. rhetorical obviously." — After the why, a rhetorical question tied to the move that gave the square up, aimed at the board, never the person: "So what happens to d4 when the knight leaves c6?" rather than "why would you…". Only when it's true — that move took a defender off the square and the engine's line shows it cost something. No answer is asked for; the board shows it.
