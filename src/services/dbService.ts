import { db } from '../db/schema';
import { DEFAULT_VOICE_SPEED } from './voiceSpeed';
import { createDefaultSrsFields } from './srsEngine';
import { DEFAULT_THEME_ID } from './themeService';
import { OPENING_ID_ALIASES } from './openingService';
import { DEFAULT_STUDENT_RATING } from './ratingBands';
import { DEFAULT_PROFILE_NAME } from './playerIdentity';
import { DEFAULT_PUZZLE_RATING } from './studentPuzzleRating';
import type { UserProfile, PuzzleRecord, OpeningRecord, SessionRecord, FlashcardRecord } from '../types';
import type { UpdateSpec } from 'dexie';
import { leavingDevice } from './recordProfileData';
import { MAIN_PROFILE_ID } from './recordProfile';

// ─── Profile ──────────────────────────────────────────────────────────────────

export async function getOrCreateMainProfile(): Promise<UserProfile> {
  const defaultProfile: UserProfile = {
    id: 'main',
    name: DEFAULT_PROFILE_NAME,
    isKidMode: false,
    // 🔴 `currentRating` WAS 800, AND THE COMMENT JUSTIFYING IT DESCRIBED A
    // PATH THAT NO LONGER EXISTS — "until calibration runs at boot (imported
    // games, else the first-run skill picker)". The picker was deleted
    // 2026-09-02, so a student who never imports and has fewer than five coach
    // games simply STAYED at 800, and 800 buys (measured): only BLUNDERS are
    // ever taught, a 1-ply tactic scan, and a hint ladder that hands over the
    // answer on the first tap. That is the exact opposite of the locked rule
    // that an unrated student gets the FULL capabilities of the detectors.
    // It is now the one literal the app has for an unknown student.
    //
    // `puzzleRating` deliberately keeps its own cold start: the puzzle SRS
    // owns that ladder and moves it on solving, and it is a different skill
    // from playing strength (the reason the two fields exist).
    currentRating: DEFAULT_STUDENT_RATING,
    puzzleRating: DEFAULT_PUZZLE_RATING,
    strengthCalibrated: false,
    xp: 0,
    level: 1,
    currentStreak: 0,
    longestStreak: 0,
    streakFreezes: 1,
    lastActiveDate: new Date().toISOString().split('T')[0],
    skillRadar: {
      opening: 50,
      tactics: 50,
      endgame: 50,
      memory: 50,
      calculation: 50,
    },
    badHabits: [],
    preferences: {
      theme: DEFAULT_THEME_ID,
      boardColor: 'classic',
      pieceSet: 'staunton',
      showEvalBar: true,
      showEngineLines: false,
      soundEnabled: true,
      voiceEnabled: true,
      calcHintVoice: true,
      dailySessionMinutes: 45,
      aiProvider: 'deepseek',
      apiKeyEncrypted: null,
      apiKeyIv: null,
      anthropicApiKeyEncrypted: null,
      anthropicApiKeyIv: null,
      preferredModel: {
        // DeepSeek deprecated deepseek-chat/deepseek-reasoner (API 400s them);
        // v4-flash is the current fast tier. getModel.normalizeDeepSeekModel also
        // corrects any legacy value already stored on existing profiles.
        commentary: 'deepseek-v4-flash',
        analysis: 'deepseek-v4-flash',
        reports: 'deepseek-v4-flash',
      },
      monthlyBudgetCap: null,
      estimatedSpend: 0,
      elevenlabsKeyEncrypted: null,
      elevenlabsKeyIv: null,
      elevenlabsVoiceId: null,
      cloudEnabled: true,
      pollyVoice: 'ruth',
      voiceSpeed: DEFAULT_VOICE_SPEED,
      kokoroEnabled: true,
      kokoroVoiceId: 'af_bella',
      systemVoiceURI: null,
      highlightLastMove: true,
      showLegalMoves: true,
      showCoordinates: true,
      pieceAnimationSpeed: 'medium' as const,
      boardOrientation: true,
      moveQualityFlash: false,
      showHints: true,
      moveMethod: 'both' as const,
      moveConfirmation: false,
      autoPromoteQueen: true,
      masterAllOff: false,
    },
  };

  // Atomic upsert: StrictMode double-invokes the init effect in dev,
  // and audit-stream caught both invocations racing on db.profiles.add('main')
  // → ConstraintError. Wrapping in a 'rw' transaction serializes the
  // get/add against the same store, so the second caller sees the
  // first caller's row and returns it.
  return db.transaction('rw', db.profiles, async () => {
    const existing = await db.profiles.get('main');
    if (existing) return existing;
    await db.profiles.add(defaultProfile);
    return defaultProfile;
  });
}

export async function updateProfile(
  id: string,
  /** Plain fields, or a `preferencesPatch` — never a whole preferences
   *  object copied earlier (profilePreferences.ts). */
  updates: Partial<UserProfile> | UpdateSpec<UserProfile>,
): Promise<void> {
  await db.profiles.update(id, updates);
}

