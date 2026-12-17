// situationLesson — THE LESSON A STATE OF THE BOARD TEACHES (Danya build,
// Builder A, 2026-12-08; gaps-r2-lessons, games 6–10).
//
// His principles and practical points are triggered by a STATE we already
// compute: a material lead and its size, a mate threat, a battery and the
// order of its pieces, a pin and whether it can be broken, a loose piece, a
// king walk with castling still in hand, the bishop pair on an open board, a
// locked centre, a knight that would block its own c-pawn, an early queen
// move that wins something. One table of lessons, each keyed on a computed
// condition read from the existing computers (materialBalance, midTradeSquare,
// mateThreatsAgainst, detectTactics' pins / batteries / forks,
// findLoosePieces). Every lesson returns DATA naming this board's pieces and
// squares; the sentence is written by `teachingSentence.renderSituationLesson`.
//
// Games 11–15 (gaps-r3-lessons) add: a rook on the seventh, the endgame king
// on its back rank, the rook beside its passed pawn, the queen trade as a
// weapon, the castled king with no f-pawn, the check that shows the king its
// escape routes, castling kingside (develop first / castle now), the recapture
// that keeps the pawn structure, the blockaded backward pawn — read off
// boardStructure (pawnsOf, isPassedPawnAt), findWeakPawns and chess.js.
//
// Fires with no "only when new" rule (the bench measures what fires
// naturally; the WHEN rules come from data later). Pure: chess.js and the
// reads it imports.
import { forcedMateFor } from './kingWalk';
import { kingOnlyGuards } from './guardThinned';
import { safeSquaresOf } from './trappedPiece';
import { guardCaptureOn } from './guardRemoval';
import { decoyToKingZone } from './deflection';
import { noPawnCanChallenge } from './outpost';
import { bishopBeforeChain } from './preparedOrder';
import { loadedDiscoveries } from './kingSiege';
import { queenVsSeventh } from './queenVsPawn';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { materialBalance, MATERIAL_VALUE } from './pieceValues';
import { midTradeSquare, mateThreatsAgainst, checkThenMateAgainst, checkChainMateAgainst, sideToMoveAs } from './threatOut';
import { detectTactics } from './tacticsDetector';
import { findLoosePieces } from './loosePieces';
import { unpin } from './purposeIdeas';
import { isPassedPawnAt, pawnsOf } from './boardStructure';
import { findWeakPawns, legalSeeGainFor, rookStandsBehindPasser, pressureCount, findXrays } from './positionReadingService';
import { boardIdeaLessons, boardIdeaSquares, type BoardIdeaLesson } from './boardIdeaLessons';

export interface PieceAt { square: Square; piece: PieceSymbol }

export type SituationLesson =
  /** WHERE THE EXTRA PAWN CAME FROM (mirror 1671V8LrEwk #98, "a pawn up — the
   *  e4 pawn fell to …Nxe4"): the one-pawn lead, and the leader's capture of
   *  a pawn a few moves back that made it, never given back since. */
  | { id: 'lead-from'; leader: Color; square: Square; san: string; pliesAgo: number }
  /** A small, clean lead (one or two pawns, nothing else unequal): keep it simple. */
  | { id: 'pawn-up-simple'; leader: Color; pawns: number; ownPawns: number; theirPawns: number; undeveloped: PieceAt[] }
  /** A lead of a piece or more: convert by trading or by attack; the trailing side's pieces to trade off. */
  | { id: 'far-ahead-convert'; leader: Color; lead: string; theirPieces: PieceAt[]; extraPiece: boolean; ending: boolean }
  /** A lead of four points or more: giving a pawn back for something is fine; getting material back is the trailer's goal. */
  | { id: 'far-ahead-give-back'; leader: Color; lead: string; pawnsAttacked: Square[]; extraPiece: boolean }
  /** The side that moved threatens mate: it comes first, other threats need judgment. */
  | { id: 'mate-threat-first'; attacker: Color; piece: PieceAt; mateOn: Square[]; backer: PieceAt | null }
  /** The side that moved threatens mate in two: a check, and mate next move whatever the answer (-FRuD #145). */
  | { id: 'mate-in-two-threat'; attacker: Color; checker: PieceAt; checkOn: Square; reply: string; mater: PieceAt; mateOn: Square; /** a check before it that has exactly one legal answer: the chain is forced one move earlier */ lead?: { checker: PieceAt; checkOn: Square; only: string } }
  /** A queen and bishop on one diagonal into the enemy king's zone, and their order. */
  | { id: 'battery-order'; owner: Color; order: 'queen-front' | 'bishop-front' | 'queen-would-go-behind'; bishop: Square; queen: Square; aim: Square }
  /** Loose pieces (no defender) that are attacked. */
  | { id: 'loose-pieces'; loose: Array<PieceAt & { color: Color }>; weakKing: { owner: Color; king: Square } | null }
  /** A pin (on the board, or one move away) that the pinned side can break for a tempo. */
  /** `duty`: the pinned piece's own units it guards that the pinner's side attacks — the pressure the pin adds there. */
  | { id: 'pin-breakable'; pinnerSide: Color; pinner: PieceAt; pinned: PieceAt; behind: PieceAt; how: 'castle' | 'step-off' | 'block'; threat: boolean; /** the quiet move that makes a pin one move away (null when the pin stands): the pinner is not on its square yet */ threatSan: string | null; via: Square | null; duty?: Square[]; atFen?: string; /** a pawn push of the pinned side that hits the pinner and cannot be taken for nothing: the pinner must trade itself or go back */ kick?: { san: string; to: Square; /** the pinner steps back along the line and a second pawn push hits it there too */ again?: { retreat: Square; san: string } } }
  /** The king, with castling rights, in check on a line or walking: a king move gives castling up. */
  | { id: 'king-walk'; owner: Color; king: Square; to: Square | null; line: 'file' | 'rank' | 'diagonal' | null; lineName: string | null; blocks: Square[]; checker: PieceAt | null }
  /** The bishop pair against fewer bishops, with the centre files open. */
  | { id: 'bishops-open-board'; owner: Color; bishops: Square[]; openFiles: string[] }
  /** Centre pawns locked head-on; the breaks each side has. */
  | { id: 'locked-centre'; pair: [Square, Square]; whiteBreaks: Square[]; blackBreaks: Square[] }
  /** A queen's-pawn structure where Nc3/…Nc6 would block the unmoved c-pawn. */
  | { id: 'c-pawn-blocked'; owner: Color; knight: Square; cPawn: Square; blockSquare: Square; breakSquare: Square }
  /** An early queen move, minors still home, that forks or pins: the develop-first rule broken for a reason. */
  | { id: 'early-queen-tactic'; owner: Color; queen: Square; home: PieceAt[]; targets: PieceAt[]; motif: 'fork' | 'pin' }
  // ── games 11–15 (gaps-r3-lessons, Builder A, 2026-12-08) ──
  /** Queens off, a rook on the other side's second rank, with pawns there or their king cut to its back rank. */
  | { id: 'rook-seventh'; owner: Color; rook: Square; pawns: Square[]; king: Square | null }
  /** Queens off, a king on its own back rank in check or with an enemy rook on its second rank: the king wants the centre. */
  | { id: 'endgame-king'; owner: Color; king: Square; toward: Square; checker: PieceAt | null; from: Square | null }
  /** An advanced passed pawn with its own rook beside it (next file, within a rank), not in front of it. */
  | { id: 'rook-beside-passer'; owner: Color; rook: Square; pawn: Square; front: Square; queening: Square }
  /** An advanced passed pawn with its own rook behind it on its file (own queen or rook may stand between), on a board that is no pure rook ending: Tarrasch's rule, then push. */
  | { id: 'rook-behind-passer'; owner: Color; rook: Square; pawn: Square; queening: Square; stacked: Square[] }
  /** The queens come off (or one is offered, defended, to the other): a trade as a weapon, with what it serves. */
  | { id: 'queen-trade'; owner: Color; how: 'offer' | 'done'; square: Square; passers: Square[]; lead: number }
  /** A king castled on the g-file with no f-pawn, enemy pawn or heavy piece on the h-file: sacrifices there rarely work. */
  | { id: 'f-pawn-gone'; owner: Color; king: Square; escape: Square; hFile: PieceAt[] }
  /** A check to a king out in the open: where it can run. */
  | { id: 'check-escape'; owner: Color; checker: PieceAt; king: Square; escapes: Square[]; other: { san: string; escapes: Square[] } }
  /** The mover, castling rights held: develop the kingside (minors home) or castle now (the way is clear). */
  | { id: 'castle-kingside'; owner: Color; stage: 'develop' | 'ready'; home: PieceAt[]; king: Square }
  /** A recapture where a pawn would double or isolate pawns and a piece keeps the structure. */
  | { id: 'recapture-structure'; owner: Color; done: boolean; square: Square; piece: PieceAt; pawn: Square; damage: 'doubled' | 'isolated' }
  /** A piece blockades a backward pawn: winning it needs more attackers than defenders, not only the blockade. */
  | { id: 'backward-blockade'; owner: Color; pawn: Square; blocker: PieceAt; attackers: PieceAt[]; defenders: PieceAt[] }
  // ── games 16–20 (gaps-r4-lessons, Builder A, 2026-12-09) ──
  /** Pieces still on their starting squares: the opening's plan (finish development), a lead in development, a whole wing at home with a centre file open, or an idle piece in an ending. */
  | { id: 'idle-pieces'; owner: Color; stage: 'opening' | 'middlegame' | 'endgame'; idle: PieceAt[]; theirIdle: number; wing: 'queenside' | 'kingside' | null; openFile: string | null; kingAway?: Square | null }
  /** A king standing on the square in front of an enemy passed pawn, with heavy pieces still on: the worst blockader. */
  /** `drivenBy`: the move just played checks that king and every answer is a king move, so it leaves the blockade (25w0 #155, Qxg7+). */
  | { id: 'king-blockade'; owner: Color; king: Square; pawn: Square; drivenBy?: string }
  /** The side to move faces a king stripped of its pawn cover and has captures: tactics first, captures first. */
  | { id: 'weak-king-tactics'; owner: Color; king: Square; shield: Square[]; captures: string[] }
  /** A pawn pushed in front of the mover's castled king with at most one enemy piece bearing on the king's squares. */
  | { id: 'king-pawn-push'; owner: Color; king: Square; pawn: Square; attackers: PieceAt[] }
  /** A king still in the centre (home square) with the d- or e-file empty of pawns. */
  | { id: 'king-centre-open-file'; owner: Color; king: Square; files: string[]; heavies: PieceAt[] }
  /** One king castled kingside and the other able to castle queenside (or just did): opposite wings. */
  | { id: 'opposite-castling'; short: Color; king: Square; long: Square; done: boolean }
  /** A centralised knight of the side to move with a fork square in reach. */
  | { id: 'centre-knight'; owner: Color; knight: Square; to: Square; targets: PieceAt[] }
  /** A bishop whose colour the other side no longer has, hemmed by its own pawns: activate it. */
  | { id: 'bishop-no-rival'; owner: Color; bishop: Square; colour: 'light' | 'dark'; blockers: Square[]; squares: Square[] }
  /** A pawn takes back from the file further from the centre, where another pawn could have taken: toward the centre. */
  | { id: 'recapture-toward-centre'; owner: Color; square: Square; from: Square; other: Square }
  /** Queens off, one bishop each, the moved bishop far freer than the other one. */
  | { id: 'bishop-mobility'; owner: Color; bishop: Square; other: Square; blockers: Square[] }
  // ── games 16–20 (gaps-r4-board, Builder b2, 2026-12-09) ──
  /** A queen against a pawn on its seventh beside its king (`queenVsPawn.queenVsSeventh`, the shared rule):
   *  alone, the manual's verdict; with other pawns on, only a rook or bishop pawn, as what it alone would give
   *  (a draw), and the defending side's pawns that can still move (then stalemate is no worry). */
  | { id: 'queen-vs-pawn'; owner: Color; pawn: Square; fileWord: 'rook' | 'bishop' | 'knight' | 'centre'; expect: 'win' | 'draw'; alone: boolean; movers: Square[] }
  // ── games 21–25 (gaps-r5-lessons, Builder A, 2026-12-09) ──
  /** A piece attacked and guarded only by its own king, the other side to move with a check after which every
   *  answer leaves it unguarded and still attacked: the lone defender is unstable (J4Wz #108/#110). */
  | { id: 'king-lone-defender'; owner: Color; piece: PieceAt; king: Square; attackers: PieceAt[]; check: string }
  /** Both queens attacked, the side to move has a queen move to a safe square with check (HvrX #147). */
  | { id: 'queens-hit-check'; owner: Color; queen: Square; hitBy: PieceAt; theirQueen: Square; theirHitBy: PieceAt; checks: string[]; played: boolean }
  /** A knight on the rim, off its home squares, with one or two safe squares left, the other side to move (J4Wz #157/#161). */
  | { id: 'knight-short-of-squares'; owner: Color; knight: Square; squares: Square[]; key: Square }
  /** The moved unit stands attacked twice (or more) and guarded once, and the exchange there wins it (J4Wz #62). */
  | { id: 'outnumbered'; owner: Color; unit: PieceAt; attackers: PieceAt[]; defender: PieceAt }
  /** A minor of the mover's on the other side's fourth rank with no guard, and a safe pawn push that hits it (J4Wz #45). */
  | { id: 'minor-kick'; owner: Color; minor: PieceAt; push: string; pawn: Square }
  // ── games 26–30 (gaps-r6-lessons, Builder A, 2026-12-09) ──
  /** In the opening (move ≤ 12, queens on) one side a pawn or two down with nothing else unequal and not behind in
   *  development: a gambit — the pawn bought time, and that compensation lasts only until the other side catches up
   *  (KAH #12, Lkxw #10/#14/#25/#19). */
  | { id: 'gambit'; gambiteer: Color; pawns: number; devLead: number; leaderHome: PieceAt[]; gambiteerCastled: boolean; leaderKingCentre: boolean }
  /** The queens are off by move 14 with most minors still on: the sharp, tactical play has left the game (KAH #94/#95). */
  | { id: 'queens-off-early'; move: number; minors: number }
  /** Moves 4–12, queens on, no pawn can take anything: one side holds two centre pawns on its fourth rank and the
   *  other has kept every pawn on its second or third rank — a slow setup; development is not a race (MMEL #121/#125). */
  | { id: 'slow-setup'; owner: Color; centre: Square[]; idle: PieceAt[] }
  /** The move captures and the side to move has two pawn recaptures on that square, one toward the centre and one
   *  away that opens a file or frees a bishop: the toward-the-centre rule is not automatic (KwbA #23/#25). */
  | { id: 'recapture-choice'; owner: Color; square: Square; toward: string; away: string; opensFile: string | null; frees: Square | null }
  // ── games 31–34 (gaps-r7-lessons, Builder A, 2026-12-09) ──
  /** In the opening (move ≤ 12, queens on) at most two pawns are left on the d- and e-files together: the centre
   *  is open, every piece has to come out, and a slip is punished; the side with more minors at home is behind
   *  (OE2p #7/#9/#10/#11/#12/#64). */
  | { id: 'open-centre'; move: number; behind: Color | null; behindHome: PieceAt[] }
  /** Two pieces of opposite sides that both slide along one line (a queen at least one of them) face each other
   *  with exactly two units between, one of them a piece: a standoff that can turn tactical once the line opens
   *  (OE2p #37/#38/#39, QVw8 #210). */
  | { id: 'standoff'; a: PieceAt & { color: Color }; b: PieceAt & { color: Color }; between: Array<PieceAt & { color: Color }>; line: 'file' | 'rank' | 'diagonal' }
  /** The mover's piece lands on a central square that an enemy pawn on the next file has already gone past, and
   *  no enemy pawn can ever attack it again: the square a central pawn push left behind (OMpu #214). */
  | { id: 'square-behind-push'; owner: Color; piece: PieceAt; pawn: Square }
  /** The mover's queen already bears on the enemy king's squares and the move brings a rook, knight or bishop to
   *  bear on them too (it did not from where it stood): the queen alone rarely mates (QJ3Y #122). */
  | { id: 'join-attack'; owner: Color; piece: PieceAt; queen: Square; king: Square; check: boolean }
  // ── games 31–34 principles (lessons-none-r7, Builder A, 2026-12-09) ──
  // Each carries the EVENT that made its principle live on this board, said in
  // the claim key (`situation:<id>:<event>`): `broken` — the move played breaks
  // it; `kept` — the move played is it; `begins` — the move made the state that
  // makes it matter; `stands` — the state was already there.
  /** Moves 3–8, queens on: a knight goes out while both bishops still sit at home and a bishop could have come
   *  out instead (kept), or a bishop comes out while the knight of its wing is still home (broken) (OE2p #146). */
  | { id: 'knights-first'; event: 'kept' | 'broken'; owner: Color; piece: PieceAt; knight: Square | null }
  /** A quiet queen move back to the mover's first two ranks, from where it still sees far: the queen in a
   *  supporting role, saved for the big tasks (QJ3Y #38/#85/#87). */
  | { id: 'queen-support'; event: 'kept'; owner: Color; queen: Square; from: Square; reach: number }
  /** On the board the move is played from, a square next to a king is hit by the enemy queen and guarded only by
   *  that king's own queen (and the king): the queen is the lone defender, and a queen is easy to distract (OMpu #323). */
  | { id: 'queen-defender'; event: 'stands' | 'begins'; owner: Color; queen: Square; square: Square; hitBy: Square }
  /** mirror build 6 (-FRuD #121): the king is the guard a piece cannot spare —
   *  the piece is hit and holds by the count, and every king move that stops
   *  guarding it loses it. */
  | { id: 'king-guard'; owner: Color; king: Square; unit: Square; piece: PieceSymbol; hitBy: Square; hitter: PieceSymbol }
  /** No queen of the mover's bears on the enemy king's squares yet; a rook, knight or bishop newly bears on them,
   *  a second attacker there, against a castled king with at most one pawn left in front: build the attack in order
   *  (QJ3Y #108). */
  | { id: 'attack-order'; event: 'kept'; owner: Color; piece: PieceAt; king: Square; attackers: PieceAt[] }
  /** Queens on, move ≤ 15: the side to move has two or more pawn breaks (a c–f pawn push that meets an enemy
   *  pawn) on different files (begins), or the move played one break while another was there (kept): keep the
   *  choice of break open and pick it by their setup (QVw8 #13/#123/#249/#250). */
  | { id: 'break-choice'; event: 'begins' | 'stands' | 'kept'; owner: Color; breaks: string[]; played: string | null; target?: Square | null }
  /** Move ≤ 12, queens on: a side with its king still home has pushed an a- or b-pawn into the other half with a
   *  minor still at home: queenside pawn moves backfire without a strong reason (OMpu #239). */
  | { id: 'flank-pawns-early'; event: 'broken' | 'stands'; owner: Color; pawn: Square; king: Square; home: PieceAt[] }
  /** A king still on e1/e8 and the other side, not behind in development, has a pawn capture after which its
   *  file has no pawns: opening a file against a king in the middle (OE2p #54/#62/#65). */
  | { id: 'open-file-at-king'; event: 'begins'; owner: Color; capture: string; file: string; king: Square }
  /** THE EXCHANGE WITH NO FILE (mirror -FRuDd_oXz4 #218/#219): `owner` is the exchange up (a rook for a minor
   *  piece), no file is open, and every file half-open for the owner ends on an enemy pawn a pawn guards
   *  (`ends`): the rooks have nothing to work on. */
  | { id: 'exchange-no-files'; owner: Color; ends: Array<{ file: string; pawn: Square }>;
    /** The other side's knight has a square (it stands there or reaches it in one move) in the owner's half or on the middle rank next to it, backed by a pawn of its own, that no pawn of the owner's can ever hit (mirror -FRuDd_oXz4 #217). */
    outpost?: { square: Square; pawn: Square; there: boolean } }
  /** The moved pawn lands, in front of its own castled king, on a square an enemy bishop sees: a bishop staring
   *  at a pawn by the king is a tactical alarm (OMpu #79). */
  | { id: 'bishop-stares'; event: 'begins'; owner: Color; pawn: Square; bishop: Square; king: Square }
  /** Three or more enemy pieces, the queen among them, bear on a king's squares: find where the danger comes from
   *  first (OMpu #105/#120). */
  /** `lift`: the move just played is a rook swinging along its own third rank into the attackers (25w0 #110, Rf3–g3). */
  | { id: 'danger-sources'; event: 'begins' | 'stands'; owner: Color; king: Square; attackers: PieceAt[]; lift?: { from: Square; to: Square } }
  /** Queens on: a d-pawn on its third rank behind an own e-pawn on its fourth goes on to the fourth (kept), or,
   *  by move 8, stands there with that push legal (stands): a d3 setup does not rule out d4 (QVw8 #238/#249/#250). */
  | { id: 'd3-then-d4'; event: 'kept' | 'stands'; owner: Color; from: Square; to: Square; ePawn: Square }
  // ── games 26–30 (lessons-none-r6, Builder b2, 2026-12-09): each carries the EVENT that makes it live ──
  /** Queens on, one bishop each on opposite colours: the state begins with the move, or a bishop takes a minor
   *  next move (its bishop recaptured where it can be) and leaves it; favoured = the side hitting more squares
   *  around the other king (Lkxw #128). */
  | { id: 'ocb-attack'; event: 'begins' | 'on-offer'; capture: string | null; bishops: Square[]; favoured: Color | null }
  /** A recapture choice on one square where one way leaves more isolated pawns than the other (the clean one
   *  not losing its unit): offered to the side to move (choice), or the move took the isolating way (made)
   *  (KwbA #110). */
  | { id: 'isolani-avoid'; event: 'choice' | 'made'; owner: Color; square: Square; clean: string; isolating: string; isolated: Square[] }
  /** A knight on c3 (c6) can jump to the rim at a4 (a5), safe there, hitting a piece, while the other side's
   *  a-pawn is still home: the a4 theme (MMEL #17/#110). */
  | { id: 'rim-knight-theme'; event: 'available' | 'played'; owner: Color; knight: Square; to: Square; hits: PieceAt[]; aPawn: Square }
  /** The other side has fianchettoed (bishop g7/g2 behind a pawn on g6/g3); the owner, king not castled short,
   *  can push or pushes the h-pawn to its fourth rank against it (MMEL #133). */
  | { id: 'h-pawn-fianchetto'; event: 'available' | 'played'; owner: Color; from: Square; push: Square; bishop: Square; gPawn: Square }
  /** The king's knight still home with the queen behind f3 (f6): Nf3 would let their bishop pin it on g4 (g5) —
   *  hold the knight back until the bishop commits (wait), the move allowed it (allows), or the bishop came to
   *  pin it, often spending a second move (pin) (Nd2N #209/#210/#42). */
  | { id: 'knight-pin-wait'; event: 'wait' | 'allows' | 'pin'; owner: Color; home: Square; knight: Square; queen: Square; bishop: Square; pinSquare: Square; secondMove: boolean }
  /** The bishop on c8 (c1) still home with the e-pawn unmoved and the d-pawn gone from d7 (d2), the other bishop
   *  home too: …e6 (e3) will be needed and shuts the bishop in, so it comes out first (Nd2N #205). */
  | { id: 'bishop-before-pawn'; event: 'home'; owner: Color; bishop: Square; pawn: Square; shut: Square }
  /** A queen trade (done, or offered defended) by a side whose king is under fire or who is behind: the trade
   *  as a defence — no queen, far less danger of mate (KwbA #47, Lkxw #70). */
  | { id: 'queen-trade-defence'; event: 'offer' | 'done'; owner: Color; square: Square; reason: 'king' | 'down'; attackers: PieceAt[]; down: number }
  /** Black's move mirrors White's in the first moves: the board is symmetric (KwbA #2). */
  | { id: 'mirror-opening'; event: 'mirror'; move: string }
  /** An early single f-pawn step (…f6 / f3) with the king home and the knight still on g8 (g1): a pawn move that
   *  develops nothing and takes the knight's square (KwbA #37). */
  | { id: 'f-pawn-early'; event: 'played'; owner: Color; pawn: Square; knight: Square; king: Square; diagonal: boolean }
  /** One piece masks a check from another and can uncover it in two or more ways (KAH #164). */
  | { id: 'discovered-checks'; event: 'available' | 'played'; owner: Color; mask: PieceAt; checker: PieceAt; moves: string[]; /** the other queen, when no discovering move hits it or takes anything: it is far enough away (-FRu #176) */ queenAway: Square | null; /** the move just played hits the checker, the tail of the discovery (-FRu #178) */ tail: string | null }
  /** A pawn beside the enemy king, guarded only by the king and hit by a rook or bishop: queen squares from which
   *  taking it would be mate (Lkxw #157). */
  | { id: 'mate-square'; event: 'target'; owner: Color; target: Square; king: Square; line: PieceAt; squares: Square[]; safe: Square[] }
  // ── games 31–34 board ideas (work-b29, Builder b2, 2026-12-09) ──
  /** A mate in one is threatened against the side to move and every answer still allows a mate in one
   *  (unstoppable), or the only answers that stop it give up the queen (only-queen). `coming`: the side to move
   *  has a capture or check after which the other side faces exactly that (OMpu #160/#161/#167, QJ3Y #46). */
  | { id: 'mate-defence'; event: 'unstoppable' | 'only-queen' | 'coming'; owner: Color; mate: string; mateOn: Square; stops: string[]; delays: Array<{ move: string; answer: string }>; via: string | null; kind: 'unstoppable' | 'only-queen' }
  /** The side to move's queen hits a square beside the enemy king that only the king guards; a second slider of
   *  its own aims at the same square through exactly one of its own pieces. Once that blocker leaves, the queen
   *  takes there with mate (OE2p #114/#115/#116). */
  | { id: 'blocked-battery'; event: 'available'; owner: Color; queen: Square; target: Square; king: Square; line: PieceAt; blocker: PieceAt; mate: string; leaves: string[] }
  /** A king with at most one own pawn on the six squares in front has exactly one of its own pieces on the
   *  squares next to it, and the move just played newly attacks that piece: it goes after the last defender
   *  around the king (QJ3Y #115). */
  | { id: 'last-defender'; event: 'hit'; owner: Color; king: Square; defender: PieceAt; by: PieceAt }
  /** The moved pawn hits a pawn on the six squares in front of the other king: taking it with that pawn pulls
   *  the pawn out of the king's cover (OE2p #95). */
  | { id: 'break-shield'; event: 'offer'; owner: Color; pawn: Square; target: Square; take: string; king: Square }
  /** A pawn push into the other side's pawns, where the capture and the pawn recapture leave the two queens
   *  facing each other on an open line: the push lets the queens come off (QVw8 #21). */
  | { id: 'break-queen-trade'; event: 'allows'; owner: Color; take: string; retake: string; line: 'file' | 'rank' | 'diagonal'; queens: Square[] }
  /** The side to move has a piece sacrifice on a pawn in front of the other king that loses the piece now with
   *  nothing to take back on that square; a quiet move first (P) brings a piece in, so the recapture is met by
   *  taking back there: prepare the sacrifice before playing it (QJ3Y #32/#34). */
  /** DECOY: the moved unit can be taken by an enemy piece that now guards a square next to its own king; taking
   *  pulls that guard away, and the mover then has more attackers on the square than it has defenders
   *  (OMpu #132/#299/#310/#312, OE2p #47). */
  /** THE MATE ROUTE (OMpu #167): a piece of the side that just moved, given one more move (the other side
   *  passing), lands on a square from where the mate cannot be stopped (every answer allows a mate in one), or
   *  only by giving up the queen. */
  | { id: 'mate-route'; event: 'once'; owner: Color; piece: PieceAt; to: Square; move: string; kind: 'unstoppable' | 'only-queen'; mate: string | null }
  /** COUNT BEFORE YOU TAKE, said as the PURPOSE of a capture (work-b29 purpose, AtNl #141/#256): the move
   *  captures on a square its side hits more times than the other side guards it (batteries counted), and the
   *  legal exchange there nets material: the count is why the capture works. */
  | { id: 'count-take'; event: 'works'; owner: Color; square: Square; move: string; by: PieceAt; attackers: PieceAt[]; defenders: PieceAt[]; gainPawns: number }
  /** A GUARD TAKEN FIRST (AtNl #148/#153): the side to move can capture a piece that guards a target of its
   *  own; once that guard is gone (and their recapture made), the target is hit more times than it is guarded,
   *  and the next capture there wins it. */
  | { id: 'guard-off'; event: 'option' | 'next'; owner: Color; take: string; from: Square; guard: PieceAt; target: PieceAt; retake: string | null; next: string; nextFrom: Square; attackers: number; defenders: number; gainPawns: number }
  | { id: 'decoy'; event: 'offer'; owner: Color; unit: PieceAt; guard: PieceAt; take: string; square: Square; attackers: PieceAt[]; king: Square }
  /** The move captured, and the capturing unit now hits a piece worth more than itself (or a loose one): the other
   *  side must take back, and these are its ways (OMpu #109). */
  | { id: 'forced-recapture'; event: 'must'; owner: Color; capturer: PieceAt; hits: PieceAt[]; ways: string[] }
  /** A pawn move leaves its own home bishop one square to come out to (OE2p #15). */
  | { id: 'bishop-one-square'; event: 'made'; owner: Color; bishop: Square; to: Square; pawn: Square }
  /** The moved bishop (or queen on a diagonal) sees nine or more squares from where it stands (OE2p #32). */
  | { id: 'bishop-reach'; event: 'kept'; owner: Color; piece: PieceAt; count: number }
  /** A check the other side had before the move is no longer check: the move blocked its line (OMpu #54). */
  | { id: 'check-gone'; event: 'blocked'; owner: Color; check: string; by: PieceAt; block: Square }
  /** The moved piece newly hits two enemy pawns at once, each loose or guarded only by the king (QJ3Y #147). */
  | { id: 'double-pawn-hit'; event: 'made'; owner: Color; piece: PieceAt; pawns: Square[] }
  /** The side that just moved has a pawn move or piece move that would hit a piece of the other side (a threat it
   *  could make next), but the other side answers it with a check that also hits the unit, loose, and wins it:
   *  "not a threat, for a specific reason" (OMpu #33/#34). */
  | { id: 'threat-check-answer'; event: 'if'; owner: Color; threat: string; hits: PieceAt; answer: string; unit: Square }
  | { id: 'prepare-sac'; event: 'prepare'; owner: Color; sac: string; square: Square; reply: string; prepare: string[]; retake: string; piece: PieceAt; king: Square }
  // ── games 31–34 board ideas (work-b19, Builder b19): boardIdeaLessons.ts ──
  | BoardIdeaLesson;

