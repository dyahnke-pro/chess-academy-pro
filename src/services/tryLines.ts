// WHAT A TRY LEADS TO (Danya transcript gold, about = "try", 2026-12-06).
// He teaches through moves nobody played: "gxf3 gets f4 ready against e5",
// "…exd4 hands you a big centre", "Nd2 allows …exd4 cxd4 …Bxh2+, but the
// pawn is worth it", "if d4 falls a knight lands on e5", "after Bg5, …Qb6
// hits d4 and b2 — Qf2 holds both". Each is a fact about the TRY's board
// (CLAUDE.md, EVERY FACT KNOWS ITS BOARD: relation `try`, said as "if …").
//
// For the candidates a player weighs here (`whyNotMove.weighedPicks`: the
// engine's next moves, the eye's picks, every capture and check) this walks
// the engine's own line of each a few plies and reads the boards of that line
// with chess.js: what the try itself does (hits, unpins, guards, clears a
// line, a file, castling), what the line leads to (material won or won back,
// a centre, the bishop pair, a piece left stuck, a double attack and the move
// that holds both, a lever readied, a knight's route, a square that becomes
// an outpost once a pawn falls), and the engine's verdict beside it. A fact
// that says nothing about why the try is good or bad is not kept.
//
// Data only: `teachingSentence.renderTryLine` writes the sentence. Pure:
// chess.js and the engine reads handed in (no engine call).
import { safeSquaresOf as sharedSafeSquares } from './trappedPiece';
import { sideMaterial } from './pieceValues';
import { leadUpWords } from './exchangeLedger';
import { mateThreatsAgainst, checkThenMateAgainst } from './threatOut';
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { seatCp, decidesAlike } from './winChance';
import { legalSeeGainFor, pressureCount, asIfToMove } from './positionReadingService';
import { weighedPicks, pawnLooseReason } from './whyNotMove';
import { namedMovePrice } from './namedMovePrice';
import type { CandidateWhy } from './coachFact';
import type { WeighRead } from './weighedMoves';
import { secondReadsOf, type SecondRead } from './secondReads';
import { planIdeas, planIdeaSquares, type PlanIdea } from './planIdeas';
import { openingAtPosition } from './openingPositions';
import { isOnHomeSquare } from './development';
import { recaptureDamage } from './tradeQuality';
import { noPawnCanChallenge } from './outpost';
import { pieceSafeSquares } from './queenNet';
import { dropsShifted, forkAnswered, type DropShift } from './lineTactics';
import { raceCountOn } from './raceCount';

export interface TryUnit { piece: PieceSymbol; square: Square; color: Color }

export type TryClaim =
  /** The line wins a unit for `gainer` (net, at its quiet end); `back`: the
   *  gainer had been behind in the line and the capture levels it. */
  | { kind: 'wins'; gainer: Color; unit: TryUnit; back: boolean; net: number; named: boolean;
    /** The gainer's pieces (minor and up) the other side takes in the line, through the gainer's last capture. */
    paid: readonly PieceSymbol[];
    /** Two minor pieces against a rook in the line's trades (`twoMinorsForRook`):
     *  which side holds the minors, and the board's phase when it settles —
     *  the count says a point, the phase says who usually stands better. */
    imbalance: { minorsTo: Color; phase: 'middlegame' | 'ending' } | null;
    /** The engine's score of the try, the mover's seat (cp; a mate is ±MATE_CP): "gets enough for it" is said only when the mover is not left clearly worse. */
    moverCp?: number;
    /** A win BACK that still leaves the gainer behind on the board: its material balance at the line's quiet end (pawns' worth, negative = behind), set when it is two or more behind although the gainer stood no further behind on the board than the unit is worth and a pawn — the win back looks as if it levels the game and does not (mirror -FRuDd_oXz4 #54). */
    stillBehind?: number;
    /** A win BACK of a unit the other side had just taken in the line: the gainer's unit it took (same worth), said
     *  so the loss is named beside the win back (v6b #161: …Rxd6 … Rxb6 …Bxe4 — the b6 pawn falls, e4 comes back). */
    backFor?: TryUnit;
    /** The loser's queen is out of play right after the win (`queenOutOfPlay`): it hits nothing of the
     *  gainer's and no square it can safely reach does either (mirror -FRuDd_oXz4 #232). */
    offside?: TryUnit }
  /** THE ROOM MADE FOR A BREAK, NOT USED (mirror -FRuDd_oXz4 #51): the try
   *  moves a piece off the square in front of a pawn of the mover's, so the
   *  pawn could go to `push` and hit `target` — and the engine's own line never
   *  pushes it: the piece goes straight back to `home` (the line runs to it). */
  | { kind: 'room-unused'; piece: PieceSymbol; home: Square; push: Square; target: TryUnit }
  /** THE SAME TRADE, A WORSE LANDING SQUARE (mirror -FRuDd_oXz4 #346): the
   *  try and the engine's best both end their capture run with the same
   *  material, and the same piece of the mover's ends on different squares —
   *  on `bestSq` (after `bestPath`) it hits `loose`, a unit of theirs nothing
   *  guards; on `trySq` it hits nothing loose. */
  | { kind: 'lands-worse'; unit: TryUnit; trySq: Square; bestSq: Square; loose: TryUnit; bestPath: string[] }
  /** The line gives `side` two centre pawns side by side it did not have. */
  | { kind: 'centre'; side: Color; squares: [Square, Square] }
  /** A knight takes a bishop and `side` keeps the only two bishops. */
  /** `given`: a bishop took a knight and a pawn took back — the recapturing
   *  side gets the pair; `doubled`: that recapture doubles its pawns
   *  (`tradeQuality.recaptureDamage`, the one damage read). */
  | { kind: 'bishop-pair'; side: Color; capture: string; given?: boolean; doubled?: boolean; /** the pawn that took back can step on to guard an advanced pawn of its own: the push (bare SAN) and that pawn */ backs?: { push: string; pawn: string } }
  /** At the line's end a piece of `unit.color` has no safe square to go. */
  | { kind: 'stuck'; unit: TryUnit; safe: number }
  /** A move of the line hits two units at once; `guard`: the next move of the
   *  other side that guards them both. */
  | { kind: 'double-hit'; by: string; targets: TryUnit[]; guard: string | null;
    /** THE FORK TRICK (video 4, …Nxe4 Nxe4 …d5): the line opens with a
     *  capture, the piece is taken back on that square, and a pawn then hits
     *  the recapturer and another unit at once. `square`: where the trick
     *  takes; `other`: the second unit the pawn hits. Null otherwise. */
    trick: { square: Square; other: TryUnit } | null }
  /** The try takes a piece off the line of a pin (standing, or the one a
   *  move of theirs would make next). */
  | { kind: 'unpin'; pinned: TryUnit; pinner: TryUnit | null; threat: string | null }
  /** The try puts a pawn where it guards a unit they hit. */
  | { kind: 'pawn-guard'; guarded: TryUnit }
  /** After the try a pawn of the mover's can push to `push`, hitting `target`. */
  | { kind: 'readies-lever'; push: string; target: TryUnit }
  /** The try is a pawn move that hits a pawn of theirs. */
  | { kind: 'lever'; target: TryUnit }
  /** A move of `guardBy` guards the square a try of theirs loses on: then
   *  that try holds. */
  | { kind: 'guard-kills'; guardMove: string; square: Square; tryName: string; lost: TryUnit }
  /** The try clears the last piece between the king and a rook. */
  | { kind: 'clears-castle' }
  /** A king try that takes `square` from their king: the square their king
   *  steps to in the engine's best line, after `after`. */
  | { kind: 'king-keeps-out'; square: Square; after: string }
  /** The try takes with check, so after their answer the mover takes `took`
   *  with `second` before their capture `theirs` (on a unit of the mover's
   *  their piece already hit when the check came) can be played. */
  | { kind: 'check-tempo'; second: string; took: TryUnit; theirs: string }
  /** In the line the piece goes on to `to`, where it hits `hits`. */
  | { kind: 'route'; piece: PieceSymbol; to: Square; hits: TryUnit[]; frees: TryUnit | null; eyes: Square[]; atKing: boolean;
    /** The try is a pawn that hit this piece, and the line's reply steps it
     *  to `to`: the try itself drove it there (video 4, …b6 driving the
     *  knight on c5 to d3, where it eyes e5). */
    driven: boolean }
  /** What the try itself hits; `discovered`: a unit of theirs a piece of the
   *  mover's hits once the try clears its line. */
  | { kind: 'hits'; targets: TryUnit[]; discovered: { by: TryUnit; target: TryUnit } | null; pins: TryUnit[]; frees: TryUnit | null; /** the try is a pawn capture: the unit it took */ took?: TryUnit }
  /** The reply hits the piece the try moved (a quiet move of theirs). */
  | { kind: 'reply-hits'; reply: string; target: TryUnit; /** the reply is a pawn taking back on the try's square, and it hits another piece of the mover's as it does */ takesBack?: boolean }
  /** The reply grabs a unit elsewhere and, from there, hits a piece of the
   *  mover's it would win; the mover's next move in the line guards it (v6b #202:
   *  …Bxd6 Rxb6 hits the bishop on c6, …Rc8 covers it). */
  | { kind: 'reply-grab-hits'; reply: string; grabbed: TryUnit; target: TryUnit; cover: string }
  /** The try takes the guard off an empty square, and the reply lands there
   *  with check: with the guard in place the count would have won it (v6b
   *  #184: …Ne6 leaves d7, and Rd7+ comes in behind the doubled rooks). */
  | { kind: 'leaves-entry'; square: Square; reply: string }
  /** The try's piece steps off a line between a bishop, rook or queen of theirs and a unit of the mover's, and the
   *  line itself has that piece take the unit (v6b #49: Nb5 leaves the c-file, …Qxc2). */
  | { kind: 'opens-onto'; slider: TryUnit; target: TryUnit; take: string }
  /** The try stands between a bishop, rook or queen of theirs and the square `square` it guarded, and from there a
   *  safe check of the mover's (`fork`) would also hit `target`, a rook or queen (v6b #329: Nbd6 cuts the bishop on b4
   *  off e7, and Ne7+ forks the king and the queen on c6). */
  /** A pawn try that steps in front of a pawn of theirs whose safe push there would hit a piece of the mover's
   *  (v6b #178: …g5 stops g4-g5 from kicking the knight on f6). */
  | { kind: 'stops-kick'; pawn: TryUnit; piece: TryUnit; push: string }
  | { kind: 'cuts-guard'; slider: TryUnit; square: Square; fork: string; target: TryUnit }
  /** The try takes a unit and the reply takes one of the same worth on ANOTHER square, safely: nothing is won. `pinned`: a guard of that square that cannot take back because it is pinned to its king. */
  | { kind: 'reply-regains'; reply: string; taken: TryUnit; pinned: TryUnit | null }
  /** The try clears a line for the mover's queen toward their king. */
  | { kind: 'frees-queen'; queen: Square; to: Square }
  /** A rook to an open (or half-open) file. */
  | { kind: 'open-file'; file: string; open: boolean }
  /** The line's first reply is a pawn break in the centre. */
  | { kind: 'break-reply'; reply: string; target: TryUnit }
  /** THE PIECE THE BEST MOVE TAKES GETS AWAY (Danya v4 Qe1 against gxf4: the
   *  queen on f4 escapes with …Qxf3): the engine's best captures `unit`, and
   *  the try's reply moves that very piece. */
  | { kind: 'lets-escape'; unit: TryUnit; reply: string; best: string }
  /** THE PIECE THE BEST MOVE SAVES IS TAKEN (Danya v4 Rxd1 against Nge5: the
   *  knight on g4 stays, and …fxg4 takes it): the engine's best moves `unit`
   *  off its square, the try leaves it there, and the reply takes it. */
  | { kind: 'leaves-taken'; unit: TryUnit; reply: string; best: string }
  /** THE RECAPTURE BRINGS A ROOK TO THE FILE (Danya v4 Nxd7 …Rxd7: their
   *  other rook can join on d8): the reply takes back with a rook, and their
   *  other rook can step onto the same file, which holds no pawn of theirs. */
  | { kind: 'rooks-double'; reply: string; rook: Square; join: Square; file: string; open: boolean }
  /** THE HIT PIECE GETS OUT (Danya v4 …Bc8 against the knight on a6: Bxd5
   *  …exd5 Nxc7 gets it out): the try hits a piece of theirs, and the line
   *  takes that piece off its square to a square the try's side cannot win
   *  it on. `line` runs from the reply to the escape. */
  | { kind: 'hit-escapes'; unit: TryUnit; line: readonly string[]; to: Square }
  /** THE TRADE FOR THEIR POOREST PIECE (Danya v4 Nxd7: their bishop on d7
   *  had only c8 and e8 to go to): the try takes a bishop with a minor, and
   *  the bishop, unpinned, had two safe squares or fewer. */
  | { kind: 'trades-poor'; taken: TryUnit; by: PieceSymbol; squares: readonly Square[] }
  /** A capture whose line gives nothing back: no fork, nothing won back. */
  | { kind: 'safe-grab'; unit: TryUnit;
      /** A pawn taken with both queens on, and the engine has the mover only
       *  a little better after it (under `SMALL_EDGE_CP`). */
      smallEdge: boolean;
      /** WHY NOTHING TAKES BACK (mirror -FRuDd_oXz4 #12, his "…Nxe4 with pressure
       *  on the knight on c3"): a unit of theirs stands guard over the square
       *  but is pinned to its king, so the capture is not a legal move. */
      pinnedGuard?: { guard: TryUnit; pinner: TryUnit } }
  /** The queens come off in the line and it ends level. */
  | { kind: 'level-ending' }
  /** If the pawn on `pawn` falls, `square` is a square no pawn of its side
   *  can ever challenge, and a knight of theirs can reach it. */
  | { kind: 'outpost-if-falls'; pawn: TryUnit; square: Square }
  /** A pawn try (the engine's best or close to it, the mover winning) leaves
   *  a square behind that no pawn of the mover's can ever cover again, a minor
   *  of theirs can step onto it at once — and it does not matter (bc8,
   *  QVw89_6fh2Y#68–69: …a5 hands b5 to the bishop on d3, "pedantic"). */
  | { kind: 'harmless-hole'; hole: Square; by: TryUnit }
  /** A pawn try that costs (a quarter pawn or more against the best, the
   *  mover not winning) and gives up a square for good that a minor of theirs
   *  can step onto now (v6b #13: …e5 hands d5 to the knight on c3). */
  | { kind: 'gives-hole'; hole: Square; by: TryUnit }
  /** A PASSIVE POST (mirror PmStO-m1Eu4 #80, …Ne8 guarding d6): a knight or bishop steps back toward its own side
   *  and can step to two squares or fewer from there, half or less of the three or more it had; said only for a try the engine rates lower. */
  | { kind: 'passive-post'; unit: TryUnit; to: Square; before: number; after: number }
  /** A pawn try that costs (not the engine's choice) takes the last pawn
   *  guard off a piece of the mover's, and no pawn of the mover's can ever
   *  cover that square again (mirror 26ZXZEiudhA #121: a4 gives up b3). */
  | { kind: 'guard-gone'; square: Square; unit: TryUnit }
  /** The engine's word on the try beside its best, and who stands better
   *  after it (White's seat, cp). */
  | { kind: 'verdict'; band: 'best' | 'close' | 'playable' | 'viable' | 'decides' | 'worse' | 'bad'; cp: number | null; mate: number | null; reply?: string;
    /** The engine's best is a forced mate for the mover (mate in N): a try that misses it is priced by
     *  what it keeps, never as "loses by force" (mirror PmStO-m1Eu4, line after …Bxd6: Rxd6 misses Qg5's
     *  mate in 7 and stays clearly better). Absent otherwise. */
    bestMate?: number;
    /** On the engine's best: another move sits within `TRY_EQUAL_CP` of it on
     *  the same read, so "the engine's own choice" would outrun the read
     *  (mirror 6si #3: Qxd4 −9 beside Nxd4 −13 at depth 12; Nbd2 leads at 18).
     *  Null otherwise. */
    tiedWith: string | null;
    /** The engine's best on this read, but its lead over `near` is under a quarter pawn on some read (or another
     *  read puts a different move first): said "about as good as" `near`, never "the engine's own choice"
     *  (mirror PmStO-m1Eu4 line boards: …Qc6 / …Qf6 / Bf4 first at depth 16, 21–45cp behind at 18). */
    near?: string;
    /** The try takes a knight or bishop off its starting square without
     *  capturing: the job that makes a sound move sound (video 4, …Bf5 "the
     *  engine's choice" said with what it does). Null otherwise. */
    develops: TryUnit | null }
  /** THE BEST MOVE STANDS ALONE (mirror -FRuDd_oXz4 #291, his "the correct move
   *  is e5"): the try is the engine's first choice and the second-ranked read is
   *  a real point (100 cp) or more behind. Read off the two reads; nothing
   *  about a line. Its own claim, so the verdict's sentence stays as it is. */
  | { kind: 'best-alone'; next: string; gapCp: number }
  /** The reply pins the piece the try moved (to their king or queen). */
  | { kind: 'reply-pins'; reply: string; pinned: TryUnit; behind: TryUnit }
  /** A pawn try hits a piece, and the line's reply steps it to `to`. */
  | { kind: 'kicked'; target: TryUnit; reply: string; to: Square;
    /** Forward squares the hit piece could go to that a piece (never a pawn)
     *  of the mover covers so the piece would be lost there: h4 under the
     *  rook on h1 once the h-pawn has gone. */
    covered: Array<{ square: Square; by: TryUnit[] }> }
  /** Whatever the side to move plays, the other side has these replies that
   *  win something: their threats. */
  | { kind: 'threats'; moves: string[] }
  /** RETREATS THAT RUN INTO ONE REPLY (mirror 1671V8LrEwk #99, a3 …Bc5 / …Bd6
   *  Nde4): two or more tries of the same piece are each met by the same
   *  reply, which hits that piece and, by moving, uncovers `slider` onto
   *  `onto` — two units hit at once. */
  | { kind: 'retreats-into'; tries: string[]; reply: string; piece: PieceSymbol; slider: TryUnit; onto: TryUnit }
  /** At the best line's quiet end a bishop is hemmed by its own pawns on its
   *  colour. */
  | { kind: 'bad-bishop'; bishop: TryUnit; pawns: Square[] }
  /** A plan (`planIdeas`) that stands on a board of the try's line and not
   *  on the board the try starts from: "after …, the plan is …". */
  | { kind: 'plan'; idea: PlanIdea }
  /** The reply captures, and taking back the natural way (`recapture`)
   *  leaves `lost` to `punish`. */
  | { kind: 'recapture-loses'; reply: string; recapture: string; punish: string; lost: TryUnit; discovered?: boolean; /** the punish is a safe check that forks the king and `lost` (v6b #322: …gxf6 Ne7+ and the c8 rook) */ fork?: boolean; then?: { recapture: string; punish: string }; mate?: boolean; mateUci?: string[]; /** the piece that takes back on the very square the recapture took a piece of its side, where it stands guarding that square (mirror #311: the queen guards the rook's square); null for a discovery, a trapped grab, a mate, or a loss elsewhere */ guard: TryUnit | null }
  /** The try gives an unguarded unit of the mover's a guard: the moved piece
   *  itself, or a piece whose line the try clears (`uncovered`). */
  | { kind: 'new-guard'; guard: TryUnit; guarded: TryUnit; uncovered: boolean;
    /** The other side's next quiet moves in the try's line (a pawn guarded
     *  against their hit is said with what they do instead: his "Nd8 to hold
     *  e6; then c3 and Nbd2"). */
    then?: string[];
    /** The pawn lever of theirs that won `guarded` through the take-back
     *  trick before the try and no longer does (`dropsShifted` closed): what
     *  the guard is FOR (…Bd7 so that …a6 can back b5 against a4: after
     *  axb5 …axb5, Rxa8 is taken back). `target`: the unit the lever hits. */
    closes: { lever: string; defence: string; capture: string; takeBack: string; drop: string; target: TryUnit } | null }
  /** The try reaches a named opening (a Lichess DB position) the board on
   *  screen is not. */
  | { kind: 'opening'; name: string }
  /** A knight can take their bishop for the bishop pair now, and given a
   *  move the bishop steps to `retreat`, out of reach. */
  | { kind: 'pair-now'; bishop: TryUnit; retreat: Square }
  /** No queens on the board and the engine has the ending about level. */
  | { kind: 'ending-level' }
  /** A pawn capture in the line leaves its square, and pieces of its side
   *  can now use it. */
  | { kind: 'frees-square'; square: Square; pieces: TryUnit[] }
  /** The try newly hits units of theirs, yet nothing it threatens wins a
   *  piece or mates: their line's reply is a quiet move of their own choice
   *  (his "after …Qb6 there is time for b4"). */
  /** THE TRY THREATENS MATE (mirror 1671V8LrEwk #59): after the quiet try, its side would mate if it moved again —
   *  at once, or by a check every reply to which allows a mate — a threat not there before the try, and the line's
   *  reply (`reply`) takes it away. `line`: the mate it threatens, moves marked. */
  | { kind: 'threatens-mate'; line: string[]; reply: string }
  | { kind: 'no-threat'; hits: TryUnit[]; reply: string;
    /** WHY it is no threat, when the count shows it: the single unit hit stays where it is in the reply and is
     *  guarded at least as often as it is hit (`guards` ≥ `hitsOn`, both one or more) — else null (mirror #58:
     *  …c6 can be left alone because d5 is covered twice). */
    held: { unit: TryUnit; guards: number; hitsOn: number } | null }
  /** The try newly hits `unit`, which nothing of theirs guarded, and the engine's reply is a king step next to it
   *  that guards it — a king that could still castle before the step and cannot after (mirror #186: Qg4 and
   *  …Kf8). The reply is the defence, not a free move. */
  | { kind: 'king-guards'; unit: TryUnit; reply: string }
  /** The try opens a run of captures (two or more) that leaves only kings and pawns, and at its end a passed
   *  pawn of `runner`'s side stands outside the other king's square (`raceCountOn`), the engine giving that side
   *  three pawns or more: the trades let the pawn run through. `king`: the other king; `pushes`/`kingMoves`:
   *  the counts. */
  /** THE CHECK FIRST (an in-between check): a try of the mover's (`then`) loses `piece` on `from` to `punish`, and
   *  the engine's best move is a check that takes that piece off `from` to `to`, where `guard` (a unit of the
   *  mover's) covers it — and the best line plays `then` as the mover's very next move, with the piece safe. */
  | { kind: 'check-first'; piece: PieceSymbol; from: Square; to: Square; guard: TryUnit; then: string; punish: string }
  | { kind: 'runs-through'; runner: TryUnit; promo: Square; pushes: number; king: Square; kingMoves: number; traded: PieceSymbol[] }
  /** A piece steps off `square`, next to its own king, and the king could legally go there at once — but in the
   *  engine's line the mover's very next move puts the same piece back on `square` (after `reply`): the flight
   *  square is never used (mirror #124: Rhg1 "so the king gets a way out", and the rook returns to h1). */
  | { kind: 'flight-unused'; square: Square; piece: PieceSymbol; reply: string; back: string; /** mirror build 8c (-FRuD #124): `back` puts the rook straight back, or `king` = the king steps to another square while the freed one stays open. */ how: 'back' | 'king' }
  /** After the line has won `gainer` material and the other side has replied, a second capture of the gainer's
   *  (`capture`, of `unit`) wins `gain` more by the exchange count, on that board and still two moves later in the
   *  line; the engine's line plays `first` instead (mirror #183: the knight falls and Qxf8+ stays in reserve). */
  | { kind: 'also-hangs'; gainer: Color; capture: string; unit: TryUnit; gain: number; first: string }
  /** The other side's quiet moves in the engine's best line — a king step and
   *  a piece out — each played in another of the top lines too, and none of
   *  the top lines wins material for the side to move: their setup holds (his
   *  "if Black tucks the king away and plays …Nc5, he is solid"). */
  | { kind: 'setup-holds'; side: Color; moves: string[] }
  /** A pawn try leaves another pawn of the mover's with no pawn to guard it
   *  (`whyNotMove`'s pawn-loose read), but the line does not win it: the reply
   *  is a quiet move (his "had …f6 come earlier, e6 couldn't be won at once"). */
  | { kind: 'loose-holds'; pawn: TryUnit; reply: string }
  /** A capture try whose line runs on as captures only (three or more), and when
   *  the run stops the material is back where it was: the trades leave it level
   *  (OE2p #68: "Bxf6 leads to equal material after Black recaptures twice"). */
  | { kind: 'trades-level'; captures: number; squares: Square[] }
  /** THE DUST SETTLES WHERE IT STOOD: the line trades three or more units, a piece's worth or more, and at its quiet
   *  end the material count is exactly what it was on the board — where `side` was already `lead` ahead, and the
   *  engine does not score that side as worse. The try wins nothing back (mirror -FRuDd_oXz4 #52: …e4 hits two
   *  pieces, everything comes off, and the pawn already won stays won). */
  | { kind: 'settles-ahead'; side: Color; lead: number; captures: number; squares: Square[];
      /** REQUIRED: a pawn capture of the side ahead in the line that leaves its own file
       *  half-open onto a pawn of theirs (…cxb3 opens the c-file onto c3), or null. */
      opens: { san: string; file: string; target: Square } | null }
  /** A pawn try newly guards `hole`: an empty square deep in their camp no pawn of theirs can ever cover, now held
   *  by the `pawns` of the mover, with the mover's `knight` one jump away (mirror #213: exf5 and the knight on g5
   *  has e6). `guard`: a piece of theirs that covers the hole. */
  | { kind: 'backs-hole'; hole: Square; pawns: Square[]; knight: Square; guard: TryUnit | null }
  /** After a quiet move of the line, `shield` (a piece of the other side, under attack) cannot move at all: every
   *  legal move of it lets the same mate in one (`mate`), which was not there before that move. `answer`: the
   *  engine's next move in the line (mirror #276: …Qxh5 Rg1 and the bishop on g4 is tied to g7). */
  | { kind: 'shield-mate'; shield: TryUnit; mate: string; answer: string | null; answerCaptures: boolean }
  /** THE COMPARISON (two candidate moves on one board, both read): `mate` —
   *  the move (the try) runs into a forced mate (`mateLine`) while `better`
   *  goes on; `giveUp` when the better line gives up the mover's queen (OE2p
   *  #120: "give up the queen instead"). `equal` — two or more moves of
   *  different pieces the engine has within a fifth of a pawn (OE2p #147). */
  | { kind: 'compare'; mode: 'mate'; better: string; mateIn: number; mateLine: string[]; giveUp: TryUnit | null; giveLine: string[] }
  | { kind: 'compare'; mode: 'equal'; moves: string[] }
  /** `max-back`: the mover is a piece or more down with a unit hit by a pawn (`lost`);
   *  over every move read, the most its line wins back at its quiet end is `back` pawns (OE2p #70: "Black can
   *  get at most a pawn for the bishop"). */
  | { kind: 'compare'; mode: 'max-back'; back: number; best: string; lost: TryUnit | null }
  /** A pawn try that stands in the way of an enemy bishop or queen whose line, open up to the square,
   *  ran on to the mover's king's side (a square next to the king) (OMpu #150: "d5 would block the diagonal"). */
  | { kind: 'blocks-line'; slider: TryUnit; toward: Square;
    /** The unit of the mover the slider hit along that line before the try
     *  stepped in (the pawn on h7 a bishop on d3 aims at), or null when the
     *  line only runs on toward the king. */
    shields: TryUnit | null }
  /** A capture try answered by a capture that leaves the side ahead exactly as far ahead (a piece or more):
   *  the grab changes nothing (OE2p #71: "White takes Black's bishop and stays a piece up"). */
  | { kind: 'keeps-lead'; side: Color; lead: number; words: string; squares: Square[] }
  /** A try that opens a run of three or more captures, after which the mover is a piece or more up
   *  (Nd2 #141: "we take the rook, they take the bishop, we retake: still up a piece"). */
  | { kind: 'run-ends-up'; lead: number; words: string; squares: Square[] }
  /** THE TRAPPED PIECE (general): on a board of the line, a piece in the other half with no safe square
   *  (every move of it lost by the exchange count), and a move of the other side (`win`) that hits it and wins
   *  it, every escape still lost (QVw8 #153: "after Bxb3 the knight is trapped"). */
  | { kind: 'trapped'; unit: TryUnit; win: string;
    /** THE WAY OUT SHUT BY ITS OWN SIDE (mirror PmStO-m1Eu4 #126, Ncb5 on
     *  the bishop's b5): the line's move that trapped it put a piece of the
     *  unit's own side on a square the unit could safely go to a move before. */
    shutBy: TryUnit | null }
  /** The try puts a piece on a square an enemy bishop, rook or queen guards from a distance, the line opens with
   *  that guard taking it, and the line comes out worse for the mover: the guard is named (OMpu #144: "the
   *  bishop on b7 guards that square"). */
  | { kind: 'guarded-square'; square: Square; guard: TryUnit; take: string;
    /** When the king itself takes: a knight of the same side still on its back rank that guards the square too and
     *  could legally take there — the second guard a player overlooks (mirror #81) — else null. */
    second: TryUnit | null }
  /** NEARLY TRAPPED: on a board of the line, a piece (not a pawn or king) hit by the other side, with exactly
   *  one square it can go to without being lost (`out`) (MMEL #39: "only h6 open"; Nd2 #78). */
  | { kind: 'nearly-trapped'; unit: TryUnit; out: Square;
    /** its own king stands on a square next to it that the unit covers and nothing of theirs hits: the retreat its king takes away (mirror -FRuDd_oXz4 #285) */
    kingOn?: Square }
  /** STEP ASIDE, THEN RUN (mirror -FRuDd_oXz4 #313): the try moves a piece off `square`, a square next to its own
   *  king, and the king steps there later in the line (`kingMove`) with enemy pieces (`danger`) bearing on the
   *  squares round it. `inCheck`: the try answers a check, the king had no square, and `square` is one now (#306). */
  | { kind: 'clears-flight'; square: Square; piece: PieceSymbol; kingMove: string | null; between: string[]; danger: TryUnit[]; inCheck: boolean; blocks: boolean;
    /** THE SAME IDEA ON THE WRONG SQUARE (mirror -FRuDd_oXz4 #286/#302/#312): the piece lands on `square`, next to the
     *  square the king runs to, so it takes that square from the king; another try (`better`) steps the same piece off
     *  the same square to one that is not next to it, and the engine has this try `gapCp` (a pawn or more) below it. */
    takesNext?: { square: Square; better: string; gapCp: number } }
  /** A knight try lands one jump from `hole`: an empty square deep in their camp (their first three ranks, the
   *  c- to f-files) that no pawn of theirs can ever cover, that a pawn of the mover's backs, and that the knight did not eye before (mirror #210:
   *  after …f5, Ng5 heads for e6). `guard`: a piece of theirs that covers the hole. */
  | { kind: 'eyes-hole'; hole: Square; guard: TryUnit | null }
  /** THE PRESSURE ON A PINNED PIECE (mirror -FRuDd_oXz4 #12, "…Nxe4 with
   *  pressure on the knight on c3"): the try lands hitting a piece of theirs
   *  that is pinned to its king, and on the board it leaves that piece is hit
   *  more often than it is guarded — it cannot step away, so it must be
   *  guarded again. */
  | { kind: 'pinned-pressure'; pinned: TryUnit; pinner: TryUnit; attackers: number; guards: number }
  /** A discovered check whose moved piece hits `target`, and the reply is `target` itself stepping into the line
   *  of the check (mirror #355). */
  | { kind: 'check-blocked'; checker: TryUnit; target: TryUnit; reply: string }
  /** the reply to the try is a check with exactly one legal answer, a king step, and the try still stands (mirror -FRuDd_oXz4 #304: the check that is no longer mate) */
  /** the try is the engine's capture, and another capture, of a piece by a piece worth no more, is rated clearly worse (mirror -FRuDd_oXz4 #188: they cannot just take back on e5) */
  | { kind: 'other-capture-worse'; other: string; costCp: number; reply: string | null; hits: TryUnit | null }
  | { kind: 'check-one-way-out'; check: string; king: TryUnit; to: string; /** the check is the engine's own reply in the try's line (else: a queen check on the board after the try, read off the board alone) */ engine: boolean }
  /** The try hits `back`, the piece that gives the check once `front` steps off its line to the mover's king; in
   *  the line `front` does move with that check (`discovery`) and the try's piece takes `back` (`take`) (#179). */
  | { kind: 'back-piece'; front: TryUnit; back: TryUnit; discovery: string; take: string }
  /** The reply is a capture that leaves the line between `slider` (the mover's) and `target` (the replier's), and
   *  the slider takes it next (`take`): taking opened the line (mirror #74). */
  | { kind: 'take-opens-line'; reply: string; slider: TryUnit; target: TryUnit; take: string; line: 'file' | 'rank' | 'diagonal'; by: PieceSymbol }
  /** EVERY TAKE LOSES THE SAME PIECE (mirror -FRuDd_oXz4 #300): the mover is in check from one piece (`checker`)
   *  that can be taken in several ways; two or more of those captures (`takes`, by `by`) are each answered by
   *  the same capture (`reply`) that wins `lost` for good in the engine's line. `keeps`: a capture of the
   *  checker whose piece guards `lost` from its new square (`mated`: the engine has that capture mated). */
  | { kind: 'takes-all-lose'; checker: TryUnit; takes: string[]; by: PieceSymbol[]; reply: string; lost: TryUnit; keeps: { name: string; mated: boolean } | null }
  /** NOTHING SAVES BOTH (mirror -FRuDd_oXz4 #216): one unit of theirs (`forker`) hits two pieces of the mover's,
   *  each worth more than it; every legal move is read, the engine's best is one of the two (`gives`) taking a
   *  lesser unit (`for`) that is taken back at once, and every other move is at least `gapCp` worse. */
  | { kind: 'forced-give'; forker: TryUnit; forked: [TryUnit, TryUnit]; gives: TryUnit; for: TryUnit; next: string; gapCp: number }
  /** PINNED TO A LOOSE PIECE (mirror -FRuDd_oXz4 #191): the try's bishop, rook or queen hits `pinned` with `behind`
   *  on the same line right behind it, `behind` guarded by nothing; `pinned` is hit `attackers` times and guarded
   *  `defenders` times (fewer); the engine's line for the try takes one of the two (`taken`) and ends with that
   *  material in hand. `back`: the mover stood that much behind on the board, so it is won back. */
  /** The try leaves a loose piece a check of theirs also hits, but one reply
   *  answers the check and keeps the piece (`forkAnswered`): Bb5 and …Qa5+
   *  is met by Nc3, which blocks and guards the bishop. */
  /** Castling now is a mistake to a check-capture on the king's shield (the
   *  Greek gift), and the try leaves that shot standing: the king stays in
   *  the centre for now (…Bd7 against Bxh7+). */
  | { kind: 'castle-waits'; castle: string; shot: string }
  /** A pawn of theirs on `pawn` could be taken back now; the try develops a
   *  piece instead, the line leaves the mover a pawn down, and the engine
   *  still has the game level (`moverCp` within half a pawn): a gambit.
   *  `recapture`: the taking-back move the engine rates best, said beside. */
  | { kind: 'gambit'; pawn: TryUnit; recapture: string | null; /** a move the read has within `TRY_EQUAL_CP` of the recapture: then the recapture is not "the best move", only as good as it */ rival: string | null }
  | { kind: 'fork-answered'; check: string; piece: TryUnit; reply: string;
    /** The reply steps between the checker and the king and itself guards
     *  the piece. */
    blockGuards: boolean }
  | { kind: 'pin-loose'; pinned: TryUnit; behind: TryUnit; attackers: number; defenders: number; taken: TryUnit; back: boolean }
  /** THE PAWN LEAVES ITS HIT (mirror -FRuDd_oXz4 #181): a pawn push (a real mistake by the engine) steps the pawn
   *  off the square from which it hit `target`, a piece of theirs; the engine's best line (`bestName` first)
   *  takes that piece with that very pawn (`take`), and after the push nothing cheaper than the piece hits it. */
  | { kind: 'drops-hit'; target: TryUnit; from: Square; take: string }
  /** THE PIECE WAS A GUARD (mirror -FRuDd_oXz4 #180): the try moves a piece off the square from which it guarded
   *  `left`, a piece of the mover's; after the reply (`reply`, a quiet move) the exchange on `left`'s square wins
   *  it (the exchange or more), which it did not before the reply and would not with the guard still there. `cover`: the line's next move
   *  when it adds a guard to `left`. */
  /** THE WATCH ON AN OUTPOST GIVEN UP (358seoKegqA #110): the try is a quiet piece move off a square from
   *  which `piece` covered `square`; from its new square it no longer does, and `square` is an outpost for
   *  `knight`, a knight of theirs one jump away: in the mover's half past the centre line for them, no pawn
   *  of the mover's can ever hit it, and the knight lands there safely. */
  | { kind: 'outpost-watch-off'; piece: TryUnit; square: Square; knight: TryUnit }
  /** THE OUTPOST GETS ONE MORE GUARD (358seoKegqA #85): the try is a quiet piece move that brings `piece` to
   *  cover `square`, which it did not before; `square` is an outpost for `knight`, the mover's knight one jump
   *  away (past the mover's centre line, no pawn of the other side can ever hit it), another unit of the
   *  mover's covers it already, and a piece of the other side contests it. */
  | { kind: 'outpost-guard-on'; piece: TryUnit; square: Square; knight: TryUnit }
  /** The try puts a piece on a line in front of its own queen or king, with an enemy rook, bishop or queen
   *  looking down that line through one piece of its own side only: once that piece moves, the slider hits
   *  the try's piece with the queen (or king) behind it. */
  | { kind: 'xray-front'; piece: TryUnit; behind: TryUnit; blocker: TryUnit; slider: TryUnit; line: 'file' | 'rank' | 'diagonal' }
  /** ROOM FOR A FIANCHETTO (358seoKegqA #65/#66): the try is the knight's pawn one square up from home (b3/g3,
   *  …b6/…g6) with the bishop of that wing still on its home square, so the bishop can now step to the
   *  fianchetto square `square` on the long diagonal, which no pawn blunts within three squares; read only on
   *  a try the engine has close to its best. */
  | { kind: 'fianchetto-room'; bishop: TryUnit; square: Square }
  /** THE OUTPOST LOSES ITS LAST RIVAL BISHOP (358seoKegqA #74): the try takes `bishop`, the other side's last
   *  bishop of the colour of `square`, an outpost for `knight` (the mover's knight one jump away, past the
   *  mover's centre line, no pawn of the other side can ever hit it, a pawn of the mover's backs it). */
  | { kind: 'outpost-rival-gone'; bishop: TryUnit; square: Square; knight: TryUnit; dark: boolean }
  | { kind: 'leaves-guard'; left: TryUnit; from: Square; reply: string; cover: string | null;
    /** the line's next move adds a guard to `left`, yet the exchange on its square still wins `gain` (pawns' worth) */
    still?: { move: string; gain: number } }
  /** A DISCOVERED CHECK THAT DOES NO HARM (mirror -FRuDd_oXz4 #176): after the try (the engine's move or close to
   *  it, the mover a pawn or more ahead by the engine) their `front` can step off the line of `back` with check in
   *  two or more ways; none of those moves takes a piece, mates or hits the mover's queen (`queen`), and the
   *  engine's line plays one of them (`check`) with the mover still ahead. */
  | { kind: 'discovery-harmless'; front: TryUnit; back: TryUnit; queen: Square; check: string }
  /** THE DISCOVERY THE KING SIDESTEPS (6si_sctYAS0 #71, Nxe6 against the king
   *  on e7): the try puts the mover's piece as the only one between its own
   *  slider and their king — a discovered check ready — and the line's reply
   *  is the king stepping off that line, so the check never comes. */
  | { kind: 'discovery-dodged'; front: TryUnit; back: TryUnit; king: Square; reply: string; to: Square }
  /** THE HASTY CHECK (6si_sctYAS0 #130, Qc6+ …Kf7): the try checks, and the
   *  king's answer steps off its back rank and connects their rooks, which
   *  the king stood between. */
  | { kind: 'check-connects'; reply: string; rooks: [Square, Square] }
  /** TWO KNIGHTS, TWO JOBS (6si_sctYAS0 #149, Ne4 with the other knight for
   *  c4): the knight try newly guards `guards`, and the mover's other knight
   *  can hop to `to`, where it hits `pawn`, a pawn of theirs with no pawn to
   *  guard it that cannot advance — so it is not running away. */
  | { kind: 'knight-jobs'; guards: TryUnit; other: Square; to: Square; pawn: TryUnit }
  /** A GUARD THAT IS TIED DOWN, AND THE ATTACKER WITH IT (mirror -FRuDd_oXz4 #64/#65): the try (the engine's move or
   *  close to it) adds the guard `left` needs — before it the exchange on `guarded` won it for them (`take`), after
   *  it it does not — against one distant attacker (`attacker`); with that attacker gone the guard is not needed. */
  | { kind: 'tied-guard'; guarded: TryUnit; attacker: TryUnit; take: string }
  /** THE COUNT: at the line's quiet end, the unit on the square the line's capture run ended on is attacked
   *  and defended the same number of times (two or more): taking it does not win it (Nd2 #63/#64). */
  | { kind: 'count'; unit: TryUnit; attackers: number; defenders: number; take: string | null };

