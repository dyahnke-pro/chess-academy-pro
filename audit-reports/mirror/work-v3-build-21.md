# Build 21 — video 3 (1671V8LrEwk, Italian, student BLACK, seat b). Stop 18:30 UTC.
Rows + judge notes: audit-reports/mirror/judge-1671-v1.json; map: map--1671V8LrEwk.json; recordings *--1671V8LrEwk.v1.jsonl. Bench data/danya-build-benchmark-r1 (seat b).
A. FALSE sentences first (root cause, prove on bench boards):
 1. Ply 44 tryLines: "If Ng5, it hits your pawn on f7 and your pawn on h7 but threatens nothing serious, so you have time for …g6." — Ng5 then Qxh7 is mate (rook on f8). A mate threat must be read as a mate (and its parry named) — also row #59.
 2. Ply 45 detectCentralKingDanger "You are a rook up: trade pieces" and ply 45/46 tryLines "you stay a rook up" — Black is up the exchange + 3 pawns. The material wording must come from the real count.
 3. Probe #43 (ply 32): "After …Qxc3 Rxb7 …Qxa3, … you are still a piece up" — three pawns up.
 4. Line cut before material comes back: ply 14 "If …Nxe4 Bxb4 …Nxb4 Bxf7+ …Kxf7, you are still a piece up" and probe #70/#71 "…you come out 2 pawns' worth up" — both stop before Qb3+ wins the knight back (material equal). The material claim must hold to the line's end.
 5. Ply 42 sizes: "Rfe8 was stronger by about two pawns" / "…Qxc3 … about a pawn and a half worse" — d18 gap ≈ 1.0 pawn. Price from a read deep enough (see builds 16/18/19 provenance).
 6. Minor: ply 32 findColorComplexWeakness "presses on" c6 when the f1 bishop only gets there via b5.
B. Open rows (judge notes give the build): #21 #29 #50 #55 #56 #57 #59 #60 #62 #69 #83 #98 #99; what-ifs #46 #96 need their boards recorded (walk-lines / probe on the map's what-if FEN).
Principle (David 12-16): improve the existing computer when the idea is the same kind of fact; build a NEW computer only for a new kind of idea; never glue a second idea into an existing sentence — a second idea is its own fact.
