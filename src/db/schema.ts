// Dexie schema — append-only versions. See src/db/README.md for the
// bump + upgrade convention. Never edit a previously-shipped
// `this.version(n).stores(...)` block; add a new one.
import Dexie, { type EntityTable } from 'dexie';
import type {
  PuzzleRecord,
  OpeningRecord,
  GameRecord,
  FlashcardRecord,
  UserProfile,
  SessionRecord,
  MetaRecord,
  MistakePuzzle,
  ModelGame,
  ProGameReference,
  MiddlegamePlan,
  GeneratedContent,
  OpeningWeakSpot,
  ClassifiedTactic,
  SetupPuzzle,
  OpeningNarration,
  EndgameProgressRecord,
  SrsOpeningCard,
  FindSquareAttempt,
  MisconceptionTagRecord,
  LichessExplorerResult,
} from '../types';
import type { WalkthroughTree } from '../types/walkthroughTree';
import type { MasterPlayResult } from '../services/masterPlayTypes';
import type { CapabilityEvidenceRecord } from '../services/capabilityEvidence';
import type { LearnFocusResultRecord } from '../services/learnFocusRecord';
import type { PuzzleMissRecord } from '../services/puzzleMissService';
import type { MoveVerdictRecord } from '../services/moveVerdictStore';
import type { BoardReadRecord } from '../services/boardReadStore';
import type { StudentMemoryRecord } from '../services/studentMemory';
import type { DemotedRowRecord } from '../services/demotedRows';
import type { BossAttemptRecord, DialStateRecord, MissionResultRecord, PatternStatRecord } from '../missions/missionCard';
import type { DataFileRecord } from '../services/dataFile';
import { MAIN_PROFILE_ID } from '../services/recordProfile';

/** A cached LLM-generated opening walkthrough tree. Once an opening
 *  is requested via "Teach me [opening]" and successfully generated,
 *  it lands here so the second visit is instant. Persistent across
 *  sessions via IndexedDB. */
export interface CachedOpening {
  /** Normalized opening name (lowercase, trimmed) — primary key. */
  normalizedName: string;
  /** Display name as the LLM produced it (e.g. "Sicilian Defense"). */
  displayName: string;
  /** ECO code for cross-reference. */
  eco: string;
  /** The validated walkthrough tree. */
  tree: WalkthroughTree;
  /** Generator revision that produced this tree. Bumped when the generation
   *  pipeline changes in a way cached trees must not survive (e.g. the
   *  2026-07-30 deterministic Danya-teaching splice). Optional — legacy
   *  records lack it and are treated as stale. */
  genRev?: string;
  /** Unix ms when this was generated. */
  generatedAt: number;
}

/** A persisted master-play lookup result. Master statistics are
 *  IMMUTABLE historical aggregates, so once a position has been
 *  resolved from live Lichess we never need to re-fetch it — cache it
 *  to disk so repeat visits (across sessions) cost ZERO edge requests
 *  instead of re-hitting `/api/lichess-explorer` on every cold start
 *  (David 2026-06-17 — Vercel Hobby edge-request fair-use). Only
 *  genuine live results with data are persisted; transient empties /
 *  the bundled local-DB hits are not (see masterPlayPersistence). */
/** One Lichess explorer answer kept on the device (WO-COURSE-01, 2026-10-28):
 *  `fetchLichessExplorer` serves it for 30 days without asking Lichess, and
 *  past that whenever Lichess refuses (429 from Vercel's shared addresses). */
export interface ExplorerAnswerRecord {
  /** `${source}|${ratings}|${4-field position FEN}`. */
  key: string;
  savedAt: number;
  data: LichessExplorerResult;
}

interface MasterPlayCacheRecord {
  /** Normalized 4-field position-FEN — primary key. */
  fen: string;
  /** The resolved, immutable master-play statistics. */
  result: MasterPlayResult;
  /** Unix ms when persisted — index for LRU-style pruning. */
  cachedAt: number;
  /** Record-shape version. A reader ignores rows with a mismatched
   *  version (treated as a miss → re-fetch) so a future shape change
   *  to MasterPlayResult can't surface stale-shaped data. */
  v: number;
}

/** Per-position Stockfish eval cache (positionEvalCache.ts). The same FEN
 *  recurs across a player's games — every game in a repertoire shares its
 *  first 10-20 plies, and transpositions repeat middlegames — so an eval the
 *  engine already reached is served from here instead of re-searched.
 *  Depth-monotonic: a row is only ever REPLACED by a deeper search. */