export interface TryLine {
  /** The try as a player names it ("…exd4"). */
  name: string;
  uci: string;
  /** The piece the try moves. */
  piece: PieceSymbol;
  mover: Color;
  /** The line from the board to the fact's board, as a player says it
   *  ("…exd4 cxd4"), the try first; the try alone when the fact is about it. */
  path: string[];
  pathUci: string[];
  claim: TryClaim;
  /** The try's cost against the engine's best, the mover's seat (cp). */
  costCp: number;
  /** The engine's best here, named ("…h6"); null when the try is it. */
  bestName: string | null;
  squares: string[];
  key: string;
  claims: string[];
  /** Why the try is a real candidate (the decider caps tries by it). */
  candidateWhy: CandidateWhy;
}

/** THE TRY'S PRICE: the claims that settle what the try comes to — material
 *  won or lost, the engine's word on it, a mate, the level or winning ending it
 *  reaches. Every other claim read past the try's own move describes a board
 *  ALONG its line ("after Nxc5 …Nd4, the knight is on d4, where it hits …"). */
const TRY_PRICE_KINDS: ReadonlySet<TryClaim['kind']> = new Set<TryClaim['kind']>([
  'wins', 'verdict', 'best-alone', 'recapture-loses', 'compare', 'other-capture-worse', 'threatens-mate', 'shield-mate',
  'settles-ahead', 'keeps-lead', 'trades-level', 'ending-level', 'level-ending', 'takes-all-lose', 'forced-give',
  'also-hangs', 'drops-hit', 'leaves-taken', 'lets-escape', 'gambit',
]);

/** WHAT A TRY'S FACT IS TO THE TRY: its PRICE (what it comes to), an EFFECT
 *  of the try itself (what it hits, threatens, unpins), or a description of a
 *  board ALONG its line — read past the try's own move and not a price
 *  ("after Nxc5 …Nd4, the knight is on d4, where it hits …"). A description
 *  is support for the try's price and why, never their lead (the composer). */
export type TryRole = 'price' | 'effect' | 'line';
export function tryLineRole(t: Pick<TryLine, 'path' | 'claim'>): TryRole {
  if (TRY_PRICE_KINDS.has(t.claim.kind)) return 'price';
  return t.path.length > 1 ? 'line' : 'effect';
}

/** How far into a try's line its boards are read (his tries run 2–5 moves; the material count needs the line to settle). */
export const TRY_PLIES = 12;
/** Costs (cp, mover's seat) for the engine's word on a try. */
const CLOSE_CP = 25;
const PLAYABLE_CP = 60;
const WORSE_CP = 150;

const V: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const dotted = (san: string, by: Color): string => `${by === 'b' ? '…' : ''}${san}`;
function boardOf(fen: string): Chess | null { try { return new Chess(fen); } catch { return null; } }
function play(b: Chess, uci: string): Move | null {
  try { return b.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return null; }
}
function uciOf(m: Pick<Move, 'from' | 'to' | 'promotion'>): string { return `${m.from}${m.to}${m.promotion ?? ''}`; }
function units(b: Chess, c: Color): TryUnit[] {
  const out: TryUnit[] = [];
  for (const row of b.board()) for (const p of row) if (p && p.color === c) out.push({ piece: p.type, square: p.square, color: p.color });
  return out;
}
function material(b: Chess, c: Color): number { return units(b, c).reduce((s, u) => s + V[u.piece], 0); }
const FILES = 'abcdefgh';
function sq(f: number, r: number): Square | null { return f >= 0 && f < 8 && r >= 1 && r <= 8 ? (`${FILES[f]}${r}` as Square) : null; }
/** Units of `side` the piece on `from` attacks on `b`. */
function hitsFrom(b: Chess, from: Square): TryUnit[] {
  const p = b.get(from);
  if (!p) return [];
  return units(b, other(p.color)).filter((u) => b.attackers(u.square, p.color).includes(from));
}
/** A unit of the side not to move is in danger: hit and not guarded, or hit
 *  by something worth less. */
function inDanger(b: Chess, u: TryUnit, hitterValue: number): boolean {
  if (u.piece === 'k') return false;
  const guarded = b.attackers(u.square, u.color).length > 0;
  return !guarded || hitterValue < V[u.piece];
}

interface LineWalk { boards: Chess[]; moves: Move[] }
const LEDGER_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
/** The try's leading run of captures: at its end, is the material back where it started? */
function tradesLevelRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  if (!w.moves[0]?.captured) return null;
  let net = 0; let at = -1;
  const mover = w.moves[0].color;
  for (let i = 0; i < w.moves.length; i += 1) {
    const m = w.moves[i];
    if (!m.captured) break;
    net += (m.color === mover ? 1 : -1) * (LEDGER_VALUE[m.captured] ?? 0);
    at = i;
  }
  if (at < 2 || net !== 0) return null;
  // "Nobody is ahead" is a claim about the board, not only about the run: the count must be level there.
  if (material(w.boards[at + 1], 'w') !== material(w.boards[at + 1], 'b')) return null;
  // …and a pawn that runs through to queen at the run's end is somebody ahead (`runs-through` says it).
  if (raceCountOn(w.boards[at + 1].fen())?.kind === 'runner') return null;
  return { claim: { kind: 'trades-level', captures: at + 1, squares: [...new Set(w.moves.slice(0, at + 1).map((m) => m.to as Square))] }, at };
}

/** The try's leading run of captures ends on kings and pawns only, with a passed pawn the other king cannot
 *  catch (the rule of the square, `raceCountOn`) — and the engine gives that pawn's side three pawns or more. */
const RUNS_THROUGH_CP = 300;
function runsThroughRead(w: LineWalk, moverCp: number): { claim: TryClaim; at: number } | null {
  if (!w.moves[0]?.captured) return null;
  let at = -1;
  for (let i = 0; i < w.moves.length; i += 1) { if (!w.moves[i].captured) break; at = i; }
  if (at < 1) return null;
  const end = w.boards[at + 1];
  const rc = raceCountOn(end.fen());
  if (!rc || rc.kind !== 'runner') return null;
  const side = (rc.runners.w ? 'w' : 'b') as Color;
  const r = rc.runners[side];
  if (!r) return null;
  const mover = w.moves[0].color;
  if ((side === mover ? moverCp : -moverCp) < RUNS_THROUGH_CP) return null;
  const king = units(end, other(side)).find((u) => u.piece === 'k');
  if (!king) return null;
  const traded = [...new Set(w.moves.slice(0, at + 1).map((m) => m.captured as PieceSymbol).filter((p) => p !== 'p'))];
  return { claim: { kind: 'runs-through', runner: { piece: 'p', square: r.square, color: side }, promo: r.promo as Square, pushes: r.pushes, king: king.square, kingMoves: r.kingMoves, traded }, at };
}

/** The best line's first move is a check by the piece a try of the mover's loses, onto a square a unit of the
 *  mover's guards; the mover's next move in that line is the same try, and the line then loses nothing. */
function checkFirstRead(bw: LineWalk, t: { name: string; uci: string; lost: TryUnit; line: readonly string[] }, mover: Color): TryClaim | null {
  if (bw.moves.length < 3) return null;
  const c = bw.moves[0];
  if (!c.san.includes('+') || c.piece === 'k' || t.lost.color !== mover || c.from !== t.lost.square) return null;
  if (uciOf(bw.moves[2]) !== t.uci) return null;
  const after = bw.boards[1];
  const g = after.attackers(c.to as Square, mover)[0];
  const gp = g ? after.get(g) : null;
  if (!g || !gp) return null;
  const won = winsRead(bw, mover);
  if (won && won.claim.kind === 'wins' && won.claim.gainer !== mover && !won.claim.back) return null;
  let punish: string;
  try { const b = new Chess(bw.boards[0].fen()); b.move(t.line[0]); const r = b.move(t.line[1]); punish = dotted(r.san, r.color); } catch { return null; }
  return { kind: 'check-first', piece: c.piece, from: c.from as Square, to: c.to as Square, guard: { piece: gp.type, square: g, color: mover }, then: t.name, punish };
}

/** The line trades a piece's worth or more and settles on the count the board already had, one side ahead. */
function settlesAheadRead(w: LineWalk, moverCp: number): { claim: TryClaim; at: number } | null {
  const q = quietIndex(w);
  if (q < 0) return null;
  const mover = w.moves[0].color;
  const bal = (b: Chess): number => material(b, mover) - material(b, other(mover));
  const start = bal(w.boards[0]);
  if (Math.abs(start) < 1 || bal(w.boards[q + 1]) !== start) return null;
  const caps = w.moves.slice(0, q + 1).map((m, i) => ({ m, i })).filter(({ m }) => m.captured);
  if (caps.length < 3 || !caps.some(({ m }) => m.color === mover) || !caps.some(({ m }) => m.color !== mover)) return null;
  if (caps.reduce((n, { m }) => n + V[m.captured as PieceSymbol], 0) < 6) return null;
  // Said of the try of the side that is BEHIND, and only a try that starts the trades itself: a capture, a check,
  // or a move whose piece hits a piece of theirs (the shot that looks as if it wins something back). A quiet move
  // of the side ahead, or one the trades merely follow, was never an attempt to win material.
  if (start > 0) return null;
  const side = other(mover);
  const shot = w.moves[0];
  if (!shot.captured && !shot.san.includes('+') && !hitsFrom(w.boards[1], shot.to as Square).some((u) => u.color !== mover && u.piece !== 'p' && u.piece !== 'k')) return null;
  // The engine must not score the side that is ahead as worse: "still ahead" is then no comfort.
  if (-moverCp < 0) return null;
  // Nothing may hang when the count is taken: the side to move at the quiet board has no capture that gains.
  const end = w.boards[q + 1];
  const fen = end.fen();
  if (end.moves({ verbose: true }).some((m) => m.captured && legalSeeGainFor(fen, m.to as Square, end.turn()) > 0)) return null;
  const at = caps[caps.length - 1].i;
  // The file the trades open for the side ahead (mirror 26ZXZEiudhA #135):
  // its pawn captured off a file where no pawn of its own is left, and a pawn
  // of theirs stands on that file at the quiet end.
  let opens: { san: string; file: string; target: Square } | null = null;
  for (const { m } of caps) {
    if (m.color !== side || m.piece !== 'p' || m.from[0] === m.to[0]) continue;
    const file = m.from[0];
    const sq = (r: number): Square => `${file}${r}` as Square;
    let own = false; let target: Square | null = null;
    for (let r = 1; r <= 8; r += 1) { const p = end.get(sq(r)); if (p?.type === 'p') { if (p.color === side) own = true; else target ??= sq(r); } }
    if (!own && target) { opens = { san: `${m.color === 'b' ? '…' : ''}${m.san}`, file, target }; break; }
  }
  return { claim: { kind: 'settles-ahead', side, lead: Math.abs(start), captures: caps.length, squares: [...new Set(caps.map(({ m }) => m.to as Square))], opens }, at };
}

/** A mate in one for the side to move on `b` (its SAN), or null. */
function mateInOne(b: Chess): string | null {
  return b.moves().find((s) => s.endsWith('#')) ?? null;
}
/** After a quiet, non-checking move of the line, a hit piece of the other side that cannot move: each of its legal
 *  moves allows one and the same mate in one, and no such mate stood before the move. */
function shieldMateRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  for (let i = 0; i < Math.min(w.moves.length, 6); i += 1) {
    const mv = w.moves[i];
    if (mv.captured || mv.san.includes('+')) continue;
    const b = w.boards[i + 1];
    const a = mv.color; const them = other(a);
    if (b.turn() !== them || b.inCheck()) continue;
    const asA = asTurn(b, a);
    if (!asA || mateInOne(asA)) continue; // a mate already threatened outright is another finding
    for (const x of units(b, them)) {
      if (x.piece === 'k' || x.piece === 'p' || b.attackers(x.square, a).length === 0) continue;
      const moves = b.moves({ verbose: true, square: x.square });
      if (moves.length === 0) continue;
      let mate: string | null = null; let all = true;
      for (const xm of moves) {
        const c = new Chess(b.fen());
        c.move({ from: xm.from, to: xm.to, promotion: xm.promotion });
        const m1 = c.isCheck() ? null : mateInOne(c);
        if (!m1 || (mate && m1 !== mate)) { all = false; break; }
        mate = m1;
      }
      if (!all || !mate) continue;
      // New with this move: on the board before it the same piece could move without the mate.
      // …read on that board with the other side to move; where the mover stood in check there (no such board), on
      // the board before the other side's last move. No earlier board to read = not said.
      const prev = asTurn(w.boards[i], them) ?? (i >= 1 && w.boards[i - 1].turn() === them ? w.boards[i - 1] : null);
      if (!prev || prev.inCheck()) continue;
      const px = prev.get(x.square);
      if (px && px.type === x.piece && px.color === x.color) {
        const pm = prev.moves({ verbose: true, square: x.square });
        const tied = pm.length > 0 && pm.every((xm) => { const c = new Chess(prev.fen()); c.move({ from: xm.from, to: xm.to, promotion: xm.promotion }); return !c.isCheck() && !!mateInOne(c); });
        if (tied) continue;
      }
      const next = w.moves[i + 1];
      return { claim: { kind: 'shield-mate', shield: x, mate: dotted(mate, a), answer: next ? dotted(next.san, next.color) : null, answerCaptures: !!next?.captured }, at: i };
    }
  }
  return null;
}

/** A pawn try that newly guards a hole deep in their camp which a knight of the mover's is one jump from. */
function backsHoleRead(fen: string, m: Move): TryClaim | null {
  if (m.piece !== 'p') return null;
  const before = boardOf(fen); const after = boardOf(fen);
  if (!before || !after || !play(after, uciOf(m))) return null;
  const deep = (s: Square): boolean => (m.color === 'w' ? Number(s[1]) >= 6 : Number(s[1]) <= 3) && 'cdef'.includes(s[0]);
  const pawnsOn = (b: Chess, s: Square): Square[] => b.attackers(s, m.color).filter((x) => b.get(x)?.type === 'p');
  for (const kn of units(after, m.color).filter((u) => u.piece === 'n')) {
    for (const hole of knightSquares(kn.square)) {
      if (!deep(hole) || !isHole(after, hole, m.color)) continue;
      const pawns = pawnsOn(after, hole);
      if (!pawns.includes(m.to) || pawnsOn(before, hole).includes(m.to)) continue;
      // The knight must be able to go there (not pinned to its king).
      const asMover = asTurn(after, m.color);
      if (!asMover || !asMover.moves({ verbose: true, square: kn.square }).some((x) => x.to === hole)) continue;
      const them = other(m.color);
      const g = after.attackers(hole, them).map((s) => ({ s, p: after.get(s) })).find((x) => x.p && x.p.type !== 'k');
      return { kind: 'backs-hole', hole, pawns: [...pawns].sort(), knight: kn.square, guard: g && g.p ? { piece: g.p.type, square: g.s, color: g.p.color } : null };
    }
  }
  return null;
}

function walk(fen: string, uci: readonly string[], n: number): LineWalk | null {
  const b = boardOf(fen);
  if (!b) return null;
  const boards: Chess[] = [new Chess(b.fen())];
  const moves: Move[] = [];
  for (const u of uci.slice(0, n)) {
    const m = play(b, u);
    if (!m) break;
    moves.push(m);
    boards.push(new Chess(b.fen()));
  }
  return moves.length ? { boards, moves } : null;
}
const sansTo = (w: LineWalk, i: number): string[] => w.moves.slice(0, i + 1).map((m) => dotted(m.san, m.color));
const ucisTo = (w: LineWalk, i: number): string[] => w.moves.slice(0, i + 1).map(uciOf);
/** The quiet end: the first board past the try whose move was neither a
 *  capture nor a check, after any capture run settles (index into moves). */
function quietIndex(w: LineWalk): number {
  for (let i = 1; i < w.moves.length - 1; i += 1) {
    const m = w.moves[i];
    if (m.captured || m.san.includes('+')) continue;
    const next = w.moves.slice(i + 1, i + 3);
    if (next.some((x) => x.captured || x.san.includes('+'))) continue;
    return i;
  }
  return -1;
}

// ── the families ────────────────────────────────────────────────────────────

/** Material the line wins at its quiet end, for either side (a pawn or
 *  more); or material one side had lost in the line and wins back. */
function winsRead(w: LineWalk, mover: Color): { claim: TryClaim; at: number } | null {
  const q = quietIndex(w);
  if (q < 0) return null;
  const start = material(w.boards[0], mover) - material(w.boards[0], other(mover));
  const diffAt = (i: number): number => material(w.boards[i + 1], mover) - material(w.boards[i + 1], other(mover)) - start;
  const end = diffAt(q);
  for (const gainer of [mover, other(mover)] as const) {
    const sign = gainer === mover ? 1 : -1;
    const endFor = end * sign;
    // The gainer's last capture through the quiet end.
    let at = -1;
    for (let i = 0; i <= q; i += 1) if (w.moves[i].color === gainer && w.moves[i].captured) at = i;
    if (at < 0) continue;
    let low = 0;
    for (let i = 0; i < at; i += 1) low = Math.min(low, diffAt(i) * sign);
    const startFor = start * sign;
    // Won back: the gainer went behind in the line and comes back level, or
    // stood behind on the board itself and the capture only levels it (a
    // recapture).
    const back = (low <= -2 && endFor >= -0.5 && endFor <= 0.5) || (startFor <= -1 && endFor >= 1 && endFor <= -startFor + 0.5);
    if (endFor < 1 && !back) continue;
    // WON ONLY WHEN IT CANNOT BE TAKEN STRAIGHT BACK (danya unfired, Four
    // Knights after …Nf6: "d4 …exd4 wins your pawn on d4 for them" — Nxd4
    // takes it back at once; the engine's line chose Nd5 instead, a gambit,
    // the other side's choice). Right after the gainer's last capture the
    // other side is to move: when one of its legal captures nets back at
    // least what the line counts as won (the exchange count, pins and all),
    // the material is not won by force and no win is claimed.
    // A WIN BACK THAT IS LOST AGAIN AT ONCE is no win back either
    // (0ipLPOAN_m8: "…Nxd5 cxd5 …Bxa1, you win back their rook on a1" with
    // the knight on a5 hit by the b-pawn: bxa5 and the gainer ends behind):
    // a capture of the other side that nets more than the gain, and at least
    // a minor's worth, takes it away.
    if (at + 1 < w.boards.length) {
      const after = w.boards[at + 1];
      if (after.turn() !== gainer) {
        const fen = after.fen();
        const regain = after.moves({ verbose: true }).filter((m) => m.captured).reduce((best, m) => Math.max(best, legalSeeGainFor(fen, m.to as Square, after.turn())), 0);
        // …counted against what the gainer HOLDS right after that capture,
        // not against the line's end: the end already has the other side's
        // later captures in the line taken off (mirror -FRuDd_oXz4 #80:
        // …Nxh4 gxh4 …Qxh4+ — the knight is won for two pawns, and …Qxh4+,
        // a move of the line itself, was read as taking it "straight back").
        const held = diffAt(at) * sign;
        if (!back && regain >= Math.max(endFor, held)) continue;
        if (back && regain > endFor && regain >= 2) continue;
      }
    }
    // The unit named is the one the gainer really nets: its biggest capture
    // worth more than everything taken back from it, or the capture worth
    // exactly the net (a pawn won in a trade of pieces); else the capture
    // that settles it, said with the net.
    const caps = w.moves.slice(0, q + 1).map((x, i) => ({ x, i })).filter(({ x }) => x.captured);
    const lost = caps.filter(({ x }) => x.color !== gainer).reduce((n, { x }) => n + V[x.captured as PieceSymbol], 0);
    const mine = caps.filter(({ x }) => x.color === gainer);
    const big = [...mine].sort((a, c) => V[c.x.captured as PieceSymbol] - V[a.x.captured as PieceSymbol])[0];
    const exact = [...mine].reverse().find(({ x }) => V[x.captured as PieceSymbol] === Math.round(endFor));
    const named = !!(big && V[big.x.captured as PieceSymbol] > lost) || !!exact;
    const pick = big && V[big.x.captured as PieceSymbol] > lost ? big : exact ?? mine[mine.length - 1];
    // En passant takes the pawn beside the landing square (0ipLPOAN_m8: "…e5
    // dxe6 … your pawn on e6" — the pawn stood on e5).
    const unitSq = (pick.x.flags.includes('e') ? `${pick.x.to[0]}${pick.x.from[1]}` : pick.x.to) as Square;
    const unit: TryUnit = { piece: pick.x.captured as PieceSymbol, square: unitSq, color: other(gainer) };
    const abs = material(w.boards[q + 1], gainer) - material(w.boards[q + 1], other(gainer));
    const took = back ? [...caps].reverse().find(({ x, i }) => i < pick.i && x.color !== gainer) : undefined;
    // …only a unit that stood there from the start, away from the win back's square: a piece the line itself moved
    // in and gave (…Ng4+ hxg4) or a recapture on one square (…Bxc3+ bxc3) is the trade the line already shows.
    const stood = !!took && !took.x.flags.includes('e') && took.x.to !== unitSq
      && w.boards[0].get(took.x.to as Square)?.color === gainer && w.boards[0].get(took.x.to as Square)?.type === took.x.captured
      && !w.moves.slice(0, took.i).some((x) => x.to === took.x.to);
    const backFor: TryUnit | undefined = took && stood && V[took.x.captured as PieceSymbol] === V[unit.piece] && took.x.captured !== 'k'
      ? { piece: took.x.captured as PieceSymbol, square: (took.x.flags.includes('e') ? `${took.x.to[0]}${took.x.from[1]}` : took.x.to) as Square, color: gainer } : undefined;
    // WHAT THE GAINER PAID FOR IT in the line (Danya v4 …fxg4 gxf4 …gxf3:
    // the queen goes for two knights): the other side's captures, minor
    // pieces and up.
    // …through the gainer's last capture, the line the sentence says.
    const paid = w.moves.slice(0, at + 1).filter((x) => x.color !== gainer && x.captured && x.captured !== 'p').map((x) => x.captured as PieceSymbol);
    const imbalance = twoMinorsForRook(w.moves.slice(0, at + 1), w.boards[at + 1]);
    return { claim: { kind: 'wins', gainer, unit, back, net: Math.max(0, endFor), named: named || back, paid, imbalance, ...(backFor ? { backFor } : {}), ...(back && abs <= -2 && startFor >= -V[unit.piece] - 1.5 ? { stillBehind: abs } : {}) }, at };
  }
  return null;
}

const CENTRE_PAIRS: Array<[Square, Square]> = [['d4', 'e4'], ['d5', 'e5'], ['c4', 'd4'], ['c5', 'd5'], ['e4', 'f4'], ['e5', 'f5']];
function hasPair(b: Chess, c: Color, pair: [Square, Square]): boolean {
  return pair.every((s) => { const p = b.get(s); return !!p && p.type === 'p' && p.color === c; });
}
/** The pair stands free: no pawn of theirs hits it or stands right in front. */
function freePair(b: Chess, c: Color, pair: [Square, Square]): boolean {
  if (!hasPair(b, c, pair)) return false;
  const dir = c === 'w' ? 1 : -1;
  return pair.every((s) => {
    const f = FILES.indexOf(s[0]); const r = Number(s[1]);
    for (const df of [-1, 0, 1]) {
      const t = sq(f + df, r + dir);
      const p = t ? b.get(t) : null;
      if (p && p.type === 'p' && p.color !== c) return false;
    }
    return true;
  });
}
/** The line hands a side two centre pawns abreast on its own half's edge. */
function centreRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const qi = quietIndex(w);
  const q = Math.min(qi < 0 ? w.moves.length - 1 : qi, 3);
  for (let i = 0; i <= q; i += 1) {
    const b = w.boards[i + 1];
    for (const c of ['w', 'b'] as const) {
      for (const pair of CENTRE_PAIRS.filter((p) => (c === 'w' ? p[0].endsWith('4') : p[0].endsWith('5')))) {
        if (!pair.some((s) => s[0] === 'd' || s[0] === 'e')) continue;
        if (freePair(b, c, pair) && !freePair(w.boards[0], c, pair) && w.moves[i].captured) {
          // Nothing of the other side's pawns can strike the pair at once.
          return { claim: { kind: 'centre', side: c, squares: pair }, at: i };
        }
      }
    }
  }
  return null;
}

function bishops(b: Chess, c: Color): number { return units(b, c).filter((u) => u.piece === 'b').length; }
function bishopPairRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  for (let i = 0; i < w.moves.length; i += 1) {
    const m = w.moves[i];
    const after = w.boards[i + 1];
    if (m.piece === 'n' && m.captured === 'b' && bishops(after, m.color) === 2 && bishops(after, other(m.color)) === 0) {
      return { claim: { kind: 'bishop-pair', side: m.color, capture: dotted(m.san, m.color) }, at: i };
    }
    // A bishop for a knight, taken back by a pawn: structure against the pair
    // (Danya weighs exactly this — the pawns get damaged, but the recapturer
    // gets the bishop pair).
    const r = w.moves[i + 1];
    if (m.piece === 'b' && m.captured === 'n' && r && r.piece === 'p' && r.to === m.to) {
      const end = w.boards[i + 2];
      const side = r.color;
      if (bishops(end, side) === 2 && bishops(end, m.color) < 2) {
        const doubled = recaptureDamage(new Chess(after.fen()), m.to) === 'doubled';
        // THE PAWN THAT TOOK BACK HAS A JOB AHEAD (mirror -FRuDd_oXz4 #15):
        // one step on, it guards a pawn of its own in the other half that
        // it does not guard now.
        let backs: { push: string; pawn: string } | undefined;
        const step = `${r.to[0]}${Number(r.to[1]) + (side === 'w' ? 1 : -1)}` as Square;
        if (/^[a-h][1-8]$/.test(step) && !end.get(step)) {
          const row = Number(step[1]) + (side === 'w' ? 1 : -1);
          const pawn = [step.charCodeAt(0) - 1, step.charCodeAt(0) + 1].filter((f) => f >= 97 && f <= 104).map((f) => `${String.fromCharCode(f)}${row}` as Square)
            .find((x) => { const u = end.get(x); return !!u && u.type === 'p' && u.color === side && (side === 'w' ? row >= 5 : row <= 4); });
          if (pawn) backs = { push: step, pawn };
        }
        return { claim: { kind: 'bishop-pair', side, capture: dotted(m.san, m.color), given: true, doubled, ...(backs ? { backs } : {}) }, at: i + 1 };
      }
    }
  }
  return null;
}