const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const MINOR_HOME: Record<Color, Square[]> = { w: ['b1', 'g1', 'c1', 'f1'], b: ['b8', 'g8', 'c8', 'f8'] };
/** A minor on its OWN starting square (a knight on b/g, a bishop on c/f). */
const minorAtHome = (color: Color, p: PieceAt): boolean => MINOR_HOME[color].includes(p.square) && p.piece === ('bg'.includes(p.square[0]) ? 'n' : 'b');

function pieces(c: Chess, color: Color): PieceAt[] {
  const out: PieceAt[] = [];
  for (const row of c.board()) for (const p of row) if (p && p.color === color) out.push({ square: p.square, piece: p.type });
  return out;
}

function count(c: Chess, color: Color): Record<PieceSymbol, number> {
  const n: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  for (const p of pieces(c, color)) n[p.piece] += 1;
  return n;
}

/** The lead in words from the piece counts: "a rook and a pawn" when every
 *  difference favours the leader, else the points of material. */
export function leadWords(c: Chess, leader: Color, points: number): string {
  const a = count(c, leader); const b = count(c, other(leader));
  const diff = { q: a.q - b.q, r: a.r - b.r, minor: a.n + a.b - b.n - b.b, p: a.p - b.p };
  if (Object.values(diff).every((d) => d >= 0)) {
    const words: string[] = [];
    const say = (k: number, one: string, many: string): void => { if (k === 1) words.push(one); else if (k > 1) words.push(`${k === 2 ? 'two' : k === 3 ? 'three' : String(k)} ${many}`); };
    say(diff.q, 'a queen', 'queens'); say(diff.r, 'a rook', 'rooks'); say(diff.minor, 'a piece', 'pieces'); say(diff.p, 'a pawn', 'pawns');
    if (words.length && words.length <= 3) return words.length === 1 ? words[0] : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
  }
  // A rook for a minor is the exchange (mirror 1671V8LrEwk: "5 points of material" for the exchange and three pawns).
  if (diff.r === 1 && diff.minor === -1 && diff.q >= 0 && diff.p >= 0) {
    return diff.p === 0 ? 'the exchange' : `the exchange and ${diff.p === 1 ? 'a pawn' : `${diff.p === 2 ? 'two' : diff.p === 3 ? 'three' : String(diff.p)} pawns`}`;
  }
  return `${points} points of material`;
}

/** The material balance (White minus Black, in pawns) once a trade the move
 *  started completes (`midTradeSquare`): the piece that took is counted lost. */
/** The board once a trade the move started completes (`midTradeSquare`): the
 *  piece that took is off it. The board itself when no trade is under way. */
function settledBoard(fenBefore: string, san: string, c: Chess): Chess {
  try {
    const b = new Chess(fenBefore); const m = b.move(san);
    if (m && midTradeSquare(c.fen(), m.color, { fenBefore, san })) {
      const s = new Chess(c.fen());
      s.remove(m.to);
      return s;
    }
  } catch { /* the board itself */ }
  return c;
}

function settledBalance(fenBefore: string, san: string, after: string): number {
  let bal = materialBalance(after);
  try {
    const c = new Chess(fenBefore); const m = c.move(san);
    if (m && midTradeSquare(after, m.color, { fenBefore, san })) {
      const v = MATERIAL_VALUE[m.promotion ?? m.piece] ?? 0;
      bal += m.color === 'w' ? -v : v;
    }
  } catch { /* the plain balance */ }
  return bal;
}

function squareOf(f: number, r: number): Square | null {
  return f >= 0 && f < 8 && r >= 0 && r < 8 ? (`${String.fromCharCode(97 + f)}${r + 1}` as Square) : null;
}
const fileOf = (s: string): number => s.charCodeAt(0) - 97;
const rankOf = (s: string): number => Number(s[1]) - 1;

function kingZone(c: Chess, color: Color): Set<string> {
  const k = pieces(c, color).find((p) => p.piece === 'k');
  const out = new Set<string>();
  if (!k) return out;
  for (let df = -1; df <= 1; df += 1) for (let dr = -1; dr <= 1; dr += 1) { const s = squareOf(fileOf(k.square) + df, rankOf(k.square) + dr); if (s) out.add(s); }
  return out;
}


/** A king on its own first two ranks and the pawns of its side on the six
 *  squares in front of it (two ranks, three files) (null when the king has left its first two ranks). */
function kingShield(c: Chess, color: Color): { king: Square; pawns: number; squares: Square[] } | null {
  const k = pieces(c, color).find((p) => p.piece === 'k');
  if (!k) return null;
  const rel = color === 'w' ? rankOf(k.square) : 7 - rankOf(k.square);
  if (rel > 1) return null;
  const fwd = color === 'w' ? 1 : -1;
  const squares: Square[] = [];
  for (const step of [1, 2]) for (let df = -1; df <= 1; df += 1) { const s = squareOf(fileOf(k.square) + df, rankOf(k.square) + fwd * step); if (s) squares.push(s); }
  const pawns = squares.filter((s) => { const p = c.get(s); return !!p && p.type === 'p' && p.color === color; }).length;
  return { king: k.square, pawns, squares };
}

/** Steps (files plus ranks) from a square to the four centre squares. */
const centreDistance = (s: string): number => Math.abs(fileOf(s) - 3.5) + Math.abs(rankOf(s) - 3.5);

// ── the lessons ──────────────────────────────────────────────────────────────

/** The side behind mates: a mate in one it threatens (its move handed to it),
 *  or a forced mate from the board as it stands. */
function trailerMates(c: Chess, trailer: Color): boolean {
  if (forcedMateFor(c.fen(), trailer, 3)) return true;
  const fen = c.turn() === trailer ? c.fen() : sideToMoveAs(c.fen(), trailer);
  if (!fen) return false;
  const t = new Chess(fen);
  return t.moves({ verbose: true }).some((m) => { const b = new Chess(fen); b.move(m.san); return b.isCheckmate(); });
}

function materialLessons(fenBefore: string, san: string, c: Chess): SituationLesson[] {
  const bal = settledBalance(fenBefore, san, c.fen());
  if (bal === 0) return [];
  const leader: Color = bal > 0 ? 'w' : 'b';
  const pts = Math.abs(bal);
  // The counts (and the lead in words) are the SETTLED ones: a piece in the
  // middle of a trade it started is already counted gone (mirror 26ZXZEiudhA
  // g1 p32: …Nxe5 with dxe5 to come is one piece up, not two).
  const settled = settledBoard(fenBefore, san, c);
  const a = count(settled, leader); const b = count(settled, other(leader));
  const out: SituationLesson[] = [];
  const onlyPawns = a.q === b.q && a.r === b.r && a.n + a.b === b.n + b.b && a.p > b.p;
  // "Nothing fancy, finish development first" is false while the leader mates
  // by force (mirror 6si #8): then the win is the job.
  if (onlyPawns && !forcedMateFor(c.fen(), leader, 3)) {
    const undeveloped = pieces(c, leader).filter((p) => minorAtHome(leader, p));
    out.push({ id: 'pawn-up-simple', leader, pawns: pts, ownPawns: a.p, theirPawns: b.p, undeveloped });
  }
  // gaps-r6 (Nd2 #101/#134): a whole piece up (three points with a piece more) is as far ahead as four points.
  const pieceUp = a.n + a.b + a.r * 2 + a.q * 3 > b.n + b.b + b.r * 2 + b.q * 3;
  // gaps-r7 (OE2p #81–#92, OMpu #269/#287): a whole minor piece more, queens and rooks even, for one pawn
  // (two points on the count) is still the extra piece the conversion lessons are about.
  const pieceForPawn = pts === 2 && a.q === b.q && a.r === b.r && a.n + a.b === b.n + b.b + 1 && b.p === a.p + 1;
  const extraPiece = a.q === b.q && a.r === b.r && a.n + a.b > b.n + b.b;
  const lead = pieceForPawn ? 'a piece (for a pawn)' : leadWords(settled, leader, pts);
  if (pts >= 3 || pieceForPawn) {
    const theirPieces = pieces(c, other(leader)).filter((p) => p.piece !== 'p' && p.piece !== 'k')
      .sort((x, y) => MATERIAL_VALUE[y.piece] - MATERIAL_VALUE[x.piece]);
    // An ENDING (queens off): the win is on paper, and won endings are where wins
    // are thrown away (Danya gold r4, AtNl #231/#233).
    const ending = a.q === 0 && b.q === 0;
    // Converting is no plan while the side behind mates (v6b F30: four points
    // up, and Qxh7 is mate next move): their mate is the job, not the trades.
    if (theirPieces.length && !trailerMates(c, other(leader))) out.push({ id: 'far-ahead-convert', leader, lead, theirPieces, extraPiece, ending });
  }
  if (pts >= 4 || (pts >= 3 && pieceUp) || pieceForPawn) {
    const pawnsAttacked = pieces(c, leader).filter((p) => p.piece === 'p' && c.attackers(p.square, other(leader)).length > 0).map((p) => p.square);
    out.push({ id: 'far-ahead-give-back', leader, lead, pawnsAttacked, extraPiece });
  }
  return out;
}

function mateLesson(c: Chess, mover: Color): SituationLesson | null {
  if (c.isGameOver()) return null;
  const t = mateThreatsAgainst(c.fen(), other(mover));
  if (!t.moves.length) {
    // No mate in one: a check that mates next move whatever the answer.
    // …or, one step deeper, a check with a single answer that leads into that same net.
    const chain = checkThenMateAgainst(c.fen(), other(mover)) ? null : checkChainMateAgainst(c.fen(), other(mover));
    const two = chain ? chain.two : checkThenMateAgainst(c.fen(), other(mover));
    if (!two) return null;
    const probe = new Chess(two.fen);
    const checker = probe.get(two.check.from as Square);
    probe.move(two.check.san); probe.move(two.reply);
    const mateMove = probe.moves({ verbose: true }).find((m) => m.san === two.mate.san);
    if (!checker || !mateMove) return null;
    const leadPiece = chain ? new Chess(chain.fen).get(chain.first.from as Square) : null;
    if (chain && !leadPiece) return null;
    return { id: 'mate-in-two-threat', attacker: mover, checker: { square: two.check.from as Square, piece: checker.type }, checkOn: two.check.to as Square, reply: two.reply,
      mater: { square: mateMove.from, piece: mateMove.piece }, mateOn: mateMove.to,
      ...(chain && leadPiece ? { lead: { checker: { square: chain.first.from as Square, piece: leadPiece.type }, checkOn: chain.first.to as Square, only: chain.only } } : {}) };
  }
  const by = t.moves[0];
  const at = c.get(by.from as Square);
  if (!at) return null;
  const mateOn = [...new Set(t.moves.filter((m) => m.from === by.from).map((m) => m.to as Square))];
  // the piece behind it on the same line, backing the mate square
  let backer: PieceAt | null = null;
  const line = lineKind(by.from, by.to);
  if (line) {
    const df = Math.sign(fileOf(by.to) - fileOf(by.from)); const dr = Math.sign(rankOf(by.to) - rankOf(by.from));
    for (let f = fileOf(by.from) - df, r = rankOf(by.from) - dr, s = squareOf(f, r); s; f -= df, r -= dr, s = squareOf(f, r)) {
      const p = c.get(s);
      if (!p) continue;
      const slides = line === 'diagonal' ? p.type === 'b' || p.type === 'q' : p.type === 'r' || p.type === 'q';
      if (p.color === mover && slides) backer = { square: s, piece: p.type };
      break;
    }
  }
  return { id: 'mate-threat-first', attacker: mover, piece: { square: by.from as Square, piece: at.type }, mateOn, backer };
}

const DIAGS: Array<[number, number]> = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

function batteryLesson(c: Chess, mover: Color): SituationLesson | null {
  const zone = kingZone(c, other(mover));
  const own = pieces(c, mover);
  const queen = own.find((p) => p.piece === 'q');
  if (!queen) return null;
  for (const bishop of own.filter((p) => p.piece === 'b')) {
    for (const [df, dr] of DIAGS) {
      // the bishop's ray forward to the enemy king zone
      let f = fileOf(bishop.square) + df; let r = rankOf(bishop.square) + dr; let aim: Square | null = null; let queenFront = false;
      for (let s = squareOf(f, r); s; f += df, r += dr, s = squareOf(f, r)) {
        const p = c.get(s);
        if (zone.has(s)) { aim = s; if (!p || p.color !== mover) break; }
        if (p) {
          if (p.color === mover && p.type === 'q' && !queenFront) { queenFront = true; continue; }
          if (!zone.has(s)) break;
          break;
        }
      }
      if (!aim) continue;
      if (queenFront) return { id: 'battery-order', owner: mover, order: 'queen-front', bishop: bishop.square, queen: queen.square, aim };
      // behind the bishop: the queen there, or a quiet queen move onto it
      let bf = fileOf(bishop.square) - df; let br = rankOf(bishop.square) - dr;
      const behind: Square[] = [];
      for (let s = squareOf(bf, br); s; bf -= df, br -= dr, s = squareOf(bf, br)) {
        const p = c.get(s);
        if (p) { if (p.color === mover && p.type === 'q') return { id: 'battery-order', owner: mover, order: 'bishop-front', bishop: bishop.square, queen: queen.square, aim }; break; }
        behind.push(s);
      }
      const asMover = sideToMoveAs(c.fen(), mover);
      if (!asMover) continue;
      const reach = new Chess(asMover).moves({ square: queen.square, verbose: true }).find((m) => !m.captured && behind.includes(m.to as Square));
      if (reach) return { id: 'battery-order', owner: mover, order: 'queen-would-go-behind', bishop: bishop.square, queen: reach.to as Square, aim };
    }
  }
  return null;
}

function looseLesson(c: Chess, fenBefore: string, san: string): SituationLesson | null {
  let trade: string | null = null;
  try { const m = new Chess(fenBefore).move(san); trade = m ? midTradeSquare(c.fen(), m.color, { fenBefore, san }) : null; } catch { /* */ }
  const loose = findLoosePieces(c).filter((x) => x.attacked && x.type !== 'p' && x.square !== trade)
    .map((x) => ({ square: x.square, piece: x.type, color: x.color }));
  if (!loose.length) return null;
  // gaps-r4 (25w0mYsx_Lk#98): a loose piece beside a king with its pawn cover gone, and their queen on the board — a double attack waits.
  const owners = [...new Set(loose.map((x) => x.color))];
  let weakKing: { owner: Color; king: Square } | null = null;
  for (const o of owners) {
    const ks = kingShield(c, o);
    if (ks && ks.pawns <= 1 && !'de'.includes(ks.king[0]) && pieces(c, other(o)).some((p) => p.piece === 'q')) { weakKing = { owner: o, king: ks.king }; break; }
  }
  return { id: 'loose-pieces', loose, weakKing };
}

const PINS = (fen: string): Array<{ side: Color; sq: [Square, Square, Square] }> =>
  detectTactics(fen).tactics.filter((t) => t.type === 'pin' && t.beneficiary && t.involvedSquares.length >= 3)
    .map((t) => ({ side: t.beneficiary as Color, sq: t.involvedSquares.slice(0, 3) as [Square, Square, Square] }));

/** Does the pinned side have a move (not moving the pinned piece) after which
 *  the pin is gone: castling, the back piece stepping off, a block. */
