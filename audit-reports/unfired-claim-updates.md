# Unfired fixer: the 9 claim changes, for checking (2026-12-10)

## Kept: 4. The said sentence carries his idea on that board. Please verify these.
| id | his idea | new claim (said in the Review walk) |
|---|---|---|
| -FRuDd_oXz4#28 | REVERTED (coordinator): partial | |
| 358seoKegqA#83 | White can drop the bishop back to g3, a prospect people often forget. | tryLines: "Bg3 is the engine's own choice here, and the game stays about level." (Review also says "g3 is a real mistake: the engine prefers Bg3."). The "people forget" part is not said. |
| KwbAHRLJ1RY#18 | Taking on c6 is a trap that many beginners do not notice. | situationLesson: "…was the defender of your pawn on e5, so the capture removes the defender". This is the trap's mechanism. The "beginners miss it" part is not said. |
| KwbAHRLJ1RY#19 | same idea as #18 | same claim |

## Reverted: 5. The said sentence carried only part of his idea, so these rows still fail.
| id | his idea | what Review says |
|---|---|---|
| -FRuDd_oXz4#34 | Be3 develops the bishop, which is already away from the queenside anyway. | "Be3 brings out your bishop, and it is the natural, best move here." (misses the queenside half) |
| 358seoKegqA#14 | Bd7 is a developing move that forces a piece onto d7. | "…Bd7 brings out their bishop, and it is the natural, best move here." |
| INCkZzSMk98#13 | d4 would take the centre, while a modest development with Nf3 is also possible. | "Nf3 brings out your knight, and it is the natural, best move here." (no d4) |
| INCkZzSMk98#14 | same idea as #13 | same |
| Nd2NeAbF3k8#51 | In this line Black usually castles and then plays f6. | "…f6 is about as good as …Bh4+" (no castling first) |

## Separate change: 29 claims had "It also " stripped
The claim starts at its verb. "It also" is the composer's joiner and never appears in the fact ("Your c3 takes …", "You played c3 — it takes …"). The rest of each claim's words are unchanged.

## The false "wins" line (coordinator, 2026-12-10)
`tryLines.winsRead` counted material at the engine line's quiet end, so a capture the other side could take straight back was said as won whenever the line chose not to retake (a gambit). Example: "d4 …exd4 wins your pawn on d4 for them"; Nxd4 retakes.
- Fix: right after the gainer's last capture, no win is claimed when the other side has a legal capture that nets back at least the counted gain (the exchange count, pins included). The test on the Four Knights board fails on the old code.
- Not run after this fix: the Review walk on the sample. Every result below comes from Stockfish depth 18 on the stated line and from checking this new rule by hand. None is a new run of the walk.

I engine-checked all 26 non-"win back" material claims that the after-board fix exposed on the 63-row sample (Stockfish depth 18 at the end of each stated line).

False: 4. My checks of the new rule say three are now dropped and one is reworded.
- -FRuDd_oXz4#3 "d4 …exd4 wins your pawn on d4 for them": Nxd4 retakes. Dropped by the new rule.
- -FRuDd_oXz4#9 "If …exd4, they win your pawn on d4": the same pawn. Dropped.
- 358seoKegqA#83 "If g3 …g5 Nxg5 …hxg5 Bxh5, you win their pawn on g5": after Bxh5, …gxh4 wins the bishop (engine −223 for White). Dropped.
- Nd2NeAbF3k8#29 "If c5 …Qxd4 … …Nxa1, they come out 2 pawns' worth up": the knight on a1 is trapped and the engine is level (−67 for Black).
  - The material count at that point is true, but the "the engine still rates it fine" note was never added when the try is the engine's own move.
  - Fixed in `teachingSentence.ts`: the note is now added for the best move too. This is the one item that is a rewording, not a drop.

A fifth claim was false and is also dropped. Nd2NeAbF3k8#29 "If Nf3 … cxb6, you come out a pawn up": …Qxe5+ or …axb6 takes it back (engine −42).

True: 21. Each line holds at depth 18. Examples:
- 91lZ8sfu-XU#26 "…b5 Qxb5+": the pawn is won.
- Nd2NeAbF3k8#29 "Ne2 …Nxc4": Ne2 blocks the f1 bishop, so nothing takes back.
- The rest: the knight-for-nothing lines on Nd2NeAbF3k8#53 and #51, OMpuTbOzyoc#25 and #32, and 0ipLPOAN_m8#130, which end +338 to +660 for the gainer, plus 0ipLPOAN_m8#151, -FRuDd_oXz4#36 and #41, and 475QvJRimkI#73.

"Win back" claims (about 28) were not engine-checked.

## "Win back" claims (Stockfish depth 18 at the end of each stated line, 22 distinct lines)
False: 3.
- 0ipLPOAN_m8#130, two lines: "…Bg4 b4 …Nxd5 cxd5 …Bxa1" and "…Bd7 b4 …Nxd5 Qxd5 …Bxa1", each said as "you win back their rook on a1".
  - Problem: bxa5 takes the knight on a5 at once (−231 / −165 for the gainer).
  - Rule now in tryLines: a win back that the other side's capture takes away at once (nets more than the gain, a minor's worth or more) is not said.
  - Not checked: no test reproduces the exact back case, and the walk was not re-run. The test that was added is the plain-win form of this board (…Bg4 … …Bxa1 with no win back); it passes on the old code too, because the straight-back rule already drops that form.
- 0ipLPOAN_m8#151, "…e5 dxe6, they win back your pawn on e6".
  - Problem: the pawn taken en passant stood on e5, not e6.
  - Fix: en passant now names the captured pawn's square (in both wins and safe-grab). The en passant test fails on the old code.
True: the other 19. Each is a trade that levels, and the engine at the end of the line agrees (e.g. Bxc6 …dxc6; the queen trades on KwbAHRLJ1RY#20 and D7sbbap9lIc#2).