/** THE QUEEN OUT OF PLAY (mirror -FRuDd_oXz4 #232): `color`'s one queen, on
 *  the rim (a- or h-file), does nothing on board `b` — it hits no unit of the other
 *  side that is loose (nothing guards it) and does not hit their king — and
 *  every square it can go to without losing it there (the legal exchange) is
 *  the same: on its own wing (that file or the one beside it), nothing loose
 *  hit, no check. A queen on e7 hitting nothing is a queen in a closed game,
 *  not one out of play (bench sample, 2026-12-15). Null when the queen does anything,
 *  has no safe square at all (that is the `stuck` read's, not this), or a
 *  side is in check. */
export function queenOutOfPlay(b: Chess, color: Color): TryUnit | null {
  if (b.inCheck()) return null;
  const queens = units(b, color).filter((u) => u.piece === 'q');
  if (queens.length !== 1) return null;
  const q = queens[0];
  // On the rim (the a- or h-file), and kept there: every safe square is on
  // that file or the one beside it.
  const wing = q.square[0] === 'h' ? 'gh' : q.square[0] === 'a' ? 'ab' : null;
  if (!wing) return null;
  const enemy = other(color);
  const busy = (board: Chess, from: Square): boolean => units(board, enemy).some((u) =>
    board.attackers(u.square, color).includes(from) && (u.piece === 'k' || board.attackers(u.square, enemy).length === 0));
  if (busy(b, q.square)) return null;
  const pass = asTurn(b, color);
  if (!pass) return null;
  let safe = 0;
  for (const m of pass.moves({ square: q.square, verbose: true })) {
    const c = new Chess(pass.fen());
    c.move({ from: m.from, to: m.to });
    if (legalSeeGainFor(c.fen(), m.to, enemy) > 0) continue;
    safe += 1;
    if (!wing.includes(m.to[0]) || busy(c, m.to)) return null;
  }
  return safe > 0 ? q : null;
}

/** THE ROOM MADE FOR A BREAK, NOT USED (mirror -FRuDd_oXz4 #51, a knight off
 *  f6 so the f-pawn can go to f5): the try is a piece move off the square right
 *  in front of a pawn of the mover's; from there the pawn could step (one, or
 *  two from its start) to a square where it hits a pawn of theirs. Kept only
 *  when the engine's own line does not use the room: the same piece's very next
 *  move walks it back to the square it left — the purpose was there, the line
 *  says it is not on. Read off the line alone. */
function roomUnusedRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const m = w.moves[0];
  if (!m || m.piece === 'p' || m.piece === 'k' || m.captured) return null;
  const c = m.color;
  const dir = c === 'w' ? 1 : -1;
  const f = FILES.indexOf(m.from[0]); const r = Number(m.from[1]);
  const pawnSq = sq(f, r - dir);
  const after = w.boards[1];
  const pawn = pawnSq ? after.get(pawnSq) : null;
  if (!pawnSq || !pawn || pawn.type !== 'p' || pawn.color !== c) return null;
  const startRank = c === 'w' ? 2 : 7;
  const steps = [r];
  if (r - dir === startRank && !after.get(sq(f, r + dir) as Square)) steps.push(r + dir);
  let push: Square | null = null; let target: TryUnit | null = null;
  for (const rr of steps) {
    for (const df of [-1, 1]) {
      const t = sq(f + df, rr + dir);
      const u = t ? after.get(t) : null;
      if (t && u && u.type === 'p' && u.color !== c) { push = sq(f, rr); target = { piece: 'p', square: t, color: u.color }; break; }
    }
    if (push) break;
  }
  if (!push || !target) return null;
  // STRAIGHT back: the mover's very next move in the line (bench sample
  // 2026-12-15: a knight that came home eight plies later, after the game had
  // moved on, is not a move that undid itself).
  const x = w.moves[2];
  if (x && x.color === c && x.from === m.to && x.to === m.from && x.piece === m.piece) {
    return { claim: { kind: 'room-unused', piece: m.piece, home: m.from, push, target }, at: 2 };
  }
  return null;
}

/** Where a line's first capture run settles: the mover's capture after which
 *  the next move takes nothing (index into moves), or -1. */
function settleIndex(w: LineWalk, mover: Color): number {
  for (let i = 0; i < w.moves.length - 1; i += 1) {
    if (w.moves[i].color === mover && w.moves[i].captured && !w.moves[i + 1].captured) return i;
  }
  return -1;
}
/** The square the mover's piece that started on `from` stands on after move
 *  `upTo` of the line, or null once it is taken. */
function trackTo(w: LineWalk, from: Square, upTo: number): Square | null {
  let at: Square = from;
  for (let i = 0; i <= upTo; i += 1) {
    const x = w.moves[i];
    if (x.from === at) at = x.to;
    else if (x.to === at) return null;
  }
  return at;
}
/** The try takes a bishop with a minor, and the bishop — not pinned — had
 *  two safe squares or fewer on the board before it (`pieceSafeSquares`). */
function tradesPoorRead(fen: string, m: Move): TryClaim | null {
  // A BISHOP short of squares is a bad piece; a knight or bishop held by a
  // pin is not (it is pinned, not passive: Bxd7+ on a pinned knight).
  if (m.captured !== 'b' || (m.piece !== 'n' && m.piece !== 'b')) return null;
  const b = boardOf(fen);
  if (!b || pinsOn(b, m.color).some((p) => p.pinned.square === m.to)) return null;
  // A bishop beside its own king guards it: that is work, not idleness.
  const king = units(b, m.color === 'w' ? 'b' : 'w').find((u) => u.piece === 'k');
  if (king && Math.max(Math.abs(FILES.indexOf(king.square[0]) - FILES.indexOf(m.to[0])), Math.abs(+king.square[1] - +m.to[1])) <= 1) return null;
  const safe = pieceSafeSquares(fen, m.to);
  if (!safe || safe.length > 2) return null;
  return { kind: 'trades-poor', taken: { piece: m.captured, square: m.to, color: m.color === 'w' ? 'b' : 'w' }, by: m.piece, squares: safe };
}
/** The try hits a piece of theirs it did not hit before (a minor or more)
 *  that then has no safe square, and within the next four moves the line
 *  moves that piece away to a square the try's side cannot win it on. */
function hitEscapesRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t0 = w.moves[0];
  if (!t0 || t0.captured || !w.boards[1]) return null;
  const b0 = w.boards[0]; const b1 = w.boards[1];
  const them = other(t0.color);
  const hit = units(b1, them).find((u) => u.piece !== 'p' && u.piece !== 'k' && b1.attackers(u.square, t0.color).includes(t0.to) && !b0.attackers(u.square, t0.color).includes(t0.from));
  if (!hit) return null;
  // …and the piece has no safe square right then: a plain retreat is no
  // escape worth naming.
  const safe = pieceSafeSquares(b1.fen(), hit.square);
  if (!safe || safe.length > 0) return null;
  for (let i = 1; i < Math.min(w.moves.length, 5); i += 1) {
    const x = w.moves[i];
    if (x.color === t0.color && x.to === hit.square) return null; // taken first
    if (x.color !== them || x.from !== hit.square) continue;
    const there = w.boards[i + 1];
    try { if (legalSeeGainFor(there.fen(), x.to, t0.color) >= 1) return null; } catch { return null; }
    return { claim: { kind: 'hit-escapes', unit: hit, line: w.moves.slice(1, i + 1).map((y) => dotted(y.san, y.color)), to: x.to }, at: i };
  }
  return null;
}
/** The try captures, the reply takes back with a rook, and their other rook
 *  can then step onto the same file — a file with no pawn of theirs on it. */
function rooksDoubleRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t0 = w.moves[0]; const r = w.moves[1]; const b = w.boards[2];
  if (!t0 || !r || !b || !t0.captured || r.piece !== 'r' || !r.captured || r.to !== t0.to) return null;
  const file = r.to[0];
  const pawns = (c: Color): boolean => [1, 2, 3, 4, 5, 6, 7, 8].some((k) => { const x = b.get(`${file}${k}` as Square); return !!x && x.type === 'p' && x.color === c; });
  if (pawns(r.color)) return null;
  const own = asTurn(b, r.color);
  if (!own) return null;
  const join = own.moves({ verbose: true }).find((x) => x.piece === 'r' && x.from !== r.to && x.to[0] === file && x.from[0] !== file && !x.captured);
  if (!join) return null;
  return { claim: { kind: 'rooks-double', reply: dotted(r.san, r.color), rook: join.from, join: join.to, file, open: !pawns(t0.color) }, at: 1 };
}
/** The engine's best moves a piece of the mover's (a minor or more) off a
 *  square the other side attacks, the try does not move it, and the try's
 *  reply takes it there. */
function leavesTakenRead(w: LineWalk, bw: LineWalk): { claim: TryClaim; at: number } | null {
  const b0 = bw.moves[0]; const t0 = w.moves[0]; const r = w.moves[1];
  if (!b0 || !t0 || !r || b0.captured || (LEDGER_VALUE[b0.piece] ?? 0) < 3) return null;
  if (t0.from === b0.from || r.to !== b0.from || r.captured !== b0.piece) return null;
  return { claim: { kind: 'leaves-taken', unit: { piece: b0.piece, square: b0.from, color: b0.color }, reply: dotted(r.san, r.color), best: dotted(b0.san, b0.color) }, at: 1 };
}
/** The engine's best takes a piece of theirs (a minor or more), the try does
 *  not, and the try's reply moves that very piece off its square. */
function letsEscapeRead(w: LineWalk, bw: LineWalk): { claim: TryClaim; at: number } | null {
  const b0 = bw.moves[0]; const t0 = w.moves[0]; const r = w.moves[1];
  if (!b0 || !t0 || !r || !b0.captured || (LEDGER_VALUE[b0.captured] ?? 0) < 3) return null;
  if (t0.to === b0.to || r.from !== b0.to) return null;
  // GETS AWAY means it stays: a queen that "escapes" into a trade (…Qxd2
  // Nxd2) was not saved. The mover cannot win it on its new square.
  const there = w.boards[2];
  if (!there) return null;
  try { if (legalSeeGainFor(there.fen(), r.to, other(r.color)) >= 1) return null; } catch { return null; }
  return { claim: { kind: 'lets-escape', unit: { piece: b0.captured, square: b0.to, color: r.color }, reply: dotted(r.san, r.color), best: dotted(b0.san, b0.color) }, at: 1 };
}
/** THE SAME TRADE, A WORSE LANDING SQUARE (mirror -FRuDd_oXz4 #346): the try
 *  and the best each end their first capture run (the mover's last capture)
 *  with the same material count; a piece of the mover's ends that run on a
 *  different square in each; in the best line it hits a loose unit of theirs
 *  (no guard, not the king), in the try's it hits nothing loose. Pure reads of
 *  the two lines' boards. */
function landsWorseRead(w: LineWalk, bw: LineWalk, mover: Color): { claim: TryClaim; at: number; bestPath: string[] } | null {
  const ti = settleIndex(w, mover); const bi = settleIndex(bw, mover);
  if (ti < 0 || bi < 0) return null;
  const tb = w.boards[ti + 1]; const bb = bw.boards[bi + 1];
  const bal = (b: Chess): number => material(b, mover) - material(b, other(mover));
  if (bal(tb) !== bal(bb)) return null;
  const looseHit = (b: Chess, from: Square): TryUnit | null => units(b, other(mover))
    .find((u) => u.piece !== 'k' && b.attackers(u.square, mover).includes(from) && b.attackers(u.square, other(mover)).length === 0) ?? null;
  for (const u of units(w.boards[0], mover)) {
    if (u.piece === 'p' || u.piece === 'k') continue;
    const ts = trackTo(w, u.square, ti); const bs = trackTo(bw, u.square, bi);
    if (!ts || !bs || ts === bs || ts === u.square || bs === u.square) continue;
    const loose = looseHit(bb, bs);
    if (!loose || looseHit(tb, ts)) continue;
    return { claim: { kind: 'lands-worse', unit: { piece: u.piece, square: ts, color: mover }, trySq: ts, bestSq: bs, loose, bestPath: sansTo(bw, bi) }, at: ti, bestPath: sansTo(bw, bi) };
  }
  return null;
}

/** A piece that just captured or checked into the far side has no safe
 *  square at the line's end. */
function stuckRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const q = quietIndex(w);
  if (q < 0) return null;
  for (let i = 0; i < q; i += 1) {
    const m = w.moves[i];
    if (m.piece === 'p' || m.piece === 'k' || !m.captured) continue;
    const homeRank = m.color === 'w' ? ['1', '2'] : ['7', '8'];
    const farRank = m.color === 'w' ? ['7', '8'] : ['1', '2'];
    if (homeRank.includes(m.to[1]) || !farRank.includes(m.to[1])) continue;
    const b = w.boards[Math.min(q + 1, w.boards.length - 1)];
    const p = b.get(m.to);
    if (!p || p.color !== m.color || p.type !== m.piece) continue;
    const pass = asTurn(b, m.color);
    if (!pass) continue;
    const safe = pass.moves({ square: m.to, verbose: true }).filter((x) => {
      const c = new Chess(pass.fen()); c.move(x.san);
      return c.attackers(x.to, other(m.color)).length === 0 || !!x.captured;
    });
    if (safe.length <= 1) return { claim: { kind: 'stuck', unit: { piece: m.piece, square: m.to, color: m.color }, safe: safe.length }, at: Math.min(q, w.moves.length - 1) };
  }
  return null;
}

function asTurn(b: Chess, c: Color): Chess | null {
  if (b.turn() === c) return new Chess(b.fen());
  if (b.inCheck()) return null;
  const parts = b.fen().split(' ');
  parts[1] = c; parts[3] = '-';
  return boardOf(parts.join(' '));
}

/** A move of the line hits two units of the other side at once (both in
 *  danger or one loose), and the next move of theirs guards both. */
function doubleHitRead(w: LineWalk, mover: Color): { claim: TryClaim; at: number } | null {
  void mover;
  for (let i = 0; i < Math.min(w.moves.length, 5); i += 1) {
    const m = w.moves[i];
    if (m.captured) continue;
    const b = w.boards[i + 1];
    const t = hitsFrom(b, m.to).filter((u) => u.piece !== 'k' && !(m.from !== m.to && w.boards[i].attackers(u.square, m.color).includes(m.from)));
    // Two units newly hit, at least one of them loose or worth more than the hitter.
    if (t.length < 2 || !t.some((u) => inDanger(b, u, V[m.piece]))) continue;
    // The move of the mover's later in the line that guards both.
    let guard: string | null = null;
    for (let j = i + 1; j < Math.min(w.moves.length, i + 6) && !guard; j += 1) {
      const g = w.moves[j];
      if (g.color === m.color) continue;
      const nb = w.boards[j + 1];
      if (t.every((u) => nb.get(u.square)?.color === g.color && nb.attackers(u.square, g.color).includes(g.to))) guard = dotted(g.san, g.color);
    }
    const m0 = w.moves[0]; const m1 = w.moves[1];
    const two = t.slice(0, 2);
    const otherUnit = two.find((u) => u.square !== m0?.to) ?? null;
    // The capture on the square the pawn then hits: the line's own opening
    // capture taken back there (…Nxe4 Nxe4 …d5), or the line opening on that
    // recapture (Nxe4 …d5).
    const capSq = i === 2 && m0?.captured && m1?.captured && m1.to === m0.to ? m0.to : i === 1 && m0?.captured && m0.color !== m.color ? m0.to : null;
    const trick = m.piece === 'p' && capSq && two.some((u) => u.square === capSq) && otherUnit ? { square: capSq, other: otherUnit } : null;
    return { claim: { kind: 'double-hit', by: dotted(m.san, m.color), targets: two, guard, trick }, at: i };
  }
  return null;
}

/** Every pin (pawns too) a slider of `by` holds against `side`'s king/queen. */
function pinsOn(b: Chess, by: Color): Array<{ pinner: TryUnit; pinned: TryUnit; behind: TryUnit }> {
  const out: Array<{ pinner: TryUnit; pinned: TryUnit; behind: TryUnit }> = [];
  for (const u of units(b, by)) {
    if (!['b', 'r', 'q'].includes(u.piece)) continue;
    const dirs: Array<[number, number]> = [];
    if (u.piece !== 'r') dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
    if (u.piece !== 'b') dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
    for (const [df, dr] of dirs) {
      let f = FILES.indexOf(u.square[0]) + df; let r = Number(u.square[1]) + dr;
      let first: TryUnit | null = null;
      for (let s = sq(f, r); s; s = sq(f, r)) {
        const p = b.get(s);
        if (p) {
          if (p.color === by) break;
          if (!first) { if (p.type === 'k') break; first = { piece: p.type, square: s, color: p.color }; }
          else { if (p.type === 'k' || (p.type === 'q' && first.piece !== 'q')) out.push({ pinner: u, pinned: first, behind: { piece: p.type, square: s, color: p.color } }); break; }
        }
        f += df; r += dr;
      }
    }
  }
  return out;
}

/** The try steps the piece behind a pin off its line: a pin standing now, or
 *  the one a move of theirs would make next. */
function stopsKickRead(fen: string, m: Move): TryClaim | null {
  if (m.piece !== 'p' || m.captured) return null;
  const b0 = boardOf(fen);
  if (!b0) return null;
  const mover = m.color; const them = other(mover);
  const behind = `${m.to[0]}${+m.to[1] + (them === 'w' ? -1 : 1)}` as Square;
  const p = b0.get(behind);
  if (!p || p.color !== them || p.type !== 'p') return null;
  const turn = asTurn(b0, them);
  if (!turn) return null;
  const push = turn.moves({ verbose: true }).find((x) => x.from === behind && x.to === m.to);
  if (!push) return null;
  const after = new Chess(turn.fen());
  if (!play(after, uciOf(push))) return null;
  // the push stands (the mover cannot win the pawn there) and hits a piece of the mover's
  if (legalSeeGainFor(after.fen(), m.to as Square, mover) > 0) return null;
  const piece = hitsFrom(after, m.to as Square).find((u) => u.color === mover && u.piece !== 'p' && u.piece !== 'k');
  if (!piece) return null;
  return { kind: 'stops-kick', pawn: { piece: 'p', square: behind, color: them }, piece, push: dotted(push.san, them) };
}

function cutsGuardRead(fen: string, m: Move): TryClaim | null {
  const b0 = boardOf(fen); const b1 = boardOf(fen);
  if (!b0 || !b1 || m.piece === 'k' || !play(b1, uciOf(m))) return null;
  if (b1.inCheck() || b1.isGameOver()) return null;
  const mover = m.color; const them = other(mover);
  const again = asTurn(b1, mover);
  if (!again) return null;
  for (const x of again.moves({ verbose: true })) {
    if (!x.san.includes('+') || x.captured || x.from === m.to || x.piece === 'k') continue;
    const s = x.to as Square;
    // a slider of theirs guarded the square before the try and does not after
    const cut = b0.attackers(s, them).map((q) => ({ q, u: b0.get(q) })).find(({ q, u }) => !!u && (u.type === 'b' || u.type === 'r' || u.type === 'q') && !b1.attackers(s, them).includes(q));
    if (!cut || !cut.u) continue;
    // (taking the slider is no cut: it is gone, not shut off)
    const still = b1.get(cut.q);
    if (!still || still.color !== them || still.type !== cut.u.type) continue;
    const after = new Chess(again.fen());
    if (!play(after, uciOf(x))) continue;
    // the check stands there safely, and it also hits a rook or queen
    if (legalSeeGainFor(after.fen(), s, them) > 0) continue;
    const target = hitsFrom(after, s).find((u) => u.color === them && (u.piece === 'q' || u.piece === 'r'));
    if (!target) continue;
    return { kind: 'cuts-guard', slider: { piece: cut.u.type, square: cut.q, color: them }, square: s, fork: x.san, target };
  }
  return null;
}

function unpinRead(fen: string, m: Move): TryClaim | null {
  if (!['k', 'q'].includes(m.piece)) return null;
  const b = boardOf(fen);
  const after = boardOf(fen);
  if (!b || !after || !play(after, uciOf(m))) return null;
  const them = other(m.color);
  const now = pinsOn(b, them).find((p) => p.behind.square === m.from);
  if (now && !pinsOn(after, them).some((p) => p.pinned.square === now.pinned.square)) {
    return { kind: 'unpin', pinned: now.pinned, pinner: now.pinner, threat: null };
  }
  // A pin their next move would make with the piece on its old square.
  const pass = asTurn(b, them);
  if (!pass) return null;
  for (const x of pass.moves({ verbose: true })) {
    if (x.captured || x.piece === 'p' || x.piece === 'k') continue;
    const c = new Chess(pass.fen()); c.move(x.san);
    const pin = pinsOn(c, them).find((p) => p.pinner.square === x.to && p.behind.square === m.from && p.pinned.piece !== 'q');
    if (!pin) continue;
    // The pinned unit is hit by more than it holds once pinned (it matters).
    if (c.attackers(x.to, m.color).length > 0 && V[x.piece] >= 5 ? false : false) continue;
    const pa = asTurn(after, them);
    if (!pa) continue;
    let still = false;
    try { const c2 = new Chess(pa.fen()); c2.move(x.san); still = pinsOn(c2, them).some((p) => p.pinned.square === pin.pinned.square); } catch { still = false; }
    if (!still) return { kind: 'unpin', pinned: pin.pinned, pinner: null, threat: dotted(x.san, them) };
  }
  return null;
}

/** A pawn try that guards a unit of the mover's they hit. */
function pawnGuardRead(fen: string, m: Move): TryClaim | null {
  if (m.piece !== 'p') return null;
  const b = boardOf(fen); const after = boardOf(fen);
  if (!b || !after || !play(after, uciOf(m))) return null;
  for (const u of units(after, m.color)) {
    if (u.square === m.to || u.piece === 'k') continue;
    if (!after.attackers(u.square, m.color).includes(m.to)) continue;
    if (b.attackers(u.square, m.color).some((s) => b.get(s)?.type === 'p')) continue;
    if (after.attackers(u.square, other(m.color)).length === 0) continue;
    return { kind: 'pawn-guard', guarded: u };
  }
  return null;
}

/** After the try, a pawn of the mover's can push one square to hit a pawn of
 *  theirs, a push it could not make before. */
function readiesLeverRead(fen: string, m: Move): TryClaim | null {
  if (m.piece !== 'p' || !m.captured) return null;
  const b = boardOf(fen); const after = boardOf(fen);
  if (!b || !after || !play(after, uciOf(m))) return null;
  const dir = m.color === 'w' ? 1 : -1;
  const f = FILES.indexOf(m.to[0]); const r = Number(m.to[1]);
  const to = sq(f, r + dir);
  if (!to || after.get(to)) return null;
  for (const df of [-1, 1]) {
    const t = sq(f + df, r + 2 * dir);
    const p = t ? after.get(t) : null;
    if (t && p && p.type === 'p' && p.color !== m.color) {
      return { kind: 'readies-lever', push: `${m.to[0]}${r + dir}`, target: { piece: 'p', square: t, color: p.color } };
    }
  }
  return null;
}

/** A pawn try that hits a pawn of theirs. */
function leverRead(fen: string, m: Move): TryClaim | null {
  if (m.piece !== 'p' || m.captured) return null;
  const after = boardOf(fen);
  if (!after || !play(after, uciOf(m))) return null;
  const t = hitsFrom(after, m.to).find((u) => u.piece === 'p');
  return t ? { kind: 'lever', target: t } : null;
}

/** THE KING THAT KEEPS THEIRS OUT: in the engine's best line their king's
 *  answer is a step to a square; a king try (no capture) covers that square,
 *  so after the try their king cannot go there, where it could before. */
function kingKeepsOutRead(fen: string, m: Move, best: WeighRead): TryClaim | null {
  if (m.piece !== 'k' || m.captured) return null;
  const b = boardOf(fen);
  if (!b || best.moves[0] === uciOf(m) || !best.moves[1]) return null;
  const first = play(b, best.moves[0]);
  if (!first) return null;
  const answer = play(b, best.moves[1]);
  if (!answer || answer.piece !== 'k' || answer.captured) return null;
  const square = answer.to as Square;
  const them = other(m.color);
  // Their king could step there on the board before the try (their move now).
  const now = asTurn(boardOf(fen)!, them);
  if (!now || !now.moves({ square: answer.from as Square, verbose: true }).some((x) => x.to === square)) return null;
  const after = boardOf(fen);
  if (!after || !play(after, uciOf(m))) return null;
  if (!after.attackers(square, m.color).includes(m.to as Square)) return null;
  if (after.moves({ square: answer.from as Square, verbose: true }).some((x) => x.to === square)) return null;
  return { kind: 'king-keeps-out', square, after: dotted(first.san, m.color) };
}

/** The try clears the last piece between the king and a rook of the mover's. */
function clearsCastleRead(fen: string, m: Move): TryClaim | null {
  const b = boardOf(fen); const after = boardOf(fen);
  if (!b || !after || !play(after, uciOf(m)) || m.piece === 'k') return null;
  const rights = (fen.split(' ')[2] ?? '-');
  const can = (c: Chess, long: boolean): boolean => {
    const rank = m.color === 'w' ? '1' : '8';
    const between = long ? ['b', 'c', 'd'] : ['f', 'g'];
    return between.every((f) => !c.get(`${f}${rank}` as Square));
  };
  for (const long of [false, true]) {
    const flag = m.color === 'w' ? (long ? 'Q' : 'K') : (long ? 'q' : 'k');
    if (!rights.includes(flag)) continue;
    if (!can(b, long) && can(after, long)) return { kind: 'clears-castle' };
  }
  return null;
}

/** A HOLE: a square in the other side's half no pawn of theirs can ever
 *  challenge (nothing on the files beside it, on their side of it). */
function isHole(b: Chess, s: Square, forSide: Color): boolean {
  const r = Number(s[1]);
  if (forSide === 'w' ? r < 5 || r > 7 : r > 4 || r < 2) return false;
  if (b.get(s)) return false;
  const them = other(forSide);
  const f = FILES.indexOf(s[0]);
  for (const df of [-1, 1]) {
    for (let rr = 1; rr <= 8; rr += 1) {
      const t = sq(f + df, rr);
      const p = t ? b.get(t) : null;
      if (p && p.type === 'p' && p.color === them && (them === 'b' ? rr > r : rr < r)) return false;
    }
  }
  return true;
}
/** Squares a knight on `from` covers. */
function knightSquares(from: Square): Square[] {
  const out: Square[] = [];
  for (const [df, dr] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
    const t = sq(FILES.indexOf(from[0]) + df, Number(from[1]) + dr);
    if (t) out.push(t);
  }
  return out;
}
/** In the line a piece goes on to a square where it hits something new (the
 *  try's piece on its second move, or a knight of either side on its way), or
 *  a knight eyes a hole in their camp; and what its leaving frees. */
function routeRead(w: LineWalk): Array<{ claim: TryClaim; at: number }> {
  const out: Array<{ claim: TryClaim; at: number }> = [];
  const first = w.moves[0];
  // The try's piece, followed through the line.
  let at: Square = first.to;
  for (let i = 1; i < Math.min(w.moves.length, 8); i += 1) {
    const m = w.moves[i];
    const second = i % 2 === 0 && m.from === at && m.piece === first.piece && m.piece !== 'p';
    if (second) at = m.to;
    else if (m.to === at) at = 'a0' as Square;
    // a mating move is said as the mate (lineTactics), never as the squares it hits (Lkxw #171)
    if (m.san.includes('#')) break;
    if (m.captured || (!second && m.piece !== 'n' && m.piece !== 'q')) continue;
    const b = w.boards[i + 1];
    const hits = hitsFrom(b, m.to).filter((u) => u.piece !== 'k' && !w.boards[i].attackers(u.square, m.color).includes(m.from) && (u.piece !== 'p' || b.attackers(u.square, u.color).length === 0 || u.square[1] === (m.color === 'w' ? '4' : '5')));
    const holes = m.piece === 'n' ? knightSquares(m.to).filter((t) => isHole(b, t, m.color)) : [];
    // A heavy piece of the try lifted next to their king's file, on their side.
    const k = units(b, other(m.color)).find((u) => u.piece === 'k');
    const fileClear = (): boolean => {
      const dir = m.color === 'w' ? 1 : -1;
      for (let r = Number(m.to[1]) + dir; r >= 1 && r <= 8; r += dir) {
        const p = b.get(`${m.to[0]}${r}` as Square);
        if (p && p.type === 'p' && p.color === m.color) return false;
      }
      return true;
    };
    const atKing = second && (m.piece === 'r' || m.piece === 'q') && !!k && Math.abs(FILES.indexOf(m.to[0]) - FILES.indexOf(k.square[0])) <= 1 && m.from[0] !== m.to[0] && fileClear();
    if (!hits.length && !holes.length && !atKing) continue;
    // A queen's route is said for a piece it newly hits, never a pawn it only eyes.
    if (m.piece === 'q' && !second && !atKing && !hits.some((h) => h.piece !== 'p')) continue;
    // What its leaving frees: a bishop or rook of its own that gains squares through `from`.
    let frees: TryUnit | null = null;
    for (const u of units(b, m.color)) {
      if (!['b', 'r', 'q'].includes(u.piece) || u.square === m.to) continue;
      const before = asTurn(w.boards[i], m.color); const after = asTurn(b, m.color);
      if (!before || !after) continue;
      const nb = before.moves({ square: u.square, verbose: true }).length;
      const na = after.moves({ square: u.square, verbose: true }).length;
      if (na >= nb + 2 && after.moves({ square: u.square, verbose: true }).some((x) => x.to === m.from)) { frees = u; break; }
    }
    const driven = i === 1 && first.piece === 'p' && m.color !== first.color && w.boards[1].attackers(m.from, first.color).includes(first.to);
    out.push({ claim: { kind: 'route', piece: m.piece, to: m.to, hits, frees, eyes: holes, atKing, driven }, at: i });
  }
  return out;
}

/** A bishop, rook or queen of the mover's that gains two or more squares
 *  through the square the move left. */
function freedBy(before: Chess, after: Chess, from: Square, to: Square, color: Color, need = 2): TryUnit | null {
  const pb = asTurn(before, color); const pa = asTurn(after, color);
  if (!pb || !pa) return null;
  for (const u of units(pa, color)) {
    if (!['b', 'r', 'q'].includes(u.piece) || u.square === to) continue;
    const nb = pb.moves({ square: u.square, verbose: true }).length;
    const na = pa.moves({ square: u.square, verbose: true });
    if (na.length >= nb + need && na.some((x) => x.to === from)) return u;
  }
  return null;
}

/** What the try hits from its square (a pawn: a piece it hits), with a pin
 *  it makes, and a line it opens for a piece behind. */
function passiveRead(fen: string, m: Move): TryClaim | null {
  if ((m.piece !== 'n' && m.piece !== 'b') || m.captured) return null;
  const rel = (sq: string): number => (m.color === 'w' ? Number(sq[1]) : 9 - Number(sq[1]));
  if (rel(m.to) >= rel(m.from)) return null;
  const after = boardOf(fen);
  if (!after || !play(after, uciOf(m))) return null;
  // the squares the piece can step to (no captures), its side to move
  const reach = (f: string, sq: string): number | null => {
    const p = f.split(' '); p[1] = m.color; p[3] = '-';
    const c = boardOf(p.join(' '));
    return c ? c.moves({ square: sq as Square, verbose: true }).filter((x) => !x.captured).length : null;
  };
  const was = reach(fen, m.from);
  const now = reach(after.fen(), m.to);
  if (was === null || now === null) return null;
  if (was < 3 || now > 2 || now * 2 > was) return null;
  return { kind: 'passive-post', unit: { piece: m.piece, square: m.from, color: m.color }, to: m.to as Square, before: was, after: now };
}

function hitsRead(fen: string, m: Move): TryClaim | null {
  const b = boardOf(fen); const after = boardOf(fen);
  if (!b || !after || !play(after, uciOf(m))) return null;
  if (m.captured) {
    // A PAWN THAT TAKES AND HITS A PIECE AS IT LANDS (mirror -FRuDd_oXz4 #256: …exf4 takes the pawn and hits
    // the bishop on e3). Pawn captures only (a pawn's hit on a piece is always a threat), never en passant,
    // and only a piece the pawn did not hit before.
    if (m.piece !== 'p' || m.flags.includes('e')) return null;
    const was = hitsFrom(b, m.from).map((u) => u.square);
    const t = hitsFrom(after, m.to).filter((u) => u.piece !== 'p' && u.piece !== 'k' && !was.includes(u.square));
    return t.length ? { kind: 'hits', targets: t, discovered: null, pins: [], frees: null, took: { piece: m.captured, square: m.to, color: other(m.color) } } : null;
  }
  if (m.piece === 'p') {
    const t = hitsFrom(after, m.to).filter((u) => u.piece !== 'p' && u.piece !== 'k');
    // the pawn step can also open a piece of the mover's onto a unit (Nd2 #223: "after d5 the bishop on e3 attacks the knight on b6")
    let disc: { by: TryUnit; target: TryUnit } | null = null;
    for (const u of units(after, other(m.color))) {
      if (u.piece === 'k' || u.piece === 'p') continue;
      const by = after.attackers(u.square, m.color).find((x) => x !== m.to && !b.attackers(u.square, m.color).includes(x));
      if (by) { const p = after.get(by)!; disc = { by: { piece: p.type, square: by, color: p.color }, target: u }; break; }
    }
    return t.length || disc ? { kind: 'hits', targets: t, discovered: disc, pins: [], frees: null } : null;
  }
  const targets = hitsFrom(after, m.to).filter((u) => u.piece !== 'k' && !b.attackers(u.square, m.color).length && (u.piece !== 'p' || after.attackers(u.square, u.color).length <= 1));
  const pins = pinsOn(after, m.color).filter((p) => p.pinner.square === m.to && p.behind.piece === 'k' && p.pinned.piece !== 'p').map((p) => p.pinned);
  let discovered: { by: TryUnit; target: TryUnit } | null = null;
  for (const u of units(after, other(m.color))) {
    if (u.piece === 'k' || u.piece === 'p') continue;
    const by = after.attackers(u.square, m.color).find((x) => x !== m.to && !b.attackers(u.square, m.color).includes(x));
    if (by) { const p = after.get(by)!; discovered = { by: { piece: p.type, square: by, color: p.color }, target: u }; break; }
  }
  if (!targets.length && !discovered && !pins.length) return null;
  if (!discovered && !pins.length && !targets.some((u) => u.piece !== 'p')) {
    // Pawns alone are said only on the king's cover (h7, g7, f7 / h2, g2, f2).
    const cover = m.color === 'w' ? ['f7', 'g7', 'h7'] : ['f2', 'g2', 'h2'];
    if (!targets.some((u) => cover.includes(u.square))) return null;
  }
  return { kind: 'hits', targets, discovered, pins, frees: freedBy(b, after, m.from, m.to, m.color, m.piece === 'q' ? 1 : 2) };
}