function pinBreak(fen: string, owner: Color, pin: [Square, Square, Square], toKing: boolean): { how: 'castle' | 'step-off' | 'block'; via: Square } | null {
  const asOwner = sideToMoveAs(fen, owner);
  if (!asOwner) return null;
  const c = new Chess(asOwner);
  const between = new Set<string>();
  {
    const [a, , b] = pin; const df = Math.sign(fileOf(b) - fileOf(a)); const dr = Math.sign(rankOf(b) - rankOf(a));
    for (let f = fileOf(a) + df, r = rankOf(a) + dr, s = squareOf(f, r); s && s !== b; f += df, r += dr, s = squareOf(f, r)) if (s !== pin[1]) between.add(s);
  }
  const tries = c.moves({ verbose: true }).filter((m) => m.from !== pin[1] && !m.captured && (m.san.startsWith('O-O') || (m.from === pin[2] && !toKing) || between.has(m.to)));
  const order = (m: { san: string; from: string }): number => (m.san.startsWith('O-O') ? 0 : m.from === pin[2] ? 1 : 2);
  for (const m of tries.sort((x, y) => order(x) - order(y))) {
    const n = new Chess(asOwner); const mv = n.move(m.san);
    // Castling and the back piece stepping off are judged by the ONE unpin read
    // (purposeIdeas.unpin, 2026-12-08 dedupe); a block is this lesson's own case.
    const blocks = between.has(m.to);
    if (!blocks) {
      const u = unpin(new Chess(asOwner), n, mv);
      if (u && u.kind === 'unpin' && u.pinned.square === pin[1]) return { how: m.san.startsWith('O-O') ? 'castle' : 'step-off', via: m.to as Square };
      continue;
    }
    const still = PINS(n.fen()).some((p) => p.sq[0] === pin[0] && p.sq[1] === pin[1]);
    if (!still && n.get(pin[1])) return { how: 'block', via: m.to as Square };
  }
  return null;
}

/** THE PAWN THAT CHASES THE PINNER (mirror -FRuDd_oXz4 #20, #33): a quiet pawn
 *  push of the pinned side that attacks the pinning piece, the pawn worth less
 *  than the pinner and either not attacked on its new square or guarded there,
 *  so the pinner cannot simply take it: it must trade itself off or go back. */
export function pinKick(fen: string, owner: Color, pinnerSq: Square): { san: string; to: Square } | null {
  const asOwner = sideToMoveAs(fen, owner);
  if (!asOwner) return null;
  const c = new Chess(asOwner);
  const pinner = c.get(pinnerSq);
  if (!pinner || pinner.color === owner || pinner.type === 'p') return null;
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'p' || m.captured || m.promotion || m.san.includes('+')) continue;
    const n = new Chess(asOwner); n.move(m.san);
    const to = m.to as Square;
    if (!n.attackers(pinnerSq, owner).includes(to)) continue;
    if (c.attackers(pinnerSq, owner).includes(m.from as Square)) continue;
    if (n.attackers(to, other(owner)).length > 0 && n.attackers(to, owner).length === 0) continue;
    return { san: m.san, to };
  }
  return null;
}

function pinLesson(c: Chess): SituationLesson | null {
  const fen = c.fen();
  // "Pins are often less than they look" is no lesson where a side mates by
  // force (mirror 6si #9): there the board's story is the mate.
  if (forcedMateFor(fen, 'w', 3) || forcedMateFor(fen, 'b', 3)) return null;
  const make = (side: Color, sq: [Square, Square, Square], threat: boolean, on: Chess, threatSan: string | null): SituationLesson | null => {
    const [a, b, k] = sq.map((s) => on.get(s));
    if (!a || !b || !k) return null;
    // a pin worth breaking: a piece (not a pawn), no dearer than its pinner,
    // and guarded (an unguarded pinned piece is simply lost)
    if (b.type === 'p' || MATERIAL_VALUE[b.type] > MATERIAL_VALUE[a.type]) return null;
    if (on.attackers(sq[1], b.color).length === 0) return null;
    const br = pinBreak(on.fen(), other(side), sq, k.type === 'k');
    if (!br) return null;
    // A pin one move away is a claim about the board that move makes: the
    // lesson carries it, so the voice reads "could pin" where the pin stands.
    // What the pinned piece guards that the pinner's side attacks: the pin
    // ties it, so those units lose a guard that cannot move without the
    // piece behind (26ZX #4: …Bg4 pins Nf3, which guards d4 against …Nc6).
    const duty = pieces(on, b.color).filter((u) => u.piece !== 'k' && u.square !== sq[2] && on.attackers(u.square, b.color).includes(sq[1]) && on.attackers(u.square, side).length > 0).map((u) => u.square);
    const kick0 = pinKick(on.fen(), other(side), sq[0]);
    // …AND AGAIN (mirror -FRuDd_oXz4 #21): the pinner drops back along the
    // line to keep the pin, and a second pawn push hits it on that square too.
    let kick: typeof kick0 & { again?: { retreat: Square; san: string } } | null = kick0;
    if (kick0) {
      try {
        const asOwner = sideToMoveAs(on.fen(), other(side));
        const k1 = new Chess(asOwner as string); k1.move(kick0.san);
        for (const r of k1.moves({ square: sq[0], verbose: true })) {
          if (r.captured) continue;
          const k2 = new Chess(k1.fen()); k2.move(r.san);
          if (!PINS(k2.fen()).some((p) => p.sq[0] === r.to && p.sq[1] === sq[1])) continue;
          const second = pinKick(k2.fen(), other(side), r.to as Square);
          if (second) { kick = { ...kick0, again: { retreat: r.to as Square, san: second.san } }; break; }
        }
      } catch { kick = kick0; }
    }
    return { id: 'pin-breakable', pinnerSide: side, pinner: { square: sq[0], piece: a.type }, pinned: { square: sq[1], piece: b.type }, behind: { square: sq[2], piece: k.type }, how: br.how, threat, threatSan, via: br.via, ...(duty.length ? { duty } : {}), ...(threat ? { atFen: on.fen() } : {}), ...(kick ? { kick } : {}) };
  };
  for (const p of PINS(fen)) { const l = make(p.side, p.sq, false, c, null); if (l) return l; }
  // one move away: a quiet slider move of the side to move that makes a new pin
  const now = new Set(PINS(fen).map((p) => `${p.sq[0]}${p.sq[1]}`));
  const mover = c.turn();
  for (const m of c.moves({ verbose: true })) {
    if (m.captured || !['b', 'r', 'q'].includes(m.piece) || m.san.includes('+')) continue;
    const n = new Chess(fen); n.move(m.san);
    for (const p of PINS(n.fen())) {
      if (p.side !== mover || p.sq[0] !== m.to || now.has(`${p.sq[0]}${p.sq[1]}`)) continue;
      if (n.attackers(m.to as Square, other(mover)).length > 0) continue;
      const l = make(p.side, p.sq, true, n, m.san);
      if (l) return l;
    }
  }
  return null;
}

function lineKind(a: string, b: string): 'file' | 'rank' | 'diagonal' | null {
  if (a[0] === b[0]) return 'file';
  if (a[1] === b[1]) return 'rank';
  return Math.abs(fileOf(a) - fileOf(b)) === Math.abs(rankOf(a) - rankOf(b)) ? 'diagonal' : null;
}

function kingWalkLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const before = new Chess(fenBefore);
  const m = new Chess(fenBefore).move(san);
  if (!m) return null;
  const rights = (fen: string, color: Color): boolean => { const cr = fen.split(' ')[2] ?? '-'; return color === 'w' ? /[KQ]/.test(cr) : /[kq]/.test(cr); };
  const describeCheck = (board: Chess, owner: Color): { king: Square; checker: PieceAt | null; line: ReturnType<typeof lineKind>; blocks: Square[] } | null => {
    const k = pieces(board, owner).find((p) => p.piece === 'k');
    if (!k) return null;
    const att = board.attackers(k.square, other(owner));
    if (att.length !== 1) return { king: k.square, checker: null, line: null, blocks: [] };
    const cp = board.get(att[0]);
    const line = cp && ['b', 'r', 'q'].includes(cp.type) ? lineKind(att[0], k.square) : null;
    const blocks: Square[] = [];
    if (line) {
      const df = Math.sign(fileOf(k.square) - fileOf(att[0])); const dr = Math.sign(rankOf(k.square) - rankOf(att[0]));
      for (let f = fileOf(att[0]) + df, r = rankOf(att[0]) + dr, s = squareOf(f, r); s && s !== k.square; f += df, r += dr, s = squareOf(f, r)) blocks.push(s);
    }
    return { king: k.square, checker: cp ? { square: att[0], piece: cp.type } : null, line, blocks };
  };
  const lineName = (line: ReturnType<typeof lineKind>, a: string, b: string): string | null =>
    line === 'file' ? `${a[0]}-file` : line === 'rank' ? `${a[1]}th rank` : line === 'diagonal' ? `${a}–${b} diagonal` : null;
  // 1) the move gives check to a king that can still castle
  const owner = other(m.color);
  if (c.inCheck() && rights(c.fen(), owner) && c.moves().some((x) => /^K/.test(x))) {
    const d = describeCheck(c, owner);
    if (d && d.checker && d.line) return { id: 'king-walk', owner, king: d.king, to: null, line: d.line, lineName: lineName(d.line, d.checker.square, d.king), blocks: d.blocks, checker: d.checker };
  }
  // 2) the move is a king walk (not castling) by a side that could castle
  if (m.piece === 'k' && !m.san.startsWith('O-O') && rights(fenBefore, m.color)) {
    const d = before.inCheck() ? describeCheck(before, m.color) : null;
    return { id: 'king-walk', owner: m.color, king: m.from as Square, to: m.to as Square, line: d?.line ?? null, lineName: d?.checker && d.line ? lineName(d.line, d.checker.square, d.king) : null, blocks: d?.blocks ?? [], checker: d?.checker ?? null };
  }
  return null;
}

function bishopsLesson(c: Chess): SituationLesson | null {
  const centrePawns = pieces(c, 'w').concat(pieces(c, 'b')).filter((p) => p.piece === 'p' && (p.square[0] === 'd' || p.square[0] === 'e'));
  if (centrePawns.length > 2) return null;
  const openFiles = ['d', 'e'].filter((f) => !centrePawns.some((p) => p.square[0] === f)).map((f) => `${f}-file`);
  for (const owner of ['w', 'b'] as const) {
    const mine = pieces(c, owner).filter((p) => p.piece === 'b');
    const theirs = pieces(c, other(owner)).filter((p) => p.piece === 'b');
    const colours = new Set(mine.map((p) => (fileOf(p.square) + rankOf(p.square)) % 2));
    if (mine.length >= 2 && colours.size === 2 && theirs.length < 2) return { id: 'bishops-open-board', owner, bishops: mine.map((p) => p.square), openFiles };
  }
  return null;
}

function centreLesson(c: Chess): SituationLesson | null {
  // a lesson about development and move order: not once the queens are off
  if (!pieces(c, 'w').some((p) => p.piece === 'q') && !pieces(c, 'b').some((p) => p.piece === 'q')) return null;
  for (const file of ['d', 'e']) {
    for (let r = 2; r <= 5; r += 1) {
      const w = `${file}${r}` as Square; const b = `${file}${r + 1}` as Square;
      const pw = c.get(w); const pb = c.get(b);
      if (!(pw && pw.type === 'p' && pw.color === 'w' && pb && pb.type === 'p' && pb.color === 'b')) continue;
      // an e-file pair is a closed centre only with a d-pawn advanced and
      // blocked (a chain); e4 against e5 with the d-pawns home is an open game
      if (file === 'e') {
        const chain = (['w', 'b'] as const).some((col) => pieces(c, col).some((p) => p.piece === 'p' && p.square[0] === 'd'
          && (col === 'w' ? rankOf(p.square) >= 3 : rankOf(p.square) <= 4) && !!c.get(squareOf(3, rankOf(p.square) + (col === 'w' ? 1 : -1)) as Square)));
        if (!chain) continue;
      }
      // no pawn capture between the centre pawns (c–f files) is on the board
      const pawnTakes = (color: Color): boolean => { const a = sideToMoveAs(c.fen(), color); return !!a && new Chess(a).moves({ verbose: true }).some((m) => m.piece === 'p' && !!m.captured && 'cdef'.includes(m.to[0]) && 'cdef'.includes(m.from[0])); };
      if (pawnTakes('w') || pawnTakes('b')) continue;
      const breaks = (color: Color): Square[] => {
        const a = sideToMoveAs(c.fen(), color);
        if (!a) return [];
        const n = new Chess(a);
        return n.moves({ verbose: true }).filter((m) => m.piece === 'p' && !m.captured && 'cdef'.includes(m.to[0])).filter((m) => {
          const t = new Chess(a); t.move(m.san);
          const f = fileOf(m.to); const rr = rankOf(m.to) + (color === 'w' ? 1 : -1);
          return [squareOf(f - 1, rr), squareOf(f + 1, rr)].some((s) => { const p = s ? t.get(s) : null; return !!p && p.type === 'p' && p.color !== color; });
        }).map((m) => m.to as Square);
      };
      return { id: 'locked-centre', pair: [w, b], whiteBreaks: [...new Set(breaks('w'))], blackBreaks: [...new Set(breaks('b'))] };
    }
  }
  return null;
}

function cPawnLesson(c: Chess): SituationLesson | null {
  const owner = c.turn();
  const home = owner === 'w' ? { n: 'b1', c: 'c2', block: 'c3', brk: 'c4', d: 'd4', od: 'd5' } : { n: 'b8', c: 'c7', block: 'c6', brk: 'c5', d: 'd5', od: 'd4' };
  const is = (s: string, t: PieceSymbol, col: Color): boolean => { const p = c.get(s as Square); return !!p && p.type === t && p.color === col; };
  if (!is(home.n, 'n', owner) || !is(home.c, 'p', owner) || !is(home.d, 'p', owner) || !is(home.od, 'p', other(owner))) return null;
  if (!c.moves({ square: home.n as Square, verbose: true }).some((m) => m.to === home.block)) return null;
  return { id: 'c-pawn-blocked', owner, knight: home.n as Square, cPawn: home.c as Square, blockSquare: home.block as Square, breakSquare: home.brk as Square };
}

function earlyQueenLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || m.piece !== 'q') return null;
  if (Number(fenBefore.split(' ')[5] ?? 99) > 10) return null;
  const home = pieces(c, m.color).filter((p) => minorAtHome(m.color, p));
  if (home.length < 2) return null;
  const t = detectTactics(c.fen()).tactics.find((x) => x.type === 'fork' && x.beneficiary === m.color && x.involvedSquares[0] === m.to);
  if (!t) return null;
  const targets = t.involvedSquares.slice(1).map((s) => ({ square: s as Square, piece: c.get(s as Square)?.type ?? 'p' })).filter((p) => p.piece !== 'p');
  if (!targets.length) return null;
  return { id: 'early-queen-tactic', owner: m.color, queen: m.to as Square, home, targets, motif: 'fork' };
}

// ── games 11–15 (gaps-r3-lessons) ────────────────────────────────────────────

const queensOff = (c: Chess): boolean => !pieces(c, 'w').some((p) => p.piece === 'q') && !pieces(c, 'b').some((p) => p.piece === 'q');
const backRank = (c: Color): number => (c === 'w' ? 0 : 7);
const unitAt = (c: Chess, s: Square): PieceAt | null => { const p = c.get(s); return p ? { square: s, piece: p.type } : null; };

function rookSeventhLesson(c: Chess): SituationLesson | null {
  if (!queensOff(c)) return null;
  for (const owner of ['w', 'b'] as const) {
    const foe = other(owner);
    const rank = owner === 'w' ? 6 : 1;
    for (const r of pieces(c, owner).filter((p) => p.piece === 'r' && rankOf(p.square) === rank)) {
      const pawns = pieces(c, foe).filter((p) => p.piece === 'p' && rankOf(p.square) === rank).map((p) => p.square);
      const k = pieces(c, foe).find((p) => p.piece === 'k');
      const king = k && rankOf(k.square) === backRank(foe) ? k.square : null;
      if (pawns.length || king) return { id: 'rook-seventh', owner, rook: r.square, pawns, king };
    }
  }
  return null;
}

function queenVsPawnLesson(c: Chess): SituationLesson | null {
  const r = queenVsSeventh(c.fen());
  if (!r) return null;
  const f = r.pawn[0];
  const fileWord = f === 'a' || f === 'h' ? 'rook' : f === 'c' || f === 'f' ? 'bishop' : f === 'b' || f === 'g' ? 'knight' : 'centre';
  return { id: 'queen-vs-pawn', owner: r.queenSide, pawn: r.pawn as Square, fileWord, expect: r.expect, alone: !!r.alone, movers: (r.alone?.movers ?? []) as Square[] };
}

function endgameKingLesson(c: Chess, fenBefore: string, san: string): SituationLesson | null {
  if (!queensOff(c)) return null;
  // gaps-r4 (3XUh57mV8a8#78/#82): the move itself brings a king toward the centre in an ending.
  const mv = ((): ReturnType<Chess['move']> | null => { try { return new Chess(fenBefore).move(san); } catch { return null; } })();
  if (mv && mv.piece === 'k' && !mv.san.startsWith('O-O') && !new Chess(fenBefore).inCheck()
    && pieces(c, mv.color).filter((p) => p.piece !== 'p' && p.piece !== 'k').length <= 3
    && centreDistance(mv.to) < centreDistance(mv.from)) {
    return { id: 'endgame-king', owner: mv.color, king: mv.to as Square, toward: mv.to as Square, checker: null, from: mv.from as Square };
  }
  for (const owner of ['w', 'b'] as const) {
    const foe = other(owner);
    const own = pieces(c, owner);
    if (own.filter((p) => p.piece !== 'p' && p.piece !== 'k').length > 3) continue;
    const k = own.find((p) => p.piece === 'k');
    if (!k || rankOf(k.square) !== backRank(owner)) continue;
    const rooks = pieces(c, foe).filter((p) => p.piece === 'r');
    if (!rooks.length) continue;
    const second = owner === 'w' ? 1 : 6;
    const inCheck = c.turn() === owner && c.inCheck();
    if (!inCheck && !rooks.some((r) => rankOf(r.square) === second)) continue;
    const f = fileOf(k.square);
    const toward = squareOf(f < 3 ? f + 1 : f > 4 ? f - 1 : f, rankOf(k.square) + (owner === 'w' ? 1 : -1));
    if (!toward) continue;
    let checker: PieceAt | null = null;
    if (inCheck) { const a = c.attackers(k.square, foe)[0]; if (a) checker = unitAt(c, a); }
    return { id: 'endgame-king', owner, king: k.square, toward, checker, from: null };
  }
  return null;
}

function rookBesidePasserLesson(c: Chess): SituationLesson | null {
  const fen = c.fen();
  for (const owner of ['w', 'b'] as const) {
    const fwd = owner === 'w' ? 1 : -1;
    for (const pawn of pieces(c, owner).filter((p) => p.piece === 'p')) {
      const rel = owner === 'w' ? rankOf(pawn.square) : 7 - rankOf(pawn.square);
      if (rel < 4 || !isPassedPawnAt(fen, pawn.square, owner)) continue;
      const rook = pieces(c, owner).find((p) => p.piece === 'r' && Math.abs(fileOf(p.square) - fileOf(pawn.square)) === 1 && Math.abs(rankOf(p.square) - rankOf(pawn.square)) <= 1);
      if (!rook) continue;
      const front = squareOf(fileOf(pawn.square), rankOf(pawn.square) + fwd);
      const queening = squareOf(fileOf(pawn.square), owner === 'w' ? 7 : 0);
      if (!front || !queening) continue;
      return { id: 'rook-beside-passer', owner, rook: rook.square, pawn: pawn.square, front, queening };
    }
  }
  return null;
}

// Builder b2, r5 (his "the rook behind the pawn, as in an endgame, is the
// setup; then push", INCk#145): a passed pawn on its fifth rank or further
// with its own rook behind it on its file, nothing between them but its own
// queen or rook (a battery behind the pawn). The pure rook ending is the
// endgame technique's own (endgameTechnique.detectRookBehindPasser), so a
// board of kings, rooks and pawns only is left to it.
function rookBehindPasserLesson(c: Chess): SituationLesson | null {
  const all = [...pieces(c, 'w'), ...pieces(c, 'b')];
  if (all.every((p) => p.piece === 'k' || p.piece === 'r' || p.piece === 'p')) return null;
  for (const owner of ['w', 'b'] as const) {
    const r = rookStandsBehindPasser(c.fen(), owner);
    if (r) return { id: 'rook-behind-passer', owner, rook: r.rook, pawn: r.pawn, queening: r.queening, stacked: r.stacked };
  }
  return null;
}

function queenTradeLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m) return null;
  const owner = m.color;
  let how: 'offer' | 'done' | null = null;
  if (m.captured === 'q' && queensOff(c)) how = 'done';
  else if (m.piece === 'q') {
    const theirQ = pieces(c, other(owner)).find((p) => p.piece === 'q');
    if (theirQ && c.attackers(m.to as Square, other(owner)).includes(theirQ.square) && c.attackers(m.to as Square, owner).length > 0) how = 'offer';
  }
  if (!how) return null;
  const lead = materialBalance(c.fen()) * (owner === 'w' ? 1 : -1);
  const passers = pawnsOf(c.fen(), owner).passed as Square[];
  if (!passers.length && lead < 1) return null;
  return { id: 'queen-trade', owner, how, square: m.to as Square, passers, lead };
}

function fPawnGoneLesson(c: Chess): SituationLesson | null {
  for (const owner of ['w', 'b'] as const) {
    const k = pieces(c, owner).find((p) => p.piece === 'k');
    if (!k || k.square[0] !== 'g' || rankOf(k.square) !== backRank(owner)) continue;
    if (pieces(c, owner).some((p) => p.piece === 'p' && p.square[0] === 'f')) continue;
    const foe = other(owner);
    const hFile = pieces(c, foe).filter((p) => p.square[0] === 'h' && (p.piece === 'r' || p.piece === 'q' || (p.piece === 'p' && (foe === 'w' ? rankOf(p.square) >= 3 : rankOf(p.square) <= 4))));
    // an attack, not an ending: a heavy piece on the h-file, or their queen on the board
    if (!hFile.length || !(hFile.some((p) => p.piece !== 'p') && pieces(c, foe).some((p) => p.piece === 'q'))) continue;
    const escape = `f${owner === 'w' ? 2 : 7}` as Square;
    const at = c.get(escape);
    if (at && at.color === owner) continue;
    return { id: 'f-pawn-gone', owner, king: k.square, escape, hFile };
  }
  return null;
}

/** The checks the mover had (`fenBefore`), each with the squares it leaves the king. */
function kingFlights(fenAfter: string, king: Square): Square[] {
  const n = new Chess(fenAfter);
  return [...new Set(n.moves({ square: king, verbose: true }).map((m) => m.to as Square))];
}

function checkEscapeLesson(fenBefore: string, san: string, c: Chess, mover: Color): SituationLesson | null {
  if (!c.inCheck() || c.isCheckmate()) return null;
  const foe = other(mover);
  const k = pieces(c, foe).find((p) => p.piece === 'k');
  if (!k) return null;
  const rel = foe === 'w' ? rankOf(k.square) : 7 - rankOf(k.square);
  if (rel < 2) return null;
  const a = c.attackers(k.square, mover)[0];
  const checker = a ? unitAt(c, a) : null;
  if (!checker) return null;
  const escapes = kingFlights(c.fen(), k.square);
  // the other checks on the board before: the one that opens the most escape squares
  let worst: { san: string; escapes: Square[] } | null = null;
  const b = new Chess(fenBefore);
  for (const m of b.moves({ verbose: true }).filter((x) => x.san.includes('+') && x.san !== san)) {
    const n = new Chess(fenBefore); n.move(m.san);
    const kn = pieces(n, foe).find((p) => p.piece === 'k');
    if (!kn) continue;
    const e = kingFlights(n.fen(), kn.square).filter((s) => !escapes.includes(s));
    if (e.length && (!worst || e.length > worst.escapes.length)) worst = { san: m.san, escapes: e };
  }
  if (!worst) return null;
  return { id: 'check-escape', owner: mover, checker, king: k.square, escapes, other: worst };
}