// ─── Puzzles ──────────────────────────────────────────────────────────────────

export async function updatePuzzleSrs(
  id: string,
  srsData: Pick<PuzzleRecord, 'srsInterval' | 'srsEaseFactor' | 'srsRepetitions' | 'srsDueDate' | 'srsLastReview'>,
): Promise<void> {
  await db.puzzles.update(id, srsData);
}

export async function recordPuzzleAttempt(
  id: string,
  correct: boolean,
): Promise<void> {
  const puzzle = await db.puzzles.get(id);
  if (!puzzle) return;

  await db.puzzles.update(id, {
    attempts: puzzle.attempts + 1,
    successes: correct ? puzzle.successes + 1 : puzzle.successes,
  });
}

// ─── Openings ─────────────────────────────────────────────────────────────────

export async function getRepertoireOpenings(): Promise<OpeningRecord[]> {
  return db.openings.filter((o) => o.isRepertoire).toArray();
}

export async function getOpeningById(id: string): Promise<OpeningRecord | undefined> {
  // Guard an undefined/empty key — `db.openings.get(undefined)` throws IndexedDB
  // `DataError: Provided data is inadequate` (route param typed `string` but
  // `string | undefined` at runtime; fire-and-forget callers → unhandled
  // rejection). No valid opening has a falsy id. See openingService.ts.
  if (!id) return undefined;
  // Alias FIRST. Some alias sources ALSO exist as their own (bare) DB record —
  // e.g. the Lichess ECO twin `c47-four-knights-game-glek-system` is seeded from
  // openings-lichess.json AND must resolve to the `glek-system` masterclass. A
  // direct-first lookup would return the bare twin and never reach the alias, so
  // resolve the alias before the direct id. See openingService.ts for rationale.
  const aliased = OPENING_ID_ALIASES[id];
  if (aliased) {
    const canonical = await db.openings.get(aliased);
    if (canonical) return canonical;
  }
  return db.openings.get(id);
}

export async function updateOpeningProgress(
  id: string,
  accuracy: number,
): Promise<void> {
  const opening = await db.openings.get(id);
  if (!opening) return;

  await db.openings.update(id, {
    drillAttempts: opening.drillAttempts + 1,
    drillAccuracy: (opening.drillAccuracy * opening.drillAttempts + accuracy) / (opening.drillAttempts + 1),
    lastStudied: new Date().toISOString(),
  });
}

// ─── Flashcards ───────────────────────────────────────────────────────────────

export async function updateFlashcardSrs(
  id: string,
  srsData: Pick<FlashcardRecord, 'srsInterval' | 'srsEaseFactor' | 'srsRepetitions' | 'srsDueDate' | 'srsLastReview'>,
): Promise<void> {
  await db.flashcards.update(id, srsData);
}

export async function generateFlashcardsForOpening(
  openingId: string,
): Promise<void> {
  const opening = await db.openings.get(openingId);
  if (!opening?.variations) return;

  const existing = await db.flashcards.where('openingId').equals(openingId).count();
  if (existing > 0) return; // Already generated

  const srsDefaults = createDefaultSrsFields();
  const cards: FlashcardRecord[] = opening.variations.map((variation, i) => ({
    id: `${openingId}-card-${i}`,
    openingId,
    type: 'best_move' as const,
    questionFen: opening.fen,
    questionText: `What is the key idea in the ${variation.name}?`,
    answerMove: null,
    answerText: variation.explanation,
    srsInterval: srsDefaults.interval,
    srsEaseFactor: srsDefaults.easeFactor,
    srsRepetitions: srsDefaults.repetitions,
    srsDueDate: srsDefaults.dueDate,
    srsLastReview: null,
  }));

  // WO-REAL-FIXES — bulkPut (upsert) instead of bulkAdd. Card ids are
  // deterministic (`${openingId}-card-${i}`), so a re-run of this
  // seeder collides on every existing row. Production audit Findings
  // 178 (cycle 6) + 252 (cycle 1) caught the resulting unhandled
  // ConstraintError. bulkPut makes re-seeding a no-op upsert.
  await db.flashcards.bulkPut(cards);
}

// ─── Sessions ─────────────────────────────────────────────────────────────────

export async function createSession(session: SessionRecord): Promise<void> {
  await db.sessions.add(session);
}

export async function updateSession(
  id: string,
  updates: Partial<SessionRecord>,
): Promise<void> {
  await db.sessions.update(id, updates);
}

export async function getRecentSessions(limit: number = 30): Promise<SessionRecord[]> {
  return db.sessions
    .orderBy('date')
    .reverse()
    .limit(limit)
    .toArray();
}

// ─── Export / Import ──────────────────────────────────────────────────────────