export interface PositionEvalRecord {
  /** Normalized 4-field FEN (placement, side, castling, ep) — primary key. */
  fen: string;
  /** Centipawns, White POV — the unit every analysis consumer is calibrated for. */
  evaluation: number;
  /** Search depth the engine REACHED for this eval. */
  depth: number;
  /** Engine best move (UCI) when a best-move search ran here; null otherwise. */
  bestMove: string | null;
  /** The engine's line from here (UCI), when the search that scored it kept
   *  one. Unindexed. A cache hit without it served an eval with no line, and
   *  every line-based fundamental on a re-opened review declined for want of
   *  its input (review walk oct3b, g2 ply 11: "punishing PV is 0 plies"). */
  pv?: string[];
  /** The same search two depths shallower (`AnalysisLine.earlier`) — the
   *  line's free second read, so a line past two moves can be named off the
   *  cache (`lineTrust`, WO-DECIDER-02). Unindexed; absent on older rows. */
  earlier?: string[];
  /** Unix ms of the write — index for oldest-first pruning. */
  updatedAt: number;
}

/** Free-tier usage ledger for the metered soft paywall (freeTierService).
 *  A SINGLE row keyed 'singleton' tracks what a non-Pro user has spent of
 *  their free allowance: the lifetime 20-puzzle bucket, the one free opening
 *  they claimed, when they first entered the kid section (for the 7-day kid
 *  window), and the coach free tier (David 2026-08-06: "give them a little
 *  more... I'm giving value" — 7 free lessons + 50 free chat turns, lifetime,
 *  no trial-clock start). Dormant unless the paywall gate is live AND the
 *  user is not Pro — see freeTierService / accessPolicy. */
export interface FreeTierRecord {
  /** Always 'singleton' — only ever one row. */
  id: string;
  /** Count of puzzles solved against the free lifetime bucket. */
  puzzlesSolved: number;
  /** The masterclass opening id the user claimed as their one free opening,
   *  or null before they've opened any eligible opening. Legacy single-slot
   *  field; kept in sync with `freeOpeningIds[0]` for old readers. */
  freeOpeningId: string | null;
  /** The full set of masterclass openings the user has claimed for free. The
   *  base allowance is 1; each earned reward credit (referral / review, see
   *  earnedOpeningCredits) raises it. Backfills from `freeOpeningId` for rows
   *  that predate this field (loadFreeTier). */
  freeOpeningIds?: string[];
  /** Extra free-opening slots earned beyond the base 1 — granted when a
   *  referral qualifies or the user taps through the happy-path review prompt
   *  (David 2026-09-06). Server (api/referrals) is the source of truth for the
   *  cross-device referral count; this mirrors it. Backfills to 0. */
  earnedOpeningCredits?: number;
  /** Openings EARNED BY TRAINING — a gold week (5 trained days), at most one
   *  per calendar month, free users on paywall builds only (David
   *  2026-10-01). Its own field ON PURPOSE: `earnedOpeningCredits` is synced
   *  max-wins from the server's referral count, so a credit stored there
   *  would be silently absorbed by the next referral sync. Backfills to 0. */
  trainingOpeningCredits?: number;
  /** Unix ms of the FIRST kid-section access, or null if never entered.
   *  Starts the 7-day free kid window. */
  kidFirstAccessAt: number | null;
  /** Count of coach Watch lessons started against the free lifetime bucket
   *  (7). Resuming a paused lesson doesn't count again — only a genuinely
   *  new lesson start does. */
  coachLessonsUsed: number;
  /** Count of coach chat turns sent against the free lifetime bucket (50). */
  coachChatTurnsUsed: number;
  /** Cumulative estimated USD cost of the coach LLM (DeepSeek) tokens this
   *  user has spent, lifetime. THE coach free-tier gate (David 2026-08-23:
   *  "free until they have hit $1.00 worth of tokens on deepseek") — the
   *  /coach/* route walls once this crosses FREE_COACH_SPEND_LIMIT_USD. Accrued
   *  at the one LLM chokepoint (coachCostService.recordApiUsage). Backfills to
   *  0 for rows that predate this field (loadFreeTier merges over DEFAULT_ROW).
   *  The old coachLessonsUsed/coachChatTurnsUsed counters stay as analytics but
   *  no longer gate. */
  coachSpendUsd: number;
  /** Unix ms the old "the coach is free to try" announcement was dismissed.
   *  The announcement was deleted 2026-10-08 (never mounted); the field stays
   *  because it is persisted on devices and nothing reads it. */
  coachUnlockSeenAt: number | null;
  /** Unix ms of the last write — for debugging / future pruning. */
  updatedAt: number;
}

/** One step of the coach's data-driven curriculum arc (Phase 7). A weakness the
 *  coach is sequencing toward "drilled shut". */
export interface CurriculumItem {
  /** Weakness tag (identity, from the weakness spine). */
  tag: string;
  /** Human label ("Forks", "Rook endgames"). */
  label: string;
  /** puzzles.json theme ids for the pattern (may be empty for non-tactical). */
  patternThemes: string[];
  /** active = drilling now; queued = next up; mastered = drilled shut (history). */
  status: 'active' | 'queued' | 'mastered';
  /** Unix ms the step entered the arc. */
  addedAt: number;
  /** Unix ms it closed (status === 'mastered'). */
  masteredAt?: number;
  /** How many times this step was mastered and then REOPENED by new evidence
   *  (open again in the weakness spine). Absent = never reopened. */
  reopenCount?: number;
  /** True while a reopened step is back on the arc: it ranks ahead of the
   *  ordinary queue (and takes the active slot when its lifecycle trend is
   *  worsening). Cleared when the step is mastered again. */
  escalated?: boolean;
}