function castleKingsideLesson(fenBefore: string, c: Chess, mover: Color): SituationLesson | null {
  const move = Number(fenBefore.split(' ')[5] ?? 99);
  if (move < 3 || move > 15) return null;
  const right = (c.fen().split(' ')[2] ?? '-').includes(mover === 'w' ? 'K' : 'k');
  const kSq = (mover === 'w' ? 'e1' : 'e8') as Square;
  const k = c.get(kSq);
  if (!right || !k || k.type !== 'k' || k.color !== mover) return null;
  const r = mover === 'w' ? '1' : '8';
  const home = (['f', 'g'] as const).map((f) => unitAt(c, `${f}${r}` as Square)).filter((p): p is PieceAt => !!p && (p.piece === 'n' || p.piece === 'b') && c.get(p.square)?.color === mover);
  if (!home.length) {
    if (c.get(`f${r}` as Square) || c.get(`g${r}` as Square)) return null;
    const asMover = sideToMoveAs(c.fen(), mover);
    if (!asMover || !new Chess(asMover).moves().includes('O-O')) return null;
    return { id: 'castle-kingside', owner: mover, stage: 'ready', home: [], king: kSq };
  }
  const out = pieces(c, mover).filter((p) => (p.piece === 'n' || p.piece === 'b') && !MINOR_HOME[mover].includes(p.square));
  if (!out.length) return null;
  return { id: 'castle-kingside', owner: mover, stage: 'develop', home, king: kSq };
}

/** The pawn recapture on `sq` for `side` that doubles or isolates its pawns. */
function damagingPawnTake(fen: string, side: Color, sq: Square): { pawn: Square; damage: 'doubled' | 'isolated' } | null {
  const asSide = sideToMoveAs(fen, side);
  if (!asSide) return null;
  const before = pawnsOf(asSide, side);
  for (const m of new Chess(asSide).moves({ verbose: true }).filter((x) => x.piece === 'p' && x.to === sq && !!x.captured)) {
    const n = new Chess(asSide); n.move(m.san);
    const after = pawnsOf(n.fen(), side);
    if (after.doubledFiles.length > before.doubledFiles.length) return { pawn: m.from as Square, damage: 'doubled' };
    if (after.isolated.length > before.isolated.length) return { pawn: m.from as Square, damage: 'isolated' };
  }
  return null;
}
const RECAPTURE_ORDER: Record<PieceSymbol, number> = { n: 0, b: 1, r: 2, q: 3, k: 4, p: 9 };

function recaptureLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || !m.captured) return null;
  const sq = m.to as Square;
  // the move itself took back with a piece where a pawn would have hurt the structure
  if (m.piece !== 'p') {
    const pawnWay = damagingPawnTake(fenBefore, m.color, sq);
    if (pawnWay) return { id: 'recapture-structure', owner: m.color, done: true, square: sq, piece: { square: m.from as Square, piece: m.piece }, pawn: pawnWay.pawn, damage: pawnWay.damage };
  }
  // the other side now takes back: a pawn would hurt, a piece keeps it
  const foe = other(m.color);
  const pawnWay = damagingPawnTake(c.fen(), foe, sq);
  if (!pawnWay) return null;
  const pieceTakes = c.moves({ verbose: true }).filter((x) => x.to === sq && x.piece !== 'p' && !!x.captured)
    .sort((a, b) => RECAPTURE_ORDER[a.piece] - RECAPTURE_ORDER[b.piece]);
  if (!pieceTakes.length) return null;
  return { id: 'recapture-structure', owner: foe, done: false, square: sq, piece: { square: pieceTakes[0].from as Square, piece: pieceTakes[0].piece }, pawn: pawnWay.pawn, damage: pawnWay.damage };
}

function backwardBlockadeLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || m.piece === 'p' || m.piece === 'k') return null;
  const foe = other(m.color);
  const behind = squareOf(fileOf(m.to), rankOf(m.to) + (foe === 'w' ? -1 : 1));
  if (!behind) return null;
  const p = c.get(behind);
  if (!p || p.type !== 'p' || p.color !== foe) return null;
  if (!findWeakPawns(c.fen(), foe).backward.includes(behind)) return null;
  const attackers = c.attackers(behind, m.color).map((s) => unitAt(c, s)).filter((x): x is PieceAt => !!x);
  const defenders = c.attackers(behind, foe).map((s) => unitAt(c, s)).filter((x): x is PieceAt => !!x);
  return { id: 'backward-blockade', owner: m.color, pawn: behind, blocker: { square: m.to as Square, piece: m.piece }, attackers, defenders };
}


// ── games 16–20 (gaps-r4-lessons) ────────────────────────────────────────────

const ROOK_HOME: Record<Color, Array<{ sq: Square; right: string }>> = { w: [{ sq: 'a1', right: 'Q' }, { sq: 'h1', right: 'K' }], b: [{ sq: 'a8', right: 'q' }, { sq: 'h8', right: 'k' }] };
const QUEEN_HOME: Record<Color, Square> = { w: 'd1', b: 'd8' };

/** The pieces of `color` still on their starting squares: minors at home, the
 *  queen at home (from move 11), a corner rook that can no longer castle. */
function idleOf(c: Chess, color: Color, move: number): PieceAt[] {
  const rights = c.fen().split(' ')[2] ?? '-';
  const is = (s: Square, t: PieceSymbol): boolean => { const p = c.get(s); return !!p && p.type === t && p.color === color; };
  const out: PieceAt[] = [];
  // A minor is at home only on ITS OWN starting square: a knight that came
  // back to f1 has moved (Dj_h #145: "knight on f1 still on its starting square").
  for (const s of MINOR_HOME[color]) { const p = c.get(s); const own = 'bg'.includes(s[0]) ? 'n' : 'b'; if (p && p.color === color && p.type === own) out.push({ square: s, piece: p.type }); }
  if (move > 10 && is(QUEEN_HOME[color], 'q')) out.push({ square: QUEEN_HOME[color], piece: 'q' });
  for (const r of ROOK_HOME[color]) if (is(r.sq, 'r') && !rights.includes(r.right)) out.push({ square: r.sq, piece: 'r' });
  return out;
}

function idlePiecesLessons(fenBefore: string, c: Chess): SituationLesson[] {
  const move = Number(fenBefore.split(' ')[5] ?? 0);
  if (move < 4) return [];
  const idle = { w: idleOf(c, 'w', move), b: idleOf(c, 'b', move) };
  const out: SituationLesson[] = [];
  if (queensOff(c)) {
    // an ending: every piece must work; a rook or minor never moved is idle
    for (const owner of ['w', 'b'] as const) {
      if (idle[owner].length) out.push({ id: 'idle-pieces', owner, stage: 'endgame', idle: idle[owner], theirIdle: idle[other(owner)].length, wing: null, openFile: null });
    }
    return out;
  }
  if (move <= 12) {
    // the opening: the side to move with two or more minors at home
    const owner = c.turn();
    const minorsOf = (col: Color): PieceAt[] => idle[col].filter((p) => p.piece === 'n' || p.piece === 'b');
    const minors = minorsOf(owner);
    // two or more minors at home, and behind the other side's development
    if (move >= 4 && Number(c.fen().split(' ')[5]) >= 5 && minors.length >= 2 && minors.length > minorsOf(other(owner)).length) out.push({ id: 'idle-pieces', owner, stage: 'opening', idle: minors, theirIdle: idle[other(owner)].length, wing: null, openFile: null });
    return out;
  }
  // the middlegame: the side with more pieces never moved, two or more
  const owner: Color = idle.w.length >= idle.b.length ? 'w' : 'b';
  const mine = idle[owner];
  if (mine.length < 2 || mine.length === idle[other(owner)].length) return out;
  // a queen and a corner rook at home is a normal middlegame; a minor never out, or three pieces, is idle
  if (mine.length < 3 && !mine.some((p) => p.piece === 'n' || p.piece === 'b')) return out;
  const qs = mine.every((p) => fileOf(p.square) <= 3); const ks = mine.every((p) => fileOf(p.square) >= 4);
  const wing = mine.length >= 3 ? (qs ? 'queenside' : ks ? 'kingside' : null) : null;
  const allPawns = pieces(c, 'w').concat(pieces(c, 'b')).filter((p) => p.piece === 'p');
  const openFile = (['e', 'd'] as const).find((f) => !allPawns.some((p) => p.square[0] === f)) ?? null;
  // THE KING ON THE OTHER WING: idle pieces on one wing, the king castled on
  // the other, so none of them helps defend it (Danya gold r6, Lkxw #133).
  const king = pieces(c, owner).find((p) => p.piece === 'k');
  const kingAway = king && wing && ((wing === 'queenside' && fileOf(king.square) >= 5) || (wing === 'kingside' && fileOf(king.square) <= 2)) ? king.square : null;
  out.push({ id: 'idle-pieces', owner, stage: 'middlegame', idle: mine, theirIdle: idle[other(owner)].length, wing, openFile: openFile ? `${openFile}-file` : null, kingAway });
  return out;
}

function kingBlockadeLesson(c: Chess, san = ''): SituationLesson | null {
  const fen = c.fen();
  for (const owner of ['w', 'b'] as const) {
    const foe = other(owner);
    const k = pieces(c, owner).find((p) => p.piece === 'k');
    if (!k) continue;
    // the pawn's side still has a queen or a rook: a pure pawn ending is the king's job
    if (!pieces(c, foe).some((p) => p.piece === 'q' || p.piece === 'r')) continue;
    const pawnSq = squareOf(fileOf(k.square), rankOf(k.square) + (foe === 'w' ? -1 : 1));
    if (!pawnSq) continue;
    const p = c.get(pawnSq);
    if (!p || p.type !== 'p' || p.color !== foe || !isPassedPawnAt(fen, pawnSq, foe)) continue;
    // The move just played checks the blockader and every answer is a king
    // move: the check drives it off the square in front of the pawn.
    const driven = san && c.turn() === owner && c.inCheck() && c.moves({ verbose: true }).every((m) => m.piece === 'k');
    return { id: 'king-blockade', owner, king: k.square, pawn: pawnSq, ...(driven ? { drivenBy: san } : {}) };
  }
  return null;
}

function weakKingTacticsLesson(c: Chess): SituationLesson | null {
  if (c.isGameOver() || c.inCheck()) return null;
  const attacker = c.turn(); const owner = other(attacker);
  if (!pieces(c, attacker).some((p) => p.piece === 'q')) return null;
  const ks = kingShield(c, owner);
  // a castled king (off the d/e files) with at most one pawn in front of it
  if (!ks || ks.pawns > 1 || 'de'.includes(ks.king[0])) return null;
  const captures = [...new Set(c.moves({ verbose: true }).filter((m) => !!m.captured).map((m) => m.san))];
  if (!captures.length) return null;
  return { id: 'weak-king-tactics', owner, king: ks.king, shield: ks.squares, captures };
}

function kingPawnPushLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || m.piece !== 'p' || m.captured) return null;
  const k = pieces(c, m.color).find((p) => p.piece === 'k');
  if (!k || rankOf(k.square) !== backRank(m.color)) return null;
  const kf = fileOf(k.square);
  const wing = kf >= 6 ? 'fgh' : kf <= 2 ? 'abc' : null;
  if (!wing || !wing.includes(m.to[0])) return null;
  const foe = other(m.color);
  if (!pieces(c, foe).some((p) => p.piece === 'q')) return null;
  const zone = kingZone(c, m.color);
  const attackers = pieces(c, foe).filter((p) => p.piece !== 'p' && p.piece !== 'k' && [...zone].some((s) => c.attackers(s as Square, foe).includes(p.square)));
  if (attackers.length > 1) return null;
  // the king keeps two pawns in front of it: a bare king is another lesson (weak-king)
  const ks = kingShield(c, m.color);
  if (!ks || ks.pawns < 2) return null;
  return { id: 'king-pawn-push', owner: m.color, king: k.square, pawn: m.to as Square, attackers };
}

function kingCentreOpenFileLessons(c: Chess): SituationLesson[] {
  const out: SituationLesson[] = [];
  const allPawns = pieces(c, 'w').concat(pieces(c, 'b')).filter((p) => p.piece === 'p');
  const files = ['d', 'e'].filter((f) => !allPawns.some((p) => p.square[0] === f));
  if (!files.length) return out;
  for (const owner of ['w', 'b'] as const) {
    const home = (owner === 'w' ? 'e1' : 'e8') as Square;
    const k = c.get(home);
    if (!k || k.type !== 'k' || k.color !== owner) continue;
    const foe = other(owner);
    const heavies = pieces(c, foe).filter((p) => (p.piece === 'r' || p.piece === 'q') && files.includes(p.square[0]));
    if (!pieces(c, foe).some((p) => p.piece === 'q')) continue;
    out.push({ id: 'king-centre-open-file', owner, king: home, files: files.map((f) => `${f}-file`), heavies });
  }
  return out;
}

function oppositeCastlingLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const kingOf = (col: Color): Square | null => pieces(c, col).find((p) => p.piece === 'k')?.square ?? null;
  const shortCastled = (col: Color): boolean => { const k = kingOf(col); return !!k && rankOf(k) === backRank(col) && fileOf(k) >= 6; };
  // the move castles long against a king castled short
  if (san.startsWith('O-O-O')) {
    const mover = other(c.turn());
    if (shortCastled(other(mover))) return { id: 'opposite-castling', short: other(mover), king: kingOf(other(mover))!, long: kingOf(mover)!, done: true };
    return null;
  }
  void fenBefore;
  for (const s of ['w', 'b'] as const) {
    if (!shortCastled(s)) continue;
    const o = other(s);
    const home = (o === 'w' ? 'e1' : 'e8') as Square;
    const k = c.get(home);
    if (!k || k.type !== 'k' || k.color !== o) continue;
    const asO = sideToMoveAs(c.fen(), o);
    if (!asO || !new Chess(asO).moves().includes('O-O-O')) continue;
    return { id: 'opposite-castling', short: s, king: kingOf(s)!, long: home, done: false };
  }
  return null;
}

const CENTRE: Square[] = ['d4', 'e4', 'd5', 'e5'];

function centreKnightLesson(c: Chess): SituationLesson | null {
  if (c.isGameOver()) return null;
  const owner = c.turn(); const foe = other(owner);
  for (const kn of pieces(c, owner).filter((p) => p.piece === 'n' && CENTRE.includes(p.square))) {
    for (const m of c.moves({ square: kn.square, verbose: true })) {
      if (m.captured) continue;
      const n = new Chess(c.fen()); n.move(m.san);
      const to = m.to as Square;
      const hit = n.attackers(to, foe);
      if (hit.some((s) => n.get(s)?.type === 'p')) continue;
      if (hit.length && n.attackers(to, owner).length === 0) continue;
      // what the knight on its new square attacks: king, queen, rooks, loose pieces
      const targets: PieceAt[] = [];
      for (const p of pieces(n, foe)) {
        if (p.piece === 'p') continue;
        if (!n.attackers(p.square, owner).includes(to)) continue;
        const valuable = p.piece === 'k' || p.piece === 'q' || p.piece === 'r';
        if (valuable || n.attackers(p.square, foe).length === 0) targets.push(p);
      }
      if (targets.length >= 2 && targets.filter((t) => t.piece !== 'k').length >= 1) return { id: 'centre-knight', owner, knight: kn.square, to, targets };
    }
  }
  return null;
}

const colourOf = (s: string): 'light' | 'dark' => ((fileOf(s) + rankOf(s)) % 2 === 0 ? 'dark' : 'light');

function bishopMoves(c: Chess, sq: Square, color: Color): Square[] {
  const a = sideToMoveAs(c.fen(), color);
  if (!a) return [];
  return [...new Set(new Chess(a).moves({ square: sq, verbose: true }).map((m) => m.to as Square))];
}
/** The own pawns standing on a bishop's diagonals, next to it. */
function ownPawnBlocks(c: Chess, sq: Square, color: Color): Square[] {
  const out: Square[] = [];
  for (const [df, dr] of DIAGS) {
    for (let i = 1; i <= 2; i += 1) {
      const s = squareOf(fileOf(sq) + df * i, rankOf(sq) + dr * i);
      const p = s ? c.get(s) : null;
      if (!s || !p) continue;
      if (p.type === 'p' && p.color === color) out.push(s);
      break;
    }
  }
  return out;
}

function bishopNoRivalLesson(c: Chess): SituationLesson | null {
  if (queensOff(c)) return null;
  const owner = c.turn(); const foe = other(owner);
  const theirs = pieces(c, foe).filter((p) => p.piece === 'b').map((p) => colourOf(p.square));
  for (const b of pieces(c, owner).filter((p) => p.piece === 'b')) {
    const colour = colourOf(b.square);
    if (theirs.includes(colour)) continue;
    const blockers = ownPawnBlocks(c, b.square, owner);
    const now = bishopMoves(c, b.square, owner);
    if (!blockers.length || now.length > 4) continue;
    // the squares where the bishop would see more than it does now
    const squares = now.filter((to) => {
      const a = sideToMoveAs(c.fen(), owner);
      if (!a) return false;
      const n = new Chess(a);
      try { n.move({ from: b.square, to }); } catch { return false; }
      return bishopMoves(n, to, owner).length > now.length;
    });
    return { id: 'bishop-no-rival', owner, bishop: b.square, colour, blockers, squares };
  }
  return null;
}

function recaptureTowardCentreLesson(fenBefore: string, san: string): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || m.piece !== 'p' || !m.captured) return null;
  const others = new Chess(fenBefore).moves({ verbose: true }).filter((x) => x.piece === 'p' && x.to === m.to && x.from !== m.from);
  // the move's pawn steps toward the centre files; another pawn could have taken stepping away from them
  if (!(Math.abs(fileOf(m.to) - 3.5) < Math.abs(fileOf(m.from) - 3.5))) return null;
  const away = others.find((x) => Math.abs(fileOf(x.to) - 3.5) > Math.abs(fileOf(x.from) - 3.5));
  if (!away) return null;
  return { id: 'recapture-toward-centre', owner: m.color, square: m.to as Square, from: m.from as Square, other: away.from as Square };
}

function bishopMobilityLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  if (!queensOff(c)) return null;
  const m = new Chess(fenBefore).move(san);
  if (!m || m.piece !== 'b') return null;
  const foe = other(m.color);
  const mine = pieces(c, m.color).filter((p) => p.piece === 'b'); const theirs = pieces(c, foe).filter((p) => p.piece === 'b');
  if (mine.length !== 1 || theirs.length !== 1) return null;
  const a = bishopMoves(c, mine[0].square, m.color).length; const b = bishopMoves(c, theirs[0].square, foe).length;
  if (a - b < 4) return null;
  return { id: 'bishop-mobility', owner: m.color, bishop: mine[0].square, other: theirs[0].square, blockers: ownPawnBlocks(c, theirs[0].square, foe) };
}


// ── games 21–25 (gaps-r5-lessons) ────────────────────────────────────────────

/** A piece guarded only by its king: the side to move (the other side) has a
 *  check after which every legal answer leaves the piece on its square,
 *  unguarded and still attacked (the check itself is not simply taken). */
function kingLoneDefenderLesson(c: Chess): SituationLesson | null {
  if (c.isGameOver() || c.inCheck()) return null;
  const foe = c.turn(); const owner = other(foe);
  const king = pieces(c, owner).find((p) => p.piece === 'k');
  if (!king) return null;
  const kingOnly = new Set<string>(kingOnlyGuards(c, owner));
  for (const p of pieces(c, owner)) {
    if (p.piece === 'k' || p.piece === 'p' || !kingOnly.has(p.square)) continue;
    const attackers = c.attackers(p.square, foe).map((s) => unitAt(c, s)).filter((x): x is PieceAt => !!x);
    if (!attackers.length) continue;
    for (const m of c.moves({ verbose: true })) {
      if (!m.san.includes('+') || m.san.includes('#') || m.to === p.square) continue;
      const n = new Chess(c.fen()); n.move(m.san);
      const replies = n.moves({ verbose: true });
      if (!replies.length) continue;
      const holds = replies.every((r) => {
        if (r.to === m.to) return false; // the check is taken
        const a = new Chess(n.fen()); a.move(r.san);
        const q = a.get(p.square);
        if (!q || q.color !== owner) return false;
        return a.attackers(p.square, owner).length === 0 && a.attackers(p.square, foe).length > 0;
      });
      if (holds) return { id: 'king-lone-defender', owner, piece: p, king: king.square, attackers, check: m.san };
    }
  }
  return null;
}

/** Both queens hit, on the board the move was played from: the side to move's
 *  queen moves with check to a square where it cannot be won. */
function queensHitCheckLesson(fenBefore: string, san: string): SituationLesson | null {
  const b = new Chess(fenBefore);
  if (b.inCheck()) return null;
  const owner = b.turn(); const foe = other(owner);
  const q = pieces(b, owner).find((p) => p.piece === 'q'); const tq = pieces(b, foe).find((p) => p.piece === 'q');
  if (!q || !tq) return null;
  const cheapest = (sq: Square, by: Color): PieceAt | null => b.attackers(sq, by).map((s) => unitAt(b, s)).filter((x): x is PieceAt => !!x)
    .sort((x, y) => MATERIAL_VALUE[x.piece] - MATERIAL_VALUE[y.piece])[0] ?? null;
  const hitBy = cheapest(q.square, foe); const theirHitBy = cheapest(tq.square, owner);
  if (!hitBy || !theirHitBy || hitBy.piece === 'k' || theirHitBy.piece === 'k') return null;
  if (legalSeeGainFor(fenBefore, q.square, foe) <= 0) return null;
  const checks: string[] = [];
  for (const m of b.moves({ square: q.square, verbose: true })) {
    if (!m.san.includes('+') || m.captured) continue;
    const n = new Chess(fenBefore); n.move(m.san);
    if (legalSeeGainFor(n.fen(), m.to as Square, foe) <= 0) checks.push(m.san);
  }
  if (!checks.length) return null;
  return { id: 'queens-hit-check', owner, queen: q.square, hitBy, theirQueen: tq.square, theirHitBy, checks, played: checks.includes(san) };
}

const HOME_KNIGHT: Record<Color, Square[]> = { w: ['b1', 'g1'], b: ['b8', 'g8'] };
/** On the board the move is played from: the other side's rim knight (a/h file
 *  or its first/last rank, off its home squares, not attacked) with one or two
 *  squares it can go to without being lost there — what the mover can restrict. */
function knightShortLesson(fenBefore: string): SituationLesson | null {
  const b = new Chess(fenBefore);
  if (b.isGameOver() || b.inCheck()) return null;
  const mover = b.turn(); const owner = other(mover);
  const asOwner = sideToMoveAs(fenBefore, owner);
  if (!asOwner) return null;
  for (const kn of pieces(b, owner).filter((p) => p.piece === 'n')) {
    const f = kn.square[0]; const r = kn.square[1];
    if (!(f === 'a' || f === 'h' || r === '1' || r === '8') || HOME_KNIGHT[owner].includes(kn.square)) continue;
    if (b.attackers(kn.square, mover).length > 0) continue;
    const safe = safeSquaresOf(asOwner, kn.square, { quiet: true }) ?? [];
    if (safe.length < 1 || safe.length > 2) continue;
    const centre = (s: Square): number => Math.abs(fileOf(s) - 3.5) + Math.abs(rankOf(s) - 3.5);
    const key = [...safe].sort((x, y) => centre(x) - centre(y))[0];
    return { id: 'knight-short-of-squares', owner, knight: kn.square, squares: safe, key };
  }
  return null;
}

