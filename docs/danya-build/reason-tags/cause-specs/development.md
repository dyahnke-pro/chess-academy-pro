# Cause computer spec — development
904 of Danya's ideas give this as the main reason; 360 read. Patterns ranked by how often he uses them (in the sample).

## Open lines when ahead in development — 48
- Detect: Compute a development deficit per side: count of own minors still on b1/c1/f1/g1 (or b8/c8/f8/g8), plus 1 if the king is not castled, plus 1 if the back-rank rooks are not connected. The lead is the opponent's deficit minus the mover's deficit. The pattern triggers when the lead is 2 or more and the candidate is a central pawn break, capture or forcing move. The move must create an open or half-open d/e file, or a diagonal pointing at an uncastled enemy king on e1/e8. The contrast is a slow, closing or queen-trading move. Mirror case: the side that is behind should keep the centre closed (pawn chain locked, no central tension resolved).
- Proves: Opening the position lets the active pieces strike before the defender catches up. The engine eval rises after the break and falls after the slow move. Opening while behind in development backfires.
- Checkable with: needs engine line
- Examples: 4EXCxC9UxI0#6, A-HTpnOfVcE#41, e4sg69QooO0#18

## Development outweighs material (pawn grab or gambit) — 41
- Detect: The candidate either captures a pawn, or gives one up (material change of ±1–2 pawns, rarely a piece), while the grabbing side has 2 or more minors at home or is uncastled. After the engine's best continuation, the development lead is 2 or more for the side that is down material. The eval for that side is level or better, or the grabbing line lets the opponent develop with an attack (e.g. hitting b2 or the queen).
- Proves: The tempi are worth more than the pawn. The grab leaves pieces at home and hands over the initiative, while the developing or gambit alternative scores at least as well.
- Checkable with: needs engine line
- Examples: 4_Ev1a1_2Mg#33, BGTBTghFQDI#30, gyOxMMJWiYg#8

## Self-blocking a piece's development — 40
- Detect: For each own minor piece still at home, count its legal moves and safe developing squares before and after the candidate. Flag the move when that count drops, especially to 0. Typical causes: a pawn moved onto a home bishop's first diagonal square (e6 or d6 in front of the c8 bishop); a piece standing on that square (Nd2 in front of the c1 bishop, Qe7 in front of the f8 bishop); or a piece or queen occupying a knight's natural square (f3/c3/f6/c6). The contrast move or move order keeps every route open, or a pawn move such as b6 or g6 gives a bishop a new diagonal.
- Proves: The move develops nothing, or develops one piece at the cost of burying another, so extra tempi are needed later.
- Checkable with: chess.js only
- Examples: 6nEI2p3ftgk#1, HiCeU8tIh0U#12, UiNSl_OnvDQ#6

## Develop with tempo — 34
- Detect: The candidate is a minor piece's first move (or castling with a follow-up). After it, the moved piece either gives check, or attacks an enemy piece of equal or higher value (especially the queen), an undefended piece, or a weak point such as f7/f2 or h7, or pins a piece to the queen. The opponent's sensible replies, or the engine reply, move or defend the target and develop nothing new.
- Proves: One piece comes out while the opponent spends the reply on the threat, so the development gap grows by one. A quiet developing move such as Be2 gives no such gain.
- Checkable with: chess.js only
- Examples: 1Rejj6niwvo#5, UN41NRg5Ul4#30, 33EpuPv4ULw#14

## Tempo waste: re-moving pieces while others sit at home — 31
- Detect: The mover has 2 or more minors at home, or is uncastled, at roughly move 15 or earlier. The candidate is not a capture or check, and is one of: a second move of an already moved piece (from the history), a retreat (especially to the home square), a rook move to a closed file, or a rook-pawn push. At least one legal developing move or castling exists. An extra flag: the opponent's best reply develops with an attack.
- Proves: The move adds no piece to play while the opponent keeps developing. The engine prefers the developing alternative.
- Checkable with: needs game history
- Examples: Y5bZoD6TM0#1, BGTBTghFQDI#32, IHjt6amFgyE#8

## Pawn move instead of piece development — 27
- Detect: The side has 2 or more minors at home and the candidate is a pawn move that does none of the following: open a line for a home bishop (its mobility does not change), attack anything, or make a one-step break. Examples are a flank or wing push, an extra centre pawn, or d6 followed by d5. The rival candidate is a minor-piece development within a small eval margin.
- Proves: The pawn move commits the structure and spends a tempo the pieces needed. The developing move gains activity and central control at no cost.
- Checkable with: chess.js only
- Examples: ILYWTV0uCio#17, PHAmfkkrSSs#34, UN41NRg5Ul4#2