/** The persistent, single-row curriculum arc (Phase 7, David 2026-08-26): the
 *  coach picks your top weaknesses, sequences them, and advances to the next
 *  when one is drilled shut — carried across sessions. Keyed by a fixed id. */
export interface CoachCurriculumRecord {
  /** Fixed single-row key ('active'). */
  id: string;
  /** Ordered arc: the active step first, then queued, plus mastered history. */
  items: CurriculumItem[];
  /** Unix ms of the last reconcile/write. */
  updatedAt: number;
}

/** The stores that hold the student record, keyed per profile since v49. */
export const RECORD_TABLES = ['misconceptionTags', 'capabilityEvidence', 'learnFocusResults', 'puzzleMisses', 'missionResults'] as const;

class ChessAcademyDB extends Dexie {
  puzzles!: EntityTable<PuzzleRecord, 'id'>;
  openings!: EntityTable<OpeningRecord, 'id'>;
  games!: EntityTable<GameRecord, 'id'>;
  flashcards!: EntityTable<FlashcardRecord, 'id'>;
  profiles!: EntityTable<UserProfile, 'id'>;
  sessions!: EntityTable<SessionRecord, 'id'>;
  meta!: EntityTable<MetaRecord, 'key'>;
  mistakePuzzles!: EntityTable<MistakePuzzle, 'id'>;
  modelGames!: EntityTable<ModelGame, 'id'>;
  proGameReferences!: EntityTable<ProGameReference, 'id'>;
  middlegamePlans!: EntityTable<MiddlegamePlan, 'id'>;
  generatedContent!: EntityTable<GeneratedContent, 'id'>;
  openingWeakSpots!: EntityTable<OpeningWeakSpot, 'id'>;
  classifiedTactics!: EntityTable<ClassifiedTactic, 'id'>;
  setupPuzzles!: EntityTable<SetupPuzzle, 'id'>;
  openingNarrations!: EntityTable<OpeningNarration, 'id'>;
  cachedOpenings!: EntityTable<CachedOpening, 'normalizedName'>;
  endgameProgress!: EntityTable<EndgameProgressRecord, 'id'>;
  srsOpeningCards!: EntityTable<SrsOpeningCard, 'id'>;
  findSquareAttempts!: EntityTable<FindSquareAttempt, 'id'>;
  misconceptionTags!: EntityTable<MisconceptionTagRecord, 'id'>;
  masterPlayCache!: EntityTable<MasterPlayCacheRecord, 'fen'>;
  explorerAnswers!: EntityTable<ExplorerAnswerRecord, 'key'>;
  freeTier!: EntityTable<FreeTierRecord, 'id'>;
  coachCurriculum!: EntityTable<CoachCurriculumRecord, 'id'>;
  positionEvals!: EntityTable<PositionEvalRecord, 'fen'>;
  capabilityEvidence!: EntityTable<CapabilityEvidenceRecord, 'id'>;
  dataFiles!: EntityTable<DataFileRecord, 'path'>;
  puzzleMisses!: EntityTable<PuzzleMissRecord, 'id'>;
  moveVerdicts!: EntityTable<MoveVerdictRecord, 'key'>;
  boardReads!: EntityTable<BoardReadRecord, 'key'>;
  studentMemory!: EntityTable<StudentMemoryRecord, 'id'>;
  demotedRows!: EntityTable<DemotedRowRecord, 'id'>;
  missionResults!: EntityTable<MissionResultRecord, 'id'>;
  dialState!: EntityTable<DialStateRecord, 'missionId'>;
  bossAttempts!: EntityTable<BossAttemptRecord, 'id'>;
  patternStats!: EntityTable<PatternStatRecord, 'id'>;
  learnFocusResults!: EntityTable<LearnFocusResultRecord, 'id'>;