/** The moved unit (not the king) attacked by two or more, guarded by exactly
 *  one, and the exchange on its square wins it. */
function outnumberedLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || m.piece === 'k' || c.inCheck()) return null;
  const owner = m.color; const foe = other(owner); const sq = m.to as Square;
  const units = (by: Color): PieceAt[] => c.attackers(sq, by).map((s) => unitAt(c, s)).filter((x): x is PieceAt => !!x);
  const attackers = units(foe); const defenders = units(owner);
  if (attackers.length < 2 || defenders.length !== 1) return null;
  if (legalSeeGainFor(c.fen(), sq, foe) <= 0) return null;
  return { id: 'outnumbered', owner, unit: { square: sq, piece: m.promotion ?? m.piece }, attackers, defender: defenders[0] };
}

/** A minor of the mover's standing in the other side's half (on their
 *  fourth rank) with no guard at all, and the side to move has a
 *  pawn push that hits it and is not lost. */
function minorKickLesson(c: Chess): SituationLesson | null {
  if (c.isGameOver() || c.inCheck()) return null;
  const side = c.turn(); const owner = other(side);
  for (const p of pieces(c, owner).filter((x) => x.piece === 'n' || x.piece === 'b')) {
    const rel = side === 'w' ? rankOf(p.square) : 7 - rankOf(p.square);
    if (rel !== 3) continue;
    // no guard at all: a loose minor in their half (a guarded bishop pin on g4/b4 is a normal opening piece)
    if (c.attackers(p.square, owner).length > 0) continue;
    if (c.attackers(p.square, side).some((s) => c.get(s)?.type === 'p')) continue; // already hit: another lesson
    for (const mv of c.moves({ verbose: true })) {
      if (mv.piece !== 'p' || mv.captured || mv.promotion) continue;
      const n = new Chess(c.fen()); n.move(mv.san);
      if (!n.attackers(p.square, side).includes(mv.to as Square)) continue;
      if (legalSeeGainFor(n.fen(), mv.to as Square, owner) > 0) continue;
      return { id: 'minor-kick', owner, minor: p, push: mv.san, pawn: mv.to as Square };
    }
  }
  return null;
}

/** A gambit on the board: in the opening, queens on, one side a pawn or two
 *  down with every piece even (the settled count, as pawn-up-simple reads it),
 *  and that side not behind in development (its minors at home no more than
 *  the other side's). The pawn was paid for time. */
function gambitLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const move = Number(c.fen().split(' ')[5] ?? 99);
  if (move > 12) return null;
  if (!pieces(c, 'w').some((p) => p.piece === 'q') || !pieces(c, 'b').some((p) => p.piece === 'q')) return null;
  const bal = settledBalance(fenBefore, san, c.fen());
  const pts = Math.abs(bal);
  if (pts < 1 || pts > 2) return null;
  const leader: Color = bal > 0 ? 'w' : 'b'; const g = other(leader);
  // A piece capture that starts a trade (Lkxw 6…Bxf3): the pieces are even on the board before it.
  const mv = new Chess(fenBefore).move(san);
  const counted = mv && mv.captured && mv.captured !== 'p' && materialBalance(c.fen()) !== bal ? new Chess(fenBefore) : c;
  const a = count(counted, leader); const b = count(counted, g);
  if (!(a.q === b.q && a.r === b.r && a.n + a.b === b.n + b.b && a.p > b.p)) return null;
  const home = (col: Color): PieceAt[] => pieces(c, col).filter((p) => (p.piece === 'n' || p.piece === 'b') && MINOR_HOME[col].includes(p.square));
  const leaderHome = home(leader); const gHome = home(g);
  if (gHome.length > leaderHome.length) return null;
  const king = (col: Color): Square | undefined => pieces(c, col).find((p) => p.piece === 'k')?.square;
  const gk = king(g); const lk = king(leader);
  return {
    id: 'gambit', gambiteer: g, pawns: pts, devLead: leaderHome.length - gHome.length, leaderHome,
    gambiteerCastled: !!gk && (gk[0] === 'g' || gk[0] === 'c' || gk[0] === 'b') && rankOf(gk) === backRank(g),
    leaderKingCentre: !!lk && (lk[0] === 'e' || lk[0] === 'd') && rankOf(lk) === backRank(leader),
  };
}

/** The queens are gone early (by move 14) with at least five minors still on
 *  the board: the game has lost most of its sharp play. */
function queensOffEarlyLesson(c: Chess): SituationLesson | null {
  if (!queensOff(c)) return null;
  const move = Number(c.fen().split(' ')[5] ?? 99);
  if (move > 14) return null;
  const minors = [...pieces(c, 'w'), ...pieces(c, 'b')].filter((p) => p.piece === 'n' || p.piece === 'b').length;
  if (minors < 5) return null;
  return { id: 'queens-off-early', move, minors };
}

/** A slow setup against a big centre: moves 4–12, queens on, no pawn
 *  capture on the board for either side; the owner has two pawns on the
 *  d/e/c/f files on its fourth rank and the other side has every pawn still
 *  on its own second or third rank. */
function slowSetupLesson(c: Chess): SituationLesson | null {
  const move = Number(c.fen().split(' ')[5] ?? 99);
  if (move < 4 || move > 12 || queensOff(c)) return null;
  const pawnCaptures = (col: Color): boolean => new Chess(sideToMoveAs(c.fen(), col) ?? c.fen()).moves({ verbose: true }).some((m) => m.piece === 'p' && !!m.captured);
  if (pawnCaptures('w') || pawnCaptures('b')) return null;
  for (const owner of ['w', 'b'] as const) {
    const foe = other(owner);
    const rel = (col: Color, sq: string): number => (col === 'w' ? rankOf(sq) : 7 - rankOf(sq));
    const centre = pieces(c, owner).filter((p) => p.piece === 'p' && 'cdef'.includes(p.square[0]) && rel(owner, p.square) === 3).map((p) => p.square);
    if (centre.length < 2) continue;
    const theirs = pieces(c, foe).filter((p) => p.piece === 'p');
    if (!theirs.length || theirs.some((p) => rel(foe, p.square) > 2)) continue;
    const idle = pieces(c, owner).filter((p) => (p.piece === 'n' || p.piece === 'b') && MINOR_HOME[owner].includes(p.square));
    return { id: 'slow-setup', owner, centre, idle };
  }
  return null;
}

/** Two pawn recaptures on the square the move took on: one stepping toward
 *  the centre files, one stepping away whose leaving opens a file (no pawn of
 *  that side left on it) or frees a bishop standing diagonally behind it. */
function recaptureChoiceLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || !m.captured) return null;
  const owner = c.turn();
  const takes = c.moves({ verbose: true }).filter((x) => x.piece === 'p' && x.to === m.to && !!x.captured);
  const dist = (sq: string): number => Math.abs(fileOf(sq) - 3.5);
  const toward = takes.find((x) => dist(x.to) < dist(x.from));
  const away = takes.find((x) => dist(x.to) > dist(x.from));
  if (!toward || !away) return null;
  const fileLetter = away.from[0];
  const opensFile = pieces(c, owner).some((p) => p.piece === 'p' && p.square[0] === fileLetter && p.square !== away.from) ? null : `${fileLetter}-file`;
  const back = owner === 'w' ? -1 : 1;
  let frees: Square | null = null;
  for (const df of [-1, 1]) {
    const sq = squareOf(fileOf(away.from) + df, rankOf(away.from) + back);
    const p = sq ? c.get(sq) : undefined;
    if (sq && p && p.type === 'b' && p.color === owner) frees = sq;
  }
  if (!opensFile && !frees) return null;
  return { id: 'recapture-choice', owner, square: m.to as Square, toward: toward.san, away: away.san, opensFile, frees };
}

/** The open centre in the opening: queens on, move ≤ 12, at most two pawns
 *  left on the d- and e-files together; the side with more minors still at
 *  home is the one behind. */
function openCentreLesson(c: Chess): SituationLesson | null {
  const move = Number(c.fen().split(' ')[5] ?? 99);
  if (move > 12 || queensOff(c)) return null;
  const centre = [...pieces(c, 'w'), ...pieces(c, 'b')].filter((p) => p.piece === 'p' && (p.square[0] === 'd' || p.square[0] === 'e'));
  if (centre.length > 2) return null;
  const home = (col: Color): PieceAt[] => pieces(c, col).filter((p) => (p.piece === 'n' || p.piece === 'b') && MINOR_HOME[col].includes(p.square));
  const w = home('w'); const b = home('b');
  const behind: Color | null = w.length > b.length ? 'w' : b.length > w.length ? 'b' : null;
  return { id: 'open-centre', move, behind, behindHome: behind === 'w' ? w : behind === 'b' ? b : [] };
}

/** Two opposite pieces facing each other along a line both slide on, a queen
 *  among them, with exactly two units between, at least one a piece. */
function standoffLesson(c: Chess): SituationLesson | null {
  // The line is the x-ray reader's latent read (`findXrays({ latent })`): a
  // slider lined up on the other queen through two units, one of them a piece.
  const fen = c.fen();
  for (const col of ['w', 'b'] as const) {
    for (const x of findXrays(fen, col, { latent: true })) {
      if (x.targetPiece !== 'q' || (x.between ?? []).length !== 2) continue;
      const kind = lineKind(x.slider, x.target);
      if (!kind) continue;
      const units = (x.between ?? []).map((sq) => { const p = c.get(sq)!; return { square: sq, piece: p.type, color: p.color }; });
      if (units.every((p) => p.piece === 'p')) continue;
      const sl = { square: x.slider, piece: x.sliderPiece, color: col };
      const tg = { square: x.target, piece: x.targetPiece, color: (col === 'w' ? 'b' : 'w') as Color };
      const [a, b] = col === 'w' ? [sl, tg] : [tg, sl];
      return { id: 'standoff', a, b, between: col === 'w' ? units : [...units].reverse(), line: kind };
    }
  }
  return null;
}

/** The mover's knight or bishop lands on a c–f square that an enemy pawn on a
 *  next file has already gone past, with no enemy pawn left that could ever
 *  attack it: the hole a central pawn push leaves behind. */
function squareBehindPushLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || (m.piece !== 'n' && m.piece !== 'b')) return null;
  const to = m.to as Square;
  if (!'cdef'.includes(to[0])) return null;
  const foe = other(m.color);
  const fwd = (col: Color, sq: string): number => (col === 'w' ? rankOf(sq) : 7 - rankOf(sq));
  // No enemy pawn can ever attack the square: the one test (`outpost.noPawnCanChallenge`).
  if (!noPawnCanChallenge(c, to, m.color)) return null;
  const adj = pieces(c, foe).filter((p) => p.piece === 'p' && Math.abs(fileOf(p.square) - fileOf(to)) === 1);
  const past = adj.find((p) => 'cdef'.includes(p.square[0]) && fwd(foe, p.square) >= fwd(foe, to));
  if (!past) return null;
  return { id: 'square-behind-push', owner: m.color, piece: { square: to, piece: m.piece }, pawn: past.square };
}

/** A rook, knight or bishop joins a queen that already bears on the enemy
 *  king's squares: after the move it hits a square around that king (or the
 *  king), which it did not from its old square. */
function joinAttackLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const b = new Chess(fenBefore); const m = b.move(san);
  if (!m || !['r', 'n', 'b'].includes(m.piece)) return null;
  const owner = m.color; const foe = other(owner);
  const zone = [...kingZone(c, foe)] as Square[];
  const king = pieces(c, foe).find((p) => p.piece === 'k')?.square;
  const queen = pieces(c, owner).find((p) => p.piece === 'q');
  if (!king || !queen) return null;
  if (!zone.some((sq) => c.attackers(sq, owner).includes(queen.square))) return null;
  const now = zone.filter((sq) => c.attackers(sq, owner).includes(m.to as Square));
  if (!now.length) return null;
  const before = new Chess(fenBefore);
  const zoneBefore = [...kingZone(before, foe)] as Square[];
  if (zoneBefore.some((sq) => before.attackers(sq, owner).includes(m.from as Square))) return null;
  return { id: 'join-attack', owner, piece: { square: m.to as Square, piece: m.piece }, queen: queen.square, king, check: c.inCheck() };
}

// ── games 31–34 principles (lessons-none-r7, Builder A, 2026-12-09) ──

const relRank = (c: Color, sq: string): number => (c === 'w' ? rankOf(sq) : 7 - rankOf(sq));
const boardFor = (fen: string, side: Color): Chess | null => { const f = sideToMoveAs(fen, side); if (!f) return null; try { return new Chess(f); } catch { return null; } };

/** Knights before bishops (moves 3–8, queens on): a knight move while both
 *  bishops sit at home and one of them could have come out (kept), or a
 *  bishop leaving home while the knight of its wing is still home and free to
 *  move (broken). */
function knightsFirstLesson(fenBefore: string, san: string): SituationLesson | null {
  const before = new Chess(fenBefore);
  const move = Number(fenBefore.split(' ')[5] ?? 99);
  if (move < 3 || move > 8 || queensOff(before)) return null;
  const owner = before.turn();
  const moves = before.moves({ verbose: true });
  const m = new Chess(fenBefore).move(san);
  if (!m) return null;
  const hr = owner === 'w' ? '1' : '8';
  const bishopsHome = (['c', 'f'] as const).map((f) => `${f}${hr}` as Square).filter((sq) => { const p = before.get(sq); return !!p && p.type === 'b' && p.color === owner; });
  if (m.piece === 'n') {
    if (bishopsHome.length < 2 || !moves.some((x) => x.piece === 'b' && bishopsHome.includes(x.from as Square))) return null;
    return { id: 'knights-first', event: 'kept', owner, piece: { square: m.to as Square, piece: 'n' }, knight: null };
  }
  if (m.piece === 'b' && bishopsHome.includes(m.from as Square)) {
    const kSq = `${m.from[0] === 'c' ? 'b' : 'g'}${hr}` as Square;
    const kp = before.get(kSq);
    if (!kp || kp.type !== 'n' || kp.color !== owner || !moves.some((x) => x.from === kSq)) return null;
    return { id: 'knights-first', event: 'broken', owner, piece: { square: m.to as Square, piece: 'b' }, knight: kSq };
  }
  return null;
}

/** Squares a queen on `sq` reaches on `c` (stopping at the first unit). */
function queenReach(c: Chess, sq: Square): number {
  let n = 0;
  for (const [df, dr] of [...DIAGS, [1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
    for (let f = fileOf(sq) + df, r = rankOf(sq) + dr; ; f += df, r += dr) {
      const t = squareOf(f, r); if (!t) break;
      n += 1; if (c.get(t)) break;
    }
  }
  return n;
}

/** A quiet queen move (no capture, no check) to the mover's first two ranks,
 *  both queens on, from where it still reaches seven squares or more: the
 *  queen in a supporting role. */
function queenSupportLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || m.piece !== 'q' || m.captured || c.inCheck()) return null;
  if (!pieces(c, other(m.color)).some((p) => p.piece === 'q')) return null;
  if (relRank(m.color, m.to) > 1) return null;
  const reach = queenReach(c, m.to as Square);
  if (reach < 7) return null;
  return { id: 'queen-support', event: 'kept', owner: m.color, queen: m.to as Square, from: m.from as Square, reach };
}

/** A square next to a king hit by the enemy queen and guarded by nothing of
 *  that king's side but its queen (and the king itself). */
function loneQueenGuard(c: Chess, owner: Color): { queen: Square; square: Square; hitBy: Square } | null {
  const foe = other(owner);
  const king = pieces(c, owner).find((p) => p.piece === 'k')?.square;
  const queen = pieces(c, owner).find((p) => p.piece === 'q')?.square;
  const theirQ = pieces(c, foe).find((p) => p.piece === 'q')?.square;
  if (!king || !queen || !theirQ) return null;
  for (const z of kingZone(c, owner)) {
    if (z === king) continue;
    const occ = c.get(z as Square);
    if (occ && occ.color === foe) continue;
    if (!c.attackers(z as Square, foe).includes(theirQ)) continue;
    const guards = c.attackers(z as Square, owner).filter((s) => s !== king);
    if (guards.length === 1 && guards[0] === queen) return { queen, square: z as Square, hitBy: theirQ };
  }
  return null;
}
/** The king of `owner` guards a piece of its own that the other side hits;
 *  the piece holds by the count now, the king has a move that leaves it, and
 *  every such move loses the piece. */
export function kingHoldsPiece(fen: string, owner: Color): { king: Square; unit: Square; piece: PieceSymbol; hitBy: Square; hitter: PieceSymbol } | null {
  const foe = other(owner);
  const mine = sideToMoveAs(fen, owner); const theirs = sideToMoveAs(fen, foe);
  if (!mine || !theirs) return null;
  const c = new Chess(mine);
  if (c.inCheck()) return null;
  const king = pieces(c, owner).find((p) => p.piece === 'k')?.square;
  if (!king) return null;
  const near = (a: string, b: string): boolean => Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b[1]))) === 1;
  for (const u of pieces(c, owner)) {
    if (u.piece === 'k' || u.piece === 'p' || !near(king, u.square)) continue;
    const hitters = c.attackers(u.square, foe);
    if (hitters.length === 0) continue;
    if (legalSeeGainFor(theirs, u.square, foe) > 0) continue;
    const away = c.moves({ square: king, verbose: true }).filter((m) => !near(m.to, u.square) && m.to !== u.square);
    if (away.length === 0) continue;
    const allLose = away.every((m) => { const d = new Chess(mine); d.move(m); return !d.isGameOver() && legalSeeGainFor(d.fen(), u.square, foe) > 0; });
    if (!allLose) continue;
    const hitBy = hitters[0];
    const h = c.get(hitBy);
    if (!h) continue;
    return { king, unit: u.square, piece: u.piece, hitBy, hitter: h.type };
  }
  return null;
}
function kingGuardLesson(fenBefore: string, c: Chess): SituationLesson | null {
  // New on the board after the move first; else the standing one the mover faced.
  for (const owner of ['w', 'b'] as Color[]) {
    const now = kingHoldsPiece(c.fen(), owner);
    if (now && !kingHoldsPiece(fenBefore, owner)) return { id: 'king-guard', owner, ...now };
  }
  const mover = new Chess(fenBefore).turn();
  const then = kingHoldsPiece(fenBefore, mover);
  return then ? { id: 'king-guard', owner: mover, ...then } : null;
}
function queenDefenderLesson(fenBefore: string, c: Chess): SituationLesson | null {
  const before = new Chess(fenBefore);
  for (const owner of ['w', 'b'] as Color[]) {
    const now = loneQueenGuard(c, owner);
    if (now && !loneQueenGuard(before, owner)) return { id: 'queen-defender', event: 'begins', owner, ...now };
  }
  for (const owner of ['w', 'b'] as Color[]) {
    const then = loneQueenGuard(before, owner);
    if (then) return { id: 'queen-defender', event: 'stands', owner, ...then };
  }
  return null;
}

/** An attack in order: the enemy king castled (off the d/e files, on its back
 *  rank) with at most one pawn on the six squares in front; the moved rook,
 *  knight or bishop newly attacks an enemy piece that guards one of the king's
 *  squares (or those six) — take on the guards first. */
function attackOrderLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const before = new Chess(fenBefore);
  const m = new Chess(fenBefore).move(san);
  if (!m || !['r', 'n', 'b'].includes(m.piece) || c.inCheck()) return null;
  const owner = m.color; const foe = other(owner);
  const shield = kingShield(c, foe);
  if (!shield || relRank(foe, shield.king) !== 0 || 'de'.includes(shield.king[0]) || shield.pawns > 1) return null;
  const zone = new Set<string>([...kingZone(c, foe), ...shield.squares]);
  const guards = pieces(c, foe).filter((p) => !['p', 'k'].includes(p.piece) && [...zone].some((z) => c.attackers(z as Square, foe).includes(p.square)));
  const hit = guards.find((g) => c.attackers(g.square, owner).includes(m.to as Square) && !before.attackers(g.square, owner).includes(m.from as Square));
  if (!hit) return null;
  return { id: 'attack-order', event: 'kept', owner, piece: { square: m.to as Square, piece: m.piece }, king: shield.king, attackers: [hit] };
}

/** Pawn breaks for the side to move on `c`: a quiet push of a c–f pawn after
 *  which it hits an enemy pawn or stands where one hits it, one per file. */
function pawnBreaks(c: Chess): Array<{ san: string; file: string; hits: Square[] }> {
  const side = c.turn(); const foe = other(side);
  const out: Array<{ san: string; file: string; hits: Square[] }> = [];
  for (const x of c.moves({ verbose: true })) {
    if (x.piece !== 'p' || x.captured || !'cdef'.includes(x.from[0]) || out.some((o) => o.file === x.from[0])) continue;
    const dir = side === 'w' ? 1 : -1;
    // Pawns hit each other both ways: an enemy pawn diagonally in front of the pushed one.
    const hits = [-1, 1].map((df) => squareOf(fileOf(x.to) + df, rankOf(x.to) + dir)).filter((t): t is Square => {
      const q = t ? c.get(t) : undefined;
      return !!q && q.type === 'p' && q.color === foe;
    });
    if (hits.length) out.push({ san: x.san, file: x.from[0], hits });
  }
  return out;
}
const hasPawnContact = (c: Chess): boolean => {
  for (const p of [...pieces(c, 'w')]) {
    if (p.piece !== 'p' || !'bcdefg'.includes(p.square[0])) continue;
    for (const df of [-1, 1]) { const t = squareOf(fileOf(p.square) + df, rankOf(p.square) + 1); const q = t ? c.get(t) : undefined; if (q && q.type === 'p' && q.color === 'b') return true; }
  }
  return false;
};

/** Queens on, moves 4–15, no pawn yet touches an enemy pawn: the side to move
 *  has breaks on two files or more (begins when the move gave them), or on
 *  three files or more already (stands), or the move played one break while another was there (kept). */
function breakChoiceLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const before = new Chess(fenBefore);
  const move = Number(fenBefore.split(' ')[5] ?? 99);
  if (move < 4 || move > 15 || queensOff(before) || hasPawnContact(before)) return null;
  const mover = before.turn();
  const mine = pawnBreaks(before);
  const m = new Chess(fenBefore).move(san);
  if (!m) return null;
  const played = mine.find((b) => b.san === m.san);
  if (played && mine.some((b) => b.file !== played.file)) {
    const rest = mine.filter((b) => b !== played);
    // THE PAWN EVERY BREAK STRIKES AT: when the breaks share a target, the
    // plan is to bring them one after the other at that pawn (Danya gold r4,
    // 3nyx #324: …c6, then …e6, both at d5).
    const target = played.hits.find((h) => rest.length > 0 && rest.every((b) => b.hits.includes(h))) ?? null;
    return { id: 'break-choice', event: 'kept', owner: mover, breaks: rest.map((b) => b.san), played: played.san, target };
  }
  if (hasPawnContact(c)) return null;
  const theirs = pawnBreaks(c);
  if (theirs.length < 2) return null;
  const was = boardFor(fenBefore, c.turn());
  const had = was ? pawnBreaks(was).length : 0;
  // A choice that was already there is said only when it is wide (three files or more).
  if (had >= 2 && theirs.length < 3) return null;
  return { id: 'break-choice', event: had >= 2 ? 'stands' : 'begins', owner: c.turn(), breaks: theirs.map((b) => b.san), played: null };
}

