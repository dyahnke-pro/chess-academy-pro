# Cause computer spec — initiative
450 of Danya's ideas give this as the main reason; 360 read. Patterns ranked by how often he uses them (in the sample).

## Move gains a tempo by attacking a piece (often while developing) — 65
- Detect: After candidate move M, take the set of enemy pieces attacked by the moved piece, including any piece it uncovers, and compare it with the set before M using chess.js attackers. Flag M if a newly attacked enemy piece is worth more than the attacker, or is undefended or underdefended by static exchange. Strengthen the flag if M also takes a piece off its home square or back rank, or opens a file or diagonal for another piece. Confirm with the engine's best reply: it moves, defends or blocks the attacked piece. Bonus if the retreat square has lower mobility than the square the piece left.
- Proves: One move improves the mover's position and forces the opponent to spend the reply rescuing a piece. The mover keeps the free move. A quiet developing move gets the same development but gives the opponent a tempo.
- Checkable with: chess.js only
- Examples: PSQS88VdZU#53, 9JUlD51s6zE#25, Nd2NeAbF3k8#10

## Move that lets the opponent reply with tempo — 34
- Detect: After candidate M, generate the opponent's legal replies. Count replies that develop, centralise or recapture AND newly attack one of the mover's queen, rook or underdefended pieces, so that piece must move again. Compare this count with the count after the alternative move or square, and prefer the move with the lower count. Also flag an attack on a big piece whose best engine reply moves the target or pushes a pawn and thereby attacks a mover's piece (the tempo bounces back).
- Proves: The flagged move puts a piece where it can be hit while the opponent develops, so the initiative passes to the opponent. The better move or square reaches the same goal but leaves the opponent no forcing reply.
- Checkable with: chess.js only
- Examples: V4lW-6f56Cg#47, 6nEI2p3ftgk#16, kQHOIgVhyow#41

## Unbroken chain of forcing moves — 33
- Detect: Walk the engine PV and count the attacker's consecutive moves that are a check, a capture, or a new threat. A move is a new threat if, under a null-move or 'pass' test, the attacker would then win material or mate. Flag the line if the chain is 3 or more moves long and the evaluation holds or rises. Flag a contrast move that breaks the chain: no check, no capture, no new threat, or no further forcing move within 2–3 plies after an aggressive move. Treat it as losing the initiative when its evaluation is at least 1 pawn worse.
- Proves: Continuous threats leave the defender no free tempo to regroup or counterattack. A quiet move, or an attack with no follow-up, lets the defence consolidate and the advantage evaporates.
- Checkable with: needs engine line
- Examples: 6uFhzy3VnXA#71, GwJ8yk2hsT8#88, 0WPNVHZmYE8#9

## Material given up (or not grabbed) for time — 30
- Detect: Compare the material balance at the end of the candidate PV with the contrast PV: the candidate is lower by at least 1 pawn. The candidate's engine evaluation must still be equal or higher. Show the compensation in the candidate line with counts: more developed or active pieces, more pieces attacking the enemy king zone, more forcing follow-ups, or an active rook on the enemy second rank. The contrast is often a grab that moves the queen or a bishop away from play.
- Proves: The initiative outweighs the material. Taking the material spends moves or trades off attackers, and the defender takes over.
- Checkable with: needs engine line
- Examples: DnJl1cmihNQ#136, Gti01VN0zXA#65, f8alAsVJRc8#56

## Chasing a piece with pawns or minor pieces — 24
- Detect: A pawn push, or a minor-piece move, attacks an enemy minor piece, rook or queen. Count the target's safe squares: legal destinations not attacked by a pawn and not losing material by static exchange. Flag the move if this count falls to 1 or fewer, the target must retreat to the back rank or rim, or the same piece is attacked again within 2–4 plies with no material lost by the chaser. Variant: after the push, the next push of the same pawn would attack or fork pieces, and that push is legal and safe.
- Proves: Pawns gain time and space cheaply and drive pieces to poor squares or trap them. A slower move lets the piece stay active.
- Checkable with: chess.js only
- Examples: IEnsliJAt3U#71, gyOxMMJWiYg#3, DnJl1cmihNQ#7

## Keep pieces on: don't trade or release tension while pressing — 23
- Detect: The side that is better (evaluation at least +1, or more attackers in the enemy king zone) has two kinds of candidate. One captures or allows a forced queen or rook exchange, i.e. QxQ is legal on the next ply. The other keeps the pieces on. Measure king-zone attackers and the evaluation for both. Flag the trade if attackers drop and the evaluation drops. Mirror case: the defender's move that forces a queen trade is a defensive resource.
- Proves: The edge lives in dynamic factors: the attacking heavy pieces and the bind. Trading them or releasing the tension frees the defender and leaves only a small static plus.
- Checkable with: needs engine line
- Examples: Am8glebGwQ#18, LvWVEAyZzxc#20, NQYFSC5TCnE#32