## Finish development and castle before attacking or cashing in — 26
- Detect: The side is uncastled, has minors at home, or has unconnected rooks. The candidate is a flank push, a lone-piece attack, a queen adventure, or a capture or pawn hunt (also when ahead by +2 or more). The contrast is castling, the last minor move that makes castling legal, or a move that connects the rooks. The contrast's engine eval is equal or better.
- Proves: Without support, the attack fizzles or exposes the king. With all pieces out, the advantage is converted safely.
- Checkable with: needs engine line
- Examples: 1zfJ7ABoh8k#8, Ty0DEz4Wevw#5, ciTwGjksQWs#8

## Developed piece is kicked with tempo — 25
- Detect: After the candidate develops a piece to square S, generate the opponent's replies. Look for a pawn push or a developing move that attacks S. Examples: d5 against Nc6 or Bc4, e5 against Nf6, h3/g4 against Bg4, b5 against Bc4, ...Bb4+. Also flag S when the static exchange there loses material, or when the piece is left with no safe squares. The contrast square is not attackable this way (e.g. Be2 instead of Bd3).
- Proves: The piece must move again, so the opponent develops for free. It is not real development.
- Checkable with: chess.js only
- Examples: LJa5Df75CJI#4, Gti01VN0zXA#10, UXKY-hKJs6Q#4

## Early queen exposed to developing attacks — 24
- Detect: The queen leaves d1/d8, or recaptures, while 2 or more own minors are at home. Count the opponent's legal next moves that are developing moves (a minor leaving its home rank) or central pawn pushes and that attack the queen's square. Examples: Nc6 against a queen on d4, Nf6 against e4, Nd4 against c2. Flag the move if that count is 1 or more. Exception: no enemy piece can develop onto an attacking square.
- Proves: Each chase gives the opponent a developing move with tempo. Recapturing or defending with a minor piece avoids giving them a target.
- Checkable with: chess.js only
- Examples: 3knyQ8z7lrQ#17, IMBSR0A9nJs#4, K8QMjqu0_MY#27

## Defend with a developing move, not the queen — 19
- Detect: An own pawn or square is attacked. Candidate B develops a minor piece from home (or a rook to a central file, or makes a fianchetto prep move). After B, the target's defenders are at least as many as its attackers, and no home piece loses mobility. Contrast A defends with the queen, or blocks a bishop diagonal or a knight square. A variant: the threat is illusory, because the engine shows that executing it gains nothing.
- Proves: One move does two jobs. The queen defence ties the queen down, and the blocking defence buries a piece.
- Checkable with: chess.js only
- Examples: FRuDd_oXz4#4, EN72rn5tVYI#1, LvWVEAyZzxc#3

## Force a just-developed enemy piece to move twice — 12
- Detect: From the history, find an enemy piece that moved in the last 1–2 moves. The candidate attacks it with a lower-value or developing piece, with only retreating or revisited squares available to it. Alternatively, the candidate makes a capture whose only good recapture is by that piece, or delays a capture (e.g. dxc5) until that piece has moved once. Measure the opponent's piece-moves per developed piece; the pattern fires when it rises above 1.
- Proves: The opponent spends two moves on one piece while the mover develops, a net tempo at no material cost.
- Checkable with: needs game history
- Examples: CZC9BI_joNU#30, bXAHcPB2hEk#10, Q0CTfDwnd3A#4

## King stuck in centre behind undeveloped pieces — 9
- Detect: The king is on e1/e8 with castling rights, but castling is illegal because a minor piece is still on f1/f8, g1/g8, or the queenside equivalents. In addition, the e-file is open or half-open, or a pawn next to the king is attackable, or a discovered attack on the e-file or a diagonal toward the king exists. The good move clears the back rank (Be7, Bg7 after g6) so that castling becomes legal within 1–2 moves.
- Proves: The weak points around the central king cannot be held. Clearing the kingside and castling removes the problem.
- Checkable with: chess.js only
- Examples: 6si_sctYAS0#18, f8alAsVJRc8#7, 9m3W5m6SkOY#28

## Capture or recapture choice by development effect — 9
- Detect: For several legal recaptures on one square, or a candidate exchange, compare: (a) the change in mobility of a home bishop (e.g. a pawn recapture opening the c8 diagonal); (b) whether the recapturing piece becomes attackable with tempo; (c) whether the opponent's recapture is made by a piece leaving its home square (e.g. ...dxc4 Bxc4), which develops it for free.
- Proves: The right recapture frees a piece or gains a tempo. The wrong trade buries a bishop, or hands the opponent a developing recapture.
- Checkable with: chess.js only
- Examples: H0Fln-ujA3w#8, HF8cvN3ZKtU#1, hBzXn8Kdaao#4