/** Move ≤ 12, queens on: a side whose king is still home has an a- or b-pawn
 *  in the other half and a minor still at home. */
function flankPawnsEarlyLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const move = Number(c.fen().split(' ')[5] ?? 99);
  if (move > 12 || queensOff(c)) return null;
  const m = new Chess(fenBefore).move(san);
  for (const owner of ['w', 'b'] as Color[]) {
    const king = pieces(c, owner).find((p) => p.piece === 'k')?.square;
    if (!king || king !== (owner === 'w' ? 'e1' : 'e8')) continue;
    const pawn = pieces(c, owner).find((p) => p.piece === 'p' && 'ab'.includes(p.square[0]) && relRank(owner, p.square) >= 4);
    if (!pawn) continue;
    const home = pieces(c, owner).filter((p) => (p.piece === 'n' || p.piece === 'b') && MINOR_HOME[owner].includes(p.square));
    if (!home.length) continue;
    const pushed = !!m && m.color === owner && m.piece === 'p' && m.to === pawn.square;
    return { id: 'flank-pawns-early', event: pushed ? 'broken' : 'stands', owner, pawn: pawn.square, king, home };
  }
  return null;
}

/** A king still on e1/e8, queens on, move ≤ 20; the other side, not behind in
 *  development, has a pawn capture that leaves its file (d or e) with no pawns
 *  at all: a file opened against a king in the middle. */
/** The exchange up with no file for the rooks: no file without pawns, and each file free of the owner's own
 *  pawns ends on an enemy pawn that a pawn guards. */
function exchangeNoFilesLesson(c: Chess): SituationLesson | null {
  for (const owner of ['w', 'b'] as Color[]) {
    const foe = other(owner);
    const a = count(c, owner); const b = count(c, foe);
    if (a.r - b.r !== 1 || (b.n + b.b) - (a.n + a.b) !== 1 || a.q !== b.q) continue;
    const mine = pieces(c, owner).filter((p) => p.piece === 'p'); const theirs = pieces(c, foe).filter((p) => p.piece === 'p');
    const ends: Array<{ file: string; pawn: Square }> = [];
    let dead = true;
    for (const f of 'abcdefgh') {
      const own = mine.filter((p) => p.square[0] === f); const opp = theirs.filter((p) => p.square[0] === f);
      if (own.length) continue;
      if (!opp.length) { dead = false; break; }
      // the pawn a rook of the owner's coming up the file meets first
      const first = [...opp].sort((x, y) => (owner === 'w' ? Number(x.square[1]) - Number(y.square[1]) : Number(y.square[1]) - Number(x.square[1])))[0];
      const guarded = c.attackers(first.square, foe).some((s) => c.get(s)?.type === 'p');
      if (!guarded) { dead = false; break; }
      ends.push({ file: f, pawn: first.square });
    }
    if (!dead) continue;
    let outpost: { square: Square; pawn: Square; there: boolean } | undefined;
    const asFoe = c.turn() === foe ? c : (() => { try { const f = c.fen().split(' '); f[1] = foe; f[3] = '-'; return new Chess(f.join(' ')); } catch { return null; } })();
    for (const n of pieces(c, foe).filter((p) => p.piece === 'n')) {
      const reach: Array<{ sq: Square; there: boolean }> = [{ sq: n.square, there: true }, ...(asFoe ? asFoe.moves({ square: n.square, verbose: true }).filter((m) => !m.captured).map((m) => ({ sq: m.to, there: false })) : [])];
      for (const r of reach) {
        if (relRank(foe, r.sq) < 4 || !noPawnCanChallenge(c, r.sq, foe)) continue;
        const pawn = c.attackers(r.sq, foe).find((x) => c.get(x)?.type === 'p');
        if (!pawn) continue;
        if (!outpost || (r.there && !outpost.there)) outpost = { square: r.sq, pawn, there: r.there };
      }
    }
    return { id: 'exchange-no-files', owner, ends, ...(outpost ? { outpost } : {}) };
  }
  return null;
}

function openFileAtKingLesson(c: Chess): SituationLesson | null {
  const move = Number(c.fen().split(' ')[5] ?? 99);
  if (move > 20 || queensOff(c)) return null;
  const home = (col: Color): number => pieces(c, col).filter((p) => (p.piece === 'n' || p.piece === 'b') && MINOR_HOME[col].includes(p.square)).length;
  for (const owner of [c.turn(), other(c.turn())] as Color[]) {
    const foe = other(owner);
    const king = pieces(c, foe).find((p) => p.piece === 'k')?.square;
    if (!king || king !== (foe === 'w' ? 'e1' : 'e8') || home(owner) > home(foe)) continue;
    const b = boardFor(c.fen(), owner);
    if (!b) continue;
    for (const x of b.moves({ verbose: true })) {
      if (x.piece !== 'p' || !x.captured || !'de'.includes(x.from[0]) || x.flags.includes('e')) continue;
      const f = x.from[0];
      const left = [...pieces(c, 'w'), ...pieces(c, 'b')].filter((p) => p.piece === 'p' && p.square[0] === f && p.square !== x.from);
      if (left.length) continue;
      return { id: 'open-file-at-king', event: 'begins', owner, capture: x.san, file: `${f}-file`, king };
    }
  }
  return null;
}

/** The moved pawn lands, beside its own castled king (back rank, off the d/e
 *  files, the pawn's file within one of the king's, its own first three
 *  ranks), on a square an enemy bishop sees. */
function bishopStaresLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const m = new Chess(fenBefore).move(san);
  if (!m || m.piece !== 'p') return null;
  const owner = m.color; const foe = other(owner);
  const king = pieces(c, owner).find((p) => p.piece === 'k')?.square;
  if (!king || relRank(owner, king) !== 0 || 'de'.includes(king[0])) return null;
  if (Math.abs(fileOf(m.to) - fileOf(king)) > 1 || relRank(owner, m.to) > 2) return null;
  const bishop = c.attackers(m.to as Square, foe).find((s) => c.get(s)?.type === 'b');
  if (!bishop) return null;
  return { id: 'bishop-stares', event: 'begins', owner, pawn: m.to as Square, bishop, king };
}

/** Enemy pieces (not pawns, not the king) bearing on a king's squares or the
 *  six in front of it. */
function kingAttackers(c: Chess, owner: Color): PieceAt[] {
  const foe = other(owner);
  const shield = kingShield(c, owner);
  const zone = new Set<string>([...kingZone(c, owner), ...(shield ? shield.squares : [])]);
  return pieces(c, foe).filter((p) => !['p', 'k'].includes(p.piece) && [...zone].some((z) => c.attackers(z as Square, foe).includes(p.square)));
}
/** A king with at most one pawn on the six squares in front, and two or more
 *  enemy pieces, the queen among them, bearing on its squares: new with this
 *  move (begins), or standing when that king's side just moved (stands). */
function dangerSourcesLesson(fenBefore: string, c: Chess, san = ''): SituationLesson | null {
  const before = new Chess(fenBefore);
  let mv: ReturnType<Chess['move']> | null = null;
  try { mv = san ? new Chess(fenBefore).move(san) : null; } catch { mv = null; }
  for (const owner of [c.turn(), other(c.turn())] as Color[]) {
    const shield = kingShield(c, owner);
    if (!shield || shield.pawns > 1) continue;
    const att = kingAttackers(c, owner);
    if (att.length < 2 || !att.some((p) => p.piece === 'q')) continue;
    const was = kingAttackers(before, owner);
    const wasOn = was.length >= 2 && was.some((p) => p.piece === 'q');
    // Standing danger is said to the side that just had to choose under it.
    if (wasOn && owner !== before.turn()) continue;
    // A ROOK LIFT: the attacking side's rook moved along its own third rank
    // and now stands among the attackers.
    const third = owner === 'w' ? '6' : '3';
    const lift = mv && mv.piece === 'r' && mv.color !== owner && mv.from[1] === third && mv.to[1] === third && att.some((p) => p.square === mv.to) ? { from: mv.from as Square, to: mv.to as Square } : null;
    return { id: 'danger-sources', event: wasOn ? 'stands' : 'begins', owner, king: shield.king, attackers: att.sort((a, b) => MATERIAL_VALUE[b.piece] - MATERIAL_VALUE[a.piece]), ...(lift ? { lift } : {}) };
  }
  return null;
}

/** A d3 (…d6) setup behind an e4 (…e5) pawn, queens on: the d-pawn goes on
 *  (kept), or by move 8 it stands with the push legal (stands, either side). */
function d3ThenD4Lesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  if (queensOff(c)) return null;
  const m = new Chess(fenBefore).move(san);
  const sq = (col: Color, r: number): Square => `d${col === 'w' ? r : 9 - r}` as Square;
  const eSq = (col: Color): Square => (col === 'w' ? 'e4' : 'e5');
  const own = (b: Chess, s: Square, col: Color): boolean => { const p = b.get(s); return !!p && p.type === 'p' && p.color === col; };
  if (m && m.piece === 'p' && m.from === sq(m.color, 3) && m.to === sq(m.color, 4) && own(c, eSq(m.color), m.color)) {
    return { id: 'd3-then-d4', event: 'kept', owner: m.color, from: m.from as Square, to: m.to as Square, ePawn: eSq(m.color) };
  }
  if (Number(c.fen().split(' ')[5] ?? 99) > 8) return null;
  for (const owner of [c.turn(), other(c.turn())] as Color[]) {
    if (!own(c, sq(owner, 3), owner) || !own(c, eSq(owner), owner)) continue;
    const b = boardFor(c.fen(), owner);
    if (!b || !b.moves({ verbose: true }).some((x) => x.from === sq(owner, 3) && x.to === sq(owner, 4))) continue;
    return { id: 'd3-then-d4', event: 'stands', owner, from: sq(owner, 3), to: sq(owner, 4), ePawn: eSq(owner) };
  }
  return null;
}

// ── games 26–30 (lessons-none-r6, Builder b2, 2026-12-09) ──

const colourOfSq = (sq: string): 0 | 1 => ((fileOf(sq) + rankOf(sq)) % 2) as 0 | 1;
const hasQueen = (c: Chess, col: Color): boolean => pieces(c, col).some((p) => p.piece === 'q');
const fullMove = (c: Chess): number => Number(c.fen().split(' ')[5] ?? 99);

/** One bishop each, on opposite colours. */
function ocbBishops(c: Chess): Square[] | null {
  const w = pieces(c, 'w').filter((p) => p.piece === 'b'); const b = pieces(c, 'b').filter((p) => p.piece === 'b');
  if (w.length !== 1 || b.length !== 1 || colourOfSq(w[0].square) === colourOfSq(b[0].square)) return null;
  return [w[0].square, b[0].square];
}

/** Squares around `foe`'s king that `col`'s pieces (pawns and king aside) hit. */
function zoneHits(c: Chess, col: Color): number {
  const foe = other(col);
  return [...kingZone(c, foe)].filter((sq) => c.attackers(sq as Square, col).some((s) => { const p = c.get(s); return !!p && p.type !== 'p' && p.type !== 'k'; })).length;
}

function ocbAttackLesson(fenBefore: string, c: Chess): SituationLesson | null {
  if (!hasQueen(c, 'w') || !hasQueen(c, 'b')) return null;
  const favouredOf = (x: Chess): Color | null => { const w = zoneHits(x, 'w'); const b = zoneHits(x, 'b'); return w - b >= 2 ? 'w' : b - w >= 2 ? 'b' : null; };
  const now = ocbBishops(c);
  if (now) {
    if (ocbBishops(new Chess(fenBefore))) return null;
    return { id: 'ocb-attack', event: 'begins', capture: null, bishops: now, favoured: favouredOf(c) };
  }
  for (const m of c.moves({ verbose: true })) {
    if (m.piece !== 'b' || (m.captured !== 'n' && m.captured !== 'b')) continue;
    const d = new Chess(c.fen()); d.move(m.san);
    if (d.attackers(m.to as Square, other(m.color)).length) d.remove(m.to as Square);
    const left = ocbBishops(d);
    if (!left) continue;
    return { id: 'ocb-attack', event: 'on-offer', capture: m.san, bishops: left, favoured: favouredOf(c) };
  }
  return null;
}

/** `col`'s pawns with no pawn of their own on a next file. */
function isolatedPawns(c: Chess, col: Color): Square[] {
  const ps = pieces(c, col).filter((p) => p.piece === 'p');
  return ps.filter((p) => !ps.some((q) => Math.abs(fileOf(q.square) - fileOf(p.square)) === 1)).map((p) => p.square);
}

/** Every capture on `square` by the side to move on `x`, with the isolated pawns it leaves that side. */
function recaptureIsolani(x: Chess, square: Square): Array<{ san: string; iso: Square[]; safe: boolean }> {
  const owner = x.turn();
  return x.moves({ verbose: true }).filter((m) => m.to === square && !!m.captured).map((m) => {
    const d = new Chess(x.fen()); d.move(m.san);
    return { san: m.san, iso: isolatedPawns(d, owner), safe: legalSeeGainFor(d.fen(), square, other(owner)) <= 0 };
  });
}

function isolaniPick(opts: Array<{ san: string; iso: Square[]; safe: boolean }>): { clean: { san: string; iso: Square[] }; worst: { san: string; iso: Square[] } } | null {
  if (opts.length < 2) return null;
  const clean = opts.filter((o) => o.safe).sort((a, b) => a.iso.length - b.iso.length)[0];
  const worst = [...opts].sort((a, b) => b.iso.length - a.iso.length)[0];
  if (!clean || worst.iso.length <= clean.iso.length) return null;
  return { clean, worst };
}

function isolaniAvoidLessons(fenBefore: string, san: string, c: Chess): SituationLesson[] {
  const out: SituationLesson[] = [];
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || !m.captured) return out;
  const choice = isolaniPick(recaptureIsolani(c, m.to as Square));
  if (choice) out.push({ id: 'isolani-avoid', event: 'choice', owner: c.turn(), square: m.to as Square, clean: choice.clean.san, isolating: choice.worst.san, isolated: choice.worst.iso.filter((s) => !choice.clean.iso.includes(s)) });
  const before = new Chess(fenBefore);
  const opts = recaptureIsolani(before, m.to as Square);
  const played = opts.find((o) => o.san === m.san);
  const best = opts.filter((o) => o.safe).sort((a, b) => a.iso.length - b.iso.length)[0];
  if (played && best && played.iso.length > best.iso.length) out.push({ id: 'isolani-avoid', event: 'made', owner: m.color, square: m.to as Square, clean: best.san, isolating: m.san, isolated: played.iso.filter((s) => !best.iso.includes(s)) });
  return out;
}

/** The c3 (c6) knight's jump to a4 (a5): legal, safe there, hitting a piece, their a-pawn still home. */
function rimJump(x: Chess, owner: Color): { san: string; knight: Square; to: Square; hits: PieceAt[]; aPawn: Square } | null {
  const knight = (owner === 'w' ? 'c3' : 'c6') as Square; const to = (owner === 'w' ? 'a4' : 'a5') as Square;
  const aPawn = (owner === 'w' ? 'a7' : 'a2') as Square;
  const kp = x.get(knight); const ap = x.get(aPawn);
  if (!kp || kp.type !== 'n' || kp.color !== owner || !ap || ap.type !== 'p' || ap.color !== other(owner)) return null;
  const asOwner = new Chess(sideToMoveAs(x.fen(), owner) ?? x.fen());
  const mv = asOwner.moves({ verbose: true }).find((m) => m.from === knight && m.to === to);
  if (!mv) return null;
  const d = new Chess(asOwner.fen()); d.move(mv.san);
  if (legalSeeGainFor(d.fen(), to, other(owner)) > 0) return null;
  const hits: PieceAt[] = [];
  for (const sq of ['b2', 'c3', 'c5', 'b6', 'b7', 'c4', 'c6', 'b3'] as Square[]) {
    const p = d.get(sq);
    if (p && p.color !== owner && p.type !== 'p' && p.type !== 'k' && d.attackers(sq, owner).includes(to)) hits.push({ square: sq, piece: p.type });
  }
  if (!hits.length) return null;
  return { san: mv.san, knight, to, hits, aPawn };
}

function rimKnightLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m) return null;
  if (m.piece === 'n') {
    const j = rimJump(new Chess(fenBefore), m.color);
    if (j && j.to === m.to && j.knight === m.from) return { id: 'rim-knight-theme', event: 'played', owner: m.color, knight: j.knight, to: j.to, hits: j.hits, aPawn: j.aPawn };
  }
  if (c.inCheck()) return null;
  const j = rimJump(c, c.turn());
  return j ? { id: 'rim-knight-theme', event: 'available', owner: c.turn(), knight: j.knight, to: j.to, hits: j.hits, aPawn: j.aPawn } : null;
}

/** `owner` may push its h-pawn to its fourth rank against `foe`'s fianchetto, its king not castled short. */
function hPushOnFianchetto(x: Chess, owner: Color): { from: Square; push: Square; bishop: Square; gPawn: Square } | null {
  if (!hasQueen(x, owner) || !hasQueen(x, other(owner))) return null;
  const foe = other(owner);
  const bishop = (foe === 'b' ? 'g7' : 'g2') as Square; const gPawn = (foe === 'b' ? 'g6' : 'g3') as Square;
  const bp = x.get(bishop); const gp = x.get(gPawn);
  if (!bp || bp.type !== 'b' || bp.color !== foe || !gp || gp.type !== 'p' || gp.color !== foe) return null;
  const k = pieces(x, owner).find((p) => p.piece === 'k');
  if (!k || 'fgh'.includes(k.square[0])) return null;
  const push = (owner === 'w' ? 'h4' : 'h5') as Square;
  const asOwner = new Chess(sideToMoveAs(x.fen(), owner) ?? x.fen());
  const mv = asOwner.moves({ verbose: true }).find((m) => m.piece === 'p' && m.to === push && m.from[0] === 'h');
  return mv ? { from: mv.from as Square, push, bishop, gPawn } : null;
}

function hPawnFianchettoLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m) return null;
  if (m.piece === 'p' && m.from[0] === 'h') {
    const h = hPushOnFianchetto(new Chess(fenBefore), m.color);
    if (h && h.push === m.to) return { id: 'h-pawn-fianchetto', event: 'played', owner: m.color, ...h };
  }
  if (c.inCheck()) return null;
  const h = hPushOnFianchetto(c, c.turn());
  return h ? { id: 'h-pawn-fianchetto', event: 'available', owner: c.turn(), ...h } : null;
}

/** The king's-knight pin geometry of `owner`: home g1/g8, f3/f6, the queen d1/d8 behind e2/e7, the pin square g4/g5. */
function pinGeo(owner: Color): { home: Square; knight: Square; queen: Square; between: Square; pinSquare: Square } {
  return owner === 'w'
    ? { home: 'g1', knight: 'f3', queen: 'd1', between: 'e2', pinSquare: 'g4' }
    : { home: 'g8', knight: 'f6', queen: 'd8', between: 'e7', pinSquare: 'g5' };
}

/** On `x` with the knight on f3 (f6), queen d1 (d8), e2 (e7) empty: the bishop move of `foe` to g4 (g5) that pins it, safe there. */
function pinMove(x: Chess, owner: Color): { san: string; from: Square } | null {
  const g = pinGeo(owner); const foe = other(owner);
  const kn = x.get(g.knight as Square); const q = x.get(g.queen as Square);
  if (!kn || kn.type !== 'n' || kn.color !== owner || !q || q.type !== 'q' || q.color !== owner || x.get(g.between as Square)) return null;
  const asFoe = new Chess(sideToMoveAs(x.fen(), foe) ?? x.fen());
  const mv = asFoe.moves({ verbose: true }).find((m) => m.piece === 'b' && m.to === g.pinSquare);
  if (!mv) return null;
  const d = new Chess(asFoe.fen()); d.move(mv.san);
  if (legalSeeGainFor(d.fen(), g.pinSquare as Square, owner) > 0) return null;
  return { san: mv.san, from: mv.from as Square };
}

/** A bishop still on its starting square (the wait is for a bishop that has come out and not yet committed). */
const bishopHome = (sq: string): boolean => ['c1', 'f1', 'c8', 'f8'].includes(sq);

function knightPinWaitLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || fullMove(c) > 15 || !hasQueen(c, 'w') || !hasQueen(c, 'b')) return null;
  // pin: the move is their bishop landing on g4 (g5) pinning the knight to the queen.
  if (m.piece === 'b') {
    const owner = other(m.color); const g = pinGeo(owner);
    if (m.to === g.pinSquare) {
      const p = pinMove(new Chess(fenBefore), owner);
      if (p && p.from === m.from) {
        const home = (m.color === 'b' ? ['c8', 'f8'] : ['c1', 'f1']).includes(m.from);
        return { id: 'knight-pin-wait', event: 'pin', owner, home: g.home as Square, knight: g.knight as Square, queen: g.queen as Square, bishop: m.to as Square, pinSquare: g.pinSquare as Square, secondMove: !home };
      }
    }
  }
  // allows: the move is Ng1-f3 (Ng8-f6) and their bishop can now pin it.
  if (m.piece === 'n') {
    const g = pinGeo(m.color);
    if (m.from === g.home && m.to === g.knight) {
      const p = pinMove(c, m.color);
      if (p && !bishopHome(p.from)) return { id: 'knight-pin-wait', event: 'allows', owner: m.color, home: g.home as Square, knight: g.knight as Square, queen: g.queen as Square, bishop: p.from, pinSquare: g.pinSquare as Square, secondMove: false };
      return null;
    }
  }
  // wait: the side to move still has the knight home and Nf3 (Nf6) would allow the pin.
  if (c.inCheck()) return null;
  const owner = c.turn(); const g = pinGeo(owner);
  const kn = c.get(g.home as Square);
  if (!kn || kn.type !== 'n' || kn.color !== owner) return null;
  const nf = c.moves({ verbose: true }).find((x) => x.from === g.home && x.to === g.knight);
  if (!nf) return null;
  const d = new Chess(c.fen()); d.move(nf.san);
  const p = pinMove(d, owner);
  return p && !bishopHome(p.from) ? { id: 'knight-pin-wait', event: 'wait', owner, home: g.home as Square, knight: g.knight as Square, queen: g.queen as Square, bishop: p.from, pinSquare: g.pinSquare as Square, secondMove: false } : null;
}

/** The side to move's bishop on c8 (c1) still home, the e-pawn home, the d-pawn gone from d7 (d2) and the
 *  other bishop home: the e-pawn step it will need shuts the bishop in. */
function bishopBeforePawnLesson(c: Chess): SituationLesson | null {
  // The read is preparedOrder's (`bishopBeforeChain`), the before-the-fact
  // half of its outside-the-chain read; the lesson words it.
  const x = bishopBeforeChain(c);
  return x ? { id: 'bishop-before-pawn', event: 'home', ...x } : null;
}

function queenTradeDefenceLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m) return null;
  const owner = m.color; const foe = other(owner);
  let event: 'offer' | 'done' | null = null;
  if (m.captured === 'q' && queensOff(c)) event = 'done';
  else if (m.piece === 'q') {
    const theirQ = pieces(c, foe).find((p) => p.piece === 'q');
    if (theirQ && c.attackers(m.to as Square, foe).includes(theirQ.square) && c.attackers(m.to as Square, owner).length > 0) event = 'offer';
  }
  if (!event) return null;
  const before = new Chess(fenBefore);
  const zone = [...kingZone(before, owner)] as Square[];
  const attackers = pieces(before, foe).filter((p) => p.piece !== 'p' && p.piece !== 'k' && zone.some((sq) => before.attackers(sq, foe).includes(p.square)));
  const down = -materialBalance(c.fen()) * (owner === 'w' ? 1 : -1);
  const reason: 'king' | 'down' | null = attackers.length >= 2 ? 'king' : down >= 1 ? 'down' : null;
  if (!reason) return null;
  return { id: 'queen-trade-defence', event, owner, square: m.to as Square, reason, attackers: reason === 'king' ? attackers : [], down: Math.max(0, down) };
}

function mirrorOpeningLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || m.color !== 'b' || fullMove(c) > 4) return null;
  for (let f = 0; f < 8; f += 1) for (let r = 0; r < 8; r += 1) {
    const a = c.get(squareOf(f, r)!); const b = c.get(squareOf(f, 7 - r)!);
    if (!a && !b) continue;
    if (!a || !b || a.type !== b.type || a.color === b.color) return null;
  }
  return { id: 'mirror-opening', event: 'mirror', move: m.san };
}

function fPawnEarlyLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || m.piece !== 'p' || m.from[0] !== 'f' || m.captured || fullMove(pre) > 10) return null;
  const owner = m.color;
  const [from, to, knight, king, g6, h5] = (owner === 'b' ? ['f7', 'f6', 'g8', 'e8', 'g6', 'h5'] : ['f2', 'f3', 'g1', 'e1', 'g3', 'h4']) as Square[];
  if (m.from !== from || m.to !== to || !hasQueen(c, other(owner))) return null;
  const kn = c.get(knight); const kg = c.get(king);
  if (!kn || kn.type !== 'n' || kn.color !== owner || !kg || kg.type !== 'k' || kg.color !== owner) return null;
  return { id: 'f-pawn-early', event: 'played', owner, pawn: to, knight, king, diagonal: !c.get(g6) && !c.get(h5) };
}

/** The side to move's discovered checks, grouped by the masking piece. */
/** The side to move's discovered checks, two or more moves each: the one
 *  reader, `kingSiege.loadedDiscoveries`. */
function discoveredChecks(x: Chess): Array<{ mask: PieceAt; checker: PieceAt; moves: string[] }> {
  return loadedDiscoveries(x.fen(), x.turn()).filter((d) => d.checks.length >= 2)
    .map((d) => ({ mask: { square: d.blocker.square as Square, piece: d.blocker.piece }, checker: { square: d.slider.square as Square, piece: d.slider.piece }, moves: d.checks }));
}

/** The other side's queen, when none of these discovering moves takes a piece or lands hitting it. */
function queenAwayFrom(x: Chess, moves: readonly string[]): Square | null {
  const q = pieces(x, other(x.turn())).find((p) => p.piece === 'q');
  if (!q) return null;
  for (const san of moves) {
    const d = new Chess(x.fen()); const m = d.move(san);
    if (!m || (m.captured && m.captured !== 'p')) return null;
    if (d.attackers(q.square, m.color).includes(m.to as Square)) return null;
  }
  return q.square;
}

function discoveredChecksLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m) return null;
  const was = discoveredChecks(new Chess(fenBefore)).find((g) => g.mask.square === m.from && g.moves.includes(m.san));
  if (was) return { id: 'discovered-checks', event: 'played', owner: m.color, mask: was.mask, checker: was.checker, moves: was.moves, queenAway: queenAwayFrom(new Chess(fenBefore), was.moves), tail: null };
  if (c.inCheck()) return null;
  const now = discoveredChecks(c)[0];
  return now ? { id: 'discovered-checks', event: 'available', owner: c.turn(), mask: now.mask, checker: now.checker, moves: now.moves, queenAway: queenAwayFrom(c, now.moves), tail: m.color !== c.turn() && c.attackers(now.checker.square, m.color).includes(m.to as Square) ? m.san : null } : null;
}

/** A pawn beside the other king, guarded by the king alone and hit by the side to move's rook or bishop: the
 *  quiet queen moves after which taking it would be mate. */
function mateSquareLesson(c: Chess): SituationLesson | null {
  if (c.inCheck()) return null;
  const owner = c.turn(); const foe = other(owner);
  const king = pieces(c, foe).find((p) => p.piece === 'k');
  const queen = pieces(c, owner).find((p) => p.piece === 'q');
  if (!king || !queen) return null;
  for (const sq of kingZone(c, foe)) {
    const p = c.get(sq as Square);
    if (!p || p.type !== 'p' || p.color !== foe) continue;
    const guards = c.attackers(sq as Square, foe);
    if (guards.length !== 1 || guards[0] !== king.square) continue;
    const lineSq = c.attackers(sq as Square, owner).find((s) => { const q = c.get(s); return !!q && (q.type === 'r' || q.type === 'b'); });
    if (!lineSq) continue;
    const squares: Square[] = []; const safe: Square[] = [];
    for (const m of c.moves({ verbose: true })) {
      if (m.piece !== 'q' || m.captured) continue;
      const d = new Chess(c.fen()); d.move(m.san);
      if (d.inCheck()) continue;
      const pass = sideToMoveAs(d.fen(), owner);
      if (!pass) continue;
      const e = new Chess(pass);
      const take = e.moves({ verbose: true }).find((x) => x.from === m.to && x.to === sq);
      if (!take) continue;
      e.move(take.san);
      if (!e.isCheckmate()) continue;
      squares.push(m.to as Square);
      if (legalSeeGainFor(d.fen(), m.to as Square, foe) <= 0) safe.push(m.to as Square);
    }
    if (!squares.length) continue;
    return { id: 'mate-square', event: 'target', owner, target: sq as Square, king: king.square, line: { square: lineSq, piece: c.get(lineSq)!.type }, squares, safe };
  }
  return null;
}

// ── games 31–34 board ideas (work-b29) ──

/** The side to move (`defender`) faces a mate in one from the other side:
 *  the answers that stop every mate in one, and whether there are none
 *  (unstoppable) or every one gives up the queen (only-queen). A check given
 *  back counts as an answer (it is never called unstoppable on a guess). */
function mateDefenceRead(fen: string, depth = 1, inCheckToo = false): { mate: string; mateOn: Square; stops: string[]; delays: Array<{ move: string; answer: string }>; kind: 'unstoppable' | 'only-queen' } | null {
  const c = new Chess(fen);
  if ((c.inCheck() && !inCheckToo) || c.isGameOver()) return null;
  const defender = c.turn();
  // in check (the mate route's check): the mate is whatever follows a reply
  const t = c.inCheck() ? { moves: [] as Array<{ san: string; to: string }> } : mateThreatsAgainst(fen, defender);
  if (!c.inCheck() && !t.moves.length) return null;
  const replies = c.moves({ verbose: true });
  if (!replies.length) return null;
  const stops: string[] = []; const delays: Array<{ move: string; answer: string }> = []; let queenless = true;
  for (const r of replies) {
    c.move(r.san);
    const mm = c.moves({ verbose: true }).find((x) => x.san.endsWith('#'));
    if (mm && !t.moves.length) t.moves.push({ san: mm.san, from: mm.from, to: mm.to });
    const mates = !!mm;
    if (!mates) {
      // the queen is given up: after the answer the attacker takes it, with a
      // lesser piece or where nothing of the defender's takes back
      const q = pieces(c, defender).find((p) => p.piece === 'q');
      // (the answer itself puts or keeps the queen there: a queen move)
      const lost = r.piece === 'q' && (!q || c.moves({ verbose: true }).some((x) => x.to === q.square && x.captured === 'q' && (x.piece !== 'q' || c.attackers(q.square, defender).length === 0)));
      // an answer that only delays: the attacker takes or checks and the same
      // question stands again (no answer, or only the queen)
      let delayedBy: string | null = null;
      if (!lost && depth > 0) {
        for (const a of c.moves({ verbose: true })) {
          if (!a.captured && !a.san.endsWith('+')) continue;
          c.move(a.san);
          const again = c.inCheck() ? null : mateDefenceRead(c.fen(), depth - 1);
          c.undo();
          if (again) { delayedBy = a.san; break; }
        }
      }
      if (delayedBy) delays.push({ move: r.san, answer: delayedBy });
      else { stops.push(r.san); if (!lost) queenless = false; }
    }
    c.undo();
  }
  // in check with no mate after any answer: the check's own toll (only the
  // queen meets it) is the read, with no mate named
  const mate = t.moves[0] ?? (c.inCheck() ? { san: '', to: c.board().flat().find((u) => u?.type === 'k' && u.color === defender)!.square } : null);
  if (!mate || (!t.moves.length && stops.length === 0)) return null;
  if (stops.length === 0) return { mate: mate.san, mateOn: mate.to as Square, stops, delays, kind: 'unstoppable' };
  if (queenless && stops.length <= 3 && pieces(c, defender).some((p) => p.piece === 'q')) return { mate: mate.san, mateOn: mate.to as Square, stops, delays, kind: 'only-queen' };
  return null;
}

function mateDefenceLesson(c: Chess, mover: Color): SituationLesson | null {
  if (c.isGameOver()) return null;
  const now = mateDefenceRead(c.fen());
  if (now) return { id: 'mate-defence', event: now.kind, owner: mover, mate: now.mate, mateOn: now.mateOn, stops: now.stops, delays: now.delays, via: null, kind: now.kind };
  // two plies: the side to move has a capture or check that leaves the other
  // side facing it (and no mate in one of its own already)
  if (c.inCheck()) return null;
  const owner = c.turn();
  const cands = c.moves({ verbose: true });
  if (cands.some((m) => m.san.endsWith('#'))) return null;
  for (const m of cands) {
    if (!m.captured && !m.san.endsWith('+')) continue;
    const d = new Chess(c.fen()); d.move(m.san);
    if (d.inCheck()) continue;
    if (!mateThreatsAgainst(d.fen(), d.turn()).moves.length) continue;
    const r = mateDefenceRead(d.fen());
    if (r) return { id: 'mate-defence', event: 'coming', owner, mate: r.mate, mateOn: r.mateOn, stops: r.stops, delays: r.delays, via: m.san, kind: r.kind };
  }
  return null;
}

/** The side to move's queen hits a square beside the other king that only
 *  that king guards; a bishop, rook or queen of its own aims at the same
 *  square through exactly one of its own pieces. Taken away (the blocker
 *  off the board, the same side to move), the queen takes there with mate. */
function blockedBatteryLesson(c: Chess): SituationLesson | null {
  if (c.inCheck()) return null;
  const owner = c.turn(); const foe = other(owner);
  const king = pieces(c, foe).find((p) => p.piece === 'k');
  const queen = pieces(c, owner).find((p) => p.piece === 'q');
  if (!king || !queen) return null;
  for (const sq of kingZone(c, foe)) {
    if (sq === king.square) continue;
    const x = sq as Square;
    const p = c.get(x);
    if (p && p.color === owner) continue;
    const guards = c.attackers(x, foe);
    if (guards.length !== 1 || guards[0] !== king.square) continue;
    if (!c.attackers(x, owner).includes(queen.square)) continue;
    for (const [df, dr] of [...DIAGS, [1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
      const diag = df !== 0 && dr !== 0;
      let blocker: PieceAt | null = null; let line: PieceAt | null = null;
      for (let f = fileOf(x) + df, r = rankOf(x) + dr, s = squareOf(f, r); s; f += df, r += dr, s = squareOf(f, r)) {
        const u = c.get(s);
        if (!u) continue;
        if (u.color !== owner || u.type === 'k') break;
        if (!blocker) { if (s === queen.square) break; blocker = { square: s, piece: u.type }; continue; }
        const slides = diag ? u.type === 'b' || u.type === 'q' : u.type === 'r' || u.type === 'q';
        if (slides && s !== queen.square) line = { square: s, piece: u.type };
        break;
      }
      if (!blocker || !line || blocker.piece === 'p') continue;
      const e = new Chess(c.fen());
      e.remove(blocker.square);
      let mated = false; let mate = '';
      try {
        const take = e.moves({ verbose: true }).find((m) => m.from === queen.square && m.to === x);
        if (take) { e.move(take.san); mated = e.isCheckmate(); mate = take.san.replace(/[+#]$/, '') + '#'; }
      } catch { mated = false; }
      if (!mated) continue;
      // already mate without moving it: not this lesson
      const now = c.moves({ verbose: true }).find((m) => m.from === queen.square && m.to === x);
      if (now && now.san.endsWith('#')) continue;
      const leaves = c.moves({ verbose: true }).filter((m) => m.from === blocker!.square && m.san.endsWith('+')).map((m) => m.san);
      return { id: 'blocked-battery', event: 'available', owner, queen: queen.square, target: x, king: king.square, line, blocker, mate, leaves };
    }
  }
  return null;
}

/** The last piece next to an exposed king, newly attacked by the move. */
function lastDefenderLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || m.piece === 'k') return null;
  const owner = m.color; const foe = other(owner);
  // exposed: off its first two ranks (no cover in front at all), or at most
  // one own pawn on the six squares in front
  const kp = pieces(c, foe).find((p) => p.piece === 'k');
  if (!kp) return null;
  const shield = kingShield(c, foe);
  if (shield && shield.pawns > 1) return null;
  const k = kp.square;
  const near = pieces(c, foe).filter((p) => p.piece !== 'p' && p.piece !== 'k' && Math.max(Math.abs(fileOf(p.square) - fileOf(k)), Math.abs(rankOf(p.square) - rankOf(k))) === 1);
  if (near.length !== 1) return null;
  const d = near[0];
  if (!c.attackers(d.square, owner).includes(m.to as Square)) return null;
  const before = new Chess(fenBefore);
  if (before.get(d.square)?.type === d.piece && before.attackers(d.square, owner).includes(m.from as Square)) return null;
  return { id: 'last-defender', event: 'hit', owner, king: k, defender: d, by: { square: m.to as Square, piece: m.piece } };
}

/** A pawn of the mover hits a pawn in front of the other king; taking it with
 *  that pawn leaves the cover with fewer pawns. */
function breakShieldLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || m.piece !== 'p' || c.inCheck()) return null;
  const owner = m.color; const foe = other(owner);
  const shield = kingShield(c, foe);
  if (!shield || shield.pawns < 2) return null;
  for (const x of c.moves({ verbose: true })) {
    if (x.piece !== 'p' || x.to !== m.to || !shield.squares.includes(x.from as Square)) continue;
    const d = new Chess(c.fen()); d.move(x.san);
    const after = kingShield(d, foe);
    if (!after || after.pawns >= shield.pawns) continue;
    if (shield.squares.includes(x.to as Square)) continue;
    return { id: 'break-shield', event: 'offer', owner, pawn: m.to as Square, target: x.from as Square, take: x.san, king: shield.king };
  }
  return null;
}

/** A pawn push met by a pawn capture and a pawn recapture that leaves the
 *  queens on one open line, queen able to take queen. */
function breakQueenTradeLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || m.piece !== 'p' || m.captured || c.inCheck()) return null;
  const owner = m.color;
  for (const x of c.moves({ verbose: true })) {
    if (x.piece !== 'p' || x.to !== m.to) continue;
    const d = new Chess(c.fen()); d.move(x.san);
    for (const y of d.moves({ verbose: true })) {
      if (y.piece !== 'p' || y.to !== x.to) continue;
      const e = new Chess(d.fen()); e.move(y.san);
      const qa = pieces(e, owner).find((p) => p.piece === 'q'); const qb = pieces(e, other(owner)).find((p) => p.piece === 'q');
      if (!qa || !qb) continue;
      const line = lineKind(qa.square, qb.square);
      if (!line) continue;
      if (!e.moves({ verbose: true }).some((z) => z.from === qb.square && z.to === qa.square)) continue;
      return { id: 'break-queen-trade', event: 'allows', owner, take: x.san, retake: y.san, line, queens: [qa.square, qb.square] };
    }
  }
  return null;
}

/** The other side's cheapest capture on `sq`, then the side to move's
 *  captures there: what taking back on the square looks like. */
function retakesAfter(c: Chess, sac: string, sq: Square): { reply: string; retakes: string[] } | null {
  const d = new Chess(c.fen());
  try { if (!d.move(sac)) return null; } catch { return null; }
  const caps = d.moves({ verbose: true }).filter((m) => m.to === sq && m.captured).sort((a, b) => (MATERIAL_VALUE[a.piece] ?? 9) - (MATERIAL_VALUE[b.piece] ?? 9));
  if (!caps.length) return null;
  d.move(caps[0].san);
  return { reply: caps[0].san, retakes: d.moves({ verbose: true }).filter((m) => m.to === sq && m.captured).map((m) => m.san) };
}

/** A piece sacrifice on a cover pawn that nothing backs up yet, and the quiet
 *  moves that would back it up. */
function prepareSacLesson(c: Chess): SituationLesson | null {
  if (c.inCheck()) return null;
  const owner = c.turn(); const foe = other(owner);
  const shield = kingShield(c, foe);
  if (!shield) return null;
  for (const t of c.moves({ verbose: true })) {
    if ((t.piece !== 'n' && t.piece !== 'b') || t.captured !== 'p' || !shield.squares.includes(t.to as Square)) continue;
    const now = retakesAfter(c, t.san, t.to as Square);
    if (!now || now.retakes.length) continue;
    // the piece is really given: they take it and nothing takes back
    const byPiece: Array<{ san: string; retake: string; piece: PieceAt }> = [];
    for (const p of c.moves({ verbose: true })) {
      if (p.captured || p.san.endsWith('+') || p.from === t.from || p.piece === 'k') continue;
      const d = new Chess(c.fen()); d.move(p.san);
      const pass = sideToMoveAs(d.fen(), owner);
      if (!pass) continue;
      const e = new Chess(pass);
      if (e.inCheck()) continue;
      const later = retakesAfter(e, t.san, t.to as Square);
      if (!later || !later.retakes.length || later.reply !== now.reply) continue;
      const by = later.retakes.find((x) => { try { const m = new Chess(pass); m.move(t.san); m.move(later.reply); const mv = m.move(x); return !!mv && mv.from === p.to; } catch { return false; } });
      if (!by) continue;
      byPiece.push({ san: p.san, retake: by, piece: { square: p.to as Square, piece: p.piece } });
    }
    if (!byPiece.length) continue;
    // one piece is named: the queen when it can come in, its moves listed
    const kind = byPiece.some((x) => x.piece.piece === 'q') ? 'q' : byPiece[0].piece.piece;
    const same = byPiece.filter((x) => x.piece.piece === kind);
    return { id: 'prepare-sac', event: 'prepare', owner, sac: t.san, square: t.to as Square, reply: now.reply, prepare: same.slice(0, 3).map((x) => x.san), retake: same[0].retake, piece: same[0].piece, king: shield.king };
  }
  return null;
}

/** The moved unit lures a guard of the king's squares away. */
function decoyLesson(fenBefore: string, san: string, _c: Chess): SituationLesson | null {
  // The read is the deflection's king-zone form (`deflection.decoyToKingZone`).
  const x = decoyToKingZone(fenBefore, san);
  return x ? { id: 'decoy', event: 'offer', ...x } : null;
}

function forcedRecaptureLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || !m.captured || c.inCheck()) return null;
  const owner = m.color; const foe = other(owner);
  const v = MATERIAL_VALUE[m.piece] ?? 0;
  const hits = pieces(c, foe).filter((p) => p.piece !== 'k' && p.piece !== 'p' && c.attackers(p.square, owner).includes(m.to as Square)
    && ((MATERIAL_VALUE[p.piece] ?? 0) > v || c.attackers(p.square, foe).length === 0));
  if (!hits.length) return null;
  const ways = c.moves({ verbose: true }).filter((x) => x.to === m.to && x.captured).map((x) => x.san);
  if (!ways.length || ways.length > 3) return null;
  return { id: 'forced-recapture', event: 'must', owner, capturer: { square: m.to as Square, piece: m.piece }, hits, ways };
}

const HOME_BISHOP: Record<Color, Square[]> = { w: ['c1', 'f1'], b: ['c8', 'f8'] };
function bishopSquares(c: Chess, sq: Square, color: Color): Square[] {
  const out: Square[] = [];
  for (const [df, dr] of DIAGS) for (let f = fileOf(sq) + df, r = rankOf(sq) + dr, s = squareOf(f, r); s; f += df, r += dr, s = squareOf(f, r)) {
    const u = c.get(s);
    if (u) { if (u.color !== color) out.push(s); break; }
    out.push(s);
  }
  return out;
}
function bishopOneSquareLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || m.piece !== 'p') return null;
  const owner = m.color; const b0 = new Chess(fenBefore);
  for (const h of HOME_BISHOP[owner]) {
    const u = c.get(h);
    if (!u || u.type !== 'b' || u.color !== owner) continue;
    const now = bishopSquares(c, h, owner); const was = bishopSquares(b0, h, owner);
    if (now.length === 1 && was.length > 1) return { id: 'bishop-one-square', event: 'made', owner, bishop: h, to: now[0], pawn: m.to as Square };
  }
  return null;
}
function bishopReachLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || m.piece !== 'b') return null;
  const n = bishopSquares(c, m.to as Square, m.color).length;
  return n >= 9 ? { id: 'bishop-reach', event: 'kept', owner: m.color, piece: { square: m.to as Square, piece: 'b' }, count: n } : null;
}
function checkGoneLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || m.piece === 'k') return null;
  const owner = m.color; const foe = other(owner);
  const bF = boardFor(fenBefore, foe); if (!bF || bF.inCheck()) return null;
  if (c.turn() !== foe) return null;
  const was = bF.moves({ verbose: true }).filter((x) => x.san.endsWith('+') && (x.piece === 'q' || x.piece === 'b' || x.piece === 'r') && !x.captured);
  for (const w of was) {
    const now = c.moves({ verbose: true }).find((x) => x.from === w.from && x.to === w.to);
    if (!now || now.san.endsWith('+')) continue;
    // the moved unit stands on the line between the checking square and the king
    const king = pieces(c, owner).find((p) => p.piece === 'k')!.square;
    const line = lineKind(w.to, king); if (!line) continue;
    const df = Math.sign(fileOf(king) - fileOf(w.to)); const dr = Math.sign(rankOf(king) - rankOf(w.to));
    let onLine = false;
    for (let f = fileOf(w.to) + df, r = rankOf(w.to) + dr, s = squareOf(f, r); s && s !== king; f += df, r += dr, s = squareOf(f, r)) if (s === m.to) onLine = true;
    if (!onLine) continue;
    return { id: 'check-gone', event: 'blocked', owner, check: w.san.replace(/\+$/, ''), by: { square: m.to as Square, piece: m.piece }, block: m.to as Square };
  }
  return null;
}
function doublePawnHitLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || m.piece === 'p' || m.piece === 'k') return null;
  const owner = m.color; const foe = other(owner); const b0 = new Chess(fenBefore);
  const king = pieces(c, foe).find((p) => p.piece === 'k')?.square;
  // a queen also hits through its own bishop or rook in front of it (a battery)
  const xray = new Set<string>();
  if (m.piece === 'q') {
    for (const [df, dr] of [...DIAGS, [1, 0], [-1, 0], [0, 1], [0, -1]] as Array<[number, number]>) {
      const diag = df !== 0 && dr !== 0; let through = false;
      for (let f = fileOf(m.to) + df, r = rankOf(m.to) + dr, sq = squareOf(f, r); sq; f += df, r += dr, sq = squareOf(f, r)) {
        const u = c.get(sq); if (!u) continue;
        if (u.color === owner && !through && (diag ? u.type === 'b' : u.type === 'r')) { through = true; continue; }
        if (u.color === foe && u.type === 'p' && through) xray.add(sq);
        break;
      }
    }
  }
  const pawns = pieces(c, foe).filter((p) => p.piece === 'p' && ((c.attackers(p.square, owner).includes(m.to as Square) && !b0.attackers(p.square, owner).includes(m.from as Square)) || xray.has(p.square)))
    .filter((p) => { const g = c.attackers(p.square, foe); return g.length === 0 || (g.length === 1 && g[0] === king) || c.attackers(p.square, owner).length + (xray.has(p.square) ? 1 : 0) >= g.length; }).map((p) => p.square);
  return pawns.length >= 2 ? { id: 'double-pawn-hit', event: 'made', owner, piece: { square: m.to as Square, piece: m.piece }, pawns } : null;
}

