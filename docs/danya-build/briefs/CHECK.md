# Check one transcript-gold file (second pair of eyes)

> **Standard (2026-12-07):** the check covers every ledger piece (WORDBYWORD.md), especially every piece marked no-teaching.

You check another agent's work. Input: /tmp/tgold/input/<VIDEO>.json (his transcript moments with exact boards, and our app's computed facts per move) and its output /tmp/tgold/out/<VIDEO>.json (see /tmp/tgold/BRIEF.md for what it was asked).

Read the WHOLE transcript yourself first, with each board, and make your own idea list before looking closely at theirs. Then compare and judge:
1. MISSED: ideas he states that their list lacks.
2. WRONG: ideas in their list he did not state, or that are false on the board (check with python-chess / chess.js), or copied his wording (>6 words verbatim).
3. KIND: wrong kind.
4. MATCH: `computedBy` claims a computer carries the idea when its text is a different claim, or misses a computed fact that does carry it. Same for `ourLineSaid`.

Write /tmp/tgold/check/<VIDEO>.json (save as you go):
{"video": "...", "missed": [{"t","fen","idea","kind","computedBy":[],"ourLineSaid":false}], "wrong": [{"index": i, "why": "..."}], "kindFix": [{"index": i, "kind": "..."}], "matchFix": [{"index": i, "computedBy": [...], "ourLineSaid": bool, "why": "..."}], "agreement": {"theirIdeas": N, "confirmed": N, "missed": N, "wrong": N}}

Never quote his words beyond 6 words; work only in /tmp/tgold. End with a 4-line report: confirmed/missed/wrong counts and the worst error.