## Restricting the opponent's development — 8
- Detect: Count the opponent's safe developing moves: minor moves off the home rank to squares with a non-negative static exchange. The pattern fires when the candidate reduces that count, for example by covering f6/e7/b7/e6, by a pawn contact that makes the natural development lose material, or by capturing the opponent's only developed minor piece.
- Proves: The opponent stays behind in development. A neutral move lets them consolidate.
- Checkable with: chess.js only
- Examples: EPS51oKRgpU#28, G1UdMY89U1k#13, Am8glebGwQ#27

## Undeveloped pieces are tactically loose — 4
- Detect: The trailing side has rooks on a1/h1 (or a8/h8) that are unconnected or undefended, and minors at home. An enemy piece stands on the long diagonal or on a fork square, or a piece needed for a recapture is pinned or overloaded. The engine's best line wins material.
- Proves: Underdevelopment turns into concrete material loss. Developing first would have guarded the pieces.
- Checkable with: needs engine line
- Examples: FozbGMUOOjs#35, IMBSR0A9nJs#21, J4WzTSR3hmo#10

## Moving a piece twice is justified — 4
- Detect: The history shows the piece has moved before. The pattern applies when the candidate captures or exchanges a key enemy piece, or gains a tempo, and the engine eval stays at least that of the plain developing alternative.
- Proves: A concrete gain overrides the general rule against moving one piece twice in the opening.
- Checkable with: needs game history
- Examples: NnQmNvrOmCI#14, RSZfxqk9wNc#21, RehhbTF00qQ#4

## Development lead converted into king attack — 3
- Detect: The mover's development lead is 2 or more and the mover is castled. After the candidate, the number of own pieces attacking squares adjacent to the enemy king increases, or a hook pawn (f4, h4) touches the enemy king's pawn shield.
- Proves: A development lead is temporary. Using it to attack the king before the opponent catches up beats a passive move.
- Checkable with: needs engine line
- Examples: j_KLuENJVaw#35, i9lgxqlkUgQ#10, jL_wSA6EeY8#28

## Knight develops toward centre, not rim — 2
- Detect: Compare a knight's candidate destinations by the number of central squares (d4/e4/d5/e5) attacked and by total mobility. Examples: Nf6 versus Nh6, or a knight whose natural square is pawn-blocked and is left only rim squares.
- Proves: Central development gives more influence. A rim square develops the knight with little effect.
- Checkable with: chess.js only
- Examples: KwbAHRLJ1RY#16, NkfhN1_sC4E#6

## Build notes
Comparing material, mate, castling status and the bishop pair across two engine lines misses tempo and mobility entirely. Castling status alone only partly covers 'king stuck'. Recommended shared primitive: devDeficit(side) = minors on home squares + (uncastled ? 1 : 0) + (rooks unconnected ? 1 : 0); lead = opponent's deficit minus own. Simplest detectors per pattern:
(1) Open lines: lead ≥ 2, plus the move changes d/e-file pawn occupancy so a file becomes open or half-open, plus the enemy king is on e1/e8; then compare the end-of-line eval of the two candidates.
(2) Development over material: material delta below 0 for the side whose lead is ≥ 2 at the end of the line, while eval ≥ about 0. This means 'material lost but compensated', which the material comparator currently reads as a loss.
(3) Self-blocking: for each home minor, count chess.js moves({square}) before and after the move; flag a drop, especially to 0.
(4) Develop with tempo: from-square on the home rank, and after the move the piece gives check or attacks a piece of value ≥ its own or an undefended one; the engine reply moves that target.
(5) Tempo waste: from the history, the piece has moved before, or it is a rook-pawn push, with no capture or check while devDeficit ≥ 2 and a developing legal move exists.
(6) Pawn instead of development: pawn move with devDeficit ≥ 2 and no home-bishop mobility gain.
(7) Finish before attacking: compare devDeficit after both candidates; flag when the chosen move leaves it higher with eval no better.
(8) Kicked piece: for each opponent legal reply, check whether a pawn move or home-rank minor move attacks the just-moved piece's square; flag any.
(9) Early queen: same as (8), with the target being the queen and the mover having ≥ 2 home minors.
(10) Defend developing: defender count on the target via attackers() before and after, combined with the from-square being on the home rank.
(11) Move twice: history lookup of the last move of the piece standing on the attacked or recapture square.
(12) King stuck: king on e-file with rights, castling move not legal, piece on f/g squares, and e-file half-open.
(13) Recapture choice: home-bishop mobility delta, plus whether the opponent's recapturer comes from its home square.
(14) Restriction: opponent's count of safe home-rank minor moves (SEE ≥ 0) before and after.
(15) Loose pieces: the engine line already wins material, so only an added label is needed (unconnected rooks and home minors at the start).
(17) Attack conversion: count own attackers on the enemy king ring before and after.
(18) Rim: count of central squares attacked.
(16) Is already covered by the eval comparison plus a history check.