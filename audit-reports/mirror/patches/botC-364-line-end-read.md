# bot C — #364 (video 6, ply 64 board, try Nd6): what falls after a try's line ends

The follow-on read is made and in bench r8 reads-extra.jsonl (depth 16): after Nd6 …Bxd6 the
engine goes Ra1 …Rxc3 (-603), so the c3 pawn falls. A registry computer can't reach that board:
`IntentReads` carries the board's own reads, the weighed tries and the inner (after-try) boards,
but not the board after try + reply. Needed (coordinator files: src/test/danyaFactsOn.ts and the
app's reads builder): an `IntentReads.replyEnds` field = for each weighed try, the read of the
board after the try and its best reply. Then a small computer can list the pawns the refuting side
takes in that read's first 4 plies ("After Nd6 …Bxd6, …Rxc3 picks up the c3 pawn too: nothing
guards it once the c-file is open.").