export async function exportUserData(): Promise<string> {
  // All ten store scans run inside ONE shared read transaction. Ten bare
  // `db.*.toArray()` in a Promise.all each open their own auto-transaction; on
  // iOS WebKit one can commit while another's cursor is mid-iteration →
  // "cursor that doesn't exist" / "Transaction aborted", failing the
  // backup/cloud-sync. Same fix pattern as coachContextSnapshot.
  const {
    profiles,
    sessions,
    openings,
    flashcards,
    games,
    mistakePuzzles,
    classifiedTactics,
    setupPuzzles,
    openingWeakSpots,
    meta,
    capabilityEvidence,
    misconceptionTags,
    demotedRows,
    missionResults,
    dialState,
    bossAttempts,
    patternStats,
    learnFocusResults,
  } = await db.transaction(
    'r',
    // Array-of-tables form (Dexie's typed overload caps at 5 individual table
    // args; the array overload is generic over the callback's return type).
    [
      db.profiles,
      db.sessions,
      db.openings,
      db.flashcards,
      db.games,
      db.mistakePuzzles,
      db.classifiedTactics,
      db.setupPuzzles,
      db.openingWeakSpots,
      db.meta,
      db.capabilityEvidence,
      db.misconceptionTags,
      db.demotedRows,
      db.missionResults,
      db.dialState,
      db.bossAttempts,
      db.patternStats,
      db.learnFocusResults,
    ],
    async () => {
      const [
        profiles,
        sessions,
        openings,
        flashcards,
        games,
        mistakePuzzles,
        classifiedTactics,
        setupPuzzles,
        openingWeakSpots,
        meta,
        capabilityEvidence,
        misconceptionTags,
        demotedRows,
        missionResults,
        dialState,
        bossAttempts,
        patternStats,
        learnFocusResults,
      ] = await Promise.all([
        db.profiles.toArray(),
        db.sessions.toArray(),
        // Repertoire openings only — keeps the export tractable for the
        // 3k+ row Lichess catalog. PR-4 adds `isFavorite` as a parallel
        // filter so favorited NON-repertoire openings also sync (the
        // rolodex reads the favorite flag, not isRepertoire).
        db.openings.filter((o) => o.isRepertoire || o.isFavorite).toArray(),
        db.flashcards.toArray(),
        db.games.toArray(),
        db.mistakePuzzles.toArray(),
        db.classifiedTactics.toArray(),
        db.setupPuzzles.toArray(),
        db.openingWeakSpots.toArray(),
        // WO-ROLODEX-UI-01 PR-4: include the meta key-value blob so
        // coachMemoryStore state (intendedOpening, savedPosition, the
        // rolodex's activeOpeningCardId / lastActiveRolodexColor /
        // favoritedAt / userOrderedFavorites, etc.) syncs across
        // devices via pushToCloud → Supabase. Previously stranded.
        db.meta.toArray(),
        // THE SKILL RECORD TRAVELS WITH THE GAMES (David 2026-10-19: "both").
        // It is the coach's knowledge of the student — a restored device that
        // has the games but not the record starts the student over.
        db.capabilityEvidence.toArray(),
        db.misconceptionTags.toArray(),
        // Slips and puzzles the one price demoted travel too — demoted is kept,
        // never deleted, so a restore must not lose them.
        db.demotedRows.toArray(),
        // How each Learn mission went — the record the next game's mission and
        // seat are read from (WO-MISSIONS-01).
        db.missionResults.toArray(),
        // The Campaign's progression state travels too (WO-CAMPAIGN-MASTER).
        db.dialState.toArray(),
        db.bossAttempts.toArray(),
        db.patternStats.toArray(),
        // Each Learn focus game's result — the next game's focus reads it
        // (WO-LEARN-FOCUS-01).
        db.learnFocusResults.toArray(),
      ]);
      // A CHILD's record rows leave the device only with a parent's consent
      // (PLAN-KIDS-PERSONA §D1): the backup and the cloud sync both come from here.
      const consent = profiles.find((p) => p.id === MAIN_PROFILE_ID)?.kidDataConsent === true;
      return {
        profiles, sessions, openings, flashcards, games,
        mistakePuzzles, classifiedTactics, setupPuzzles, openingWeakSpots, meta,
        capabilityEvidence: leavingDevice(capabilityEvidence, consent),
        misconceptionTags: leavingDevice(misconceptionTags, consent),
        demotedRows: leavingDevice(demotedRows, consent),
        missionResults: leavingDevice(missionResults, consent),
        dialState, bossAttempts, patternStats,
        learnFocusResults: leavingDevice(learnFocusResults, consent),
      };
    },
  );

  return JSON.stringify(
    {
      profiles,
      sessions,
      openings,
      flashcards,
      games,
      mistakePuzzles,
      classifiedTactics,
      setupPuzzles,
      openingWeakSpots,
      meta,
      capabilityEvidence,
      misconceptionTags,
      demotedRows,
      missionResults,
      dialState,
      bossAttempts,
      patternStats,
      learnFocusResults,
    },
    null,
    2,
  );
}