/** The line's reply pins the piece the try moved — or pins another piece TO
 *  the piece the try moved (Ke2 steps the king behind its own queen on the
 *  diagonal, and …Bg4 pins the queen to it: mirror -FRuDd_oXz4 #287). */
function replyPinsRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1];
  if (!r || r.captured || t.piece === 'p') return null;
  const pins = pinsOn(w.boards[2], r.color).filter((p) => p.pinner.square === r.to);
  const pin = pins.find((p) => p.pinned.square === t.to) ?? pins.find((p) => p.behind.square === t.to && p.pinned.piece !== 'p');
  return pin ? { claim: { kind: 'reply-pins', reply: dotted(r.san, r.color), pinned: pin.pinned, behind: pin.behind }, at: 1 } : null;
}

/** The try takes something and the reply takes the same worth back on another square, where it cannot be punished. */
function replyRegainsRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1];
  if (!t?.captured || !r?.captured || r.to === t.to || w.boards.length < 3) return null;
  if (LEDGER_VALUE[r.captured] !== LEDGER_VALUE[t.captured]) return null;
  const after = w.boards[2];
  if (legalSeeGainFor(after.fen(), r.to as Square, t.color) > 0) return null;
  // "WINS NOTHING" IS A CLAIM ABOUT THE WHOLE LINE, not the first two moves: where the engine's line
  // goes on to win material for the mover anyway, the reply regained a pawn and still lost the
  // exchange of blows (the locked video, 5.Nxe5 …Nxe4 6.Qg4: the engine's best move, a pawn up).
  const balance = (c: Chess): number => c.board().flat().reduce((n, x) => n + (x ? (x.color === t.color ? 1 : -1) * LEDGER_VALUE[x.type] : 0), 0);
  if (balance(w.boards[w.boards.length - 1]) > balance(w.boards[0])) return null;
  // A guard of that square that is on the board but may not take: pinned to its king.
  const legal = new Set(after.moves({ verbose: true }).filter((m) => m.to === r.to).map((m) => m.from));
  const stuck = after.inCheck() ? undefined : after.attackers(r.to as Square, t.color).find((sq) => !legal.has(sq) && after.get(sq)?.type !== 'k');
  const at = stuck ? after.get(stuck) : null;
  return { claim: { kind: 'reply-regains', reply: dotted(r.san, r.color), taken: { piece: r.captured, square: r.to as Square, color: t.color },
    pinned: stuck && at ? { piece: at.type, square: stuck, color: t.color } : null }, at: 1 };
}

/** The reply, a quiet move, hits the piece the try moved. */
function replyHitsRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1];
  // THE RECAPTURE THAT HITS A PIECE (mirror -FRuDd_oXz4 #256): a pawn takes
  // back on the try's square and, from there, hits a piece of the mover's.
  if (r && r.captured && r.piece === 'p' && t.captured && r.to === t.to) {
    const piece = hitsFrom(w.boards[2], r.to).find((u) => u.color === t.color && u.piece !== 'p' && u.piece !== 'k');
    return piece ? { claim: { kind: 'reply-hits', reply: dotted(r.san, r.color), target: piece, takesBack: true }, at: 1 } : null;
  }
  // THE PIECE THAT TAKES BACK AND HITS (v6b #344: …Bxd6 Rxd6, the rook on d6
  // goes after b6 along the rank): a piece takes back on the try's square and,
  // from there, newly hits a unit of the mover's it would win.
  // (the piece that took back must stand: a hit the target answers by taking
  // it, …Bxd6 Qxd6 "hits your queen" with …Qxd6 there, is no hit)
  if (r && r.captured && r.piece !== 'p' && r.piece !== 'k' && t.captured && r.to === t.to && !w.boards[2].inCheck() && legalSeeGainFor(w.boards[2].fen(), r.to as Square, t.color) <= 0) {
    const piece = hitsFrom(w.boards[2], r.to).find((u) => u.color === t.color && u.piece !== 'k'
      && !w.boards[1].attackers(u.square, r.color).includes(r.from as Square)
      && legalSeeGainFor(w.boards[2].fen(), u.square, r.color) > 0);
    return piece ? { claim: { kind: 'reply-hits', reply: dotted(r.san, r.color), target: piece, takesBack: true }, at: 1 } : null;
  }
  if (!r || r.captured || t.piece === 'p' || t.piece === 'k' || r.piece === 'k') return null;
  const hit = hitsFrom(w.boards[2], r.to).find((u) => u.square === t.to);
  if (!hit || w.boards[1].attackers(t.to, r.color).includes(r.from)) return null;
  return { claim: { kind: 'reply-hits', reply: dotted(r.san, r.color), target: hit }, at: 1 };
}

function replyGrabHitsRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1]; const n = w.moves[2];
  if (!t || !r || !n || !r.captured || r.to === t.to || r.piece === 'k' || n.captured || w.boards[2].inCheck()) return null;
  const mover = t.color;
  if (legalSeeGainFor(w.boards[2].fen(), r.to as Square, mover) > 0) return null;
  const hit = hitsFrom(w.boards[2], r.to as Square).find((u) => u.color === mover && u.piece !== 'p' && u.piece !== 'k'
    && !w.boards[1].attackers(u.square, r.color).includes(r.from as Square)
    && legalSeeGainFor(w.boards[2].fen(), u.square, r.color) > 0);
  if (!hit || n.from === hit.square) return null;
  if (legalSeeGainFor(w.boards[3].fen(), hit.square, r.color) > 0) return null;
  return { claim: { kind: 'reply-grab-hits', reply: dotted(r.san, r.color), grabbed: { piece: r.captured as PieceSymbol, square: r.to as Square, color: mover }, target: hit, cover: dotted(n.san, n.color) }, at: 2 };
}

/** The squares strictly between two squares on one file, rank or diagonal; null when they share no line. */
function betweenSquares(a: Square, b: Square): Square[] | null {
  const af = FILES.indexOf(a[0]); const ar = Number(a[1]); const bf = FILES.indexOf(b[0]); const br = Number(b[1]);
  const df = bf - af; const dr = br - ar;
  if ((df === 0 && dr === 0) || !(df === 0 || dr === 0 || Math.abs(df) === Math.abs(dr))) return null;
  const sf = Math.sign(df); const sr = Math.sign(dr);
  const out: Square[] = [];
  for (let f = af + sf, r = ar + sr; f !== bf || r !== br; f += sf, r += sr) { const s = sq(f, r); if (s) out.push(s); }
  return out;
}
function kingOf(b: Chess, c: Color): Square | null { return units(b, c).find((u) => u.piece === 'k')?.square ?? null; }
function nextTo(a: Square, b: Square): boolean {
  return a !== b && Math.abs(FILES.indexOf(a[0]) - FILES.indexOf(b[0])) <= 1 && Math.abs(Number(a[1]) - Number(b[1])) <= 1;
}
function around(s: Square): Square[] {
  const f = FILES.indexOf(s[0]); const r = Number(s[1]);
  const out: Square[] = [];
  for (let df = -1; df <= 1; df += 1) for (let dr = -1; dr <= 1; dr += 1) { const x = df || dr ? sq(f + df, r + dr) : null; if (x) out.push(x); }
  return out;
}

/** The try hits a piece pinned to its king, which now stands hit more often
 *  than it is guarded (counted on the board the try leaves). Pawns pinned are
 *  not read: the piece must be worth the pressure. */
function pinnedPressureRead(fen: string, m: Move): TryClaim | null {
  const b = boardOf(fen); if (!b || !b.move(m.san)) return null;
  const mover = m.color as Color;
  for (const p of pinsOn(b, mover)) {
    if (p.behind.piece !== 'k' || p.pinned.piece === 'p') continue;
    const at = p.pinned.square as Square;
    const hitters = b.attackers(at, mover);
    // Piling on: the try is a SECOND hitter, never the pinner itself (that is
    // the pin being made, a different fact).
    if (!hitters.includes(m.to as Square) || m.to === p.pinner.square || hitters.length < 2) continue;
    const guards = b.attackers(at, other(mover)).length;
    if (hitters.length <= guards) continue;
    return { kind: 'pinned-pressure', pinned: p.pinned, pinner: p.pinner, attackers: hitters.length, guards };
  }
  return null;
}

/** A knight try that comes within one jump of a hole deep in their camp. */
function eyesHoleRead(fen: string, m: Move): TryClaim | null {
  if (m.piece !== 'n') return null;
  const before = boardOf(fen); const after = boardOf(fen);
  if (!before || !after || !play(after, uciOf(m))) return null;
  const deep = (s: Square): boolean => (m.color === 'w' ? Number(s[1]) >= 6 : Number(s[1]) <= 3) && 'cdef'.includes(s[0]);
  const was = new Set(knightSquares(m.from));
  // an outpost proper: a pawn of the mover's backs the square
  const backed = (s: Square): boolean => after.attackers(s, m.color).some((x) => after.get(x)?.type === 'p');
  const hole = knightSquares(m.to).find((s) => deep(s) && !was.has(s) && backed(s) && isHole(after, s, m.color) && isHole(before, s, m.color));
  if (!hole) return null;
  const them = other(m.color);
  const g = after.attackers(hole, them).map((s) => ({ s, p: after.get(s) })).find((x) => x.p && x.p.type !== 'k');
  return { kind: 'eyes-hole', hole, guard: g && g.p ? { piece: g.p.type, square: g.s, color: g.p.color } : null };
}

/** STEP ASIDE, THEN RUN: a piece leaves a square next to its own king and the king goes there in the line, away
 *  from the pieces bearing on it; or, answering a check with no king move at hand, the try leaves the king a square. */
function clearsFlightRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0];
  if (t.piece === 'k' || t.piece === 'p') return null;
  const king = kingOf(w.boards[0], t.color);
  if (!king || !nextTo(king, t.from)) return null;
  const them = other(t.color);
  if (w.boards[0].isCheck()) {
    const hadMove = w.boards[0].moves({ verbose: true }).some((m) => m.piece === 'k');
    if (hadMove || w.boards[1].attackers(t.from, them).length > 0) return null;
    return { claim: { kind: 'clears-flight', square: t.from, piece: t.piece, kingMove: null, between: [], danger: [], inCheck: true, blocks: !t.captured }, at: 0 };
  }
  for (const i of [2, 4]) {
    const k = w.moves[i];
    if (!k || k.piece !== 'k' || k.color !== t.color || k.to !== t.from || k.captured) continue;
    const b = w.boards[i];
    if (b.isCheck()) return null;
    const zone = [k.from, ...around(k.from)];
    const danger = units(b, them).filter((u) => u.piece !== 'p' && u.piece !== 'k' && zone.some((s) => b.attackers(s, them).includes(u.square)));
    if (!(danger.some((u) => u.piece === 'q') || danger.length >= 2)) return null;
    // the king is safer there: fewer of their pieces bear on its new squares
    const after = w.boards[i + 1];
    const zone2 = [k.to, ...around(k.to)];
    const still = units(after, them).filter((u) => u.piece !== 'p' && u.piece !== 'k' && zone2.some((s) => after.attackers(s, them).includes(u.square)));
    if (still.length >= danger.length) return null;
    return { claim: { kind: 'clears-flight', square: t.from, piece: t.piece, kingMove: dotted(k.san, k.color), between: w.moves.slice(1, i).map((m) => dotted(m.san, m.color)), danger, inCheck: false, blocks: false }, at: i };
  }
  return null;
}

/** The reply is a check that looks final and is not: the mover has exactly
 *  one legal answer, a step of the king. Said only where the try still
 *  stands by the engine's score (the caller's guard). */
function checkOneWayOutRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1];
  if (!t || !w.boards[1]) return null;
  const oneOut = (c: Chess): Move | null => { const outs = c.moves({ verbose: true }); return outs.length === 1 && outs[0].piece === 'k' && !outs[0].captured ? outs[0] : null; };
  if (r && r.san.includes('+') && w.boards[2]) {
    const out = oneOut(w.boards[2]);
    if (out) return { claim: { kind: 'check-one-way-out', check: dotted(r.san, r.color), king: { piece: 'k', square: out.from, color: t.color }, to: out.to, engine: true }, at: 1 };
  }
  // A queen check the engine does not play, yet the one a player fears: it
  // leaves the king a single square. The board alone says it is not mate.
  for (const q of w.boards[1].moves({ verbose: true })) {
    if (q.piece !== 'q' || q.captured || !q.san.endsWith('+') || (r && q.san === r.san)) continue;
    const c = new Chess(w.boards[1].fen());
    c.move(q);
    const out = oneOut(c);
    if (out) return { claim: { kind: 'check-one-way-out', check: dotted(q.san, q.color), king: { piece: 'k', square: out.from, color: t.color }, to: out.to, engine: false }, at: 1 };
  }
  return null;
}

/** A discovered check that also hits a piece, answered by that piece stepping into the line of the check. */
function checkBlockedRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1];
  if (!r || r.captured || r.piece === 'k' || r.piece === 'p' || !w.boards[1].isCheck()) return null;
  const king = kingOf(w.boards[1], r.color);
  if (!king) return null;
  const checkers = w.boards[1].attackers(king, t.color);
  if (checkers.length !== 1 || checkers[0] === t.to) return null;
  const line = betweenSquares(checkers[0], king);
  if (!line || !line.includes(r.to)) return null;
  const target = hitsFrom(w.boards[1], t.to).find((u) => u.square === r.from);
  const cp = w.boards[1].get(checkers[0]);
  if (!target || !cp || !inDanger(w.boards[1], target, V[t.piece])) return null;
  return { claim: { kind: 'check-blocked', checker: { piece: cp.type, square: checkers[0], color: cp.color }, target, reply: dotted(r.san, r.color) }, at: 1 };
}

/** THE CHECK THAT BUYS A TEMPO: the try takes with check; their answer takes
 *  nothing; the mover's next move takes again; and later in the line their
 *  capture comes on a unit of the mover's that the capturing piece already hit
 *  on the board the check left (it had to wait for the check). */
function checkTempoRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1]; const x = w.moves[2];
  if (!t || !r || !x || !t.captured || !w.boards[1].isCheck() || r.captured || !x.captured) return null;
  if (x.captured === 'k') return null;
  for (let k = 3; k < w.moves.length; k += 2) {
    const y = w.moves[k];
    if (!y.captured) continue;
    const victim = w.boards[1].get(y.to as Square);
    if (!victim || victim.color !== t.color || victim.type === 'k') return null;
    if (!w.boards[1].attackers(y.to as Square, r.color).includes(y.from as Square)) return null;
    // The unit stood there all along (never the piece the try moved or the second capture).
    if (y.to === t.to || y.to === x.to) return null;
    return { claim: { kind: 'check-tempo', second: dotted(x.san, x.color), took: { piece: x.captured as PieceSymbol, square: x.to as Square, color: r.color }, theirs: dotted(y.san, y.color) }, at: 2 };
  }
  return null;
}

/** The try hits the piece at the back of a discovered check on the mover's own king, and when the front piece
 *  moves with that check the try's piece takes the checker. */
function backPieceRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1]; const x = w.moves[2];
  if (!r || !x || !x.captured || x.from !== t.to) return null;
  const king = kingOf(w.boards[1], t.color);
  if (!king) return null;
  const back = hitsFrom(w.boards[1], t.to).find((u) => u.square === x.to && (u.piece === 'b' || u.piece === 'r' || u.piece === 'q'));
  if (!back || w.boards[0].attackers(back.square, t.color).includes(t.from)) return null;
  const line = betweenSquares(back.square, king);
  if (!line) return null;
  const diag = back.square[0] !== king[0] && back.square[1] !== king[1];
  if ((back.piece === 'b' && !diag) || (back.piece === 'r' && diag)) return null;
  const blockers = line.filter((s) => !!w.boards[1].get(s));
  if (blockers.length !== 1 || blockers[0] !== r.from) return null;
  const fp = w.boards[1].get(r.from);
  if (!fp || fp.color !== back.color || !w.boards[2].isCheck()) return null;
  if (!w.boards[2].attackers(king, back.color).includes(back.square)) return null;
  return { claim: { kind: 'back-piece', front: { piece: fp.type, square: r.from, color: fp.color }, back, discovery: dotted(r.san, r.color), take: dotted(x.san, x.color) }, at: 2 };
}

/** The reply takes, and the capturing piece leaves the line between the mover's bishop, rook or queen and a
 *  piece of the replier's, which is taken next: the capture opened the line. */
function takeOpensLineRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1]; const x = w.moves[2];
  if (!r || !x || !r.captured || !x.captured || x.color !== t.color || x.to === r.to) return null;
  if (x.piece !== 'b' && x.piece !== 'r' && x.piece !== 'q') return null;
  const line = betweenSquares(x.from, x.to);
  if (!line || !line.includes(r.from) || x.from === t.to) return null;
  if (line.filter((s) => !!w.boards[1].get(s)).length !== 1) return null;
  const tp = w.boards[2].get(x.to);
  if (!tp || tp.type === 'p' || tp.type === 'k' || tp.color === t.color) return null;
  const kind = x.from[0] === x.to[0] ? 'file' : x.from[1] === x.to[1] ? 'rank' : 'diagonal';
  return { claim: { kind: 'take-opens-line', reply: dotted(r.san, r.color), slider: { piece: x.piece, square: x.from, color: x.color }, target: { piece: tp.type, square: x.to, color: tp.color }, take: dotted(x.san, x.color), line: kind, by: r.piece }, at: 2 };
}

/** A pawn try hits a piece and the reply steps it away. */
function kickedRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1];
  if (!r || t.piece !== 'p' || t.captured) return null;
  const hit = hitsFrom(w.boards[1], t.to).find((u) => u.piece !== 'p' && u.piece !== 'k' && u.square === r.from);
  if (!hit || r.captured) return null;
  const covered: Array<{ square: Square; by: TryUnit[] }> = [];
  const b1 = w.boards[1]; const mover = t.color;
  const ahead = (sq: string): boolean => (mover === 'w' ? +sq[1] < +hit.square[1] : +sq[1] > +hit.square[1]);
  for (const x of b1.moves({ verbose: true })) {
    if (x.from !== hit.square || x.to === r.to || x.captured || !ahead(x.to)) continue;
    const byPawn = b1.attackers(x.to as Square, mover).some((q) => b1.get(q)?.type === 'p');
    if (byPawn) continue;
    const b2 = new Chess(b1.fen()); b2.move(x);
    if (legalSeeGainFor(b2.fen(), x.to as Square, mover) < V[hit.piece]) continue;
    const gs = b2.attackers(x.to as Square, mover).map((q) => ({ q, p: b2.get(q)! })).filter((z) => z.p.type !== 'k').sort((a, c) => V[a.p.type] - V[c.p.type]);
    if (gs.length) covered.push({ square: x.to as Square, by: gs.map((g) => ({ piece: g.p.type, square: g.q, color: mover })) });
  }
  return { claim: { kind: 'kicked', target: hit, reply: dotted(r.san, r.color), to: r.to, covered }, at: 1 };
}

/** The try moves a piece off its queen's line toward their king's side: a
 *  square on the king's file or beside it, from the board's middle rank on
 *  (Danya v4 Nfe5: the queen on d1 can swing to g4, facing the king on g8). */
function freesQueenRead(fen: string, m: Move): TryClaim | null {
  if (m.piece === 'q' || m.piece === 'k') return null;
  const b = boardOf(fen); const after = boardOf(fen);
  if (!b || !after || !play(after, uciOf(m))) return null;
  const q = units(b, m.color).find((u) => u.piece === 'q');
  const k = units(b, other(m.color)).find((u) => u.piece === 'k');
  if (!q || !k) return null;
  const pass = asTurn(after, m.color); const pb = asTurn(b, m.color);
  if (!pass || !pb) return null;
  const before = new Set(pb.moves({ square: q.square, verbose: true }).map((x) => x.to));
  const kf = FILES.indexOf(k.square[0]);
  const gained = pass.moves({ square: q.square, verbose: true }).filter((x) => !before.has(x.to) && !x.captured && Math.abs(FILES.indexOf(x.to[0]) - kf) <= 1 && (m.color === 'w' ? Number(x.to[1]) >= 4 : Number(x.to[1]) <= 5) && pass.attackers(x.to, other(m.color)).length === 0);
  if (!gained.length) return null;
  return { kind: 'frees-queen', queen: q.square, to: gained[gained.length - 1].to };
}

/** A pawn try onto the open line of an enemy bishop/queen that ran on to a square next to the mover's king. */
function blocksLineRead(fen: string, m: Move): TryClaim | null {
  if (m.piece === 'n' || m.piece === 'b') return shieldBlockRead(fen, m);
  if (m.piece !== 'p') return null;
  const b = boardOf(fen);
  if (!b) return null;
  const mover = m.color; const foe = other(mover);
  const king = units(b, mover).find((x) => x.piece === 'k');
  if (!king) return null;
  const f = (sq: string): number => FILES.indexOf(sq[0]); const r = (sq: string): number => +sq[1];
  for (const s of units(b, foe)) {
    if (s.piece !== 'b' && s.piece !== 'q') continue;
    const df = Math.sign(f(m.to) - f(s.square)); const dr = Math.sign(r(m.to) - r(s.square));
    if (Math.abs(f(m.to) - f(s.square)) !== Math.abs(r(m.to) - r(s.square)) || df === 0) continue;
    // open from the slider up to the square
    let x = f(s.square) + df; let y = r(s.square) + dr; let open = true;
    while (x !== f(m.to)) { if (b.get(`${FILES[x]}${y}` as Square)) { open = false; break; } x += df; y += dr; }
    if (!open || b.get(m.to as Square)) continue;
    // on past the square: empty squares (or the mover's own pieces) to a square next to its king
    x = f(m.to) + df; y = r(m.to) + dr; let steps = 0;
    while (x >= 0 && x < 8 && y >= 1 && y <= 8) {
      const sq = `${FILES[x]}${y}` as Square;
      steps += 1;
      if (Math.max(Math.abs(x - f(king.square)), Math.abs(y - r(king.square))) <= 1 && steps >= 2) return { kind: 'blocks-line', slider: s, toward: sq, shields: null };
      const occ = b.get(sq);
      if (occ && occ.color === foe) break;
      x += df; y += dr;
    }
  }
  return null;
}

/** A knight or bishop steps onto the diagonal of their bishop or queen that
 *  ran clear to a king's-wing pawn of the mover on its home square (the
 *  bishop on d3 on the pawn on h7): the piece now stands in the way. */
function shieldBlockRead(fen: string, m: Move): TryClaim | null {
  const b = boardOf(fen);
  if (!b || m.captured) return null;
  const mover = m.color; const foe = other(mover);
  const home = mover === 'w' ? 2 : 7;
  const f = (sq: string): number => FILES.indexOf(sq[0]); const r = (sq: string): number => +sq[1];
  for (const sl of units(b, foe)) {
    if (sl.piece !== 'b' && sl.piece !== 'q') continue;
    const df = Math.sign(f(m.to) - f(sl.square)); const dr = Math.sign(r(m.to) - r(sl.square));
    if (df === 0 || Math.abs(f(m.to) - f(sl.square)) !== Math.abs(r(m.to) - r(sl.square))) continue;
    let x = f(sl.square) + df; let y = r(sl.square) + dr; let hit: Square | null = null; let passed = false;
    while (x >= 0 && x < 8 && y >= 1 && y <= 8) {
      const sq = `${FILES[x]}${y}` as Square;
      if (sq === m.to) passed = true;
      const occ = sq === m.from ? null : b.get(sq);
      if (occ) { hit = sq; break; }
      x += df; y += dr;
    }
    if (!passed || !hit || hit === m.to) continue;
    const u = b.get(hit);
    if (!u || u.color !== mover || u.type !== 'p' || r(hit) !== home || !'fgh'.includes(hit[0])) continue;
    return { kind: 'blocks-line', slider: sl, toward: hit, shields: { piece: 'p', square: hit, color: mover } };
  }
  return null;
}

function openFileRead(fen: string, m: Move): TryClaim | null {
  if (m.piece !== 'r' || m.from[0] === m.to[0]) return null;
  const b = boardOf(fen);
  if (!b) return null;
  const file = m.to[0];
  let own = 0; let theirs = 0;
  for (let r = 1; r <= 8; r += 1) { const p = b.get(`${file}${r}` as Square); if (p?.type === 'p') { if (p.color === m.color) own += 1; else theirs += 1; } }
  if (own > 0) return null;
  return { kind: 'open-file', file, open: theirs === 0 };
}

/** The first reply is a pawn break in the centre that hits a unit. */
function breakReplyRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const r = w.moves[1];
  if (!r || r.piece !== 'p' || r.captured || !'cdef'.includes(r.to[0])) return null;
  if (Math.abs(Number(r.to[1]) - Number(r.from[1])) === 2 && !['5', '4'].includes(r.to[1])) return null;
  const t = hitsFrom(w.boards[2], r.to)[0];
  if (!t) return null;
  return { claim: { kind: 'break-reply', reply: dotted(r.san, r.color), target: t }, at: 1 };
}

/** Under this, a pawn up is "a little better": the engine's own band. */
const SMALL_EDGE_CP = 120;
function safeGrabRead(w: LineWalk, mover: Color, moverCp: number): TryClaim | null {
  const m = w.moves[0];
  if (!m.captured || m.captured === 'p' && false) return null;
  const q = quietIndex(w);
  if (q < 0) return null;
  if (w.moves.slice(1, q + 1).some((x) => x.color !== mover && x.to === m.to && x.captured)) return null;
  const net = material(w.boards[q + 1], mover) - material(w.boards[q + 1], other(mover)) - (material(w.boards[0], mover) - material(w.boards[0], other(mover)));
  if (net < V[m.captured as PieceSymbol]) return null;
  // THE GRABBER IS FOLLOWED TO THE LINE'S END (v6b F26: Nxd6 …e5 Qb4 …Nb8
  // Be3 …Rxd6 — the quiet cut came after …e5 and the knight fell later). A
  // grab whose piece the line takes later, or whose gain the line's end has
  // given back, is not safe.
  let at: string = m.to;
  for (const x of w.moves.slice(1)) {
    if (x.color === mover && x.from === at) at = x.to;
    else if (x.color !== mover && x.captured && x.to === at) return null;
  }
  const last = w.boards[w.boards.length - 1];
  const endNet = material(last, mover) - material(last, other(mover)) - (material(w.boards[0], mover) - material(w.boards[0], other(mover)));
  if (endNet < V[m.captured as PieceSymbol]) return null;
  // A guard of the square that cannot take: pinned to its king on the board the grab leaves.
  const after = w.boards[1];
  const legalBack = new Set(after.moves({ verbose: true }).filter((x) => x.to === m.to).map((x) => x.from as string));
  const pin = pinsOn(after, mover).find((p) => p.behind.piece === 'k' && after.attackers(m.to as Square, other(mover)).includes(p.pinned.square) && !legalBack.has(p.pinned.square));
  // A PAWN IN THE MIDDLEGAME IS NOT MUCH (Danya v4 Nxa6: the pawn is safe to
  // take, and the engine still has the mover only a little better): both
  // queens on, and the read under 1.2 pawns for the mover.
  const queens = units(w.boards[0], 'w').some((u) => u.piece === 'q') && units(w.boards[0], 'b').some((u) => u.piece === 'q');
  // …and the pawn puts the mover a pawn up, not level again (a recapture).
  const ahead = material(w.boards[q + 1], mover) - material(w.boards[q + 1], other(mover)) >= 1;
  const smallEdge = m.captured === 'p' && queens && ahead && moverCp > 0 && moverCp < SMALL_EDGE_CP;
  return { kind: 'safe-grab', smallEdge, unit: { piece: m.captured as PieceSymbol, square: (m.flags.includes('e') ? `${m.to[0]}${m.from[1]}` : m.to) as Square, color: other(mover) }, ...(pin ? { pinnedGuard: { guard: pin.pinned, pinner: pin.pinner } } : {}) };
}

function levelEndingRead(w: LineWalk, read: WeighRead): { claim: TryClaim; at: number } | null {
  if (read.mate !== null || Math.abs(read.evaluation) > 40) return null;
  const q0 = units(w.boards[0], 'w').some((u) => u.piece === 'q') || units(w.boards[0], 'b').some((u) => u.piece === 'q');
  if (!q0) return null;
  for (let i = 0; i < w.moves.length; i += 1) {
    const b = w.boards[i + 1];
    if (!units(b, 'w').some((u) => u.piece === 'q') && !units(b, 'b').some((u) => u.piece === 'q')) {
      const q = Math.max(i, quietIndex(w) < 0 ? w.moves.length - 1 : quietIndex(w));
      return { claim: { kind: 'level-ending' }, at: Math.min(q, w.moves.length - 1) };
    }
  }
  return null;
}

/** THE PAWN THAT HOLDS A SQUARE: `pawn` (of the side to move's opponent? any)
 *  is the only pawn of its side that can ever challenge `square`; a knight of
 *  the other side can reach it; and the other side can take the pawn now.
 *  Said as the capture's try ("If …exd4, …"). */
export function outpostIfFalls(fen: string): Array<{ capture: Move; claim: TryClaim }> {
  const b = boardOf(fen);
  if (!b) return [];
  const out: Array<{ capture: Move; claim: TryClaim }> = [];
  for (const by of ['w', 'b'] as const) {
    const pass = asTurn(b, by);
    if (!pass) continue;
    const owner = other(by);
    const pawns = units(b, owner).filter((u) => u.piece === 'p');
    const dir = owner === 'w' ? 1 : -1;
    for (const cap of pass.moves({ verbose: true }).filter((x) => x.captured === 'p')) {
      const pawn = pawns.find((p) => p.square === cap.to);
      if (!pawn) continue;
      // Squares in the owner's half this pawn could one day hit.
      const pf = FILES.indexOf(pawn.square[0]); const pr = Number(pawn.square[1]);
      for (const df of [-1, 1]) {
        for (let k = 1; k <= 2; k += 1) {
          const s = sq(pf + df, pr + dir * k);
          if (!s) continue;
          const sr = Number(s[1]);
          if (owner === 'w' ? sr > 5 || sr < 4 : sr < 4 || sr > 5) continue;
          const occ = b.get(s);
          if (occ && !(occ.type === 'p' && occ.color === by)) continue;
          // Any other owner pawn on the adjacent files behind the square.
          const others = pawns.filter((p) => p.square !== pawn.square && Math.abs(FILES.indexOf(p.square[0]) - FILES.indexOf(s[0])) === 1 && (owner === 'w' ? Number(p.square[1]) < sr : Number(p.square[1]) > sr));
          if (others.length) continue;
          // A knight of `by` within two moves of it.
          const knights = units(b, by).filter((u) => u.piece === 'n');
          if (!knights.some((n) => knightDist(n.square, s) <= 2)) continue;
          out.push({ capture: cap, claim: { kind: 'outpost-if-falls', pawn, square: s } });
        }
      }
    }
  }
  return out;
}
function knightDist(a: Square, b: Square): number {
  if (a === b) return 0;
  const seen = new Set([a]); let front: Square[] = [a];
  for (let d = 1; d <= 3; d += 1) {
    const next: Square[] = [];
    for (const s of front) for (const [df, dr] of [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]]) {
      const t = sq(FILES.indexOf(s[0]) + df, Number(s[1]) + dr);
      if (!t || seen.has(t)) continue;
      if (t === b) return d;
      seen.add(t); next.push(t);
    }
    front = next;
  }
  return 9;
}

/** A guard move of `side` that turns a losing try of theirs into one that
 *  holds: the try's line loses `lost` on its square, and after the guard the
 *  capture there no longer wins. */
function guardKillsReads(fen: string, lossTries: Array<{ name: string; uci: string; lost: TryUnit; line: readonly string[] }>, picks: readonly Move[]): Array<{ guard: Move; claim: TryClaim }> {
  const out: Array<{ guard: Move; claim: TryClaim }> = [];
  for (const t of lossTries) {
    for (const g of picks) {
      if (g.color !== t.lost.color || uciOf(g) === t.uci || g.captured) continue;
      const here = boardOf(fen)?.get(t.lost.square);
      if (!here || here.type !== t.lost.piece || here.color !== t.lost.color) continue;
      const b = boardOf(fen);
      if (!b || !play(b, uciOf(g))) continue;
      if (b.attackers(t.lost.square, t.lost.color).length === 0) continue;
      const before = boardOf(fen)!;
      if (before.attackers(t.lost.square, t.lost.color).length > 0) continue;
      // Play the try's line on the guarded board up to the capture: does it
      // still win? (the line's moves after the guard, the other side's tempo
      // spent: the guard replaces a waiting move).
      const c = asTurn(b, t.lost.color);
      if (!c) continue;
      const w = walk(c.fen(), t.line, t.line.length);
      if (!w) continue;
      const capIdx = w.moves.findIndex((m) => m.captured && m.to === t.lost.square);
      if (capIdx < 0) {
        out.push({ guard: g, claim: { kind: 'guard-kills', guardMove: dotted(g.san, g.color), square: t.lost.square, tryName: t.name, lost: t.lost } });
        continue;
      }
      const gain = legalSeeGainFor(w.boards[capIdx].fen(), t.lost.square, other(t.lost.color));
      if (gain <= 0) out.push({ guard: g, claim: { kind: 'guard-kills', guardMove: dotted(g.san, g.color), square: t.lost.square, tryName: t.name, lost: t.lost } });
    }
  }
  return out;
}

