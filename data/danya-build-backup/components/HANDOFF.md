# Play-component tagging — handed to the board (gold standard) session (David 2026-12-08)

Goal: every Haiku-merged idea (10,751; backed up under ../haiku-merged/) carries `comp`:
register (live | review), phase (opening | middlegame | endgame), inBook, seat (his | theirs),
tryDepth (try ideas), boardType.

Lead's first pass: `derive-components.py` (here). 10,751 ideas; inBook 1,948; no board 286.
**register is NOT usable yet:** live 20 / review 9,430 / unknown 1,301 — the matched games in
/tmp/bank-boards carry no per-move video time. The board session's picker timelines
(~/danya-speedrun/dtpack/pick/<v>.json, video t per screen) are the right source.

Asked of the board session:
1. register from the picker timelines: LIVE while the game's board still advances, REVIEW after its final position;
2. phase with the app's rule (openingEnd.openingIsOver(fen, fullMove, 'either') + gamePhaseService.isEndgameByMaterial) on each idea's board;
3. boardType from boardCheck (now / past / line / other-game);
4. keep seat, inBook, tryDepth from the lead's pass unless the board was corrected (fenWas) — then recompute;
5. write the tagged files back under ../haiku-merged/ on this branch, report counts per component, mark the dashboard row done.