## Strike while the enemy king is uncastled or development lags — 20
- Detect: The enemy king is on e1/e8 with castling rights, or has lost castling rights on files c–f. The enemy has more undeveloped back-rank minor pieces than the mover, or its last moves were non-developing (flank pawn, early queen move, long manoeuvre). The candidate is forcing (check, attack on a piece, capture, or a central break that opens lines). Compare it with a quiet alternative after which the opponent can castle legally next move. The quiet alternative must have a lower evaluation.
- Proves: A time lead is temporary. It must be cashed in with threats before the opponent castles and finishes development.
- Checkable with: needs engine line
- Examples: 4X7vf-KZoo0#3, O0JmBfMtiWs#20, USDQ8LIjaCo#4

## Defend with a counter-threat — 18
- Detect: Before M, the mover is in check or has a piece attacked whose capture wins material by static exchange. After M, that threat is parried (the piece is defended, moved or blocked, or the attacker is hit), OR M ignores it in favour of a bigger threat. Either way, M also gives check or newly attacks an enemy piece of equal or higher value. Compare with legal answers that only defend; the engine evaluation should be at least as good.
- Proves: Answering a threat with a threat keeps the move order in the defender's hands. Passive defence gives the attacker the next free move.
- Checkable with: chess.js only
- Examples: 4EXCxC9UxI0#17, C6vYlx-lS6g#134, GbY7R4GYN_M#5

## Repeated harassment of the enemy queen — 17
- Detect: Along the PV, count consecutive mover moves after which the enemy queen's square newly appears in the mover's attack set, and the attacker is a pawn or lower-value piece. Strengthen the flag if the queen has 3 or fewer safe squares, its retreat squares can be attacked again next move, or the harassing pieces land on developed or central squares.
- Proves: The queen must answer each attack, so the attacker develops or advances for free while the defender only moves the queen.
- Checkable with: chess.js only
- Examples: 6nEI2p3ftgk#66, 55gXMP9N5sM#44, 898k4qkY0vg#26

## Check that leads into the next threat (vs empty check) — 16
- Detect: M gives check. Record the reply set: a king move, a loss of castling rights, or the king going to a central file. After the forced reply, test whether the checker has a new attack on a piece or king-zone square, a mate threat, or brings another piece to attack the king zone, for example a rook lift. Flag the check as empty if nothing new is attacked after the reply, or if the check lets the defender trade the main attacker.
- Proves: Good checks win the tempi needed to activate attackers or worsen the king. Empty checks waste the tempo a quiet threat would have won.
- Checkable with: needs engine line
- Examples: JXqgHjE14K4#30, NkfhN1_sC4E#4, e4sg69QooO0#13

## Sustained pressure on a fixed weak pawn — 15
- Detect: Pick an enemy pawn with no friendly pawn able to defend it: isolated, backward, or a base pawn such as b2, c2 or f2. Count its attackers and defenders. The candidate raises the attacker count, by a rook on the file or a queen hit including an x-ray through one piece. In the PV, defending pieces end up on passive squares and their mobility drops. Contrast: trading off the pressuring pieces or releasing the target.
- Proves: A lasting target ties the defenders down, so the pressure accumulates without having to cash in.
- Checkable with: chess.js only
- Examples: 6nEI2p3ftgk#21, GqdveDSL2SA#7, l6IwRWbovRU#10

## Threat against the king cover beats immediate capture — 13
- Detect: M (often a queen move) newly attacks a square next to the enemy king (f7, g7, h7, f2, g2, h2) that has a second attacker. A pass test shows that a capture there would mate or win decisive material. The defender has at most 1 parrying reply, or every parry loses material. Compare with capturing or sacrificing on that square immediately; the engine evaluation must be lower.
- Proves: An unanswerable threat forces the defender's reply and keeps every option open. Cashing in early, or making a slower move, lets the defence organise.
- Checkable with: needs engine line
- Examples: 0LxFKZyaD-I#49, U7pqt57VwuU#7, Q0CTfDwnd3A#33

## Forcing move first, capture or strike later — 11
- Detect: A capture that wins material by static exchange, or a natural strike, is available. The candidate first plays a check or an attack on a higher-value piece, or induces a piece (often the queen) onto a square that can be hit. The capturable target is still capturable after the forced reply. Swapping the order (capture first) lets the opponent reply with a forcing move, add a defender, or decline, and gives a lower engine evaluation.
- Proves: With the right move order every move comes with tempo. Grabbing first, or striking in the wrong order, hands the opponent a free choice.
- Checkable with: needs engine line
- Examples: WSEAjQgHpYs#15, FozbGMUOOjs#30, Ust1WJO7KQ0#100

## Pawn storm with tempo toward the king — 10
- Detect: An f-, g- or h-pawn advances on the wing where the enemy king is castled. After the push, the pawn attacks a defending piece or a pawn of the king's shield, or the next push would. Of two move orders, prefer the one where the push attacks something now. Check that the opponent has no immediate central pawn break. Bonus if the enemy has undeveloped back-rank minors or the kings are castled on opposite sides.
- Proves: Pawns that kick defenders gain time and open files toward the king. A slow push that attacks nothing gives the defender a free counterattacking move.
- Checkable with: chess.js only
- Examples: 1zfJ7ABoh8k#37, fGBhk9oqdbg#51, 5MAKlJpkpsg#25