  constructor() {
    super('ChessAcademyDB');

    this.version(1).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
    });

    this.version(2).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
    });

    this.version(3).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
    }).upgrade(async (tx) => {
      await tx.table('profiles').toCollection().modify((profile: UserProfile) => {
        const prefs = profile.preferences as unknown as Record<string, unknown>;
        if (!('elevenlabsKeyEncrypted' in prefs)) {
          prefs.elevenlabsKeyEncrypted = null;
          prefs.elevenlabsKeyIv = null;
          // Persona voice seeds removed by WO-CLEANUP-01 — Danya/Kasparov/Fischer
          // were never wired to runtime code; the app uses a single unified coach.
        }
      });
    });

    this.version(4).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
    }).upgrade(async (tx) => {
      await tx.table('profiles').toCollection().modify((profile: UserProfile) => {
        const prefs = profile.preferences as unknown as Record<string, unknown>;
        if (!('voiceSpeed' in prefs)) {
          prefs.voiceSpeed = 1.0;
        }
      });
    });

    this.version(5).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
    }).upgrade(async (tx) => {
      await tx.table('profiles').toCollection().modify((profile: UserProfile) => {
        const prefs = profile.preferences as unknown as Record<string, unknown>;
        if (!('highlightLastMove' in prefs)) {
          prefs.highlightLastMove = true;
          prefs.showLegalMoves = true;
          prefs.showCoordinates = true;
          prefs.pieceAnimationSpeed = 'medium';
          prefs.boardOrientation = true;
          prefs.moveQualityFlash = false;
          prefs.showHints = true;
          prefs.moveMethod = 'both';
          prefs.moveConfirmation = false;
          prefs.autoPromoteQueen = true;
          prefs.masterAllOff = false;
        }
      });
    });

    this.version(6).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
    }).upgrade(async (tx) => {
      await tx.table('openings').toCollection().modify((opening: OpeningRecord) => {
        const rec = opening as unknown as Record<string, unknown>;
        if (!('isFavorite' in rec)) {
          rec.isFavorite = false;
        }
      });
    });

    this.version(7).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
    }).upgrade(async (tx) => {
      await tx.table('profiles').toCollection().modify((profile: UserProfile) => {
        const prefs = profile.preferences as unknown as Record<string, unknown>;
        if (!('aiProvider' in prefs)) {
          prefs.aiProvider = 'deepseek';
        }
        if (!('anthropicApiKeyEncrypted' in prefs)) {
          prefs.anthropicApiKeyEncrypted = null;
        }
        if (!('anthropicApiKeyIv' in prefs)) {
          prefs.anthropicApiKeyIv = null;
        }
      });
    });

    this.version(8).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode',
    });

    this.version(9).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
    }).upgrade(async (tx) => {
      await tx.table('mistakePuzzles').toCollection().modify((puzzle: Record<string, unknown>) => {
        const moveNumber = puzzle.moveNumber as number;
        if (moveNumber <= 15) puzzle.gamePhase = 'opening';
        else if (moveNumber <= 35) puzzle.gamePhase = 'middlegame';
        else puzzle.gamePhase = 'endgame';
        if (!puzzle.moves) puzzle.moves = puzzle.bestMove as string;
      });
    });

    this.version(10).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
    }).upgrade(async (tx) => {
      await tx.table('profiles').toCollection().modify((profile: UserProfile) => {
        const prefs = profile.preferences as unknown as Record<string, unknown>;
        if (!('kokoroEnabled' in prefs)) {
          prefs.kokoroEnabled = true;
          prefs.kokoroVoiceId = 'af_bella';
        }
        if (!('systemVoiceURI' in prefs)) {
          prefs.systemVoiceURI = null;
        }
      });
    });

    this.version(11).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
    }).upgrade(async (tx) => {
      // Reset voiceEnabled to true — was incorrectly left as false by Master All Off toggle.
      // Only reset if masterAllOff is also false (don't fight an intentional override).
      await tx.table('profiles').toCollection().modify((profile: UserProfile) => {
        const prefs = profile.preferences as unknown as Record<string, unknown>;
        if (prefs.voiceEnabled === false && prefs.masterAllOff !== true) {
          prefs.voiceEnabled = true;
        }
      });
    });

    this.version(12).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
    }).upgrade(async (tx) => {
      // Add Lichess token fields to existing profiles
      await tx.table('profiles').toCollection().modify((profile: UserProfile) => {
        const prefs = profile.preferences as unknown as Record<string, unknown>;
        if (!('lichessTokenEncrypted' in prefs)) {
          prefs.lichessTokenEncrypted = null;
          prefs.lichessTokenIv = null;
        }
      });
    });

    this.version(13).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
    }).upgrade(async (tx) => {
      // Add Amazon Polly TTS fields to existing profiles
      await tx.table('profiles').toCollection().modify((profile: UserProfile) => {
        const prefs = profile.preferences as unknown as Record<string, unknown>;
        if (!('cloudEnabled' in prefs)) {
          prefs.cloudEnabled = true;
          prefs.pollyVoice = 'ruth';
        }
      });
    });

    this.version(14).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
    }).upgrade(async (tx) => {
      // Add narration + playerMoveSan to existing mistake puzzles
      await tx.table('mistakePuzzles').toCollection().modify((puzzle: Record<string, unknown>) => {
        if (!('playerMoveSan' in puzzle)) {
          puzzle.playerMoveSan = '';
        }
        if (!('narration' in puzzle)) {
          puzzle.narration = { intro: '', moveNarrations: [], outro: '' };
        }
      });
    });

    this.version(15).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
    }).upgrade(async (tx) => {
      // Add game context fields to existing mistake puzzles
      await tx.table('mistakePuzzles').toCollection().modify((puzzle: Record<string, unknown>) => {
        if (!('opponentName' in puzzle)) {
          puzzle.opponentName = null;
          puzzle.gameDate = null;
          puzzle.openingName = null;
          puzzle.evalBefore = null;
        }
      });
    });

    this.version(16).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
    });

    this.version(17).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
    });

    this.version(18).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
    });

    this.version(19).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
    });

    this.version(20).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
    }).upgrade(async (tx) => {
      await tx.table('profiles').toCollection().modify((profile: UserProfile) => {
        const prefs = profile.preferences as unknown as Record<string, unknown>;
        if (!('coachVerbosity' in prefs)) {
          prefs.coachVerbosity = 'medium';
        }
      });
    });

    // Version 21: flip default coach verbosity to 'unlimited' for the
    // personal-trainer experience. Preserves explicit fast/slow/none
    // choices the student already made; only upgrades 'medium' (which
    // was the pre-existing default) and missing values. This matches
    // the "unlimited is the new default" product direction while
    // respecting users who intentionally picked something else.
    this.version(21).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
    }).upgrade(async (tx) => {
      await tx.table('profiles').toCollection().modify((profile: UserProfile) => {
        const prefs = profile.preferences as unknown as Record<string, unknown>;
        const current = prefs.coachVerbosity;
        if (current === 'medium' || current === undefined || current === null) {
          prefs.coachVerbosity = 'unlimited';
        }
      });
    });

    // v22: cached LLM-generated opening walkthrough trees.
    // The "Teach me [any opening]" surface routing checks this store
    // before generating. A successful generation saves here so the
    // second visit is instant. Keyed by normalized opening name
    // (lowercase, trimmed) for cache lookup. ECO is indexed for
    // future "show me all C-codes I have cached" queries.
    this.version(22).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
      cachedOpenings: 'normalizedName, eco, generatedAt',
    });

    // v23: endgameProgress — per-position mastery tracking for the
    // endgame lesson surface. Stores whether the student has played
    // a given position perfectly on first try (sticky mastery),
    // running play count, and last-played timestamp. Index lessonId
    // for "all positions in this lesson" queries; index mastered so
    // the picker can quickly count completed positions per lesson.
    this.version(23).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
      cachedOpenings: 'normalizedName, eco, generatedAt',
      endgameProgress: 'id, lessonId, lastPlayedAt',
    }).upgrade(async () => {
      // No data migration needed — endgameProgress is a brand-new
      // store. Existing data lives in older stores and is untouched.
    });

    // v24: UserProfile gains optional `endgameRating` (Elo for
    // endgame puzzles, K=32). Default 1200 — applied lazily on
    // first endgame puzzle attempt so existing profiles don't
    // need migration. No index needed (profile lookup is by id).
    this.version(24).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
      cachedOpenings: 'normalizedName, eco, generatedAt',
      endgameProgress: 'id, lessonId, lastPlayedAt',
    }).upgrade(async () => {
      // No data migration needed — adding an optional field; existing
      // profile rows remain valid (endgameRating is read with a 1200
      // fallback at the call site).
    });

    // v25: SRS opening trainer (Chessable MoveTrainer-style). One row per
    // student-to-move position in an enrolled opening line. Indexes
    // support the daily review queue (nextReviewAt) and the per-opening
    // enrollment listing (openingId).
    this.version(25).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
      cachedOpenings: 'normalizedName, eco, generatedAt',
      endgameProgress: 'id, lessonId, lastPlayedAt',
      srsOpeningCards: 'id, openingId, nextReviewAt, [openingId+nextReviewAt]',
    }).upgrade(async () => {
      // No data migration — brand-new store; existing data untouched.
    });

    // v26: kid-mode per-piece adaptive rating. Adds
    // UserProfile.kidRatingByPiece — one Elo-style number per
    // ChessPiece, used by the kid puzzle filter (Phase 8) to draw
    // from puzzles.json + training-puzzles.json by rating band.
    // No new indexes; just seeding default values on existing rows
    // so downstream code can rely on the field being present after
    // first read.
    this.version(26).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
      cachedOpenings: 'normalizedName, eco, generatedAt',
      endgameProgress: 'id, lessonId, lastPlayedAt',
      srsOpeningCards: 'id, openingId, nextReviewAt, [openingId+nextReviewAt]',
    }).upgrade(async (tx) => {
      const KID_PIECES: Array<'king' | 'queen' | 'rook' | 'bishop' | 'knight' | 'pawn'> =
        ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];
      const DEFAULT_RATING = 100;
      await tx.table('profiles').toCollection().modify((profile: { kidRatingByPiece?: Record<string, number> }) => {
        if (profile.kidRatingByPiece) return; // already seeded
        const seeded: Record<string, number> = {};
        for (const p of KID_PIECES) seeded[p] = DEFAULT_RATING;
        profile.kidRatingByPiece = seeded;
      });
    });

    // v27: find-the-square drill attempts. One row per click in the
    // Find-the-Square drill (board-vision practice — David's spec
    // 2026-05-19). The `target` index lets /weaknesses aggregate a
    // per-square heatmap ("you're slow on g5, b3, e6"); `timestamp`
    // supports recency-weighted scoring; `correct` lets the streak/
    // accuracy roll-up skip the wrong attempts.
    this.version(27).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
      cachedOpenings: 'normalizedName, eco, generatedAt',
      endgameProgress: 'id, lessonId, lastPlayedAt',
      srsOpeningCards: 'id, openingId, nextReviewAt, [openingId+nextReviewAt]',
      findSquareAttempts: 'id, timestamp, target, correct, color',
    }).upgrade(async () => {
      // Brand-new store; no migration.
    });

    this.version(28).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
      cachedOpenings: 'normalizedName, eco, generatedAt',
      endgameProgress: 'id, lessonId, lastPlayedAt',
      srsOpeningCards: 'id, openingId, nextReviewAt, [openingId+nextReviewAt]',
      findSquareAttempts: 'id, timestamp, target, correct, color',
      // Shared misconception bucket (Discussion Practice + Game Review +
      // import auto-analysis). The Training Plan reads it for drills.
      misconceptionTags: 'id, tag, source, status, createdAt, openingId, sourceGameId',
    }).upgrade(async () => {
      // Brand-new store; no migration.
    });

    // v29 — pro game references: the coach's breadth layer of real
    // player games for teaching + walkthroughs (David 2026-06-01).
    this.version(29).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      proGameReferences: 'id, playerId, openingId, proOpeningId, variation',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
      cachedOpenings: 'normalizedName, eco, generatedAt',
      endgameProgress: 'id, lessonId, lastPlayedAt',
      srsOpeningCards: 'id, openingId, nextReviewAt, [openingId+nextReviewAt]',
      findSquareAttempts: 'id, timestamp, target, correct, color',
      misconceptionTags: 'id, tag, source, status, createdAt, openingId, sourceGameId',
    }).upgrade(async () => {
      // Brand-new store; no migration.
    });

    // v30 — version bump retained for schema continuity. (It briefly
    // flipped the default coach voice Ruth→Joanna on 2026-06-07; reverted
    // same session — David preferred Ruth and the flip is now a no-op so
    // fresh installs keep the Ruth default. Existing devices that already
    // ran the flip just change the voice in Settings.)
    this.version(30).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      proGameReferences: 'id, playerId, openingId, proOpeningId, variation',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
      cachedOpenings: 'normalizedName, eco, generatedAt',
      endgameProgress: 'id, lessonId, lastPlayedAt',
      srsOpeningCards: 'id, openingId, nextReviewAt, [openingId+nextReviewAt]',
      findSquareAttempts: 'id, timestamp, target, correct, color',
      misconceptionTags: 'id, tag, source, status, createdAt, openingId, sourceGameId',
    }).upgrade(async () => {
      // No-op: the Ruth→Joanna voice flip was reverted (David preferred Ruth).
    });

    // v31 — persist immutable master-play lookups so repeat positions
    // stop re-hitting the /api/lichess-explorer edge function every cold
    // start (David 2026-06-17, Vercel Hobby edge-request fair-use).
    this.version(31).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      proGameReferences: 'id, playerId, openingId, proOpeningId, variation',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
      cachedOpenings: 'normalizedName, eco, generatedAt',
      endgameProgress: 'id, lessonId, lastPlayedAt',
      srsOpeningCards: 'id, openingId, nextReviewAt, [openingId+nextReviewAt]',
      findSquareAttempts: 'id, timestamp, target, correct, color',
      misconceptionTags: 'id, tag, source, status, createdAt, openingId, sourceGameId',
      masterPlayCache: 'fen, cachedAt',
    });

    // v32 — freeTier usage ledger for the metered soft paywall (freemium
    // free tier: 20-puzzle lifetime bucket + one free opening + 7-day kid
    // window). Additive: a single-row store, no migration of existing data.
    this.version(32).stores({
      puzzles: 'id, rating, *themes, srsDueDate, userRating',
      openings: 'id, eco, name, color, isRepertoire, isFavorite',
      games: 'id, source, eco, date, isMasterGame, openingId',
      flashcards: 'id, openingId, type, srsDueDate',
      profiles: 'id',
      sessions: 'id, date, profileId',
      meta: 'key',
      mistakePuzzles: 'id, sourceGameId, classification, srsDueDate, status, sourceMode, gamePhase',
      modelGames: 'id, openingId',
      proGameReferences: 'id, playerId, openingId, proOpeningId, variation',
      middlegamePlans: 'id, openingId',
      generatedContent: 'id, openingId, type, generatedAt',
      openingWeakSpots: 'id, openingId, failCount, lastFailedAt',
      classifiedTactics: 'id, sourceGameId, tacticType, playerColor, createdAt',
      setupPuzzles: 'id, tacticType, difficulty, srsDueDate, status, sourceGameId',
      openingNarrations: 'id, openingName, variation, moveSan, fen, approved',
      cachedOpenings: 'normalizedName, eco, generatedAt',
      endgameProgress: 'id, lessonId, lastPlayedAt',
      srsOpeningCards: 'id, openingId, nextReviewAt, [openingId+nextReviewAt]',
      findSquareAttempts: 'id, timestamp, target, correct, color',
      misconceptionTags: 'id, tag, source, status, createdAt, openingId, sourceGameId',
      masterPlayCache: 'fen, cachedAt',
      freeTier: 'id',
    });

    // RENAMING A PERSISTED KEY IS A DATA MIGRATION (2026-08-16). The Polly
    // removal renamed `preferences.pollyEnabled` → `cloudEnabled` across the
    // code but not in the DB, so every already-installed profile kept the old
    // key. `voiceService` reads `prefs.cloudEnabled ?? false` — undefined
    // became FALSE — and the app went silent on the next load. David: "My app
    // is no longer talking to me!!"
    //
    // Carry the stored value forward. `voiceService` also reads both keys so a
    // profile that has not run this upgrade yet still speaks.
    this.version(33).stores({ profiles: 'id' }).upgrade(async (tx) => {
      await tx.table('profiles').toCollection().modify((profile: UserProfile) => {
        const prefs = profile.preferences as unknown as Record<string, unknown>;
        if (!('cloudEnabled' in prefs) && 'pollyEnabled' in prefs) {
          prefs.cloudEnabled = prefs.pollyEnabled;
        }
        if (!('cloudEnabled' in prefs)) prefs.cloudEnabled = true;
      });
    });

    // v34 — the persistent curriculum arc (Phase 7, David 2026-08-26). Additive
    // single-row store, built lazily by coachCurriculumService; no migration of
    // existing data (same shape as the v32 freeTier addition).
    this.version(34).stores({ coachCurriculum: 'id' });

    // v35 — per-FEN Stockfish eval cache (David 2026-09-05, "how does chess.com
    // analyze so fast" → item 3, the eval cache). Additive store, no migration.
    this.version(35).stores({ positionEvals: 'fen, updatedAt' });

    // v36 — the POSITIVE half of the student model (David 2026-09-17: "Not elo
    // based. I want it to be capabilities of our system."). Until now success
    // was recorded in exactly one place — `recordTagDrillResult`, from two
    // puzzle pages — and only against a tag the student ALREADY had an open
    // instance of, so there was no path to "they can do this" and real play
    // contributed nothing positive. Additive store, no migration.
    this.version(36).stores({ capabilityEvidence: 'id, tag, outcome, recordedAt, origin, [tag+outcome]' });

    // v37 — large data files KEPT on the phone after one download (David
    // 2026-09-26, app-size plan). The iOS app no longer ships public/data;
    // `services/dataFile.ts` downloads a file once and keeps it here. Additive
    // store keyed by the `/data/...` path, no migration.
    this.version(37).stores({ dataFiles: 'path' });

    // v38 — Lichess puzzle MISSES reach the student model (David 2026-10-01:
    // "Wire all of the computers in to tactics" → misses count "as weaker
    // evidence"). One small row per puzzle that ends unsolved; the weakness
    // spine reads it instead of scanning the ~15k-row puzzles table. Additive
    // store, no migration — existing installs start with no rows, which is
    // the truth (nothing recorded them before).
    this.version(38).stores({ puzzleMisses: 'id, tacticType, recordedAt, puzzleId' });

    // v39 — ONE VERDICT PER MOVE (David 2026-10-06: "the same strength engine
    // for learn play and review so they stop contradicting each other"). The
    // first surface to grade a move stores it; the others read it. Additive
    // store, no migration — a move graded before this build is graded once
    // more, then never again.
    this.version(39).stores({ moveVerdicts: 'key, recordedAt' });

    // v40 — PERSISTENT MEMORY (David 2026-10-19: "i want persistent memory
    // throughout the app"). One table for what the student did and where they
    // were that has no other home (a Watch beat, a chosen variation, a kid
    // game's stars, a remembered setting). Read and written only through
    // `services/studentMemory.ts`. Additive store, no migration — an install
    // from before this build starts with nothing remembered, which is the truth.
    this.version(40).stores({ studentMemory: 'id, kind, surface, lastAt' });

    // v41 — DEMOTED RECORD (L6, 2026-10-20: "demote, don't delete"). A slip
    // row or mistake puzzle the one price says was not a fault moves here,
    // whole, so no reader of the live stores can count it and
    // `recordReprice.restoreDemoted` can put it back. Additive store, no
    // migration — the reprice backfill fills it.
    this.version(41).stores({ demotedRows: 'id, store, demotedAt' }).upgrade(async () => {
      // Nothing moves at upgrade: demotion needs a settled engine price per
      // move, which the scheduled reprice backfill (`misconceptionRulesBackfill`,
      // late start, yield per row, persist per game) computes after boot.
    });

    // v42 — capabilityEvidence by GAME (David's phone, 2026-10-20: "Still not
    // filled in!"). The record pass looks up one game's rows three times per
    // game; with no index each lookup walked all ~12,000 rows, so 343 games
    // cost ~12 million row reads. An index only — Dexie builds it on open, no
    // row changes, so the upgrade has nothing to move.
    this.version(42).stores({ capabilityEvidence: 'id, tag, outcome, recordedAt, origin, sourceGameId, [tag+outcome]' }).upgrade(async () => {
      // Index only: nothing to migrate.
    });

    // v43 — LEARN MISSIONS (WO-MISSIONS-01, David 2026-10-21). One row per
    // mission per game: how it ended, where it missed, which seat. Read and
    // written only through `missions/missionRecord.ts`. Additive store, no
    // migration — an install from before this build has played no missions,
    // which is the truth.
    this.version(43).stores({ missionResults: 'id, gameId, missionId, at, [missionId+outcome]' });

    // v44 — THE CAMPAIGN (WO-CAMPAIGN-MASTER, Phase 0). The auto-dial loop's
    // state per card, boss games, and the per-game arrival of each card's
    // pattern (the ship gate). `missionResults` rows gain `scenario` and
    // `watcher` — unindexed, so no change to its store. Additive, no
    // migration: an older install has none of these, which is the truth.
    this.version(44).stores({
      dialState: 'missionId, updatedAt',
      bossAttempts: 'id, bossId, gameId, at',
      patternStats: 'id, missionId, patternId, gameId, at',
    });

    // v45 — LEARN FOCUS (WO-LEARN-FOCUS-01): one row per Learn free-play
    // game — its focus, how it was scaffolded, what the user found and
    // missed. The next game's pre-game line reads it. Additive, no migration.
    this.version(45).stores({ learnFocusResults: 'id, gameId, focus, at' });

    // v46 — EXPLORER ANSWERS ON THE DEVICE (WO-COURSE-01, 2026-10-28). Lichess
    // rate-limits the explorer by address and every user's lookup leaves
    // through Vercel's shared addresses, so live lookups failed most days.
    // `fetchLichessExplorer` keeps each answer here: served for 30 days without
    // asking, and past that whenever Lichess refuses. Additive cache, no
    // migration — an older install has asked nothing yet.
    this.version(46).stores({ explorerAnswers: 'key, savedAt' });

    // v47 — ONE READ PER BOARD, ACROSS GAMES (task #155, 2026-11-09). Learn's
    // next-board read and the price of the student's move from it are kept per
    // position (`boardReadStore`), so the same board in a second game is judged
    // from the same read and says the same verdict and the same better move.
    // Additive cache, no migration — an older install has kept nothing yet.
    this.version(47).stores({ boardReads: 'key, savedAt' });

    // v48 — THE READERS' STAMPS ARE INDEXED (2026-11-25, an App Store user's
    // phone in a /weaknesses crash loop). Finding "games not yet read" loaded
    // every game with its full analysis just to compare one stamp, several
    // times a launch until a pass completed. Indexed, the stamped set is a
    // keys-only read and only the unread rows are loaded (`stampScan`).
    // Index only: the browser builds it on open, no row changes.
    this.version(48).stores({
      games: 'id, source, eco, date, isMasterGame, openingId, positiveHalfRev, threatHalfRev, recordPriceRev, tacticsClassifiedRev, openingKeyRev',
      misconceptionTags: 'id, tag, source, status, createdAt, openingId, sourceGameId, rulesRev',
    }).upgrade(async () => {
      // Index only: nothing to migrate.
    });

    // v49 — WHOSE RECORD (PLAN-KIDS-PERSONA, David 2026-12-17: the kid keeps the
    // same record as main, keyed PER PERSON). Every record row now carries a
    // `profileId` (`recordProfile`), required at the writer; the readers see
    // only the active profile's rows. Every row stored before this build was
    // the one profile the device had, so it is stamped with the main profile.
    this.version(49).stores({
      misconceptionTags: 'id, tag, source, status, createdAt, openingId, sourceGameId, rulesRev, profileId',
      capabilityEvidence: 'id, tag, outcome, recordedAt, origin, sourceGameId, [tag+outcome], profileId',
      learnFocusResults: 'id, gameId, focus, at, profileId',
      puzzleMisses: 'id, tacticType, recordedAt, puzzleId, profileId',
      missionResults: 'id, gameId, missionId, at, [missionId+outcome], profileId',
    }).upgrade(async (tx) => {
      for (const name of RECORD_TABLES) {
        await tx.table(name).toCollection().modify((row: { profileId?: string }) => {
          if (row.profileId === undefined) row.profileId = MAIN_PROFILE_ID;
        });
      }
    });
  }
}

export const db = new ChessAcademyDB();