/** A bishop behind its own blocked centre pawns on its colour (two or more). */
function badBishops(b: Chess): Array<{ bishop: TryUnit; pawns: Square[] }> {
  const out: Array<{ bishop: TryUnit; pawns: Square[] }> = [];
  const light = (s: Square): boolean => (FILES.indexOf(s[0]) + Number(s[1])) % 2 === 1;
  for (const c of ['w', 'b'] as const) {
    for (const bi of units(b, c).filter((u) => u.piece === 'b')) {
      const home = c === 'w' ? ['1', '2'] : ['7', '8'];
      if (!home.includes(bi.square[1])) continue;
      const dir = c === 'w' ? 1 : -1;
      const pawns = units(b, c).filter((u) => u.piece === 'p' && 'cdef'.includes(u.square[0]) && light(u.square) === light(bi.square)).filter((u) => {
        const ahead = sq(FILES.indexOf(u.square[0]), Number(u.square[1]) + dir);
        return !!ahead && !!b.get(ahead);
      }).map((u) => u.square);
      if (pawns.length >= 2) out.push({ bishop: bi, pawns });
    }
  }
  return out;
}

const planKey = (p: PlanIdea): string => `${p.kind}:${p.side}:${planIdeaSquares(p).join('-')}`;
/** The plans that stand on the try's line — on the board after the reply and
 *  at the line's quiet end — and not on the board it starts from. */
function linePlans(w: LineWalk, read: WeighRead, root: ReadonlySet<string>): Array<{ claim: TryClaim; at: number }> {
  const out: Array<{ claim: TryClaim; at: number }> = [];
  const qi = quietIndex(w);
  const seen = new Set<string>();
  for (const at of [...new Set([1, qi])]) {
    if (at < 1 || at >= w.moves.length) continue;
    const rest = w.moves.slice(at + 1).map(uciOf);
    const lines = rest.length ? [{ moves: rest, cp: read.mate === null ? read.evaluation : null, mate: read.mate }] : [];
    for (const p of planIdeas({ fen: w.boards[at + 1].fen(), prior: { fenBefore: w.boards[at].fen(), san: w.moves[at].san }, lines })) {
      // A held chain is the reason for the board's development plan, a state
      // of the structure — not a plan the try's line creates.
      if (p.kind === 'chain-held') continue;
      const k = planKey(p);
      if (root.has(k) || seen.has(k)) continue;
      seen.add(k);
      out.push({ claim: { kind: 'plan', idea: p }, at });
    }
  }
  // WHAT THE TRY ITSELF COSTS THE STRUCTURE (mirror -FRuDd_oXz4 #85/#86, his
  // "f4 would weaken your own king"): a pawn try that leaves a pawn of the
  // mover's with no pawn able to guard it (`target-shift`, read with the try
  // as the move just played). Said only when that pawn still stands at the
  // line's quiet end — a pawn traded off along the line is no target.
  if (w.moves[0].piece === 'p' && w.moves.length >= 2) {
    const rest = w.moves.slice(1).map(uciOf);
    const end = w.boards[Math.min(w.boards.length - 1, Math.max(qi, 1) + 1)];
    for (const p of planIdeas({ fen: w.boards[1].fen(), prior: { fenBefore: w.boards[0].fen(), san: w.moves[0].san }, lines: [{ moves: rest, cp: read.mate === null ? read.evaluation : null, mate: read.mate }] })) {
      if (p.kind !== 'target-shift') continue;
      const still = end.get(p.pawn as Square);
      const k = planKey(p);
      if (!still || still.type !== 'p' || still.color !== w.moves[0].color || root.has(k) || seen.has(k)) continue;
      seen.add(k);
      out.push({ claim: { kind: 'plan', idea: p }, at: 0 });
    }
  }
  return out;
}

/** The reply captures — the line's first reply, or their capture one exchange
 *  later (…Bxf3 Bxf3 …Nxd4) — and the mover's natural recapture on that
 *  square (when it is not the line's own move) leaves a unit of theirs that a
 *  capture then wins outright (static exchange), or that a DISCOVERED CHECK
 *  uncovers a line piece onto (…Bxh2+ with the queen behind on the d-file:
 *  whatever the king does, the recapturer falls). */
function recaptureLosesRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const mover = w.moves[0].color;
  for (const i of [1, 3]) {
    const r = w.moves[i];
    if (!r || !r.captured || r.color === mover) continue;
    const b = w.boards[i + 1];
    for (const x of b.moves({ verbose: true })) {
      if (x.to !== r.to || !x.captured) continue;
      if (w.moves[i + 1] && uciOf(w.moves[i + 1]) === uciOf(x)) continue;
      const c = new Chess(b.fen()); c.move(x.san);
      // THE TAKE-BACK THAT WALKS INTO MATE (475QvJRimkI#135: "taking with
      // …Nxf6 allows mate" — Nf7#): a mate in one after it outranks any loss.
      const mateIn1 = c.moves({ verbose: true }).find((y) => { const t = new Chess(c.fen()); t.move(y.san); return t.isCheckmate(); });
      if (mateIn1) {
        const reply = w.moves.slice(1, i + 1).map((m) => dotted(m.san, m.color)).join(' ');
        return { claim: { kind: 'recapture-loses', reply, recapture: dotted(x.san, x.color), punish: dotted(mateIn1.san, other(mover)), lost: { piece: 'k', square: c.findPiece({ type: 'k', color: x.color })[0] ?? x.to, color: x.color }, mate: true, mateUci: [...w.moves.slice(0, i + 1).map(uciOf), uciOf(x), uciOf(mateIn1)], guard: null }, at: i };
      }
      // The guard is named only when it is not the king: a king taking back next to itself is the
      // guard every player sees, and naming it adds nothing (the #272 control, a king on g2 taking on h3).
      let best: { san: string; gain: number; unit: TryUnit; discovered: boolean; guard?: TryUnit } | null = null;
      for (const y of c.moves({ verbose: true })) {
        if (!y.captured || y.captured === 'p' || y.captured === 'k') continue;
        const gain = legalSeeGainFor(c.fen(), y.to, other(mover));
        // …over and above what the take-back itself took: a bishop that takes a bishop and is taken is a trade, not
        // a piece dropped (mirror -FRuDd_oXz4 #251's board: "exf5 …Bxf5, taking back with Bxf5 drops your bishop
        // on f5 to …Rxf5" — bishop for bishop).
        // Counted over the whole exchange from before their capture: what they
        // took, less what the take-back takes, plus what the punish wins (v6b
        // #124: Qd3 …Nxa6 Qxa6 …Rxd6 — the bishop for a knight, then the d6
        // knight: a piece down; exf5 …Bxf5 Bxf5 …Rxf5 nets a pawn and is not said).
        if (V[r.captured as PieceSymbol] - V[x.captured as PieceSymbol] + gain < 2) continue;
        if (gain >= 2 && (!best || gain > best.gain)) best = { san: y.san, gain, unit: { piece: y.captured as PieceSymbol, square: y.to, color: mover }, discovered: false, ...(y.to === x.to && y.piece !== 'k' ? { guard: { piece: y.piece, square: y.from, color: other(mover) } } : {}) };
      }
      if (!best) best = discoveryPunish(c, x.to, other(mover));
      let fork = false;
      if (!best) {
        const f = forkCheckPunish(c, other(mover));
        if (f && V[r.captured as PieceSymbol] - V[x.captured as PieceSymbol] + f.gain >= 2) { best = f; fork = true; }
      }
      let then: { recapture: string; punish: string } | undefined;
      if (!best) {
        const g = trappedGrab(c, other(mover));
        if (g) { best = { san: g.san, gain: 1, unit: g.unit, discovered: true }; then = g.then; }
      }
      // Only a unit the board before the try did not already leave hanging —
      // or one the try itself had saved (v6b #124: Qd3 guards the d6 knight,
      // and taking back with the queen on a6 takes that guard away again).
      // …and only a loss the line's own take-back avoids: when the line takes that same unit within its next two
      // moves anyway, every take-back drops it and the one named is not the fault (v6b #149's board: …Qg6 Nbd6
      // …Bxd6 Qxg6 — "taking back with …fxg6 drops your bishop on d6", where the line's …hxg6 Nxd6 drops it too).
      if (best && w.moves.slice(i + 2, i + 4).some((y) => y.color !== mover && !!y.captured && y.to === best!.unit.square)) continue;
      if (best && (legalSeeGainFor(w.boards[0].fen(), best.unit.square, other(mover)) < 2 || legalSeeGainFor(w.boards[1].fen(), best.unit.square, other(mover)) < 2)) {
        const reply = w.moves.slice(1, i + 1).map((m) => dotted(m.san, m.color)).join(' ');
        return { claim: { kind: 'recapture-loses', reply, recapture: dotted(x.san, x.color), punish: dotted(best.san, other(mover)), lost: best.unit, discovered: best.discovered, ...(fork ? { fork } : {}), ...(then ? { then } : {}), guard: fork ? null : best.guard ?? null }, at: i };
      }
    }
  }
  return null;
}

/** A safe check of `by` that also hits a rook or queen, which the checking piece still wins by the exchange count
 *  (two points or more) after every answer to the check: the fork that punishes a take-back (v6b #322: …gxf6 Ne7+,
 *  the king and the rook on c8). */
function forkCheckPunish(c: Chess, by: Color): { san: string; gain: number; unit: TryUnit; discovered: boolean } | null {
  let best: { san: string; gain: number; unit: TryUnit; discovered: boolean } | null = null;
  for (const y of c.moves({ verbose: true })) {
    if (!y.san.includes('+') || y.piece === 'k') continue;
    const d = new Chess(c.fen()); d.move(y.san);
    if (legalSeeGainFor(d.fen(), y.to as Square, other(by)) > 0) continue;
    for (const u of hitsFrom(d, y.to as Square)) {
      if (u.color === by || (u.piece !== 'q' && u.piece !== 'r')) continue;
      let worst = Infinity;
      for (const z of d.moves({ verbose: true })) {
        const e = new Chess(d.fen()); e.move(z.san);
        const still = e.get(u.square);
        if (!still || still.color === by || still.type !== u.piece || !e.attackers(u.square, by).includes(y.to as Square)) { worst = -Infinity; break; }
        worst = Math.min(worst, legalSeeGainFor(e.fen(), u.square, by));
      }
      if (worst >= 2 && (!best || worst > best.gain)) best = { san: y.san, gain: worst, unit: u, discovered: false };
    }
  }
  return best;
}

/** A pawn of the other side that `by` takes and that cannot be taken back:
 *  every recapture on its square runs into a discovered check
 *  (`discoveryPunish`) — his "…Nxd4, and if Qxd4, the discovered check wins
 *  the queen". `then`: the heaviest recapture and the check that punishes it. */
function trappedGrab(c: Chess, by: Color): { san: string; unit: TryUnit; then: { recapture: string; punish: string } } | null {
  for (const y of c.moves({ verbose: true })) {
    if (y.captured !== 'p') continue;
    const d = new Chess(c.fen()); d.move(y.san);
    const backs = d.moves({ verbose: true }).filter((z) => z.to === y.to && z.captured);
    if (backs.length === 0) continue;
    let worst: { z: Move; p: { san: string } } | null = null;
    let ok = true;
    for (const z of backs) {
      const e = new Chess(d.fen()); e.move(z.san);
      const p = discoveryPunish(e, y.to, by);
      if (!p) { ok = false; break; }
      if (!worst || V[z.piece] > V[worst.z.piece]) worst = { z, p };
    }
    if (!ok || !worst) continue;
    return { san: y.san, unit: { piece: 'p', square: y.to, color: other(by) }, then: { recapture: dotted(worst.z.san, worst.z.color), punish: dotted(worst.p.san, by) } };
  }
  return null;
}

/** A check that uncovers a line piece of `by` onto `square` (the unit the
 *  other side just recaptured with): every answer to the check still loses
 *  that unit (net, after the checking piece's own fate) for at least two
 *  points. The discovered check of the trick: …Bxh2+ and …Qxd4. */
function discoveryPunish(c: Chess, square: Square, by: Color): { san: string; gain: number; unit: TryUnit; discovered: boolean } | null {
  const target = c.get(square);
  if (!target || target.color === by || target.type === 'k') return null;
  const before = new Set(c.attackers(square, by));
  let best: { san: string; gain: number; unit: TryUnit; discovered: boolean } | null = null;
  for (const y of c.moves({ verbose: true })) {
    if (!y.san.includes('+')) continue;
    const d = new Chess(c.fen()); d.move(y.san);
    if (!d.attackers(square, by).some((s) => s !== y.to && !before.has(s))) continue;
    let worst = Infinity;
    for (const z of d.moves({ verbose: true })) {
      const e = new Chess(d.fen()); e.move(z.san);
      if (e.get(square)?.color !== target.color) { worst = -Infinity; break; }
      const lost = z.captured && z.to === y.to ? V[y.piece] : 0;
      worst = Math.min(worst, legalSeeGainFor(e.fen(), square, by) - lost);
    }
    const gain = worst + (y.captured ? V[y.captured] : 0);
    if (Number.isFinite(gain) && gain >= 2 && (!best || gain > best.gain)) best = { san: y.san, gain, unit: { piece: target.type, square, color: target.color }, discovered: true };
  }
  return best;
}

/** The try gives an unguarded unit of the mover's a guard: the moved piece
 *  itself, or one whose line it clears. A piece, or a pawn their side hits
 *  (the pawn they are going after). With the line in hand, their next quiet
 *  moves in it are carried: what they do instead. */
