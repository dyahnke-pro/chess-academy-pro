# Build 19 — video 2 (6si_sctYAS0): false sentences first, then reads. Stop 17:30 UTC.
Rows and notes: audit-reports/mirror/judge-6si-v2.json (the judge's note on each row). Recordings: *.v2.jsonl.
A. False/loose sentences still computed (fix at the source, prove false-fire on bench boards):
 1. After …cxd4 (line board + probe #89): "Qxd4 … the engine rates it the best move" — depth 18 has Nxd4 −0.02 > Bd3 −0.14 > Nbd2 −0.15 > Qxd4 −0.22. Cause = shallow stored read on that line board; a "best move" claim must rest on a read deep enough (see build 16/18 provenance: ownBoard, reads-extra).
 2. "Ba3 decides the game as surely as Re1" (#60 board): depth 18 Ba3 +2.7 vs Re1 +4.0 — "as surely" must not hold a 1.3 gap.
 3. #137 …Qb5 board: "Qe2 achieves nothing, and gives back part of your edge" contradicts the read keeping Qe2 clearly better.
 4. #99 probe: "After …Ng6 Bxg6: … your bishop on g6 is already aimed at h7 … Greek gift setup" — false, Bxg6 just took the knight.
 5. Main walk after …f6 (ply 24): "over four pawns ahead" — depth 18 +3.8; the standing number must follow the read used.
 6. Ply 33 situationLesson "Finish development first" fires where the win is forced (build 16 held habitsOf; this is a second producer).
 7. c3 line board (#50): "The choice hardly mattered here: c3, Bg5 and Nbd2 are about equally good" — builder 13/16 item 1 (equal claim on one shallow read).
B. Reads/recordings: #97 deeper try read for …O-O (price ~3.5 not "two pawns"); #118 depth-18 try read for g4 on the …Nf5 board (answer …Nh4); #130 record a probe on Qc6+ and confirm build 15's check-connects sentence; #138 record the board after …Bxa3 Rxa3; #152 confirm build 15's isolated-pawn reason reaches the …Be7 line board (if not, find why).