## Real threat vs empty threat — 9
- Detect: Apply a pass test to both the candidate and the contrast move: if the mover moved again, could it capture with material gain by static exchange, or mate? The threat is real if so AND the opponent's best reply addresses it. The threat is empty if the attacked piece has a safe retreat costing nothing, or the target is adequately defended.
- Proves: Initiative requires threats that force a reaction. An empty threat lets the opponent continue his own plan.
- Checkable with: chess.js only
- Examples: Ust1WJO7KQ0#25, _4xbS0Crtic#27, bXAHcPB2hEk#28

## Multiple simultaneous threats — 5
- Detect: After M, count distinct threats: attacks on undefended or higher-value pieces, mate threats, available checks winning material, and pawn pushes attacking pieces. Flag M if there are 2 or more threats and no single legal reply keeps the engine evaluation within a margin, i.e. every reply concedes material or mate.
- Proves: The defender cannot meet everything, so the initiative converts into material or a mating attack.
- Checkable with: needs engine line
- Examples: f5V0W6btKdY#24, dJYcXok1_wQ#41, VeHyQWutHPQ#84

## Recapture choice that keeps an attack — 5
- Detect: Several pieces can capture or recapture on the same square. For each option, list the enemy pieces newly attacked, including check. Flag the capture that creates a new attack while the other capture creates none, with material equal between the options.
- Proves: The chosen capture keeps the opponent busy. The neutral recapture hands back a free move.
- Checkable with: chess.js only
- Examples: ktoa6lk6qNk#36, j2PgJHNFH0c#46, ecbOBKL_hos#22

## Central pawn break that seizes the initiative — 4
- Detect: A central pawn push (c4, d4, d5, e5) attacks an enemy piece or pawn, or opens a file or diagonal toward a target. The follow-up recapture or queen move in the PV creates an attack. It is often played when the opponent's own break was the alternative; compare with the evaluation if the opponent is allowed to break first.
- Proves: Striking first decides who dictates play. Letting the opponent break hands him the space and the tempo.
- Checkable with: needs engine line
- Examples: UDDLO-WuOmE#16, bFLEuc7G7YA#59, e4sg69QooO0#44

## Build notes
A material/mate/castling/bishop-pair diff of two engine lines can only see results: material swings, mates, and loss of castling rights. Initiative patterns are about tempo and threats, which leave none of those traces until much later. Gaps and the simplest detector for each:

(1) Tempo by attacking a piece, harassing the queen, chasing a piece. Diff the set of enemy pieces attacked by the moved piece before and after the move (chess.js attackers). Keep a newly attacked piece if it is worth more than the attacker or fails static exchange. Confirm the next PV ply moves that piece. Count repeats along the PV. For chases, also report the target's safe-square count (legal moves not attacked by a pawn or lower-value piece).

(2) Giving the opponent a tempo, or denying it. For each candidate, loop over the opponent's legal replies and count those that are non-losing and newly attack a mover piece worth 3 or more (or the queen). Compare the counts between the two lines.

(3) Forcing chains, empty threats, slow moves, fizzling attacks, multiple threats. Classify each attacker ply in the PV as check, capture, or threat. Test for a threat with a null move: flip the side to move in the FEN and check for a winning static-exchange capture or a mate-in-1. Report the chain length and the first non-forcing ply. For multiple threats, count distinct pass-test wins and check that every engine reply loses evaluation.

(4) Material for time. Material is already visible, but the comparison misreads a sacrifice as bad. Add a rule: material lower but evaluation equal or higher means compensation. Explain it with counts of developed minors (minors off the back rank), attackers on the 8 king-adjacent squares, and forcing moves along the PV.

(5) Keeping pieces on. Detect a queen or rook exchange within 2 plies (a capture of the queen by the queen, or a rook by a rook). Compare king-zone attacker counts and evaluation between the trading and non-trading lines.

(6) Uncastled king or development lead. Castling detection covers the king, but not the time race. Add: enemy king still on e1/e8 with rights, plus a back-rank minor-piece count difference, plus whether the quiet alternative lets the opponent castle legally next ply.

(7) Counter-threat defence. Before the move, find threatened mover pieces (static exchange is negative for the mover). After the move, require the threat to be gone AND the new-attack set to be non-empty, or check given.

(8) Fixed weak pawn. Find pawns with no friendly pawn on adjacent files able to defend them, or base pawns. Count attackers minus defenders before and after. Track the defenders' mobility drop along the PV.

(9) Check quality. After the check and the forced reply, ask whether the next attacker ply makes a new attack or brings a piece into the king zone. Also check whether the check allowed a trade of the checking piece.

(10) Threat on the king cover beats capture. Run a pass test restricted to the squares f7/g7/h7 (or f2/g2/h2) next to the king, giving mate or a decisive gain. Count defender replies that parry it, and compare with the evaluation of the immediate capture.

(11) Move order. Evaluate the transposed order: play the capture or strike first, then compare the evaluations.

(12) Pawn storm and central breaks. Apply the tempo detector from (1) to f/g/h-pawn pushes on the enemy king's wing. Separately, check whether a central break is legal for each side, and give the evaluation if the opponent breaks first.