function newGuardRead(fen: string, m: Move, w: LineWalk | null = null): TryClaim[] {
  const b = boardOf(fen); const after = boardOf(fen);
  const out: TryClaim[] = [];
  if (!b || !after || !play(after, uciOf(m))) return out;
  const them = other(m.color);
  // The take-back trick a new guard shuts (computed once per try).
  let closedMemo: DropShift['closed'] | null = null;
  const closedOf = () => (closedMemo ??= dropsShifted(fen, m.san)?.closed ?? []);
  for (const u of units(after, m.color)) {
    if (u.piece === 'k' || u.square === m.to) continue;
    if (u.piece === 'p' && after.attackers(u.square, them).length === 0) continue;
    if (b.attackers(u.square, m.color).length > 0) continue;
    const guards = after.attackers(u.square, m.color);
    if (!guards.length) continue;
    const g = guards.includes(m.to) ? m.to : guards[0];
    const gp = after.get(g)!;
    const then = u.piece === 'p' && w ? theirQuietMoves(w, them, 2) : [];
    // Only a piece of 3+ can be the trick's loss (`takeBackDrops`).
    const shut = V[u.piece] >= 3 ? closedOf().find((d) => d.lost.square === u.square) : undefined;
    const tsq = shut ? /([a-h][1-8])(?=[+#=]|[QRBN]?$)/.exec(shut.capture.replace(/[+#]$/, ''))?.[1] as Square | undefined : undefined;
    const tu = tsq ? after.get(tsq) : null;
    const closes = shut && tsq && tu && tu.color === m.color ? { lever: shut.lever, defence: shut.defence, capture: shut.capture, takeBack: shut.takeBack, drop: shut.drop, target: { piece: tu.type, square: tsq, color: tu.color } } : null;
    out.push({ kind: 'new-guard', guard: { piece: gp.type, square: g, color: gp.color }, guarded: u, uncovered: g !== m.to, ...(then.length ? { then } : {}), closes });
  }
  return out;
}

/** The try leaves a piece a check would also hit, and the check is answered
 *  with the piece kept (`forkAnswered`, the same reader the move played
 *  gets): the try does not hang it. */
function forkAnsweredRead(fen: string, m: Move): TryClaim | null {
  const f = forkAnswered(fen, m.san);
  if (!f) return null;
  const b = new Chess(fen); b.move(m.san);
  const ck = b.move(f.check);
  const kingSq = b.board().flat().find((x) => x && x.type === 'k' && x.color === m.color)?.square as Square | undefined;
  const r = b.move(f.reply);
  // A block: the checker stands where it gave the check and no longer checks,
  // the reply's piece on a square of the line between them.
  const onLine = (a: string, z: string, x: string): boolean => {
    const af = a.charCodeAt(0), ar = Number(a[1]), zf = z.charCodeAt(0), zr = Number(z[1]), xf = x.charCodeAt(0), xr = Number(x[1]);
    const df = Math.sign(zf - af), dr = Math.sign(zr - ar);
    for (let ff = af + df, rr = ar + dr; ff !== zf || rr !== zr; ff += df, rr += dr) if (ff === xf && rr === xr) return true;
    return false;
  };
  const blockGuards = !!kingSq && r.piece !== 'k' && r.from !== f.piece.square && onLine(ck.to, kingSq, r.to) && b.attackers(f.piece.square as Square, m.color).includes(r.to as Square);
  return { kind: 'fork-answered', check: dotted(f.check, other(m.color)), piece: { piece: f.piece.piece, square: f.piece.square, color: f.piece.color }, reply: dotted(f.reply, m.color), blockGuards };
}

/** THE GAMBIT A TRY MAKES: a pawn of theirs stands where the mover could take
 *  it now, the try is a quiet developing move (a knight or bishop off its home
 *  rank), the try's line never wins the pawn back (the mover ends a pawn
 *  down on material), and the engine keeps the game level for the mover. */
function gambitRead(fen: string, m: Move, w: LineWalk, moverCp: number, best: WeighRead, legal: Map<string, Move>, reads: readonly WeighRead[]): TryClaim | null {
  if (m.captured || !'nb'.includes(m.piece) || m.from[1] !== (m.color === 'w' ? '1' : '8')) return null;
  if (Math.abs(moverCp) > 50) return null;
  const b = boardOf(fen);
  if (!b) return null;
  const them = other(m.color);
  const pawnCaps = b.moves({ verbose: true }).filter((x) => x.captured === 'p' && legalSeeGainFor(fen, x.to as Square, m.color) >= 1);
  if (!pawnCaps.length) return null;
  const sq = pawnCaps[0].to as Square;
  const end = w.boards[w.boards.length - 1];
  const bal = (f: string): number => sideMaterial(f, m.color) - sideMaterial(f, them);
  if (bal(fen) > -1 || bal(end.fen()) > bal(fen)) return null;
  const bm = legal.get(best.moves[0]);
  const recapture = bm && bm.to === sq && bm.captured ? dotted(bm.san, m.color) : null;
  // "THE BEST MOVE" ONLY WHEN THE READ CAN CARRY IT (mirror 6si line boards,
  // …cxd4: Qxd4 −0.09 beside Nxd4 −0.13 at depth 12, and Nxd4 on top at
  // depth 18): a lead inside the equal bar is no ranking, so the recapture is
  // said as good as the move next to it, never as the best. (The try itself
  // is not that move: it is weighed in its own sentence.)
  const bestCp = seatCp(best, m.color);
  const next = recapture ? reads.filter((r) => r !== best && r.moves[0] && r.moves[0] !== `${m.from}${m.to}${m.promotion ?? ''}` && bestCp - seatCp(r, m.color) < TRY_EQUAL_CP)
    .sort((a, z) => seatCp(z, m.color) - seatCp(a, m.color))[0] : undefined;
  const nm = next ? legal.get(next.moves[0]) : undefined;
  return { kind: 'gambit', pawn: { piece: 'p', square: sq, color: them }, recapture, rival: nm ? dotted(nm.san, m.color) : null };
}

/** Castling among the reads is a mistake (a pawn or more) and the engine's
 *  answer takes a shield pawn with check. */
function castleShotOf(fen: string, uniq: readonly WeighRead[], best: WeighRead, mover: Color, legal: Map<string, Move>): { castle: string; shot: string; uci: string; sq: Square } | null {
  for (const r of uniq) {
    const m = legal.get(r.moves[0]);
    if (!m || !(m.flags.includes('k') || m.flags.includes('q')) || !r.moves[1]) continue;
    if (seatCp(best, mover) - seatCp(r, mover) < 100) continue;
    const c = new Chess(fen); c.move(m.san);
    let y: Move;
    try { y = c.move({ from: r.moves[1].slice(0, 2), to: r.moves[1].slice(2, 4) }); } catch { continue; }
    if (!y.captured || y.captured !== 'p' || !y.san.includes('+')) continue;
    return { castle: dotted(m.san, mover), shot: dotted(y.san, y.color), uci: r.moves[0], sq: y.to as Square };
  }
  return null;
}

/** After the try and a free move of theirs, castling still runs into the same
 *  check-capture on the same square. */
function castleShotStands(fen: string, m: Move, cs: { uci: string; shot: string; sq: Square }): boolean {
  const c = new Chess(fen); c.move(m.san);
  const pass = asIfToMove(c.fen(), m.color);
  if (!pass) return false;
  const d = boardOf(pass);
  if (!d) return false;
  try { d.move({ from: cs.uci.slice(0, 2), to: cs.uci.slice(2, 4) }); } catch { return false; }
  return d.moves({ verbose: true }).some((y) => y.to === cs.sq && y.captured === 'p' && y.san.includes('+') && dotted(y.san, y.color) === cs.shot);
}

/** The first `n` moves of `side` in the line, as long as each is quiet (no
 *  capture, no check); stops at the first that is not. */
function theirQuietMoves(w: LineWalk, side: Color, n: number): string[] {
  const out: string[] = [];
  for (const x of w.moves.slice(1)) {
    if (x.color !== side) continue;
    if (x.captured || /[+#]/.test(x.san)) break;
    out.push(dotted(x.san, x.color));
    if (out.length >= n) break;
  }
  return out;
}

/** A capture of the mover's on the try's board (them to pass) that wins a
 *  piece's worth, or a mate in one: a threat that has to be met. */
/** The mate `fen`'s attacker of `target` would give if it moved again: a mate in one, or a check after which every
 *  reply allows a mate (`checkThenMateAgainst`). Moves marked; null when there is none. */
function mateThreatLine(fen: string, target: Color): string[] | null {
  const by = other(target);
  const one = mateThreatsAgainst(fen, target).moves[0];
  if (one) return [dotted(one.san, by)];
  const two = checkThenMateAgainst(fen, target);
  return two ? [dotted(two.check.san, by), dotted(two.reply, target), dotted(two.mate.san, by)] : null;
}

/** THE TRY THREATENS MATE: a quiet try after which its side has a mate threat it did not have before, and the
 *  line's reply meets it. */
function threatensMateRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const m = w.moves[0]; const r = w.moves[1];
  if (!r || !w.boards[2] || m.captured || /[+#]/.test(m.san)) return null;
  const them = other(m.color);
  const line = mateThreatLine(w.boards[1].fen(), them);
  if (!line) return null;
  if (mateThreatLine(w.boards[0].fen(), them)) return null;
  if (mateThreatLine(w.boards[2].fen(), them)) return null;
  return { claim: { kind: 'threatens-mate', line, reply: dotted(r.san, r.color) }, at: 1 };
}

/** A read this close to level (centipawns) does not bear out two pawns' worth or more of material a line counts
 *  as won: the material is still coming back. */
const MATERIAL_BORNE_CP = 100;

function seriousThreat(b: Chess, mover: Color): boolean {
  const asMe = asTurn(b, mover);
  if (!asMe) return true;
  // a mate by a check that leaves no escape is as serious as a mate in one
  if (checkThenMateAgainst(asMe.fen(), other(mover))) return true;
  for (const x of asMe.moves({ verbose: true })) {
    if (x.san.includes('#')) return true;
    if (x.captured && legalSeeGainFor(asMe.fen(), x.to, mover) >= 2) return true;
  }
  return false;
}

/** NO THREAT AFTER ALL, SO THEY HAVE TIME: a quiet try whose piece newly hits
 *  units of theirs, yet nothing it threatens wins a piece or mates, and the
 *  line's reply is a quiet move — a free move for them. */
function noThreatRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const m = w.moves[0]; const r = w.moves[1];
  if (!r || m.captured || /[+#]/.test(m.san) || r.captured || /[+#]/.test(r.san)) return null;
  const before = w.boards[0]; const after = w.boards[1];
  const old = new Set(hitsFrom(before, m.from).map((u) => u.square));
  const hits = hitsFrom(after, m.to).filter((u) => u.piece !== 'k' && !old.has(u.square));
  if (hits.length === 0 || seriousThreat(after, m.color)) return null;
  // "They have time" is false when the reply is the answer to the hit: it adds a guard to a hit unit
  // (mirror -FRuDd_oXz4 #186: Qg4 hits g7 and …Kf8 guards it with the king — a forced defence, not a free move).
  const them = other(m.color);
  const replied = w.boards[2];
  if (replied && hits.some((u) => r.from !== u.square && replied.attackers(u.square, them).length > after.attackers(u.square, them).length)) return null;
  // …nor when the reply gives the hit unit up: after it the mover wins it by the exchange count (v6b #294's board:
  // …d5 Nb3 takes the d2 knight off e4 and …dxe4 wins the pawn — "it can be left where it is" was false).
  // The LINE decides, never a static count: a hit unit the line goes on to take is not "nothing serious"; one the
  // exchange count calls winnable but the engine's line leaves alone is (v6b merge: Nc4 on b6/d6, PmStO #70).
  if (replied && hits.some((u) => replied.get(u.square)?.color === them && lineTakesInPlace(w, 2, u))) return null;
  let held: { unit: TryUnit; guards: number; hitsOn: number } | null = null;
  if (hits.length === 1 && r.from !== hits[0].square && r.to !== hits[0].square) {
    const guards = after.attackers(hits[0].square, them).length; const hitsOn = after.attackers(hits[0].square, m.color).length;
    // …and taking it must win nothing by the exchange count (two guards that are a queen and a rook do not hold
    // a pawn hit by a pawn and a bishop): the count is the reason only when the capture really gains nothing.
    const asMover = asTurn(after, m.color);
    const gain = asMover ? legalSeeGainFor(asMover.fen(), hits[0].square, m.color) : 1;
    if (hitsOn >= 1 && guards >= hitsOn && gain <= 0) held = { unit: hits[0], guards, hitsOn };
  }
  return { claim: { kind: 'no-threat', hits, reply: dotted(r.san, r.color), held }, at: 1 };
}

/** The try hits a unit nothing guards and the engine guards it with the king, giving up castling. */
function kingGuardsRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const m = w.moves[0]; const r = w.moves[1];
  if (!r || m.captured || /[+#]/.test(m.san) || r.piece !== 'k' || r.captured || r.flags.includes('k') || r.flags.includes('q')) return null;
  const before = w.boards[0]; const after = w.boards[1]; const replied = w.boards[2];
  if (!replied) return null;
  const them = other(m.color);
  const rights = (b: Chess): boolean => { const c = b.getCastlingRights(them); return c.k || c.q; };
  if (!rights(after) || rights(replied)) return null;
  const old = new Set(hitsFrom(before, m.from).map((u) => u.square));
  const unit = hitsFrom(after, m.to).find((u) => u.piece !== 'k' && !old.has(u.square) && after.attackers(u.square, them).length === 0 && nextTo(r.to as Square, u.square) && !nextTo(r.from as Square, u.square));
  if (!unit) return null;
  return { claim: { kind: 'king-guards', unit, reply: dotted(r.san, r.color) }, at: 1 };
}

/** A step aside that frees a square for the king, taken straight back in the engine's line. */
function flightUnusedRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1]; const back = w.moves[2];
  // A ROOK only: a queen, bishop or knight leaving its square beside the king is development, and "frees the
  // square for the king" would name a motive the move never had (…Qc7 and …Qd8, read in the firing scan).
  if (!r || !back || t.piece !== 'r' || t.captured || /[+#]/.test(t.san)) return null;
  const king = kingOf(w.boards[0], t.color);
  if (!king || !nextTo(king, t.from) || w.boards[0].isCheck()) return null;
  // The mover's next move: the rook straight back, or the king stepping to a
  // different square while the freed one is still a legal step for it.
  const rookBack = back.piece === t.piece && back.from === t.to && back.to === t.from && !back.captured;
  const kingElsewhere = back.piece === 'k' && back.from === king && back.to !== t.from && !back.captured && !back.san.startsWith('O-O');
  if (!rookBack && !kingElsewhere) return null;
  const asMover = asTurn(w.boards[1], t.color);
  if (!asMover || !asMover.moves({ verbose: true, square: king }).some((x) => x.to === t.from)) return null;
  // The king going elsewhere is a choice only when the freed square is still a legal step on the board where it moves.
  if (kingElsewhere && !(w.boards[2]?.moves({ verbose: true, square: king }) ?? []).some((x) => x.to === t.from)) return null;
  return { claim: { kind: 'flight-unused', square: t.from as Square, piece: t.piece, reply: dotted(r.san, r.color), back: dotted(back.san, back.color), how: rookBack ? 'back' : 'king' }, at: 2 };
}

/** A second capture left in reserve after a line that already won material. */
function alsoHangsRead(w: LineWalk, wins: { claim: TryClaim; at: number }, moverCp: number): { claim: TryClaim; at: number } | null {
  if (wins.claim.kind !== 'wins' || wins.claim.back) return null;
  const g = wins.claim.gainer; const at = wins.at; const winsSquare = wins.claim.unit.square;
  const reply = w.moves[at + 1]; const first = w.moves[at + 2];
  const b = w.boards[at + 2]; const later = w.boards[at + 4];
  if (!reply || reply.captured || !first || !b || !later || b.turn() !== g || b.inCheck()) return null;
  // The gainer must be clearly better by the engine too: the count alone proves nothing in a sharp position.
  if ((g === w.moves[0].color ? moverCp : -moverCp) < 150) return null;
  // What THIS capture gains, not the best capture on its square: the unit taken less what the other side then wins
  // back there by the exchange count (the square's count starts with the cheapest attacker — "Qxe5 wins two pawns'
  // worth" was the f-pawn's capture, and the queen's lost the queen: found reading the firing scan).
  const gainOf = (board: Chess, x: Move): number => {
    const c = new Chess(board.fen());
    c.move({ from: x.from, to: x.to, promotion: x.promotion });
    return V[x.captured as PieceSymbol] - Math.max(0, legalSeeGainFor(c.fen(), x.to as Square, other(g)));
  };
  const cap = b.moves({ verbose: true }).filter((x) => x.captured && x.to !== winsSquare).map((x) => ({ x, gain: gainOf(b, x) })).filter((c) => c.gain >= 2).sort((p, q2) => q2.gain - p.gain)[0];
  if (!cap || (first.from === cap.x.from && first.to === cap.x.to)) return null;
  // Still there two moves later in the line (the same capture, the same unit, a gain of two or more).
  const still = later.turn() === g && later.moves({ verbose: true }).some((x) => x.from === cap.x.from && x.to === cap.x.to && x.captured === cap.x.captured && gainOf(later, x) >= 2);
  if (!still) return null;
  return { claim: { kind: 'also-hangs', gainer: g, capture: dotted(cap.x.san, g), unit: { piece: cap.x.captured as PieceSymbol, square: cap.x.to as Square, color: other(g) }, gain: cap.gain, first: dotted(first.san, g) }, at: at + 1 };
}

/** A PAWN LEFT LOOSE THAT DOES NOT FALL: the pawn try takes the last pawn
 *  guard off another pawn of the mover's (`whyNotMove.pawnLooseReason`), and
 *  in the line nothing takes it; the reply is quiet. */
function looseHoldsRead(fen: string, w: LineWalk): { claim: TryClaim; at: number } | null {
  const m = w.moves[0]; const r = w.moves[1];
  if (!r || r.captured || /[+#]/.test(r.san)) return null;
  const loose = pawnLooseReason(fen, m, w.moves.map(uciOf));
  if (!loose || loose.kind !== 'pawn-loose') return null;
  const q = quietIndex(w);
  const upTo = q < 0 ? w.moves.length - 1 : q;
  if (w.moves.slice(1, upTo + 1).some((x) => x.to === loose.square && !!x.captured)) return null;
  return { claim: { kind: 'loose-holds', pawn: { piece: 'p', square: loose.square as Square, color: m.color }, reply: dotted(r.san, r.color) }, at: 1 };
}

/** THEIR SETUP HOLDS: the other side's quiet moves in the best line's first
 *  three moves of theirs, each also played in another of the top reads, a
 *  king step among them and two at least; and no top read wins material for
 *  the side to move. */
function setupHolds(fen: string, ranked: readonly WeighRead[], mover: Color): { moves: string[]; ucis: string[] } | null {
  const top = ranked.filter((r) => r.mate === null).slice(0, 4);
  if (top.length < 3) return null;
  const walks = top.map((r) => walk(fen, r.moves, TRY_PLIES));
  if (walks.some((x) => !x)) return null;
  for (const x of walks) { const won = winsRead(x!, mover); if (won && won.claim.kind === 'wins' && won.claim.gainer === mover && !won.claim.back) return null; }
  const them = other(mover);
  const theirs = (x: LineWalk): Move[] => x.moves.filter((y) => y.color === them).slice(0, 3);
  const others = walks.slice(1).map((x) => new Set(theirs(x!).map(uciOf)));
  const kept: Move[] = [];
  for (const y of theirs(walks[0]!)) {
    if (y.captured || /[+#]/.test(y.san)) break;
    if (others.some((o) => o.has(uciOf(y)))) kept.push(y);
  }
  if (kept.length < 2 || !kept.some((y) => y.piece === 'k')) return null;
  return { moves: kept.map((y) => dotted(y.san, y.color)), ucis: kept.map(uciOf) };
}

/** The standing a line leaves the side `seat` in (the renderer's words read
 *  this one table). */
export type TryStanding = 'mate-for' | 'mate-against' | 'level' | 'little' | 'clearly' | 'winning';
export function tryStandingOf(cp: number | null, mate: number | null, seat: Color): { band: TryStanding; ahead: boolean } | null {
  if (mate !== null) return { band: (mate > 0) === (seat === 'w') ? 'mate-for' : 'mate-against', ahead: (mate > 0) === (seat === 'w') };
  if (cp === null) return null;
  const mine = seat === 'w' ? cp : -cp;
  const a = Math.abs(mine);
  return { band: a < 40 ? 'level' : a < 120 ? 'little' : a < 300 ? 'clearly' : 'winning', ahead: mine > 0 };
}

/** A pawn takes in the line (a recapture, often) and leaves a central square
 *  its own pieces can now step to. */
function freesSquareRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  for (let i = 0; i < Math.min(w.moves.length, 6); i += 1) {
    const m = w.moves[i];
    if (m.piece !== 'p' || !m.captured || !'cdef'.includes(m.from[0]) || !'3456'.includes(m.from[1])) continue;
    const after = asTurn(w.boards[i + 1], m.color);
    if (!after) continue;
    const pieces: TryUnit[] = [];
    for (const x of after.moves({ verbose: true })) {
      if (x.to !== m.from || x.piece === 'p' || x.piece === 'k') continue;
      const p = after.get(x.from)!;
      if (!pieces.some((u) => u.square === x.from)) pieces.push({ piece: p.type, square: x.from, color: p.color });
    }
    if (pieces.length) return { claim: { kind: 'frees-square', square: m.from, pieces }, at: i };
  }
  return null;
}

/** The engine's capture against the natural one: the try takes, and a
 *  different capture — a piece taken by a piece worth no more — is read at
 *  least a pawn worse. `reply` is the engine's answer to that other capture
 *  and `hits` a piece of the mover's that answer attacks from its square. */
function otherCaptureRead(fen: string, m: Move, reads: readonly WeighRead[], mover: Color, tryCp: number): { claim: TryClaim; at: number } | null {
  if (!m.captured) return null;
  const b = boardOf(fen);
  if (!b) return null;
  for (const x of b.moves({ verbose: true })) {
    if (!x.captured || x.captured === 'p' || uciOf(x) === uciOf(m) || x.piece === 'k' || x.piece === 'p') continue;
    if ((LEDGER_VALUE[x.piece] ?? 9) > (LEDGER_VALUE[x.captured] ?? 0)) continue;
    const r = reads.find((y) => y.moves[0] === uciOf(x));
    if (!r || r.mate !== null) continue;
    const cost = Math.round(tryCp - seatCp(r, mover));
    if (cost < 100) continue;
    const w = walk(fen, r.moves, 2);
    const rep = w?.moves[1] ?? null;
    const hit = rep && w?.boards[2] ? hitsFrom(w.boards[2], rep.to).find((u) => u.color === mover && u.piece !== 'p' && u.piece !== 'k') ?? null : null;
    return { claim: { kind: 'other-capture-worse', other: dotted(x.san, x.color), costCp: cost, reply: rep ? dotted(rep.san, rep.color) : null, hits: hit }, at: 0 };
  }
  return null;
}

/** The try is a quiet pawn push, and the square the pawn leaves is the way
 *  out for a minor piece or rook of the mover's that had at most one move
 *  before it (mirror -FRuDd_oXz4 #243: the knight on h8 and …f5). */
function pushFreesRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const m = w.moves[0];
  if (!m || m.piece !== 'p' || m.captured || !w.boards[1]) return null;
  const was = asTurn(w.boards[0], m.color); const now = asTurn(w.boards[1], m.color);
  if (!was || !now) return null;
  const pieces: TryUnit[] = [];
  for (const x of now.moves({ verbose: true })) {
    if (x.to !== m.from || x.piece === 'p' || x.piece === 'k' || x.piece === 'q') continue;
    if (was.moves({ square: x.from, verbose: true }).length > 1) continue;
    const p = now.get(x.from)!;
    if (!pieces.some((u) => u.square === x.from)) pieces.push({ piece: p.type, square: x.from, color: p.color });
  }
  return pieces.length ? { claim: { kind: 'frees-square', square: m.from, pieces }, at: 0 } : null;
}

/** `sameStanding`: the try leaves the mover ahead in the same standing as
 *  the best does (both clearly better, both winning): then a try below the
 *  playable bar is still viable (his "Qxh7 was a viable alternative"). */
function verdictBand(cost: number, isBest: boolean, sameStanding = false, decided = false): 'best' | 'close' | 'playable' | 'viable' | 'decides' | 'worse' | 'bad' {
  if (isBest) return 'best';
  // BOTH MOVES DECIDE THE GAME (OMpuTbOzyoc#158, "the move to play is Nf6"):
  // Nf6+ at +9.6 beside Rxc7 at +10.2 (depth 18) is not "a little less" —
  // the expected-score gap is nil, so it is said as winning just as surely.
  // …and from the close bar up (mirror 6si #2: Re1 +3.05 "a little below"
  // Ba3 +3.39 at depth 12; at depth 18 Re1 +3.99 leads Ba3 +3.02): between two
  // winning moves a third of a pawn is inside the read's own noise and weighs
  // nothing in expected score, so "a little below" is a claim the read cannot
  // carry. Both decide.
  if (decided && cost >= CLOSE_CP) return 'decides';
  if (cost < CLOSE_CP) return 'close';
  if (cost < PLAYABLE_CP) return 'playable';
  if (cost < WORSE_CP) return sameStanding ? 'viable' : 'worse';
  return 'bad';
}

/** Why a try is weighed: as good as the best, a capture or a check, one of
 *  the engine's next best, or a move the eye picks. The same rule as
 *  `whyNotMove.candidateWhyOf` (one rule for every try fact). */
const TRY_EQUAL_CP = 20;
function tryWhy(m: Pick<Move, 'captured' | 'san'>, cost: number, engineRank: number): CandidateWhy {
  if (cost <= TRY_EQUAL_CP) return 'equal';
  if (m.captured || /[+#]/.test(m.san)) return 'tempting';
  if (engineRank >= 0 && engineRank <= 3) return 'close';
  return 'natural';
}

function squaresOf(c: TryClaim): string[] {
  switch (c.kind) {
    case 'wins': return [c.unit.square];
    case 'centre': return [...c.squares];
    case 'stuck': return [c.unit.square];
    case 'room-unused': return [c.push, c.target.square];
    case 'lands-worse': return [c.trySq, c.bestSq, c.loose.square];
    case 'double-hit': return c.targets.map((t) => t.square);
    case 'best-alone': return [];
    case 'unpin': return [c.pinned.square];
    case 'pawn-guard': return [c.guarded.square];
    case 'readies-lever': return [c.push, c.target.square];
    case 'lever': return [c.target.square];
    case 'guard-kills': return [c.square];
    case 'route': return [c.to, ...c.hits.map((h) => h.square), ...c.eyes];
    case 'hits': return [...c.targets.map((t) => t.square), ...c.pins.map((t) => t.square), ...(c.discovered ? [c.discovered.target.square] : [])];
    case 'frees-queen': return [c.queen, c.to];
    case 'break-reply': return [c.target.square];
    case 'lets-escape': return [c.unit.square];
    case 'leaves-taken': return [c.unit.square];
    case 'rooks-double': return [c.rook, c.join];
    case 'hit-escapes': return [c.unit.square, c.to];
    case 'trades-poor': return [c.taken.square, ...c.squares];
    case 'safe-grab': return [c.unit.square];
    case 'outpost-if-falls': return [c.pawn.square, c.square];
    case 'harmless-hole': return [c.hole, c.by.square];
    case 'gives-hole': return [c.hole, c.by.square];
    case 'passive-post': return [c.unit.square, c.to];
    case 'guard-gone': return [c.square];
    case 'reply-pins': return [c.pinned.square, c.behind.square];
    case 'kicked': return [c.target.square, c.to, ...c.covered.map((x) => x.square)];
    case 'reply-hits': return [c.target.square];
    case 'reply-grab-hits': return [c.grabbed.square, c.target.square];
    case 'leaves-entry': return [c.square];
    case 'opens-onto': return [c.slider.square, c.target.square];
    case 'stops-kick': return [c.pawn.square, c.piece.square];
    case 'cuts-guard': return [c.slider.square, c.square, c.target.square];
    case 'reply-regains': return [c.taken.square, ...(c.pinned ? [c.pinned.square] : [])];
    case 'bad-bishop': return [c.bishop.square, ...c.pawns];
    case 'plan': return planIdeaSquares(c.idea);
    case 'recapture-loses': return [c.lost.square];
    case 'new-guard': return [c.guard.square, c.guarded.square];
    case 'pair-now': return [c.bishop.square, c.retreat];
    case 'frees-square': return [c.square, ...c.pieces.map((p) => p.square)];
    case 'no-threat': return c.hits.map((h) => h.square);
    case 'loose-holds': return [c.pawn.square];
    case 'trades-level': return c.squares;
    case 'settles-ahead': return c.squares;
    case 'king-guards': return [c.unit.square];
    case 'flight-unused': return [c.square];
    case 'runs-through': return [c.runner.square, c.promo];
    case 'check-first': return [c.from, c.to];
    case 'also-hangs': return [c.unit.square];
    case 'backs-hole': return [c.hole, c.knight];
    case 'shield-mate': return [c.shield.square];
    case 'blocks-line': return [c.slider.square, c.toward];
    case 'keeps-lead': return c.squares;
    case 'run-ends-up': return c.squares;
    case 'trapped': return [c.unit.square];
    case 'guarded-square': return [c.square, c.guard.square];
    case 'nearly-trapped': return [c.unit.square, c.out];
    case 'count': return c.take ? [c.unit.square] : [c.unit.square, c.unit.square];
    case 'eyes-hole': return [c.hole];
    case 'pinned-pressure': return [c.pinned.square, c.pinner.square];
    case 'clears-flight': return [c.square, ...c.danger.map((d) => d.square)];
    case 'check-blocked': return [c.checker.square, c.target.square];
    case 'check-one-way-out': return [c.king.square, c.to];
    case 'other-capture-worse': return c.hits ? [c.hits.square] : [];
    case 'takes-all-lose': return [c.checker.square, c.lost.square];
    case 'tied-guard': return [c.guarded.square, c.attacker.square];
    case 'discovery-harmless': return [c.front.square, c.back.square, c.queen];
    case 'discovery-dodged': return [c.front.square, c.back.square, c.king, c.to];
    case 'check-connects': return [...c.rooks];
    case 'knight-jobs': return [c.guards.square, c.other, c.to, c.pawn.square];
    case 'outpost-watch-off': return [c.piece.square, c.square, c.knight.square];
    case 'outpost-guard-on': return [c.piece.square, c.square, c.knight.square];
    case 'xray-front': return [c.piece.square, c.behind.square, c.blocker.square, c.slider.square];
    case 'fianchetto-room': return [c.bishop.square, c.square];
    case 'outpost-rival-gone': return [c.bishop.square, c.square, c.knight.square];
    case 'leaves-guard': return [c.left.square, c.from];
    case 'drops-hit': return [c.target.square, c.from];
    case 'forced-give': return [c.forker.square, c.forked[0].square, c.forked[1].square];
    case 'pin-loose': return [c.pinned.square, c.behind.square];
    case 'fork-answered': return [c.piece.square];
    case 'castle-waits': return [];
    case 'gambit': return [c.pawn.square];
    case 'back-piece': return [c.back.square, c.front.square];
    case 'take-opens-line': return [c.slider.square, c.target.square];
    case 'retreats-into': return [c.slider.square, c.onto.square];
    case 'compare': return c.mode === 'max-back' && c.lost ? [c.lost.square] : [];
    default: return [];
  }
}

/** WHAT EACH TRY LEADS TO on `fen`: the candidates a player weighs (with
 *  their reads), each walked along the engine's line; facts that say why the
 *  try is good or bad or what it leads to, relation `try`, with their path. */
/** A capture try met by a capture after which the side already ahead (by a piece or more) is exactly as far ahead. */
function keepsLeadRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const a = w.moves[0]; const b2 = w.moves[1];
  if (!a?.captured || !b2?.captured || !w.boards[2]) return null;
  const mover = a.color;
  const bal = (x: Chess): number => materialOf(x, mover) - materialOf(x, other(mover));
  const l0 = bal(w.boards[0]); const l2 = bal(w.boards[2]);
  if (Math.abs(l0) < 3 || l0 !== l2) return null;
  const side = l0 > 0 ? mover : other(mover);
  const words = leadUpWords(w.boards[2].fen(), side);
  if (!words) return null;
  return { claim: { kind: 'keeps-lead', side, lead: Math.abs(l0), words, squares: [a.to as Square, b2.to as Square] }, at: 1 };
}

/** The trapped-piece read on one board: units with no safe square that the other side can then win. */
export function trappedOn(b: Chess): Array<{ unit: TryUnit; win: string }> {
  const out: Array<{ unit: TryUnit; win: string }> = [];
  const safeCount = (x: Chess, sq: Square, _col: Color): number => sharedSafeSquares(x.fen(), sq)?.length ?? 99;
  for (const col of ['w', 'b'] as Color[]) {
    const enemyHalf = col === 'w' ? ['5', '6', '7', '8'] : ['1', '2', '3', '4'];
    for (const u of units(b, col)) {
      if (u.piece === 'p' || u.piece === 'k' || !enemyHalf.includes(u.square[1])) continue;
      if (safeCount(b, u.square, col) !== 0) continue;
      const att = asTurn(b, other(col));
      if (!att) continue;
      // already hit and lost: the capture itself wins it
      if (att.attackers(u.square, other(col)).length) {
        if (legalSeeGainFor(att.fen(), u.square, other(col)) < 2) continue;
        const take = att.moves({ verbose: true }).filter((mv) => mv.to === u.square).sort((x, y) => V[x.piece] - V[y.piece])[0];
        if (take) out.push({ unit: u, win: dotted(take.san, other(col)) });
        continue;
      }
      for (const mv of att.moves({ verbose: true })) {
        if (mv.captured || mv.from === u.square) continue;
        const c = new Chess(att.fen()); c.move(mv.san);
        if (!c.attackers(u.square, other(col)).length) continue;
        if (legalSeeGainFor(c.fen(), u.square, other(col)) < 2) continue;
        if (legalSeeGainFor(c.fen(), mv.to as Square, col) > 0) continue;
        if (safeCount(c, u.square, col) !== 0) continue;
        out.push({ unit: u, win: dotted(mv.san, other(col)) });
        break;
      }
    }
  }
  return out;
}
/** The engine's own line bears the trap out: from board `i` on, the other
 *  side takes the unit, wherever it went (v6b F28: "…Rxc8 wins it" when the
 *  line plays …Qf6 and …Rxc8 runs into Na7, forking rook and queen). A piece
 *  the read calls trapped that the best play never wins is not said trapped. */
/** The line takes the unit on the square it stands on, before it ever moves (a hit that lands, not a trade
 *  after the unit has gone on to capture something itself). */
function lineTakesInPlace(w: LineWalk, i: number, unit: TryUnit): boolean {
  for (const x of w.moves.slice(i)) {
    if (x.color === unit.color && x.from === unit.square) return false;
    if (x.color !== unit.color && x.captured && x.to === unit.square) return true;
  }
  return false;
}

function lineTakes(w: LineWalk, i: number, unit: TryUnit): boolean {
  let at: string = unit.square;
  for (const x of w.moves.slice(i)) {
    if (x.color === unit.color && x.from === at) at = x.to;
    else if (x.color !== unit.color && x.captured && x.to === at) return true;
  }
  return false;
}

/** The line itself gets the piece out (mirror v4 game 0: after …Bc8 the
 *  knight on a6 has no square, yet Bxd5 …exd5 Nxc7 walks it out): its owner
 *  moves it off before anything takes it there, to a square it is not won on.
 *  Then "it has no way out" is refuted by the line. */
function escapesInLine(w: LineWalk, from: number, unit: TryUnit): boolean {
  for (let j = from; j < w.moves.length; j += 1) {
    const x = w.moves[j];
    if (x.color !== unit.color && x.to === unit.square) return false;
    if (x.color === unit.color && x.from === unit.square) {
      try { return legalSeeGainFor(w.boards[j + 1].fen(), x.to, other(unit.color)) < 1; } catch { return false; }
    }
  }
  return false;
}
function trappedRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const q = quietIndex(w);
  const at = q < 0 ? w.moves.length - 1 : q;
  const root = trappedOn(w.boards[0]);
  // the first board of the line (to its quiet end) where a piece is newly trapped
  for (let i = 1; i <= at + 1 && i < w.boards.length; i += 1) {
    const t = trappedOn(w.boards[i]).find((x) => !root.some((y) => y.unit.square === x.unit.square) && !(w.moves[i - 1].color === x.unit.color && w.moves[i - 1].to === x.unit.square) && lineTakes(w, i, x.unit) && !escapesInLine(w, i, x.unit));
    if (!t) continue;
    const m = w.moves[i - 1];
    const wasSafe = m.color === t.unit.color && m.to !== t.unit.square && (sharedSafeSquares(w.boards[i - 1].fen(), t.unit.square) ?? []).includes(m.to as Square);
    return { claim: { kind: 'trapped', unit: t.unit, win: t.win, shutBy: wasSafe ? { piece: m.piece, square: m.to as Square, color: m.color } : null }, at: i - 1 };
  }
  return null;
}

/** The try's piece lands on a square a distant enemy slider guards, which takes it at once, and the line loses. */
function guardedSquareRead(w: LineWalk, read: WeighRead, best: WeighRead): { claim: TryClaim; at: number } | null {
  const a = w.moves[0]; const t = w.moves[1];
  if (!a || !t || a.captured || a.piece === 'p' || a.piece === 'k' || t.to !== a.to) return null;
  // …or a knight still on its own back rank: the guard a player forgets because the piece looks undeveloped
  // (mirror -FRuDd_oXz4 #81/#272: the knight on g1 holds h3 against the check there).
  const homeKnight = t.piece === 'n' && t.from[1] === (t.color === 'w' ? '1' : '8') && !!t.captured;
  // THE KING TAKES, AND A HOME KNIGHT GUARDS THE SQUARE TOO (#81: …Qh3+ Kxh3 with the knight on g1 also on h3): the
  // square is held twice over, so the try fails even where the king could not take.
  if (t.piece === 'k' && t.captured && seatCp(best, a.color) - seatCp(read, a.color) >= 100) {
    const kn = w.boards[1].moves({ verbose: true }).find((x) => x.piece === 'n' && x.to === a.to && x.from[1] === (t.color === 'w' ? '1' : '8'));
    if (kn) return { claim: { kind: 'guarded-square', square: a.to as Square, guard: { piece: 'k', square: t.from as Square, color: t.color }, take: dotted(t.san, t.color), second: { piece: 'n', square: kn.from as Square, color: t.color } }, at: 1 };
  }
  if ((!'bqr'.includes(t.piece) && !homeKnight) || t.piece === a.piece) return null;
  const dist = Math.max(Math.abs(FILES.indexOf(t.from[0]) - FILES.indexOf(t.to[0])), Math.abs(+t.from[1] - +t.to[1]));
  if (dist < 2) return null;
  if (seatCp(best, a.color) - seatCp(read, a.color) < 100) return null;
  return { claim: { kind: 'guarded-square', square: a.to as Square, guard: { piece: t.piece, square: t.from as Square, color: t.color }, take: dotted(t.san, t.color), second: null }, at: 1 };
}

/** The squares a unit can go to safely: the one count, `trappedPiece.safeSquaresOf`. */
const safeSquaresOf = (b: Chess, sq: Square, _col: Color): Square[] => sharedSafeSquares(b.fen(), sq) ?? [];
function nearlyTrappedRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const q = quietIndex(w);
  const at = q < 0 ? w.moves.length - 1 : q;
  const was = (b: Chess, sq: Square): boolean => { const p = b.get(sq); return !!p && p.type !== 'p' && p.type !== 'k' && b.attackers(sq, other(p.color)).length > 0 && safeSquaresOf(b, sq, p.color).length === 1; };
  for (let i = 1; i <= Math.max(at + 1, 6) && i < w.boards.length; i += 1) {
    const b = w.boards[i];
    for (const col of ['w', 'b'] as Color[]) for (const u of units(b, col)) {
      if (u.piece === 'p' || u.piece === 'k' || u.piece === 'r') continue;
      // A side in check moves only to answer the check: its pieces' moves are
      // the check's answers, not their squares (6si #130: after Qc6+ the f6
      // knight's one legal move is the block on d7, and it is not trapped).
      if (b.turn() === col && b.inCheck()) continue;
      const mv = w.moves[i - 1];
      // newly hit: the move just played (by the other side) attacks it
      if (mv.color === col || !b.attackers(u.square, other(col)).includes(mv.to as Square)) continue;
      const safe = safeSquaresOf(b, u.square, col);
      if (safe.length !== 1 || safe[0] === mv.to || (w.boards[0].get(u.square)?.type === u.piece && w.boards[0].get(u.square)?.color === col && was(w.boards[0], u.square)) || safeSquaresOf(w.boards[i - 1], u.square, col).length <= 1) continue;
      const k = kingOf(b, col);
      const kingOn = k && nextTo(k, u.square) && b.attackers(k, col).includes(u.square) && b.attackers(k, other(col)).length === 0 ? k : undefined;
      return { claim: { kind: 'nearly-trapped', unit: u, out: safe[0], ...(kingOn ? { kingOn } : {}) }, at: i - 1 };
    }
  }
  return null;
}
function countRead(w: LineWalk): Array<{ claim: TryClaim; at: number }> {
  const out: Array<{ claim: TryClaim; at: number }> = [];
  // the capture try itself: the unit it takes is defended at least as often as it is attacked (twice or more)
  const m0 = w.moves[0];
  if (m0?.captured) {
    const b0 = w.boards[0]; const sq0 = m0.to as Square; const v = b0.get(sq0);
    if (v) {
      const pc = pressureCount(b0.fen(), sq0);
      const att = pc?.attackers ?? 0; const def = pc?.defenders ?? 0;
      if (def >= 2 && def >= att && legalSeeGainFor(b0.fen(), sq0, m0.color) <= 0) out.push({ claim: { kind: 'count', unit: { piece: v.type, square: sq0, color: v.color }, attackers: att, defenders: def, take: dotted(m0.san, m0.color) }, at: 0 });
    }
  }
  let last = -1;
  for (let i = 0; i < w.moves.length && i < 6; i += 1) { if (w.moves[i].captured || (i === 0)) last = i; else break; }
  if (last < 1) return out;
  const sq = w.moves[last].to as Square;
  const b = w.boards[last + 1];
  const p = b.get(sq);
  if (!p || p.type === 'k') return out;
  // The one attacker/defender count (`pressureCount`).
  const pc = pressureCount(b.fen(), sq);
  const att = pc?.attackers ?? 0; const def = pc?.defenders ?? 0;
  if (att < 2 || att !== def || legalSeeGainFor(b.fen(), sq, other(p.color)) > 0) return out;
  out.push({ claim: { kind: 'count', unit: { piece: p.type, square: sq, color: p.color }, attackers: att, defenders: def, take: null }, at: last });
  return out;
}

/** The try's leading run of three or more captures leaves the mover a piece or more up. */
function runEndsUpRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  if (!w.moves[0]?.captured) return null;
  let at = 0;
  while (at + 1 < w.moves.length && w.moves[at + 1].captured) at += 1;
  if (at < 2) return null;
  const mover = w.moves[0].color;
  const end = w.boards[at + 1];
  const lead = materialOf(end, mover) - materialOf(end, other(mover));
  if (lead < 3) return null;
  // the lead by piece on the board the run ends on, never a point total
  const words = leadUpWords(end.fen(), mover);
  if (!words) return null;
  return { claim: { kind: 'run-ends-up', lead, words, squares: w.moves.slice(0, at + 1).map((m) => m.to as Square) }, at };
}

/** Material a side has on the board (pawn = 1). */
/** One side's material: the one count (`pieceValues.sideMaterial`). */
function materialOf(b: Chess, side: Color): number {
  return sideMaterial(b.fen(), side);
}
/** THE COMPARISON COMPUTER: two candidate moves on one board, both read by the
 *  engine, the better named and the concrete reason from the two lines. */
export function compareReads(fen: string, played: string | null, ranked: readonly WeighRead[], legal: Map<string, Move>, mover: Color): Array<{ move: Move; claim: TryClaim; read: WeighRead }> {
  const out: Array<{ move: Move; claim: TryClaim; read: WeighRead }> = [];
  const mated = (r: WeighRead): boolean => r.mate !== null && seatCp(r, mover) < 0;
  // 1. the move played runs into a forced mate; a move that goes on was there.
  if (played) {
    let pu: string | null = null;
    try { const pm = new Chess(fen).move(played); pu = uciOf(pm); } catch { pu = null; }
    const pr = pu ? ranked.find((r) => r.moves[0] === pu) : undefined;
    const pm = pu ? legal.get(pu) : undefined;
    if (pr && pm && mated(pr) && Math.abs(pr.mate!) <= 4) {
      const alive = ranked.filter((r) => !mated(r) && r.moves[0] !== pu);
      if (alive.length) {
        const top = alive[0];
        // a line that gives up the mover's queen yet stays within a pawn of the best of them
        let giveUp: TryUnit | null = null; let pick = top; let giveLine: string[] = [];
        for (const r of alive) {
          if (seatCp(top, mover) - seatCp(r, mover) > 100) break;
          const w = walk(fen, r.moves, TRY_PLIES);
          if (!w) continue;
          const q = units(w.boards[0], mover).find((x) => x.piece === 'q');
          const end = w.boards[w.boards.length - 1];
          const net = (x: Chess): number => materialOf(x, mover) - materialOf(x, other(mover));
          if (q && !units(end, mover).some((x) => x.piece === 'q') && net(w.boards[0]) - net(end) >= 5) {
            giveUp = { piece: 'q', square: q.square, color: mover }; pick = r;
            // the line up to the queen's last move (the move that gives it up)
            let last = 0;
            for (let i = 0; i < w.moves.length; i += 1) if (w.moves[i].color === mover && w.moves[i].piece === 'q') last = i;
            giveLine = w.moves.slice(0, last + 1).map((mm) => dotted(mm.san, mm.color));
            break;
          }
        }
        const bm = legal.get(pick.moves[0]);
        const w = walk(fen, pr.moves, Math.abs(pr.mate!) * 2);
        if (bm && w) out.push({ move: pm, read: pr, claim: { kind: 'compare', mode: 'mate', better: dotted(bm.san, mover), mateIn: Math.abs(pr.mate!), mateLine: w.moves.slice(1).map((m) => dotted(m.san, m.color)), giveUp, giveLine } });
      }
    }
  }
  // 2. down a piece, with a unit hanging: the most any line gets back.
  const b0 = boardOf(fen);
  if (b0) {
    const net = (x: Chess): number => materialOf(x, mover) - materialOf(x, other(mover));
    const start = net(b0);
    const lostU = units(b0, mover).find((u) => u.piece !== 'p' && u.piece !== 'k' && b0.attackers(u.square, other(mover)).some((a) => b0.get(a)?.type === 'p'));
    if (start <= -3 && lostU) {
      let top = -99; let topName = '';
      for (const r of ranked) {
        if (mated(r)) continue;
        const w = walk(fen, r.moves, TRY_PLIES);
        if (!w) continue;
        const qi = quietIndex(w);
        const end = w.boards[(qi < 0 ? w.moves.length - 1 : qi) + 1];
        const g = net(end) - start;
        if (g > top) { top = g; topName = dotted(w.moves[0].san, mover); }
      }
      // what the lost unit brings back: a pawn or two at most
      if (top >= 1 && top <= 2) {
        const m0 = legal.get(ranked[0].moves[0]);
        if (m0) out.push({ move: m0, read: ranked[0], claim: { kind: 'compare', mode: 'max-back', back: top, best: topName, lost: lostU } });
      }
    }
  }
  // 3. the moves the engine cannot tell apart: two or more pieces' moves within 20cp of the best, none mated, in the opening.
  const b = boardOf(fen);
  if (b && b.moveNumber() <= 12 && ranked.length >= 2 && !mated(ranked[0])) {
    const best = seatCp(ranked[0], mover);
    const near = ranked.filter((r) => !mated(r) && best - seatCp(r, mover) <= 20).map((r) => ({ r, m: legal.get(r.moves[0]) })).filter((x): x is { r: WeighRead; m: Move } => !!x.m && !x.m.captured);
    const kinds = new Set(near.map((x) => x.m.piece));
    if (near.length >= 2 && near.length <= 4 && kinds.size >= 2 && near.every((x) => x.m.piece !== 'p' && x.m.piece !== 'k')) {
      // No margin is said: the weighing read (depth 10/12) does not resolve a
      // fifth of a pawn — two reads of one board differ by that much.
      out.push({ move: near[0].m, read: near[0].r, claim: { kind: 'compare', mode: 'equal', moves: near.map((x) => dotted(x.m.san, mover)) } });
    }
  }
  return out;
}

export function tryLines(args: { fen: string; reads: readonly WeighRead[] | null; rating: number; played: string | null;
  /** Reads of this board made apart from `reads` (Review's root search beside its weighing fan, the cost read):
   *  a try's PRICE is said only where one agrees (`priceHolds`). */
  confirm?: readonly SecondRead[] | null }): TryLine[] {
  const b = boardOf(args.fen);
  if (!b || !args.reads || args.reads.length < 2) return [];
  const mover = b.turn();
  const legal = new Map(b.moves({ verbose: true }).map((m) => [uciOf(m), m]));
  const uniq = args.reads.filter((r, i) => !!r.moves[0] && legal.has(r.moves[0]) && args.reads!.findIndex((x) => x.moves[0] === r.moves[0]) === i);
  if (uniq.length < 2) return [];
  const ranked = [...uniq].sort((x, y) => seatCp(y, mover) - seatCp(x, mover));
  const best = ranked[0];
  const bestMove = legal.get(best.moves[0])!;
  const picks = weighedPicks(args.fen, args.rating, args.played, ranked);
  // The move played, when the caller hands its own read (an error worth
  // reading — `moveThoughtFacts` adds it where the move costs half a pawn):
  // what goes wrong in its line is his "after Nc3, Black has a small tactic".
  if (args.played) {
    try { const pm = new Chess(args.fen).move(args.played); const pu = uciOf(pm); if (uniq.some((r) => r.moves[0] === pu)) picks.add(pu); } catch { /* not legal here */ }
  }
  // His tries also include the pawn breaks (a pawn move that hits a pawn) and
  // the piece move onto a square one of their pawns covers (the move that
  // loses the piece).
  for (const [u, m] of legal) {
    if (m.piece === 'p' && !m.captured) {
      const after = boardOf(args.fen);
      if (after && play(after, u) && hitsFrom(after, m.to).some((x) => x.piece === 'p')) picks.add(u);
      // …or a pawn move that guards a unit one of their pawns hits.
      if (after && units(after, mover).some((x) => x.square !== m.to && after.attackers(x.square, other(mover)).some((a) => after.get(a)?.type === 'p') && after.attackers(x.square, mover).includes(m.to))) picks.add(u);
    } else if ((m.piece === 'q' || m.piece === 'r') && !m.captured) {
      // A heavy piece swung to their king's wing (the lift, the queen over).
      const k = units(b, other(mover)).find((x) => x.piece === 'k');
      if (k && Math.abs(FILES.indexOf(m.to[0]) - FILES.indexOf(k.square[0])) <= 2 && Math.abs(FILES.indexOf(m.from[0]) - FILES.indexOf(k.square[0])) > Math.abs(FILES.indexOf(m.to[0]) - FILES.indexOf(k.square[0])) - 1 && m.from[1] !== m.to[1] || (k && m.from[0] === m.to[0] && Math.abs(FILES.indexOf(m.to[0]) - FILES.indexOf(k.square[0])) <= 2)) picks.add(u);
    }
    if (m.piece !== 'k' && !m.captured) {
      // A move that adds a guard to a unit of the mover's they hit and that
      // stands guarded no more than it is hit (the defence a player weighs).
      const after = boardOf(args.fen);
      if (after && play(after, u)) {
        for (const x of units(after, mover)) {
          if (x.piece === 'k' || x.square === m.to) continue;
          const hit = after.attackers(x.square, other(mover)).length;
          if (hit === 0 || !after.attackers(x.square, mover).includes(m.to) || b.attackers(x.square, mover).length >= hit) continue;
          picks.add(u); break;
        }
      }
    }
    if (m.piece !== 'p' && m.piece !== 'k' && !m.captured) {
      const after = boardOf(args.fen);
      if (after && play(after, u) && after.attackers(m.to, other(mover)).some((x) => after.get(x)?.type === 'p')) picks.add(u);
    }
  }
  const rootOpening = openingAtPosition(args.fen)?.name ?? null;
  const rootPlans = new Set(planIdeas({ fen: args.fen, prior: null, lines: ranked.slice(0, 3).map((r) => ({ moves: r.moves, cp: r.mate === null ? r.evaluation : null, mate: r.mate })) }).map(planKey));
  const out: TryLine[] = [];
  const lossTries: Array<{ name: string; uci: string; lost: TryUnit; line: readonly string[] }> = [];
  const threatReplies: Array<{ try: string; reply: string }> = [];
  // A TRY'S PRICE NEEDS A SECOND READ (David 2026-12-17; mirror PmStO-m1Eu4
  // F19–F22, #325/#326/#383, #177–#184, #139): the engine's word on a move
  // nobody played — its band ("about as good as", "a viable alternative",
  // "the engine's own choice", "a real mistake … loses by force"), the gap to
  // the next best, "the engine cannot tell them apart" — is said only when a
  // read of the board made apart from this one holds the moves it compares
  // and gives the same words. No such read, or one that disagrees: the price
  // is not said (the try's own board facts still are).
  const sig = (l: WeighRead): string => `${l.moves[0]}|${l.mate === null ? Math.round(l.evaluation) : `m${l.mate}`}`;
  const firstSigs = new Set((args.reads ?? []).map(sig));
  // a read whose every line is a line of the first read is that read again, not a second one
  const allSeconds: readonly SecondRead[] = [...(args.confirm ?? []), ...secondReadsOf(args.fen)].filter((s) => s.lines !== args.reads && s.lines.length > 0);
  const isFirst = (s: SecondRead): boolean => s.lines.every((l) => firstSigs.has(sig(l)));
  const seconds = allSeconds.filter((s) => !isFirst(s));
  // The first read may itself be a deep read held by position (the cost read): its own depth then counts.
  const firstDepth = Math.max(0, ...allSeconds.filter(isFirst).map((s) => s.depth));
  const ucisOfSan = (san: string): string | null => { const x = [...legal.values()].find((mv) => mv.san === san.replace(/^…/, '')); return x ? uciOf(x) : null; };
  const readIn = (s: SecondRead, u: string): WeighRead | undefined => s.lines.find((l) => l.moves[0] === u);
  const topIn = (s: SecondRead): WeighRead => [...s.lines].sort((x, y) => seatCp(y, mover) - seatCp(x, mover))[0];
  const sameMate = (a: WeighRead, b: WeighRead): boolean => (a.mate === null) === (b.mate === null) && (a.mate === null || Math.sign(a.mate) === Math.sign(b.mate!));
  const gapWord = (cp: number): string => (cp < 40 ? 'little' : cp < 75 ? 'half' : cp < 150 ? 'pawn' : `n${Math.round(cp / 100)}`);
  const badWord = (c: number): string => (c >= 900 ? 'force' : c >= 250 ? 'far' : c < 75 ? 'half' : c < 125 ? 'pawn' : c < 175 ? 'pawn-half' : 'two');
  /** The deepest second read holding the moves agrees (every one of that depth), and at least one holds them:
   *  a deeper read outranks a shallower one (6si #28: O-O against a4 is 24cp on the depth-16 reads, a band
   *  edge, and 48cp at depth 20 — "playable, a little below" stands). */
  const agreed = (needs: readonly string[], same: (s: SecondRead) => boolean): boolean => {
    const holding = seconds.filter((s) => needs.every((u) => !!readIn(s, u)));
    if (holding.length === 0) return firstDepth > 0;
    const deepest = Math.max(...holding.map((s) => s.depth));
    // a first read deeper than every second read is the deeper read itself (the cost read at COST_REASON_DEPTH)
    if (firstDepth > deepest) return true;
    return holding.filter((s) => s.depth === deepest).every(same);
  };
  const priceHolds = (m: Move, claim: TryClaim, read: WeighRead): boolean => {
    const u = uciOf(m);
    if (claim.kind === 'verdict') {
      const bu = best.moves[0];
      const rival = claim.tiedWith ? ucisOfSan(claim.tiedWith) : null;
      const nearU = claim.near ? ucisOfSan(claim.near) : null;
      let tail: WeighRead | null = null;
      const ok = agreed([u, bu, ...(rival ? [rival] : []), ...(nearU ? [nearU] : [])], (s) => {
        const t2 = readIn(s, u)!; const b2 = readIn(s, bu)!; const top2 = topIn(s);
        if (!sameMate(t2, read) || !sameMate(b2, best)) return false;
        // the standing tail is said off the deciding read (below): it is not a price, the band is
        tail = t2;
        if (claim.band === 'best' && claim.near) {
          const n2 = readIn(s, ucisOfSan(claim.near) ?? '');
          if (!n2 || n2.mate !== null) return false;
          const hi = Math.max(seatCp(t2, mover), seatCp(n2, mover));
          return Math.abs(seatCp(t2, mover) - seatCp(n2, mover)) < CLOSE_CP && seatCp(top2, mover) - hi < CLOSE_CP;
        }
        if (claim.band === 'best') {
          if (seatCp(top2, mover) - seatCp(t2, mover) > (rival ? TRY_EQUAL_CP : 0)) return false;
          return !rival || Math.abs(seatCp(t2, mover) - seatCp(readIn(s, rival)!, mover)) <= TRY_EQUAL_CP;
        }
        // "the engine prefers X" / "… than X": X is still the second read's top
        if (seatCp(top2, mover) - seatCp(b2, mover) > TRY_EQUAL_CP) return false;
        const cost2 = Math.max(0, Math.round(seatCp(b2, mover) - seatCp(t2, mover)));
        const ts2 = tryStandingOf(t2.mate === null ? t2.evaluation : null, t2.mate, mover); const bs2 = tryStandingOf(b2.mate === null ? b2.evaluation : null, b2.mate, mover);
        const decided2 = decidesAlike(seatCp(b2, mover), seatCp(t2, mover));
        const same2 = decided2 || (!!ts2 && !!bs2 && ts2.ahead && bs2.ahead && ts2.band === bs2.band && ts2.band !== 'level');
        if (verdictBand(cost2, false, same2, decided2) !== claim.band) return false;
        const cost1 = Math.max(0, Math.round(seatCp(best, mover) - seatCp(read, mover)));
        // the 'bad' price words are said only with the answer (`reply`): without it the sentence names no price
        return claim.band !== 'bad' || !claim.reply || badWord(cost1) === badWord(cost2);
      });
      // a deciding second read (not the first read itself) gives the standing words
      if (ok && tail && firstDepth <= Math.max(...seconds.filter((x) => !!readIn(x, u)).map((x) => x.depth))) {
        const tw = tail as WeighRead;
        claim.cp = tw.mate === null ? tw.evaluation : null; claim.mate = tw.mate;
      }
      return ok;
    }
    if (claim.kind === 'best-alone') {
      const nu = ucisOfSan(claim.next);
      if (!nu) return false;
      return agreed([u, nu], (s) => {
        const t2 = readIn(s, u)!; const n2 = readIn(s, nu)!;
        if (topIn(s).moves[0] !== u || t2.mate !== null || n2.mate !== null) return false;
        return gapWord(Math.round(seatCp(t2, mover) - seatCp(n2, mover))) === gapWord(claim.gapCp);
      });
    }
    if (claim.kind === 'compare' && claim.mode === 'equal') {
      const us = claim.moves.map(ucisOfSan);
      if (us.some((x) => !x)) return false;
      return agreed(us as string[], (s) => {
        const rs = (us as string[]).map((x) => readIn(s, x)!);
        if (rs.some((r) => r.mate !== null)) return false;
        const cps = rs.map((r) => seatCp(r, mover));
        return Math.max(...cps) - Math.min(...cps) <= TRY_EQUAL_CP && seatCp(topIn(s), mover) - Math.max(...cps) <= TRY_EQUAL_CP;
      });
    }
    if (claim.kind === 'other-capture-worse') {
      const ou = ucisOfSan(claim.other);
      if (!ou) return false;
      return agreed([u, ou], (s) => {
        const t2 = readIn(s, u)!; const o2 = readIn(s, ou)!;
        if (t2.mate !== null || o2.mate !== null) return false;
        const c2 = Math.round(seatCp(t2, mover) - seatCp(o2, mover));
        return c2 >= 100 && gapWord(c2) === gapWord(claim.costCp);
      });
    }
    return true;
  };
  const push = (m: Move, claim: TryClaim, w: LineWalk | null, at: number, read: WeighRead): void => {
    if (!priceHolds(m, claim, read)) { if (process.env.TRY_PRICE_DEBUG) console.log("DROP", m.san, JSON.stringify(claim).slice(0, 160)); return; }
    const isBest = read === best;
    const cost = isBest ? 0 : Math.max(0, Math.round(seatCp(best, mover) - seatCp(read, mover)));
    const path = w ? sansTo(w, at) : [dotted(m.san, m.color)];
    const pathUci = w ? ucisTo(w, at) : [uciOf(m)];
    const sqs = [m.from, m.to, ...squaresOf(claim)];
    // A try's verdict has no square, so its claim is the board's (6si_sctYAS0 #39: "O-O is playable"
    // said on the a4 board held "O-O is a real mistake" on the bxc4 board as already said).
    const key = `try:${uciOf(m)}:${claim.kind}:${squaresOf(claim).join(',')}${squaresOf(claim).length === 0 ? `@${args.fen.split(' ').slice(0, 2).join(' ')}` : ''}`;
    if (out.some((x) => x.key === key)) return;
    const rank = ranked.findIndex((r) => r.moves[0] === uciOf(m));
    // The claim without the move is the finding on its squares, said once
    // whatever try reaches it; a finding with no square (a try's verdict) has
    // no such claim — "try:verdict:" made every try's verdict one claim, so
    // the first silenced the rest (danya b3, computed-not-said OE2pJpVVzYw#75).
    out.push({ name: dotted(m.san, m.color), uci: uciOf(m), piece: m.piece, mover, path, pathUci, claim, costCp: cost, bestName: isBest ? null : dotted(bestMove.san, mover), squares: [...new Set(sqs)], key, claims: [key, ...(squaresOf(claim).length > 0 ? [`try:${claim.kind}:${squaresOf(claim).join(',')}`] : [])], candidateWhy: tryWhy(m, cost, rank) });
  };
  const bestWalk = walk(args.fen, best.moves, TRY_PLIES);
  const castleShot = castleShotOf(args.fen, uniq, best, mover, legal);
  for (const uci of picks) {
    const m = legal.get(uci);
    const read = uniq.find((r) => r.moves[0] === uci);
    if (!m || !read) continue;
    const w = walk(args.fen, read.moves, TRY_PLIES);
    if (!w) continue;
    const isBest = read === best;
    const cost = isBest ? 0 : Math.max(0, Math.round(seatCp(best, mover) - seatCp(read, mover)));
    const lineFacts = [winsRead(w, mover), roomUnusedRead(w), centreRead(w), bishopPairRead(w), stuckRead(w), doubleHitRead(w, mover), ...routeRead(w), breakReplyRead(w), replyPinsRead(w), replyHitsRead(w), replyGrabHitsRead(w), replyRegainsRead(w), kickedRead(w), recaptureLosesRead(w), freesSquareRead(w), levelEndingRead(w, read), noThreatRead(w), threatensMateRead(w), kingGuardsRead(w), flightUnusedRead(w), looseHoldsRead(args.fen, w), tradesLevelRead(w), runsThroughRead(w, seatCp(read, mover)), settlesAheadRead(w, seatCp(read, mover)), shieldMateRead(w), keepsLeadRead(w), runEndsUpRead(w), trappedRead(w), guardedSquareRead(w, read, best), nearlyTrappedRead(w), ...countRead(w), clearsFlightRead(w), checkBlockedRead(w), cost < 60 ? checkTempoRead(w) : null, backPieceRead(w), pushFreesRead(w), isBest && read.mate === null ? otherCaptureRead(args.fen, m, uniq, mover, seatCp(read, mover)) : null, seatCp(read, mover) >= 0 && cost < PLAYABLE_CP ? checkOneWayOutRead(w) : null, takeOpensLineRead(w), cost < 60 ? pinLooseRead(w) : null, leavesGuardRead(w), leavesEntryRead(w), !isBest && cost >= 100 ? opensOntoRead(w) : null, outpostWatchOffRead(w), outpostGuardOnRead(w), xrayFrontRead(w), outpostRivalGoneRead(w), cost < 60 ? fianchettoRoomRead(w) : null, cost < 60 && seatCp(read, mover) >= 100 ? discoveryHarmlessRead(w) : null, !isBest ? discoveryDodgedRead(w) : null, cost >= 100 ? checkConnectsRead(w) : null, cost < 60 ? knightJobsRead(w) : null].filter((x): x is { claim: TryClaim; at: number } => !!x);
    { const wn = lineFacts.find((f) => f.claim.kind === 'wins'); const ah = wn ? alsoHangsRead(w, wn, seatCp(read, mover)) : null; if (ah) lineFacts.push(ah); }
    for (const f of lineFacts) if (f.claim.kind === 'wins') f.claim.moverCp = Math.round(seatCp(read, mover));
    // MATERIAL THE ENGINE DOES NOT BEAR OUT IS NOT WON (mirror 1671V8LrEwk #70/#71, ply 14): two pawns' worth or
    // more counted at a point of the line, on a read the engine has within a pawn of level, is material
    // still coming back (Bxb4 …Nxb4 Bxf7+ …Kxf7 and Qb3+ takes the knight on b4 back) — not said as won.
    for (let k = lineFacts.length - 1; k >= 0; k -= 1) {
      const c = lineFacts[k].claim;
      const g = c.kind === 'wins' && !c.back && c.net >= 2 ? c.gainer : c.kind === 'run-ends-up' ? mover : null;
      // …on a level read only: a side clearly worse for all its material has given it for an attack, and the
      // count stands (Rxf6 …gxf6 with the attack worth more than the exchange).
      if (g && Math.abs(seatCp(read, mover)) < MATERIAL_BORNE_CP) lineFacts.splice(k, 1);
    }
    if (!isBest && cost >= 60 && bestWalk) { const lw = landsWorseRead(w, bestWalk, mover); if (lw) lineFacts.push(lw); }
    if (!isBest && cost >= 60 && bestWalk) { const le = letsEscapeRead(w, bestWalk); if (le) lineFacts.push(le); }
    if (!isBest && cost >= 60 && bestWalk) { const lt = leavesTakenRead(w, bestWalk); if (lt) lineFacts.push(lt); }
    { const rd = rooksDoubleRead(w); if (rd) lineFacts.push(rd); }
    if (!isBest && cost >= 100) { const he = hitEscapesRead(w); if (he) lineFacts.push(he); }
    for (const f of lineFacts) {
      if (f.claim.kind !== 'wins' || f.at + 1 >= w.boards.length) continue;
      const off = queenOutOfPlay(w.boards[f.at + 1], other(f.claim.gainer));
      if (off) f.claim.offside = off;
    }
    for (const f of lineFacts) push(m, f.claim, w, f.at, read);
    const plans = linePlans(w, read, rootPlans);
    for (const f of plans) push(m, f.claim, w, f.at, read);
    // The target the try ITSELF makes (read at 0 with the try as the move just played).
    const shift = plans.find((f) => f.at === 0 && f.claim.kind === 'plan' && f.claim.idea.kind === 'target-shift' && f.claim.idea.side !== mover);
    const rl = lineFacts.find((f) => f.claim.kind === 'recapture-loses');
    if (rl && rl.claim.kind === 'recapture-loses') {
      const c = boardOf(args.fen);
      if (c) {
        const seq: string[] = read.moves.slice(0, rl.at + 1);
        const at2 = new Chess(w.boards[rl.at + 1].fen());
        const rec = at2.move(rl.claim.recapture.replace(/^…/, ''));
        const pun = rec ? at2.move(rl.claim.punish.replace(/^…/, '')) : null;
        if (rec && pun) lossTries.push({ name: dotted(m.san, m.color), uci, lost: rl.claim.lost, line: [...seq, uciOf(rec), uciOf(pun)] });
      }
    }
    const wins = lineFacts.find((f) => f.claim.kind === 'wins');
    if (wins && wins.claim.kind === 'wins' && wins.claim.gainer !== mover && read.moves[1]) threatReplies.push({ try: uci, reply: read.moves[1] });
    if (wins && wins.claim.kind === 'wins' && wins.claim.gainer !== mover && !wins.claim.back) {
      lossTries.push({ name: dotted(m.san, m.color), uci, lost: wins.claim.unit, line: read.moves.slice(0, wins.at + 1) });
    }
    const own = [unpinRead(args.fen, m), pawnGuardRead(args.fen, m), readiesLeverRead(args.fen, m), leverRead(args.fen, m), clearsCastleRead(args.fen, m), hitsRead(args.fen, m), freesQueenRead(args.fen, m), openFileRead(args.fen, m), blocksLineRead(args.fen, m), eyesHoleRead(args.fen, m), backsHoleRead(args.fen, m), pinnedPressureRead(args.fen, m), safeGrabRead(w, mover, seatCp(read, mover)), ...newGuardRead(args.fen, m, w), forkAnsweredRead(args.fen, m), cutsGuardRead(args.fen, m), stopsKickRead(args.fen, m), cost < 60 ? kingKeepsOutRead(args.fen, m, best) : null].filter((x): x is TryClaim => !!x);
    for (const c of own) push(m, c, null, 0, read);
    if (cost >= 30) { const pp = passiveRead(args.fen, m); if (pp) push(m, pp, null, 0, read); }
    if (!isBest && cost >= 20) { const tp = tradesPoorRead(args.fen, m); if (tp) push(m, tp, null, 0, read); }
    if (cost < 60) { const tg = tiedGuardRead(args.fen, m); if (tg) push(m, tg, null, 0, read); }
    if (cost < 60) { const gb = gambitRead(args.fen, m, w, seatCp(read, mover), best, legal, uniq); if (gb) push(m, gb, null, 0, read); }
    if (cost < 60 && castleShot && m.piece !== 'k' && !m.flags.includes('k') && !m.flags.includes('q') && castleShotStands(args.fen, m, castleShot)) push(m, { kind: 'castle-waits', castle: castleShot.castle, shot: castleShot.shot }, null, 0, read);
    if (!isBest && cost >= 100 && m.piece === 'p' && !m.captured) {
      const dh = dropsHitRead(args.fen, m, best);
      if (dh) push(m, dh, null, 0, read);
    }
    const named = openingAtPosition(w.boards[1].fen());
    if (named && named.name !== rootOpening) push(m, { kind: 'opening', name: named.name }, null, 0, read);
    // The engine's word, said with the try's own facts; a try with none of
    // its own is still weighed when the engine rates it close to its best.
    // Viable: the try keeps the mover ahead in the same standing as the best,
    // the two priced from one pool (`namedMovePrice`, the one price of a
    // named move).
    const tryPrice = namedMovePrice(args.fen, m.san, [uniq]);
    const bestPrice = namedMovePrice(args.fen, bestMove.san, [uniq]);
    const st = (pp: typeof tryPrice): ReturnType<typeof tryStandingOf> => (pp ? tryStandingOf(pp.mate === null ? pp.moverCp * (mover === 'w' ? 1 : -1) : null, pp.mate, mover) : null);
    const ts = st(tryPrice); const bs = st(bestPrice);
    // DECIDED EITHER WAY: the try and the best both leave the mover winning and
    // the gap weighs almost nothing in expected score (QJ3YfBMrVls#45: Nf5 at
    // +12 next to Nh5's mate, depth 20) — a winning try is no "real mistake"
    // because the best mates sooner.
    // Read off the try's own line and the best's (a mate is ±MATE_CP), so a
    // try the price pool does not hold is weighed too.
    const tryCp = seatCp(read, mover);
    const bestCp = seatCp(best, mover);
    const decided = decidesAlike(bestCp, tryCp);
    const sameStanding = decided || (!!ts && !!bs && ts.ahead && bs.ahead && ts.band === bs.band && ts.band !== 'level');
    if (own.length || lineFacts.length || cost < PLAYABLE_CP) {
      // THE WHY OF A BAD TRY starts with its answer: the engine's reply in the
      // try's own line, named so the verdict is never a bare "the engine
      // prefers X" (David 2026-12-15: the why is an absolute must).
      const band = verdictBand(cost, isBest, sameStanding, decided);
      const rep = band === 'bad' && w.moves[1] ? dotted(w.moves[1].san, w.moves[1].color) : undefined;
      // A tie is a claim about ONE search: two lines of the board's own read
      // within TRY_EQUAL_CP. A move read on its own board (the record's move
      // played, a ply deeper) is not on that read — its deeper score is the
      // ranking read, and it settles the order (mirror -FRuDd_oXz4 ply 52: Re6
      // +4.83 on its own board beside Re7 +4.69 on the root read; at depth 20
      // Re6 +4.42 leads Re7 +3.91).
      const rival = isBest && band === 'best' && ranked.length >= 2 && best.mate === null && ranked[1].mate === null
        && !best.ownBoard && !ranked[1].ownBoard
        && seatCp(best, mover) - seatCp(ranked[1], mover) <= TRY_EQUAL_CP ? legal.get(ranked[1].moves[0]) ?? null : null;
      // THE ENGINE'S OWN CHOICE needs a clear lead on every read that holds it (a quarter pawn or more over the
      // next move, and first on each); otherwise it is about as good as the runner-up.
      let near: Move | null = null;
      if (isBest && band === 'best' && !rival && best.mate === null && ranked.length >= 2) {
        const leadOn = (lines: readonly WeighRead[]): number | null => {
          const srt = [...lines].sort((x, y) => seatCp(y, mover) - seatCp(x, mover));
          if (srt[0]?.moves[0] !== uciOf(m)) return -1;
          return srt.length > 1 && srt[1].mate === null ? seatCp(srt[0], mover) - seatCp(srt[1], mover) : null;
        };
        // every read must put it first; the deciding read (the deepest, as the price rule reads) must give it a
        // quarter-pawn lead — so the choice and the other tries' prices never contradict each other
        const holding = seconds.filter((x) => !!readIn(x, uciOf(m)));
        const firstOn = [leadOn(ranked), ...holding.map((x) => leadOn(x.lines))];
        const deepest = holding.length ? Math.max(...holding.map((x) => x.depth)) : -1;
        const deciding = firstDepth > deepest || holding.length === 0 ? [leadOn(ranked)] : holding.filter((x) => x.depth === deepest).map((x) => leadOn(x.lines));
        if (firstOn.some((x) => x === -1) || deciding.some((x) => x !== null && x < CLOSE_CP)) near = legal.get(ranked[1].moves[0]) ?? null;
      }
      push(m, { kind: 'verdict', band, cp: read.mate === null ? read.evaluation : null, mate: read.mate, ...(rep ? { reply: rep } : {}), ...(!isBest && best.mate !== null && seatCp(best, mover) > 0 ? { bestMate: Math.abs(best.mate) } : {}), tiedWith: rival ? dotted(rival.san, mover) : null, ...(near ? { near: dotted(near.san, mover) } : {}), develops: !m.captured && (m.piece === 'n' || m.piece === 'b') && isOnHomeSquare(m.piece, m.color, m.from) ? { piece: m.piece, color: m.color, square: m.to } : null }, null, 0, read);
      // A SOUND MOVE THAT ACCEPTS A WEAKNESS (6si_sctYAS0#110, "…f6 holds with exact play,
      // but e6 becomes a target"): the try's own target sentence carries its verdict.
      if (shift && shift.claim.kind === 'plan' && shift.claim.idea.kind === 'target-shift' && (band === 'best' || band === 'close' || band === 'playable' || band === 'viable')) shift.claim.idea.sound = true;
      const second = isBest && band === 'best' && ranked.length >= 3 && best.mate === null && ranked[1].mate === null ? ranked[1] : null;
      const secondMove = second ? legal.get(second.moves[0]) : null;
      const aloneGap = second ? Math.round(seatCp(best, mover) - seatCp(second, mover)) : 0;
      if (second && secondMove && aloneGap >= 100) push(m, { kind: 'best-alone', next: dotted(secondMove.san, mover), gapCp: aloneGap }, null, 0, read);
    }
    // THE HOLE THAT DOES NOT MATTER: the engine's own pawn try (or one a
    // fifth of a pawn off it), the mover winning, gives up a square for good
    // that a minor of theirs can take at once.
    if (m.piece === 'p' && !m.captured && (isBest || cost <= 20) && ts?.ahead && ts.band === 'winning') {
      const hh = harmlessHole(args.fen, m);
      if (hh) push(m, hh, null, 0, read);
    }
    // THE HOLE THAT DOES MATTER: the same square given up, on a try that costs.
    if (m.piece === 'p' && !m.captured && !isBest && cost >= 25 && !(ts?.ahead && ts.band === 'winning')) {
      const hh = harmlessHole(args.fen, m);
      if (hh && hh.kind === 'harmless-hole') push(m, { kind: 'gives-hole', hole: hh.hole, by: hh.by }, null, 0, read);
    }
    // THE GUARD A COSTLY PAWN TRY GIVES UP FOR GOOD: not the engine's choice
    // (40cp or more behind it), it leaves a piece of the mover's with no pawn
    // guard that can ever come back.
    if (m.piece === 'p' && !m.captured && !isBest && cost >= 40) {
      const gg = guardGone(args.fen, m);
      if (gg) push(m, gg, null, 0, read);
    }
  }
  for (const tl of takesAllLose(args.fen, uniq, legal, mover)) push(tl.move, tl.claim, null, 0, tl.read);
  { const fg = forcedGive(args.fen, ranked, legal, mover); if (fg) push(bestMove, fg, null, 0, best); }
  // A guard that turns their losing try into one that holds: for the side to
  // move, their own tries that lose a unit, and the guards among the picks.
  // Any move of the mover's may be the guard (the defence he names).
  const pickMoves = [...legal.values()];
  for (const g of guardKillsReads(args.fen, lossTries, pickMoves)) {
    const read = uniq.find((r) => r.moves[0] === uciOf(g.guard));
    if (!read) continue;
    // THE GUARD MOVE'S OWN LINE DECIDES (mirror -FRuDd_oXz4 #216 board: "…Rf6 guards f5, and then …e4 holds"
    // while …Rf6 itself drops the knight on h5 to gxh5): a guard whose own engine line loses the exchange or more
    // for good holds nothing. (A guard that costs a pawn still guards: 6si_sctYAS0, …Bb7 then …a6.)
    const gw = walk(args.fen, read.moves, TRY_PLIES);
    const gl = gw ? winsRead(gw, mover) : null;
    if (gl && gl.claim.kind === 'wins' && gl.claim.gainer !== mover && !gl.claim.back && gl.claim.net >= 2) continue;
    push(g.guard, g.claim, null, 0, read);
  }
  // THE CHECK FIRST: the try that drops a piece, played again by the best line once a check has moved that
  // piece to a guarded square.
  for (const t of lossTries) {
    const cf = bestWalk ? checkFirstRead(bestWalk, t, mover) : null;
    if (cf) push(bestMove, cf, bestWalk, 2, best);
  }
  // Their threats: the replies that win something against the mover's
  // tries, when two different ones stand (whatever the mover plays, one lands).
  const replies = new Map<string, string>();
  for (const t of threatReplies) {
    const r = boardOf(args.fen);
    if (!r || !play(r, t.try)) continue;
    const reply = play(r, t.reply);
    if (reply && !replies.has(reply.san)) replies.set(reply.san, t.try);
  }
  if (replies.size >= 2) {
    const moves = [...replies.keys()].slice(0, 3).map((x) => dotted(x, other(mover)));
    out.push({ name: moves[0], uci: '', piece: 'p', mover, path: moves, pathUci: [], claim: { kind: 'threats', moves }, costCp: 0, bestName: null, squares: [], key: `try:threats:${moves.join(',')}`, claims: [`try:threats:${moves.join(',')}`], candidateWhy: 'tempting' });
  }
  // RETREATS THAT RUN INTO ONE REPLY: the reply-hits facts of tries by one
  // piece from one square, grouped by the reply; said when two or more share
  // it and the reply, by leaving its square, uncovers a slider of theirs onto
  // a unit of the mover's (a discovered attack on top of the hit).
  {
    const groups = new Map<string, TryLine[]>();
    for (const t of out) {
      if (t.claim.kind !== 'reply-hits' || t.claim.takesBack || !t.uci) continue;
      const g = `${t.uci.slice(0, 2)}|${t.claim.reply}`;
      groups.set(g, [...(groups.get(g) ?? []), t]);
    }
    for (const [g, ts] of groups) {
      const uniqTries = [...new Map(ts.map((t) => [t.uci, t])).values()];
      if (uniqTries.length < 2) continue;
      const first = uniqTries[0];
      const b1 = boardOf(args.fen);
      if (!b1 || !play(b1, first.uci)) continue;
      const before = new Chess(b1.fen());
      const r = first.claim.kind === 'reply-hits' ? (() => { try { return b1.move(first.claim.reply.replace(/^…/, '')); } catch { return null; } })() : null;
      if (!r) continue;
      let found: { slider: TryUnit; onto: TryUnit } | null = null;
      for (const u of units(b1, mover)) {
        if (u.piece === 'k' || u.square === first.uci.slice(2, 4)) continue;
        for (const a of b1.attackers(u.square, r.color as Color)) {
          const pc = b1.get(a);
          if (!pc || !'bqr'.includes(pc.type) || a === r.to || before.attackers(u.square, r.color as Color).includes(a)) continue;
          found = { slider: { piece: pc.type, square: a, color: pc.color }, onto: u };
          break;
        }
        if (found) break;
      }
      if (!found) continue;
      const tries = uniqTries.map((t) => t.name);
      const reply = g.split('|')[1];
      const k = `try:retreats-into:${tries.join(',')}:${reply}`;
      out.push({ name: tries[0], uci: '', piece: first.piece, mover, path: [tries[0], reply], pathUci: [], claim: { kind: 'retreats-into', tries, reply, piece: first.piece, slider: found.slider, onto: found.onto }, costCp: 0, bestName: null, squares: [found.slider.square, found.onto.square], key: k, claims: [k], candidateWhy: 'tempting' });
    }
  }
  // THE COMPARISON: the move played against the moves that go on, or the
  // moves the engine cannot tell apart.
  for (const cmp of compareReads(args.fen, args.played, ranked, legal, mover)) push(cmp.move, cmp.claim, null, 0, cmp.read);
  // Their setup holds: the same quiet moves of theirs in the top lines, a
  // king step among them, and none of the lines wins material.
  const hold = setupHolds(args.fen, ranked, mover);
  if (hold) push(bestMove, { kind: 'setup-holds', side: other(mover), moves: hold.moves }, null, 0, best);
  // The best line's bad bishop.
  const bw = walk(args.fen, best.moves, TRY_PLIES);
  if (bw) {
    const qi = quietIndex(bw);
    const end = bw.boards[(qi < 0 ? bw.moves.length - 1 : qi) + 1];
    for (const bb of badBishops(end)) push(bestMove, { kind: 'bad-bishop', bishop: bb.bishop, pawns: bb.pawns }, bw, qi < 0 ? bw.moves.length - 1 : qi, best);
  }
  // The bishop pair on offer now, and the bishop's way out if it waits.
  for (const [u, m] of legal) {
    if (m.piece !== 'n' || m.captured !== 'b') continue;
    const after = boardOf(args.fen);
    if (!after || !play(after, u) || bishops(after, mover) !== 2 || bishops(after, other(mover)) !== 0) continue;
    const pass = asTurn(b, other(mover));
    if (!pass) continue;
    const away = pass.moves({ square: m.to, verbose: true }).find((x) => !x.captured && !pass.attackers(x.to, mover).length && !knightSquares(m.from).includes(x.to));
    const read = uniq.find((r) => r.moves[0] === u);
    if (away && read) push(m, { kind: 'pair-now', bishop: { piece: 'b', square: m.to, color: other(mover) }, retreat: away.to }, null, 0, read);
  }
  // The queens are gone and the engine has the ending level.
  if (!units(b, 'w').some((u) => u.piece === 'q') && !units(b, 'b').some((u) => u.piece === 'q') && best.mate === null && Math.abs(best.evaluation) < 40) {
    push(bestMove, { kind: 'ending-level' }, null, 0, best);
  }
  // The same step aside, to a square next to the king's new one, beside one that is not.
  const flights = out.filter((x) => x.claim.kind === 'clears-flight' && !x.claim.inCheck && x.claim.kingMove);
  for (const x of flights) {
    if (x.claim.kind !== 'clears-flight') continue;
    const to = x.uci.slice(2, 4) as Square;
    if (!nextTo(to, x.claim.square)) continue;
    const sq0 = x.claim.square;
    const better = flights.filter((y) => y !== x && y.claim.kind === 'clears-flight' && y.claim.square === sq0 && y.uci.slice(0, 2) === x.uci.slice(0, 2) && !nextTo(y.uci.slice(2, 4) as Square, sq0) && x.costCp - y.costCp >= 100).sort((p, q) => p.costCp - q.costCp)[0];
    if (better) x.claim.takesNext = { square: to, better: better.name, gapCp: x.costCp - better.costCp };
  }
  // If a pawn falls: the square it alone held.
  for (const o of outpostIfFalls(args.fen)) {
    if (o.capture.color !== mover) continue;
    const read = uniq.find((r) => r.moves[0] === uciOf(o.capture));
    if (read) push(o.capture, o.claim, null, 0, read);
  }
  return out;
}

/** `leaves-guard`: see the claim. Counted by the legal exchange on the square (`legalSeeGainFor`), so a piece
 *  lined up behind another counts (Bh6 behind the queen on g7). */
function opensOntoRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0];
  if (!t || t.captured || t.piece === 'k') return null;
  const mover = t.color; const them = other(mover);
  const b0 = w.boards[0]; const b1 = w.boards[1];
  const from = t.from as Square;
  const fi = (q: string): number => FILES.indexOf(q[0]); const ri = (q: string): number => +q[1];
  // within the line's first six moves, a slider of theirs takes a unit of the mover's along a line through the
  // try's own starting square, from the square it stood on before the try
  for (let i = 1; i < Math.min(w.moves.length, 7); i += 2) {
    const x = w.moves[i];
    if (!x.captured || x.color !== them || (x.piece !== 'b' && x.piece !== 'r' && x.piece !== 'q')) continue;
    const s0 = b0.get(x.from as Square);
    if (!s0 || s0.color !== them || s0.type !== x.piece) continue;
    if (w.moves.slice(1, i).some((y) => y.from === x.from || y.to === x.from || y.to === x.to || y.from === x.to)) continue;
    const df = Math.sign(fi(x.to) - fi(x.from)); const dr = Math.sign(ri(x.to) - ri(x.from));
    const steps = Math.max(Math.abs(fi(x.to) - fi(x.from)), Math.abs(ri(x.to) - ri(x.from)));
    let through = false; let blocked = false;
    for (let k = 1; k < steps; k += 1) {
      const q = `${FILES[fi(x.from) + df * k]}${ri(x.from) + dr * k}` as Square;
      if (q === from) { through = true; continue; }
      if (b0.get(q)) blocked = true;
    }
    if (!through || blocked) continue;
    const tgt = b0.get(x.to as Square);
    if (!tgt || tgt.color !== mover || x.to === t.to) continue;
    // the unit was safe from that piece before the try and is open to it after
    if (!b1.attackers(x.to as Square, them).includes(x.from as Square)) continue;
    return { claim: { kind: 'opens-onto', slider: { piece: x.piece, square: x.from as Square, color: them }, target: { piece: tgt.type, square: x.to as Square, color: mover }, take: dotted(x.san, x.color) }, at: i };
  }
  return null;
}

function leavesEntryRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1];
  if (!t || !r || t.piece === 'p' || t.piece === 'k' || t.captured || r.captured || !r.san.includes('+') || r.piece === 'k' || r.piece === 'p') return null;
  const mover = t.color; const s = r.to as Square;
  const b0 = w.boards[0]; const b1 = w.boards[1]; const b2 = w.boards[2];
  // the try's piece guarded the square before and does not after
  if (!b0.attackers(s, mover).includes(t.from as Square) || b1.attackers(s, mover).includes(t.to as Square)) return null;
  // the reply now stands there safely…
  if (legalSeeGainFor(b2.fen(), s, mover) > 0) return null;
  // …and with the guard in place the same reply would have lost material there
  const stay = asTurn(b0, other(mover));
  if (!stay || !play(stay, uciOf(r))) return null;
  if (legalSeeGainFor(stay.fen(), s, mover) <= 0) return null;
  return { claim: { kind: 'leaves-entry', square: s, reply: dotted(r.san, r.color) }, at: 1 };
}

function leavesGuardRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1];
  if (!t || !r || t.piece === 'p' || t.piece === 'k' || t.captured || r.captured || r.san.includes('+') || t.san.includes('+') || r.piece === 'k') return null;
  const mover = t.color; const them = other(mover);
  const b0 = w.boards[0]; const b1 = w.boards[1]; const b2 = w.boards[2];
  // the reply's piece is aimed at the square from where it lands (directly, or lined up behind another piece)
  const aims = (s: Square): boolean => {
    const df = Math.abs(FILES.indexOf(r.to[0]) - FILES.indexOf(s[0])); const dr = Math.abs(+r.to[1] - +s[1]);
    if (r.piece === 'n') return df * dr === 2;
    if (r.piece === 'p') return df === 1 && dr === 1;
    const diag = df === dr && df > 0; const line = (df === 0) !== (dr === 0);
    return r.piece === 'b' ? diag : r.piece === 'r' ? line : diag || line;
  };
  const see = (b: Chess | null, s: Square): number | null => { const x = b ? asTurn(b, them) : null; return x ? legalSeeGainFor(x.fen(), s, them) : null; };
  for (const u of units(b0, mover)) {
    if (u.piece === 'p' || u.piece === 'k' || u.square === t.from) continue;
    if (!b0.attackers(u.square, mover).includes(t.from) || b1.attackers(u.square, mover).includes(t.to) || !aims(u.square)) continue;
    // after the reply the piece is won by the exchange count (the exchange or more); before the reply it was not…
    const after = see(b2, u.square); const before = see(b1, u.square);
    if (after === null || before === null || after < 2 || before > 0) continue;
    // …and with the guard still on its square the same reply would win nothing there.
    const stay = asTurn(b0, them);
    if (!stay || !play(stay, uciOf(r))) continue;
    const kept = see(stay, u.square);
    if (kept === null || kept > 0) continue;
    const c = w.moves[2];
    const cover = c && c.color === mover && !c.captured && (see(w.boards[3], u.square) ?? 1) <= 0 ? dotted(c.san, c.color) : null;
    const left3 = c && c.color === mover && !c.captured ? see(w.boards[3], u.square) : null;
    const still = c && !cover && left3 !== null && left3 >= 2 && w.boards[3].attackers(u.square, mover).includes(c.to) && !b2.attackers(u.square, mover).includes(c.from) ? { move: dotted(c.san, c.color), gain: left3 } : undefined;
    return { claim: { kind: 'leaves-guard', left: u, from: t.from, reply: dotted(r.san, r.color), cover, ...(still ? { still } : {}) }, at: cover || still ? 2 : 1 };
  }
  return null;
}

/** `outpost-watch-off`: see the claim. */
function outpostWatchOffRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0];
  if (!t || (t.piece !== 'n' && t.piece !== 'b') || t.captured || t.san.includes('+')) return null;
  const mover = t.color; const them = other(mover);
  const b0 = w.boards[0]; const b1 = w.boards[1];
  if (!b0 || !b1) return null;
  const was = asTurn(b0, them); const now = asTurn(b1, them);
  if (!was || !now) return null;
  for (const x of now.moves({ verbose: true })) {
    if (x.piece !== 'n' || x.captured) continue;
    const sq = x.to as Square;
    if (!'cdef'.includes(sq[0])) continue;
    // covered by the piece before the try, not after
    if (!b0.attackers(sq, mover).includes(t.from as Square) || b1.attackers(sq, mover).includes(t.to as Square)) continue;
    // an outpost for them: in the mover's half, no pawn of the mover's can ever hit it
    const rel = them === 'w' ? Number(sq[1]) : 9 - Number(sq[1]);
    if (rel < 4 || rel > 6 || !noPawnCanChallenge(b1, sq, them)) continue;
    // the knight lands there safely after the try
    const land = asTurn(b1, them);
    if (!land || !play(land, `${x.from}${x.to}`) || legalSeeGainFor(land.fen(), sq, mover) > 0) continue;
    return { claim: { kind: 'outpost-watch-off', piece: { piece: t.piece, square: t.from as Square, color: mover }, square: sq, knight: { piece: 'n', square: x.from as Square, color: them } }, at: 0 };
  }
  return null;
}