/** The other side's threat-to-be, answered by a check that picks the unit up. */
function threatCheckAnswerLesson(fenBefore: string, san: string, c: Chess): SituationLesson | null {
  const pre = new Chess(fenBefore); const m = pre.move(san);
  if (!m || c.inCheck()) return null;
  const threatener = m.color; const answerer = other(threatener);
  const t = boardFor(c.fen(), threatener);
  if (!t || t.inCheck()) return null;
  for (const x of t.moves({ verbose: true })) {
    if (x.captured || x.san.endsWith('+')) continue;
    const d = new Chess(t.fen()); d.move(x.san);
    const hit = pieces(d, answerer).find((p) => p.piece !== 'p' && p.piece !== 'k' && d.attackers(p.square, threatener).includes(x.to as Square)
      && !new Chess(t.fen()).attackers(p.square, threatener).includes(x.from as Square));
    if (!hit) continue;
    for (const ch of d.moves({ verbose: true })) {
      if (!ch.san.endsWith('+') || ch.captured) continue;
      const e = new Chess(d.fen()); e.move(ch.san);
      if (!e.attackers(x.to as Square, answerer).includes(ch.to as Square)) continue;
      if (e.attackers(ch.to as Square, threatener).length > 0) continue;
      // every answer to the check leaves the unit hit and unguarded
      // every answer to the check leaves the unit there and winnable by the
      // legal exchange count (a guard that is pinned does not count)
      const ok = e.moves({ verbose: true }).every((r) => { const f = new Chess(e.fen()); f.move(r.san); const u = f.get(x.to as Square);
        return !!u && u.color === threatener && legalSeeGainFor(f.fen(), x.to as Square, answerer) > 0; });
      if (!ok) continue;
      return { id: 'threat-check-answer', event: 'if', owner: answerer, threat: x.san, hits: hit, answer: ch.san, unit: x.to as Square };
    }
  }
  return null;
}

/** Once a piece of the mover reaches a square, the mate cannot be stopped. */
function mateRouteLesson(c: Chess, mover: Color): SituationLesson | null {
  if (c.inCheck() || c.isGameOver()) return null;
  const pass = boardFor(c.fen(), mover);
  if (!pass || pass.inCheck()) return null;
  for (const m of pass.moves({ verbose: true })) {
    if (m.piece === 'p' || m.piece === 'k' || m.captured) continue;
    const d = new Chess(pass.fen()); d.move(m.san);
    if (d.isCheckmate()) continue;
    if (!d.inCheck() && !mateThreatsAgainst(d.fen(), d.turn()).moves.length) continue;
    const r = mateDefenceRead(d.fen(), 1, true);
    if (r) return { id: 'mate-route', event: 'once', owner: mover, piece: { square: m.from as Square, piece: m.piece }, to: m.to as Square, move: m.san, kind: r.kind, mate: r.mate || null };
  }
  return null;
}

/** Every lesson the board after `san` teaches, in table order. */
/** `history`: the moves from the start to `fenBefore` (empty when unknown) — read only by the lessons that need what came before. */
/** Every unit of `by` that bears on `sq`, batteries behind them counted: the
 *  one count, `positionReadingService.pressureCount({ layered })`. */
function layeredAttackers(c: Chess, sq: Square, by: Color): PieceAt[] {
  const pc = pressureCount(c.fen(), sq, { layered: true });
  if (!pc) return [];
  const squares = by === pc.color ? pc.defenderSquares : pc.attackerSquares;
  return squares.map((s) => unitAt(c, s)).filter((x): x is PieceAt => !!x);
}

function countTakeLesson(fenBefore: string, san: string): SituationLesson | null {
  const pre = new Chess(fenBefore);
  const mover = pre.turn(); const foe = other(mover);
  const m = new Chess(fenBefore).move(san);
  if (!m || !m.captured || m.piece === 'k') return null;
  const sq = m.to as Square;
  const att = layeredAttackers(pre, sq, mover).filter((u) => u.piece !== 'k');
  const def = layeredAttackers(pre, sq, foe);
  if (att.length <= def.length || def.length === 0) return null;
  // the capture itself must come out ahead: what it took, less what their best
  // recapture sequence there nets them (a queen that takes a guarded pawn loses)
  const after = new Chess(fenBefore); after.move(san);
  const net = (MATERIAL_VALUE[m.captured] ?? 0) - Math.max(0, legalSeeGainFor(after.fen(), sq, foe));
  if (net <= 0) return null;
  return { id: 'count-take', event: 'works', owner: mover, square: sq, move: m.san, by: { square: m.from as Square, piece: m.piece }, attackers: att.filter((u) => u.square !== m.from), defenders: def, gainPawns: net };
}

function guardOffLesson(fenBefore: string, san: string): SituationLesson | null {
  let played; try { played = new Chess(fenBefore).move(san); } catch { return null; }
  if (!played) return null;
  const now = guardOffOn(fenBefore, played, 'option');
  if (now) return now;
  // the move played brings the capture (AtNl #148: Ng5, then Nxe6): read on the
  // board after it, the other side passing
  const a = new Chess(fenBefore); a.move(san);
  const pass = sideToMoveAs(a.fen(), played.color);
  return pass ? guardOffOn(pass, null, 'next') : null;
}

function guardOffOn(fenBefore: string, played: { from: string; to: string } | null, event: 'option' | 'next'): SituationLesson | null {
  // The read is guardRemoval's (`guardCaptureOn`); the lesson words it.
  const x = guardCaptureOn(fenBefore, played);
  return x ? { id: 'guard-off', event, ...x } : null;
}

export function situationLessons(fenBefore: string, san: string, history: readonly string[] = []): SituationLesson[] {
  let c: Chess;
  try { c = new Chess(fenBefore); if (!c.move(san)) return []; } catch { return []; }
  const mover = other(c.turn());
  const out: SituationLesson[] = [];
  const add = (l: SituationLesson | null): void => { if (l) out.push(l); };
  const guard = <T>(f: () => T): T | null => { try { return f(); } catch { return null; } };
  out.push(...(guard(() => materialLessons(fenBefore, san, c)) ?? []));
  add(guard(() => leadFromLesson(fenBefore, san, history, c)));
  add(guard(() => mateLesson(c, mover)));
  add(guard(() => batteryLesson(c, mover)));
  add(guard(() => looseLesson(c, fenBefore, san)));
  add(guard(() => pinLesson(c)));
  add(guard(() => kingWalkLesson(fenBefore, san, c)));
  add(guard(() => bishopsLesson(c)));
  add(guard(() => centreLesson(c)));
  add(guard(() => cPawnLesson(c)));
  add(guard(() => earlyQueenLesson(fenBefore, san, c)));
  add(guard(() => rookSeventhLesson(c)));
  add(guard(() => endgameKingLesson(c, fenBefore, san)));
  add(guard(() => rookBesidePasserLesson(c)));
  add(guard(() => rookBehindPasserLesson(c)));
  add(guard(() => queenTradeLesson(fenBefore, san, c)));
  add(guard(() => fPawnGoneLesson(c)));
  add(guard(() => checkEscapeLesson(fenBefore, san, c, mover)));
  add(guard(() => castleKingsideLesson(fenBefore, c, mover)));
  add(guard(() => recaptureLesson(fenBefore, san, c)));
  add(guard(() => backwardBlockadeLesson(fenBefore, san, c)));
  out.push(...(guard(() => idlePiecesLessons(fenBefore, c)) ?? []));
  add(guard(() => kingBlockadeLesson(c, san)));
  add(guard(() => weakKingTacticsLesson(c)));
  add(guard(() => kingPawnPushLesson(fenBefore, san, c)));
  out.push(...(guard(() => kingCentreOpenFileLessons(c)) ?? []));
  add(guard(() => oppositeCastlingLesson(fenBefore, san, c)));
  add(guard(() => centreKnightLesson(c)));
  add(guard(() => bishopNoRivalLesson(c)));
  add(guard(() => recaptureTowardCentreLesson(fenBefore, san)));
  add(guard(() => bishopMobilityLesson(fenBefore, san, c)));
  add(guard(() => queenVsPawnLesson(c)));
  add(guard(() => kingLoneDefenderLesson(c)));
  add(guard(() => queensHitCheckLesson(fenBefore, san)));
  add(guard(() => knightShortLesson(fenBefore)));
  add(guard(() => outnumberedLesson(fenBefore, san, c)));
  add(guard(() => minorKickLesson(c)));
  add(guard(() => gambitLesson(fenBefore, san, c)));
  add(guard(() => queensOffEarlyLesson(c)));
  add(guard(() => slowSetupLesson(c)));
  add(guard(() => recaptureChoiceLesson(fenBefore, san, c)));
  add(guard(() => openCentreLesson(c)));
  add(guard(() => standoffLesson(c)));
  add(guard(() => squareBehindPushLesson(fenBefore, san, c)));
  add(guard(() => joinAttackLesson(fenBefore, san, c)));
  add(guard(() => knightsFirstLesson(fenBefore, san)));
  add(guard(() => queenSupportLesson(fenBefore, san, c)));
  add(guard(() => queenDefenderLesson(fenBefore, c)));
  add(guard(() => kingGuardLesson(fenBefore, c)));
  add(guard(() => attackOrderLesson(fenBefore, san, c)));
  add(guard(() => breakChoiceLesson(fenBefore, san, c)));
  add(guard(() => flankPawnsEarlyLesson(fenBefore, san, c)));
  add(guard(() => openFileAtKingLesson(c)));
  add(guard(() => exchangeNoFilesLesson(c)));
  add(guard(() => bishopStaresLesson(fenBefore, san, c)));
  add(guard(() => dangerSourcesLesson(fenBefore, c, san)));
  add(guard(() => d3ThenD4Lesson(fenBefore, san, c)));
  add(guard(() => ocbAttackLesson(fenBefore, c)));
  out.push(...(guard(() => isolaniAvoidLessons(fenBefore, san, c)) ?? []));
  add(guard(() => rimKnightLesson(fenBefore, san, c)));
  add(guard(() => hPawnFianchettoLesson(fenBefore, san, c)));
  add(guard(() => knightPinWaitLesson(fenBefore, san, c)));
  add(guard(() => bishopBeforePawnLesson(c)));
  add(guard(() => queenTradeDefenceLesson(fenBefore, san, c)));
  add(guard(() => mirrorOpeningLesson(fenBefore, san, c)));
  add(guard(() => fPawnEarlyLesson(fenBefore, san, c)));
  add(guard(() => discoveredChecksLesson(fenBefore, san, c)));
  add(guard(() => mateSquareLesson(c)));
  out.push(...(guard(() => boardIdeaLessons(fenBefore, san, c, history)) ?? []));
  add(guard(() => mateDefenceLesson(c, mover)));
  add(guard(() => blockedBatteryLesson(c)));
  add(guard(() => lastDefenderLesson(fenBefore, san, c)));
  add(guard(() => breakShieldLesson(fenBefore, san, c)));
  add(guard(() => breakQueenTradeLesson(fenBefore, san, c)));
  add(guard(() => prepareSacLesson(c)));
  add(guard(() => decoyLesson(fenBefore, san, c)));
  add(guard(() => forcedRecaptureLesson(fenBefore, san, c)));
  add(guard(() => bishopOneSquareLesson(fenBefore, san, c)));
  add(guard(() => bishopReachLesson(fenBefore, san, c)));
  add(guard(() => checkGoneLesson(fenBefore, san, c)));
  add(guard(() => doublePawnHitLesson(fenBefore, san, c)));
  add(guard(() => threatCheckAnswerLesson(fenBefore, san, c)));
  add(guard(() => mateRouteLesson(c, mover)));
  add(guard(() => countTakeLesson(fenBefore, san)));
  add(guard(() => guardOffLesson(fenBefore, san)));
  return out;
}

/** How far back the capture that made the lead is still named. */
const LEAD_FROM_PLIES = 6;

/** WHERE THE EXTRA PAWN CAME FROM: the game's moves from the start (they must
 *  reach `fenBefore`), the count at each quiet point (the next move takes
 *  nothing); the leader is a pawn up (settled, pawns only), and the last time
 *  the quiet count rose to that lead was the leader's own capture of a pawn,
 *  one to `LEAD_FROM_PLIES` plies before this move. */
function leadFromLesson(fenBefore: string, san: string, history: readonly string[], c: Chess): SituationLesson | null {
  if (history.length === 0) return null;
  const bal = settledBalance(fenBefore, san, c.fen());
  if (Math.abs(bal) !== 1) return null;
  const leader: Color = bal > 0 ? 'w' : 'b';
  const a = count(c, leader); const b = count(c, other(leader));
  if (!(a.q === b.q && a.r === b.r && a.n + a.b === b.n + b.b && a.p === b.p + 1)) return null;
  const g = new Chess();
  const moves: Array<{ san: string; color: Color; captured?: string; to: Square; bal: number }> = [];
  for (const x of [...history, san]) {
    const m = g.move(x);
    if (!m) return null;
    moves.push({ san: m.san, color: m.color as Color, captured: m.captured, to: m.to as Square, bal: materialBalance(g.fen()) * (leader === 'w' ? 1 : -1) });
    if (moves.length === history.length && g.fen().split(' ')[0] !== fenBefore.split(' ')[0]) return null;
  }
  // The quiet count after each ply (the next ply takes nothing, or none comes).
  let gain = -1;
  for (let i = 0; i < moves.length; i += 1) {
    const quiet = i + 1 >= moves.length || !moves[i + 1].captured;
    if (!quiet) continue;
    const prevQuiet = (() => { for (let j = i - 1; j >= 0; j -= 1) if (j + 1 >= moves.length || !moves[j + 1].captured) return moves[j].bal; return 0; })();
    if (moves[i].bal >= 1 && prevQuiet < 1) gain = i;
    if (moves[i].bal < 1) gain = -1;
  }
  if (gain < 0) return null;
  // The capture that made it: the leader's pawn capture in the run ending at `gain`.
  let k = gain;
  while (k >= 0 && !(moves[k].color === leader && moves[k].captured === 'p')) { if (k < gain && !moves[k + 1]?.captured) return null; k -= 1; }
  if (k < 0) return null;
  const pliesAgo = moves.length - 1 - k;
  if (pliesAgo < 1 || pliesAgo > LEAD_FROM_PLIES) return null;
  return { id: 'lead-from', leader, square: moves[k].to, san: moves[k].san, pliesAgo };
}

/** The squares a lesson names (its proof, and the board's marks). */
export function lessonSquares(l: SituationLesson): Square[] {
  switch (l.id) {
    case 'pawn-up-simple': return l.undeveloped.map((p) => p.square);
    case 'lead-from': return [l.square];
    case 'far-ahead-convert': return l.theirPieces.map((p) => p.square);
    case 'far-ahead-give-back': return l.pawnsAttacked;
    case 'mate-threat-first': return [l.piece.square, ...l.mateOn, ...(l.backer ? [l.backer.square] : [])];
    case 'mate-in-two-threat': return [...(l.lead ? [l.lead.checker.square, l.lead.checkOn] : []), l.checker.square, l.checkOn, l.mater.square, l.mateOn];
    case 'battery-order': return [l.bishop, l.queen, l.aim];
    case 'loose-pieces': return [...l.loose.map((p) => p.square), ...(l.weakKing ? [l.weakKing.king] : [])];
    case 'pin-breakable': return [l.pinner.square, l.pinned.square, l.behind.square];
    case 'king-walk': return [l.king, ...(l.to ? [l.to] : []), ...(l.checker ? [l.checker.square] : []), ...l.blocks];
    case 'bishops-open-board': return l.bishops;
    case 'locked-centre': return [...l.pair, ...l.whiteBreaks, ...l.blackBreaks];
    case 'c-pawn-blocked': return [l.knight, l.cPawn, l.blockSquare, l.breakSquare];
    case 'early-queen-tactic': return [l.queen, ...l.targets.map((p) => p.square), ...l.home.map((p) => p.square)];
    case 'rook-seventh': return [l.rook, ...l.pawns, ...(l.king ? [l.king] : [])];
    case 'endgame-king': return [...(l.from ? [l.from] : []), l.king, ...(l.toward !== l.king ? [l.toward] : []), ...(l.checker ? [l.checker.square] : [])];
    case 'queen-vs-pawn': return [l.pawn, ...l.movers];
    case 'rook-beside-passer': return [l.rook, l.pawn, l.front, l.queening];
    case 'rook-behind-passer': return [l.rook, ...l.stacked, l.pawn, l.queening];
    case 'queen-trade': return [l.square, ...l.passers];
    case 'f-pawn-gone': return [l.king, l.escape, ...l.hFile.map((p) => p.square)];
    case 'check-escape': return [l.checker.square, l.king, ...l.escapes, ...l.other.escapes];
    case 'castle-kingside': return [l.king, ...l.home.map((p) => p.square)];
    case 'recapture-structure': return [l.square, l.piece.square, l.pawn];
    case 'backward-blockade': return [l.pawn, l.blocker.square, ...l.attackers.map((p) => p.square), ...l.defenders.map((p) => p.square)];
    case 'idle-pieces': return l.idle.map((p) => p.square);
    case 'king-blockade': return [l.king, l.pawn];
    case 'weak-king-tactics': return [l.king, ...l.shield];
    case 'king-pawn-push': return [l.pawn, l.king, ...l.attackers.map((p) => p.square)];
    case 'king-centre-open-file': return [l.king, ...l.heavies.map((p) => p.square)];
    case 'opposite-castling': return [l.king, l.long];
    case 'centre-knight': return [l.knight, l.to, ...l.targets.map((p) => p.square)];
    case 'bishop-no-rival': return [l.bishop, ...l.blockers, ...l.squares];
    case 'recapture-toward-centre': return [l.square, l.from, l.other];
    case 'bishop-mobility': return [l.bishop, l.other, ...l.blockers];
    case 'king-lone-defender': return [l.piece.square, l.king, ...l.attackers.map((p) => p.square)];
    case 'queens-hit-check': return [l.queen, l.hitBy.square, l.theirQueen, l.theirHitBy.square];
    case 'knight-short-of-squares': return [l.knight, ...l.squares];
    case 'outnumbered': return [l.unit.square, ...l.attackers.map((p) => p.square), l.defender.square];
    case 'minor-kick': return [l.minor.square, l.pawn];
    case 'gambit': return l.leaderHome.map((p) => p.square);
    case 'queens-off-early': return [];
    case 'slow-setup': return [...l.centre, ...l.idle.map((p) => p.square)];
    case 'recapture-choice': return [l.square, ...(l.frees ? [l.frees] : [])];
    case 'open-centre': return l.behindHome.map((p) => p.square);
    case 'standoff': return [l.a.square, ...l.between.map((p) => p.square), l.b.square];
    case 'square-behind-push': return [l.piece.square, l.pawn];
    case 'join-attack': return [l.piece.square, l.queen, l.king];
    case 'knights-first': return [l.piece.square, ...(l.knight ? [l.knight] : [])];
    case 'queen-support': return [l.from, l.queen];
    case 'queen-defender': return [l.queen, l.square, l.hitBy];
    case 'king-guard': return [l.king, l.unit, l.hitBy];
    case 'attack-order': return [l.piece.square, ...l.attackers.map((p) => p.square), l.king];
    case 'break-choice': return [];
    case 'flank-pawns-early': return [l.pawn, l.king, ...l.home.map((p) => p.square)];
    case 'open-file-at-king': return [l.king];
    case 'exchange-no-files': return l.ends.map((e) => e.pawn);
    case 'bishop-stares': return [l.pawn, l.bishop, l.king];
    case 'danger-sources': return [l.king, ...l.attackers.map((p) => p.square)];
    case 'd3-then-d4': return [l.from, l.to, l.ePawn];
    case 'ocb-attack': return l.bishops;
    case 'isolani-avoid': return [l.square, ...l.isolated];
    case 'rim-knight-theme': return [l.knight, l.to, ...l.hits.map((p) => p.square), l.aPawn];
    case 'h-pawn-fianchetto': return [l.from, l.push, l.gPawn, l.bishop];
    case 'knight-pin-wait': return [l.knight, l.pinSquare, l.queen, l.bishop];
    case 'bishop-before-pawn': return [l.bishop, l.pawn, l.shut];
    case 'queen-trade-defence': return [l.square, ...l.attackers.map((p) => p.square)];
    case 'mirror-opening': return [];
    case 'f-pawn-early': return [l.pawn, l.knight, l.king];
    case 'discovered-checks': return [l.mask.square, l.checker.square];
    case 'mate-square': return [l.target, l.king, l.line.square, ...l.squares];
    case 'mate-defence': return [l.mateOn];
    case 'blocked-battery': return [l.queen, l.line.square, l.blocker.square, l.target, l.king];
    case 'last-defender': return [l.by.square, l.defender.square, l.king];
    case 'break-shield': return [l.pawn, l.target, l.king];
    case 'break-queen-trade': return l.queens;
    case 'prepare-sac': return [l.square, l.piece.square, l.king];
    case 'forced-recapture': return [l.capturer.square, ...l.hits.map((h) => h.square)];
    case 'bishop-one-square': return [l.bishop, l.to, l.pawn];
    case 'bishop-reach': return [l.piece.square];
    case 'check-gone': return [l.block];
    case 'double-pawn-hit': return [l.piece.square, ...l.pawns];
    case 'threat-check-answer': return [l.unit, l.hits.square];
    case 'mate-route': return [l.piece.square, l.to];
    case 'count-take': return [l.square, l.by.square, ...l.attackers.map((a) => a.square), ...l.defenders.map((d) => d.square)];
    case 'guard-off': return [...new Set([l.from, l.guard.square, l.target.square, l.nextFrom])];
    case 'decoy': return [l.unit.square, l.guard.square, l.square, ...l.attackers.map((a) => a.square)];
    default: return boardIdeaSquares(l);
  }
}