/** `outpost-rival-gone`: see the claim. */
function outpostRivalGoneRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0];
  if (!t || t.captured !== 'b') return null;
  const mover = t.color; const them = other(mover);
  const b1 = w.boards[1];
  if (!b1) return null;
  const dark = (sq: string): boolean => (sq.charCodeAt(0) - 97 + Number(sq[1])) % 2 === 1;
  const colour = dark(t.to);
  // their last bishop of that colour
  if (units(b1, them).some((u) => u.piece === 'b' && dark(u.square) === colour)) return null;
  const mine = asTurn(b1, mover);
  if (!mine) return null;
  for (const x of mine.moves({ verbose: true })) {
    if (x.piece !== 'n' || x.captured || dark(x.to) !== colour) continue;
    const sq = x.to as Square;
    if (!'cdef'.includes(sq[0])) continue;
    const rel = mover === 'w' ? Number(sq[1]) : 9 - Number(sq[1]);
    if (rel < 4 || rel > 6 || !noPawnCanChallenge(b1, sq, mover)) continue;
    // an outpost by the book: a pawn of the mover's backs the square
    if (!b1.attackers(sq, mover).some((a) => b1.get(a)?.type === 'p')) continue;
    return { claim: { kind: 'outpost-rival-gone', bishop: { piece: 'b', square: t.to as Square, color: them }, square: sq, knight: { piece: 'n', square: x.from as Square, color: mover }, dark: colour }, at: 0 };
  }
  return null;
}

/** `fianchetto-room`: see the claim. */
function fianchettoRoomRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0];
  if (!t || t.piece !== 'p' || t.captured || t.flags.includes('b')) return null;
  const home = t.color === 'w' ? '2' : '7';
  const up = t.color === 'w' ? '3' : '6';
  if (t.from[1] !== home || t.to[1] !== up || (t.from[0] !== 'b' && t.from[0] !== 'g')) return null;
  const bishopSq = `${t.from[0] === 'b' ? 'c' : 'f'}${t.color === 'w' ? '1' : '8'}` as Square;
  const b1 = w.boards[1];
  if (!b1) return null;
  const bp = b1.get(bishopSq);
  if (!bp || bp.type !== 'b' || bp.color !== t.color) return null;
  const mine = asTurn(b1, t.color);
  if (!mine || !mine.moves({ square: bishopSq, verbose: true }).some((x) => x.to === t.from)) return null;
  // the long diagonal is open toward the centre: no pawn within three squares blunts it
  const df = t.from[0] === 'b' ? 1 : -1; const dr = t.color === 'w' ? 1 : -1;
  for (let k = 1; k <= 3; k += 1) {
    const sq = `${String.fromCharCode(t.from.charCodeAt(0) + df * k)}${Number(t.from[1]) + dr * k}` as Square;
    const x = b1.get(sq);
    if (x) { if (x.type === 'p') return null; break; }
  }
  return { claim: { kind: 'fianchetto-room', bishop: { piece: 'b', square: bishopSq, color: t.color }, square: t.from as Square }, at: 0 };
}

/** `outpost-guard-on`: see the claim. */
function outpostGuardOnRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0];
  if (!t || (t.piece !== 'n' && t.piece !== 'b') || t.captured || t.san.includes('+')) return null;
  const mover = t.color; const them = other(mover);
  const b0 = w.boards[0]; const b1 = w.boards[1];
  if (!b0 || !b1) return null;
  const mine = asTurn(b1, mover);
  if (!mine) return null;
  for (const x of mine.moves({ verbose: true })) {
    if (x.piece !== 'n' || x.captured || x.from === t.to) continue;
    const sq = x.to as Square;
    if (!'cdef'.includes(sq[0])) continue;
    if (!b1.attackers(sq, mover).includes(t.to as Square) || b0.attackers(sq, mover).includes(t.from as Square)) continue;
    const rel = mover === 'w' ? Number(sq[1]) : 9 - Number(sq[1]);
    if (rel < 4 || rel > 6 || !noPawnCanChallenge(b1, sq, mover)) continue;
    // one more guard: another unit covers it already, and the other side contests it
    if (b1.attackers(sq, mover).filter((a) => a !== t.to && a !== x.from).length === 0 || b1.attackers(sq, them).length === 0) continue;
    const land = asTurn(b1, mover);
    if (!land || !play(land, `${x.from}${x.to}`) || legalSeeGainFor(land.fen(), sq, them) > 0) continue;
    return { claim: { kind: 'outpost-guard-on', piece: { piece: t.piece, square: t.from as Square, color: mover }, square: sq, knight: { piece: 'n', square: x.from as Square, color: mover } }, at: 0 };
  }
  return null;
}

/** `xray-front`: see the claim. Geometry on the board after the try, chess.js only. */
function xrayFrontRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const b1 = w.boards[1];
  if (!t || !b1 || t.piece === 'p' || t.piece === 'k' || t.piece === 'q' || t.captured || b1.isCheck()) return null;
  const mover = t.color; const them = other(mover);
  const VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
  const at = (f: number, r: number): Square | null => (f >= 0 && f < 8 && r >= 1 && r <= 8 ? (`${String.fromCharCode(97 + f)}${r}` as Square) : null);
  const f0 = t.to.charCodeAt(0) - 97; const r0 = Number(t.to[1]);
  const firstUnit = (df: number, dr: number, f: number, r: number): Square | null => {
    for (let k = 1; k < 8; k += 1) { const s = at(f + df * k, r + dr * k); if (!s) return null; if (b1.get(s)) return s; }
    return null;
  };
  for (const [df, dr] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    const diag = df !== 0 && dr !== 0;
    // behind the piece: its own queen or king
    const back = firstUnit(-df, -dr, f0, r0);
    const bp = back ? b1.get(back) : null;
    if (!back || !bp || bp.color !== mover || (bp.type !== 'q' && bp.type !== 'k')) continue;
    // in front: one piece of theirs (not a pawn, not the king), then their slider on that line
    const block = firstUnit(df, dr, f0, r0);
    const xp = block ? b1.get(block) : null;
    if (!block || !xp || xp.color !== them || xp.type === 'p' || xp.type === 'k') continue;
    const slider = firstUnit(df, dr, block.charCodeAt(0) - 97, Number(block[1]));
    const sp = slider ? b1.get(slider) : null;
    if (!slider || !sp || sp.color !== them) continue;
    if (!(sp.type === 'q' || (diag ? sp.type === 'b' : sp.type === 'r'))) continue;
    // the slider must be worth less than what stands behind, or the line is no threat to it
    if (VALUE[sp.type] >= VALUE[bp.type] && bp.type !== 'k') continue;
    // the blocker can step off the line (a move of theirs that leaves it)
    const steps = b1.moves({ square: block, verbose: true }).filter((m) => {
      const mf = m.to.charCodeAt(0) - 97 - f0; const mr = Number(m.to[1]) - r0;
      return !(mf * dr === mr * df && Math.sign(mf) * Math.sign(df) >= 0 && Math.sign(mr) * Math.sign(dr) >= 0);
    });
    if (!steps.length) continue;
    // the line was not there before: the piece came onto it with this move
    const ff = t.from.charCodeAt(0) - 97 - f0; const fr = Number(t.from[1]) - r0;
    if (ff * dr === fr * df) continue;
    const line = df === 0 ? 'file' : dr === 0 ? 'rank' : 'diagonal';
    const u = (sq: Square, p: { type: PieceSymbol; color: Color }): TryUnit => ({ piece: p.type, square: sq, color: p.color });
    return { claim: { kind: 'xray-front', piece: u(t.to as Square, { type: t.piece, color: mover }), behind: u(back, bp), blocker: u(block, xp), slider: u(slider, sp), line }, at: 0 };
  }
  return null;
}

/** `discovery-harmless`: see the claim. */
function discoveryHarmlessRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const b1 = w.boards[1];
  const mover = t.color; const them = other(mover);
  if (b1.isCheck()) return null;
  const king = kingOf(b1, mover); const queen = units(b1, mover).find((u) => u.piece === 'q');
  if (!king || !queen) return null;
  const byFront = new Map<Square, Array<{ m: Move; back: Square }>>();
  for (const m of b1.moves({ verbose: true })) {
    if (!m.san.includes('+') && !m.san.includes('#')) continue;
    const a = boardOf(b1.fen());
    if (!a || !play(a, uciOf(m))) continue;
    const back = a.attackers(king, them).find((s) => s !== m.to);
    if (!back) continue;
    byFront.set(m.from, [...(byFront.get(m.from) ?? []), { m, back }]);
  }
  for (const [from, list] of byFront) {
    if (list.length < 2) continue;
    const harm = list.some(({ m }) => {
      if (m.san.includes('#') || (m.captured && m.captured !== 'p')) return true;
      const a = boardOf(b1.fen());
      return !a || !play(a, uciOf(m)) || a.attackers(queen.square, them).length > b1.attackers(queen.square, them).length;
    });
    if (harm) continue;
    // the engine's line plays one of them, the front piece still on its square
    const i = w.moves.findIndex((x, n) => n >= 1 && x.color === them && x.from === from && x.san.includes('+') && !w.moves.slice(1, n).some((y) => y.from === from || y.to === from));
    if (i < 0) continue;
    const queenThen = units(w.boards[i], mover).find((u) => u.piece === 'q');
    if (!queenThen || queenThen.square !== queen.square || w.boards[i + 1].attackers(queen.square, them).length > w.boards[i].attackers(queen.square, them).length) continue;
    const fp = b1.get(from)!; const bp = b1.get(list[0].back)!;
    return { claim: { kind: 'discovery-harmless', front: { piece: fp.type, square: from, color: them }, back: { piece: bp.type, square: list[0].back, color: them }, queen: queen.square, check: dotted(w.moves[i].san, them) }, at: 0 };
  }
  return null;
}

/** `knight-jobs`: see the claim. */
function knightJobsRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0];
  if (!t || t.piece !== 'n' || t.captured) return null;
  const b0 = w.boards[0]; const b1 = w.boards[1];
  const mover = t.color; const them = other(mover);
  const guards = units(b1, mover).find((u) => u.piece !== 'k' && u.square !== t.to
    && b1.attackers(u.square, them).length > 0
    && b1.attackers(u.square, mover).includes(t.to as Square) && !b0.attackers(u.square, mover).some((a) => a === t.from));
  if (!guards || b0.attackers(guards.square, mover).length > 0) return null;
  const fwd = them === 'w' ? 1 : -1;
  for (const k of units(b1, mover)) {
    if (k.piece !== 'n' || k.square === t.to) continue;
    const f0 = FILES.indexOf(k.square[0]); const r0 = Number(k.square[1]);
    for (const [df, dr] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {
      const f = f0 + df; const r = r0 + dr;
      if (f < 0 || f > 7 || r < 1 || r > 8) continue;
      const to = `${FILES[f]}${r}` as Square;
      if (b1.get(to)) continue;
      for (const [ef, er] of [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]) {
        const pf = f + ef; const pr = r + er;
        if (pf < 0 || pf > 7 || pr < 1 || pr > 8) continue;
        const psq = `${FILES[pf]}${pr}` as Square;
        const p = b1.get(psq);
        if (!p || p.type !== 'p' || p.color !== them) continue;
        if (b1.attackers(psq, them).some((a) => b1.get(a)?.type === 'p')) continue;
        const ahead = `${psq[0]}${pr + fwd}` as Square;
        // An advanced pawn in the mover's half, blocked by a pawn of the mover.
        const inHalf = mover === 'w' ? pr <= 4 : pr >= 5;
        const blocker = pr + fwd >= 1 && pr + fwd <= 8 ? b1.get(ahead) : null;
        if (!inHalf || !blocker || blocker.type !== 'p' || blocker.color !== mover) continue;
        return { claim: { kind: 'knight-jobs', guards, other: k.square, to, pawn: { piece: 'p', square: psq, color: them } }, at: 0 };
      }
    }
  }
  return null;
}

/** `check-connects`: see the claim. */
function checkConnectsRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1];
  if (!t || !r || !t.san.includes('+') || r.piece !== 'k') return null;
  const them = r.color;
  const back = them === 'w' ? '1' : '8';
  if (r.from[1] !== back || r.to[1] === back) return null;
  const b2 = w.boards[2];
  const rooks = units(b2, them).filter((u) => u.piece === 'r' && u.square[1] === back).map((u) => u.square).sort();
  if (rooks.length !== 2) return null;
  const [a, z] = rooks;
  const between = (b: Chess): boolean => { for (let f = a.charCodeAt(0) + 1; f < z.charCodeAt(0); f += 1) if (b.get(`${String.fromCharCode(f)}${back}` as Square)) return true; return false; };
  // Connected after the king's step, not before (the king stood between).
  if (between(b2) || !between(w.boards[1]) || r.from < a || r.from > z) return null;
  return { claim: { kind: 'check-connects', reply: dotted(r.san, them), rooks: [a, z] }, at: 1 };
}

/** `discovery-dodged`: see the claim. */
function discoveryDodgedRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0]; const r = w.moves[1]; const b1 = w.boards[1];
  if (!t || !r || r.piece !== 'k' || b1.isCheck()) return null;
  const mover = t.color; const them = other(mover);
  const king = kingOf(b1, them);
  if (!king || king !== r.from) return null;
  // The slider behind the moved piece: on one line with the king, the moved
  // piece the only unit between them.
  const df = Math.sign(FILES.indexOf(king[0]) - FILES.indexOf(t.to[0])); const dr = Math.sign(Number(king[1]) - Number(t.to[1]));
  const fd = FILES.indexOf(king[0]) - FILES.indexOf(t.to[0]); const rd = Number(king[1]) - Number(t.to[1]);
  if (!(fd === 0 || rd === 0 || Math.abs(fd) === Math.abs(rd))) return null;
  const at = (f: number, rr: number): Square | null => (f >= 0 && f < 8 && rr >= 1 && rr <= 8 ? `${FILES[f]}${rr}` as Square : null);
  for (let k = 1; ; k += 1) { const q = at(FILES.indexOf(t.to[0]) + df * k, Number(t.to[1]) + dr * k); if (!q || q === king) break; if (b1.get(q)) return null; }
  let back: Square | null = null;
  for (let k = 1; ; k += 1) {
    const q = at(FILES.indexOf(t.to[0]) - df * k, Number(t.to[1]) - dr * k);
    if (!q) break;
    const p = b1.get(q);
    if (!p) continue;
    const diag = df !== 0 && dr !== 0;
    if (p.color === mover && (p.type === 'q' || (diag ? p.type === 'b' : p.type === 'r'))) back = q;
    break;
  }
  if (!back) return null;
  // The king's new square is off that line.
  const nf = FILES.indexOf(r.to[0]) - FILES.indexOf(t.to[0]); const nr = Number(r.to[1]) - Number(t.to[1]);
  const onLine = df === 0 ? nf === 0 && Math.sign(nr) === dr : dr === 0 ? nr === 0 && Math.sign(nf) === df : Math.abs(nf) === Math.abs(nr) && Math.sign(nf) === df && Math.sign(nr) === dr;
  if (onLine) return null;
  const bp = b1.get(back)!;
  return { claim: { kind: 'discovery-dodged', front: { piece: t.piece, square: t.to as Square, color: mover }, back: { piece: bp.type, square: back, color: mover }, king, reply: dotted(r.san, them), to: r.to as Square }, at: 1 };
}

/** `tied-guard`: see the claim. Every count is the legal exchange on the square (`legalSeeGainFor`). */
function tiedGuardRead(fen: string, m: Move): TryClaim | null {
  if (m.captured || m.piece === 'p' || m.piece === 'k') return null;
  const b = boardOf(fen); const after = boardOf(fen);
  if (!b || !after || !play(after, uciOf(m))) return null;
  const mover = m.color; const them = other(mover);
  const see = (x: Chess | null, s: Square): number | null => { const y = x ? asTurn(x, them) : null; return y ? legalSeeGainFor(y.fen(), s, them) : null; };
  for (const u of units(after, mover)) {
    if (u.piece === 'k' || u.square === m.to || !after.attackers(u.square, mover).includes(m.to) || b.attackers(u.square, mover).includes(m.from)) continue;
    const hitters = after.attackers(u.square, them);
    if (hitters.length !== 1) continue;
    const ap = after.get(hitters[0])!;
    const far = Math.max(Math.abs(FILES.indexOf(hitters[0][0]) - FILES.indexOf(u.square[0])), Math.abs(+hitters[0][1] - +u.square[1])) >= 2;
    if (!far || !['q', 'r', 'b'].includes(ap.type)) continue;
    const before = see(b, u.square); const now = see(after, u.square);
    if (before === null || now === null || before < 1 || now > 0) continue;
    // with the attacker gone and the guard gone too, nothing is lost there: the guard is free once the attacker leaves
    const freed = boardOf(after.fen());
    if (!freed) continue;
    freed.remove(hitters[0]); freed.remove(m.to);
    const free = (() => { try { return see(new Chess(freed.fen()), u.square); } catch { return null; } })();
    if (free === null || free > 0) continue;
    const pass = asTurn(b, them);
    const take = pass?.moves({ verbose: true }).find((x) => x.from === hitters[0] && x.to === u.square);
    if (!take) continue;
    return { kind: 'tied-guard', guarded: u, attacker: { piece: ap.type, square: hitters[0], color: them }, take: dotted(take.san, them) };
  }
  return null;
}

/** `drops-hit`: see the claim. */
function dropsHitRead(fen: string, m: Move, best: WeighRead): TryClaim | null {
  const b = boardOf(fen); const after = boardOf(fen);
  if (!b || !after || !play(after, uciOf(m))) return null;
  const now = hitsFrom(after, m.to).map((u) => u.square);
  const bw = walk(fen, best.moves, 6);
  if (!bw) return null;
  for (const t of hitsFrom(b, m.from)) {
    if (t.piece === 'p' || t.piece === 'k' || now.includes(t.square)) continue;
    // nothing of the mover's worth less than the piece still hits it after the push
    if (after.attackers(t.square, m.color).some((s) => V[after.get(s)!.type] < V[t.piece])) continue;
    const take = bw.moves.find((x, i) => i >= 2 && x.color === m.color && x.piece === 'p' && x.from === m.from && x.to === t.square && x.captured === t.piece);
    if (!take) continue;
    // the piece stood there the whole time (the same piece the pawn hit on the board)
    if (bw.moves.slice(0, bw.moves.indexOf(take)).some((x) => x.from === t.square || x.to === t.square)) continue;
    return { kind: 'drops-hit', target: t, from: m.from, take: dotted(take.san, take.color) };
  }
  return null;
}

/** `forced-give`: see the claim. Said only when EVERY legal move has a read (the app's weighing read). */
function forcedGive(fen: string, ranked: readonly WeighRead[], legal: Map<string, Move>, mover: Color): TryClaim | null {
  const b = boardOf(fen);
  if (!b || b.isCheck() || ranked.length < legal.size || ranked.length < 2) return null;
  const best = legal.get(ranked[0].moves[0]);
  if (!best || !best.captured) return null;
  const gap = Math.round(seatCp(ranked[0], mover) - seatCp(ranked[1], mover));
  if (gap < 150) return null;
  const w = walk(fen, ranked[0].moves, 2);
  const back = w?.moves[1];
  if (!back || !back.captured || back.to !== best.to || V[best.piece] - V[best.captured] < 1) return null;
  for (const f of units(b, other(mover))) {
    if (f.piece === 'k') continue;
    const hit = hitsFrom(asTurn(b, other(mover)) ?? b, f.square).filter((u) => u.color === mover && u.piece !== 'k' && u.piece !== 'p' && V[u.piece] > V[f.piece]);
    if (hit.length !== 2 || !hit.some((u) => u.square === best.from)) continue;
    const second = legal.get(ranked[1].moves[0]);
    if (!second) return null;
    const gives = hit.find((u) => u.square === best.from)!;
    const rest = hit.find((u) => u.square !== best.from)!;
    return { kind: 'forced-give', forker: f, forked: [gives, rest], gives, for: { piece: best.captured, square: best.to, color: other(mover) }, next: dotted(second.san, mover), gapCp: gap };
  }
  return null;
}

/** `pin-loose`: see the claim. */
function pinLooseRead(w: LineWalk): { claim: TryClaim; at: number } | null {
  const t = w.moves[0];
  if (!['b', 'r', 'q'].includes(t.piece) || t.captured) return null;
  const mover = t.color; const them = other(mover);
  const after = w.boards[1];
  const FI = (s: Square): number => FILES.indexOf(s[0]);
  for (const pinned of hitsFrom(asTurn(after, mover) ?? after, t.to)) {
    if (pinned.color !== them || pinned.piece === 'k' || pinned.piece === 'p') continue;
    const df = Math.sign(FI(pinned.square) - FI(t.to)); const dr = Math.sign(Number(pinned.square[1]) - Number(t.to[1]));
    let behind: TryUnit | null = null;
    for (let f = FI(pinned.square) + df, r = Number(pinned.square[1]) + dr, s = sq(f, r); s; f += df, r += dr, s = sq(f, r)) {
      const p = after.get(s);
      if (p) { if (p.color === them && p.type !== 'k' && p.type !== 'p') behind = { piece: p.type, square: s, color: them }; break; }
    }
    if (!behind || after.attackers(behind.square, them).length > 0) continue;
    const attackers = after.attackers(pinned.square, mover).length;
    const defenders = after.attackers(pinned.square, them).length;
    if (attackers < 2 || defenders >= attackers) continue;
    // the engine's line takes one of the two and ends with it in hand
    const start = material(w.boards[0], mover) - material(w.boards[0], them);
    const i = w.moves.findIndex((m) => m.color === mover && m.captured && (m.to === pinned.square || m.to === behind!.square));
    if (i < 0) continue;
    const taken = w.moves[i].to === pinned.square ? pinned : behind;
    const last = w.boards[w.boards.length - 1];
    if (last.turn() !== mover && last.moves({ verbose: true }).some((m) => m.captured && V[m.captured] >= 3 && legalSeeGainFor(last.fen(), m.to as Square, last.turn()) >= 2)) continue;
    if (material(last, mover) - material(last, them) - start < V[taken.piece] - 1) continue;
    return { claim: { kind: 'pin-loose', pinned, behind, attackers, defenders, taken, back: start <= -(V[taken.piece] - 1) }, at: 0 };
  }
  return null;
}

/** `takes-all-lose`: in check from one piece, two or more ways to take it, and the same capture of the same
 *  unit (a piece, worth more than the checker) answers each and wins it for good by the line's quiet end. */
function takesAllLose(fen: string, reads: readonly WeighRead[], legal: Map<string, Move>, mover: Color): Array<{ move: Move; read: WeighRead; claim: TryClaim }> {
  const b = boardOf(fen);
  if (!b || !b.isCheck()) return [];
  const king = kingOf(b, mover);
  const checkers = king ? b.attackers(king, other(mover)) : [];
  if (checkers.length !== 1) return [];
  const cp = b.get(checkers[0]);
  if (!cp) return [];
  const checker: TryUnit = { piece: cp.type, square: checkers[0], color: cp.color };
  const takes = [...legal.values()].filter((m) => m.captured && m.to === checker.square && !m.flags.includes('e'));
  if (takes.length < 2) return [];
  const losing: Array<{ m: Move; read: WeighRead; reply: Move; unit: TryUnit }> = [];
  for (const m of takes) {
    const read = reads.find((r) => r.moves[0] === uciOf(m));
    const w = read ? walk(fen, read.moves, TRY_PLIES) : null;
    const reply = w?.moves[1];
    if (!read || !w || !reply?.captured) continue;
    const unit: TryUnit = { piece: reply.captured as PieceSymbol, square: reply.to, color: mover };
    const need = V[unit.piece] - V[checker.piece];
    if (need < 2) continue;
    const win = winsRead(w, mover);
    if (win) {
      if (win.claim.kind !== 'wins' || win.claim.gainer === mover || win.claim.back || win.claim.unit.square !== reply.to || win.claim.net < need) continue;
    } else {
      // The line never goes quiet (captures to its last move): counted at its last board, six plies or more in,
      // the mover is still down what the unit is worth beyond the checker, give or take a pawn.
      const last = w.boards[w.boards.length - 1];
      const start = material(w.boards[0], mover) - material(w.boards[0], other(mover));
      if (quietIndex(w) >= 0 || w.moves.length < 6 || material(last, mover) - material(last, other(mover)) - start > -(need - 1)) continue;
    }
    // …and nothing of the mover's guards the unit once the checker is taken (the sentence says so).
    if (w.boards[1].attackers(reply.to, mover).length > 0) continue;
    losing.push({ m, read, reply, unit });
  }
  if (losing.length < 2) return [];
  const first = losing[0];
  const same = losing.filter((l) => l.reply.san === first.reply.san && l.unit.square === first.unit.square);
  if (same.length < 2) return [];
  // The capture that keeps the unit guarded: its piece covers the unit's square from the checker's square.
  let keeps: { name: string; mated: boolean } | null = null;
  for (const m of takes) {
    if (same.some((l) => l.m === m)) continue;
    const after = boardOf(fen);
    const read = reads.find((r) => r.moves[0] === uciOf(m));
    if (!after || !read || !play(after, uciOf(m)) || !after.attackers(first.unit.square, mover).includes(m.to)) continue;
    keeps = { name: dotted(m.san, mover), mated: read.mate !== null && seatCp(read, mover) < 0 };
    break;
  }
  return [{ move: first.m, read: first.read, claim: { kind: 'takes-all-lose', checker, takes: same.map((l) => dotted(l.m.san, mover)), by: same.map((l) => l.m.piece), reply: dotted(first.reply.san, other(mover)), lost: first.unit, keeps } }];
}

/** The square a pawn try leaves for good (`harmless-hole`): on a file beside
 *  the pawn, a rank it passed, coverable by a pawn of the mover's before the
 *  try and by none after, empty, and a knight or bishop of theirs can step
 *  onto it now. The nearest such square to the pawn's new square. */
/** The piece of the mover's a pawn try leaves without its last pawn guard,
 *  on a square no pawn of the mover's can ever cover again (`guard-gone`). */
function guardGone(fen: string, m: Move): TryClaim | null {
  const before = boardOf(fen);
  const after = boardOf(fen);
  if (!before || !after) return null;
  try { after.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch { return null; }
  const me = m.color; const them = other(me);
  const dir = me === 'w' ? 1 : -1;
  for (const df of [-1, 1]) {
    const f = m.from.charCodeAt(0) + df; const r = Number(m.from[1]) + dir;
    if (f < 97 || f > 104 || r < 1 || r > 8) continue;
    const s = `${String.fromCharCode(f)}${r}` as Square;
    const u = after.get(s);
    if (!u || u.color !== me || u.type === 'p' || u.type === 'k') continue;
    // no pawn of the mover's guards it after the try, and none can ever again
    if (after.attackers(s, me).some((a) => after.get(a)?.type === 'p')) continue;
    if (noPawnCanChallenge(before, s, them) || !noPawnCanChallenge(after, s, them)) continue;
    return { kind: 'guard-gone', square: s, unit: { piece: u.type, square: s, color: me } };
  }
  return null;
}

function harmlessHole(fen: string, m: Move): TryClaim | null {
  const before = boardOf(fen);
  const after = boardOf(fen);
  if (!before || !after) return null;
  try { after.move({ from: m.from, to: m.to, promotion: m.promotion }); } catch { return null; }
  const me = m.color; const them = other(me);
  const dir = me === 'w' ? 1 : -1;
  const f0 = m.from.charCodeAt(0); const r0 = Number(m.from[1]); const r1 = Number(m.to[1]);
  const probe = boardOf(after.fen().replace(/ [wb] /, ` ${them} `).replace(/ [a-h][36] /, ' - '));
  if (!probe) return null;
  for (let r = r1; r !== r0; r -= dir) {
    for (const df of [-1, 1]) {
      const f = f0 + df;
      if (f < 97 || f > 104) continue;
      const s = `${String.fromCharCode(f)}${r}` as Square;
      if (after.get(s)) continue;
      if (noPawnCanChallenge(before, s, them) || !noPawnCanChallenge(after, s, them)) continue;
      const mv = probe.moves({ verbose: true }).find((x) => x.to === s && (x.piece === 'n' || x.piece === 'b'));
      if (mv) return { kind: 'harmless-hole', hole: s, by: { piece: mv.piece, square: mv.from, color: them } };
    }
  }
  return null;
}

/** TWO MINORS FOR A ROOK (Danya v4 26ZX: "six against five" by the count): the
 *  line's captures of pieces are two minor pieces one way and one rook the
 *  other. The phase where it settles: queens on or more than six pieces
 *  besides the kings and pawns is the middlegame; four or fewer, the ending;
 *  between, nothing is said. */
export function twoMinorsForRook(moves: readonly Move[], board: Chess | undefined): { minorsTo: Color; phase: 'middlegame' | 'ending' } | null {
  if (!board) return null;
  const took: Record<Color, PieceSymbol[]> = { w: [], b: [] };
  for (const m of moves) if (m.captured && m.captured !== 'p') took[m.color].push(m.captured as PieceSymbol);
  const minors = (xs: PieceSymbol[]): boolean => xs.length === 2 && xs.every((x) => x === 'n' || x === 'b');
  const rook = (xs: PieceSymbol[]): boolean => xs.length === 1 && xs[0] === 'r';
  const minorsTo: Color | null = minors(took.w) && rook(took.b) ? 'w' : minors(took.b) && rook(took.w) ? 'b' : null;
  if (!minorsTo) return null;
  const pieces = board.board().flat().filter((x) => x && x.type !== 'p' && x.type !== 'k');
  const queens = pieces.some((x) => x!.type === 'q');
  const phase = queens || pieces.length > 6 ? 'middlegame' : pieces.length <= 4 ? 'ending' : null;
  return phase ? { minorsTo, phase } : null;
}
