/**
 * appAuditor
 * ----------
 * Unified rolling-window audit log for the whole app. Captures four
 * classes of issue:
 *
 *   1. Narration factual errors (piece-on-square, check/mate, etc.) —
 *      no live emitter since 2026-10-08 (the runtime auditor's only caller
 *      was deleted); the kinds stay so rows already logged on devices type.
 *   2. Uncaught runtime errors — global `window.onerror` / unhandled
 *      promise rejections. Installed by `installGlobalErrorHooks()` on
 *      app boot.
 *   3. Subsystem failures — TTS cascades, bad FENs, LLM errors,
 *      Stockfish timeouts, Lichess failures, Dexie writes. Logged
 *      explicitly by the owning service at the failure point.
 *   4. App state anomalies — React error boundary catches, navigation
 *      failures, FEN desyncs.
 *
 * Every entry lands in the same Dexie `meta` key under a rolling
 * window (`APP_AUDIT_LOG_MAX_ENTRIES`). The debug panel (Settings →
 * About → Narration audit) reads the whole log and exports it as a
 * markdown report via "Copy for Claude".
 *
 * Contract: every writer must be fire-and-forget.
 *   void logAppAudit({ ... });
 * The logger swallows its own errors — a failing audit write must
 * never break the feature path that raised it.
 */
import { db } from '../db/schema';
import { mirrorAuditEvent } from './analytics';
import { onCoachDecision, onLearnTurn, onNeedScore, type CoachDecisionRow, type LearnTurnRow, type NeedScoreRow } from './coachDecisionEvents';
import { onThinkingLesson } from './thinkingLessonEvents';
import { onThinkingTransfer } from './thinkingTransferEvents';
import { onSearchDepth } from './searchDepthEvents';
import { onDecisiveReason } from './decisiveReasonEvents';
import { onEndgameReview } from './endgameReviewEvents';
import { onOpponentMove } from './opponentMoveEvents';
import { onChatTurn } from '../coach/chatTurnEvents';
import { noteLearnEntry } from './learnTranscript';
import { engineLedger } from './engineLedger';
import { preferencesPatch } from '../db/profilePreferences';

const APP_AUDIT_LOG_META_KEY = 'app-audit-log.v1';
const APP_AUDIT_LOG_MAX_ENTRIES = 1500;

export type AuditCategory = 'narration' | 'runtime' | 'subsystem' | 'app';

export type AuditKind =
  // ONE row per mistake turn (mistakeLesson.composeMistakeLesson): its cause,
  // the slots it filled, and why it stayed silent — no FEN, no text.
  | 'mistake-lesson'
  // Grounded board-question router (coachApi.boardQuestion) — the aspect answered
  | 'coach-grounded-answer'
  // Temporary board-verdict prod triage logging (coachApi). Added here because
  // the emitting commit (0746efb) shipped without widening this union, which
  // broke `typecheck` on main for every session.
  | 'board-verdict-debug'
  // A TacticsLiveContext reached a consumer that was rendering for a DIFFERENT
  // board than the package was computed for (`TacticsLiveContext.fen` vs the
  // live fen). The package was REFUSED whole rather than filtered claim by
  // claim — a stale package is internally consistent, so per-claim checks
  // cannot see it. This should never fire: it means a ref or a closure handed
  // a consumer yesterday's board. If it does, find the producer (David
  // 2026-09-19, the "knight on b5" that had been captured 15 plies earlier).
  | 'tactics-context-stale'
  // Pro Games rewatch surface (/coach/pro-games)
  | 'pro-game-rewatch-opened'
  // A student picked a walkthrough fork (Learn deep-dive) — a NORMAL action.
  // Unmapped in AUDIT_EVENT_MAP on purpose (audit-stream log only, no PostHog
  // event): it used to borrow 'coach-tool-callback-rejected', so successful
  // forks showed up as rejections in the error data (David 2026-09-06).
  | 'walkthrough-fork-picked'
  // Narration — legacy kinds: no live emitter (2026-10-08); kept because
  // rows already logged on devices carry them.
  | 'piece-on-square'
  | 'hanging-piece'
  | 'check-claim'
  | 'mate-claim'
  | 'illegal-san'
  | 'sanitizer-leak'
  // Runtime errors
  | 'uncaught-error'
  // A route page's code failed to load (usually a chunk gone after a deploy);
  // `lazyPage` reloads once, then lets the ErrorBoundary show it.
  | 'lazy-page-load-failed'
  | 'unhandled-rejection'
  // Subsystem failures
  | 'tts-failure'
  | 'polly-fallback'
  | 'bad-fen'
  | 'stockfish-error'
  | 'llm-error'
  | 'lichess-error'
  | 'dexie-error'
  | 'network-error'
  // Storage-persistence grant snapshot, fired once per boot. Tells us whether
  // this device's IndexedDB is exempt from eviction — the signal that proves
  // (or disproves) that the 2026-07-29 data-loss fix is holding in the wild.
  | 'storage-persistence'
  // App state
  | 'error-boundary'
  | 'navigation-error'
  | 'fen-desync'
  // Runtime continuity detector (David 2026-06-02: "continuity errors are
  // important to look out for"). Fired by `continuityGuard` when a played
  // line (lesson / gem / plan / WLPP rung) hits a board jump (illegal move
  // from the prior FEN — the class the players' silent `catch{break}` used
  // to swallow), a misaligned narration/marker array, or a lead arrow that
  // doesn't point at the move it accompanies. Forwarded to PostHog Error
  // Tracking via the analytics defect bridge so it surfaces as an alert.
  | 'continuity-error'
  // Curated-lesson fallback (David 2026-06-02). Fires when the legacy
  // WalkthroughMode renders for an opening that should carry a hand-authored
  // LessonScript (pro-* — G9.3 Gate A). The GothamChess "pins the knight"
  // bug class — a board-inaccurate legacy fallback reaching a real user.
  // Forwarded to PostHog Error Tracking as a defect.
  | 'curated-lesson-fallback'
  // A surface rendered an empty / failed-to-load state where content was
  // expected (a played line with zero moves, a lesson that built no steps).
  | 'surface-empty-state'
  // The coach auto-taught an opening we have NO hand-built masterclass for —
  // fired once when the non-built handoff launches its walkthrough (David
  // 2026-07-16). `summary` = the opening name, `context` = { eco, oid, entry }.
  // Mirrored to PostHog as `unbuilt_opening_lesson` so a group-by on the name
  // ranks which openings testers most want a masterclass for.
  | 'unbuilt-opening-lesson'
  // In-app user bug report (David 2026-06-02). Emitted by BugReportPanel when
  // a tester taps "Report a problem" — carries their note + recent defect
  // context. Streams to the audit-stream AND PostHog (user_report event).
  | 'user-report'
  // In-app general feedback (David 2026-07-13). Emitted by the header
  // "Feedback" pill (QuickFeedbackButton) + Settings → About "Send feedback"
  // (FeedbackForm) when a user submits a note/praise/feature-request. Was
  // pure mailto/share (uncaptured, unalertable); now rides the audit-stream +
  // PostHog (feedback_submitted event) so it's durable and a session can
  // alert on it. Carries category + rating + message + reply-to.
  | 'feedback-submitted'
  // First-run / retroactive strength calibration (imports or skill picker)
  | 'strength-calibrated'
  // AI data-sharing consent decision (Apple 5.1.1(i) — AiConsentModal).
  // Records the user's Allow/Don't-allow choice for sending gameplay data to
  // the third-party AI + voice providers before any such call is made.
  | 'ai-consent-decision'
  | 'strength-band-picked'
  // Voice instrumentation (WO-LEGACY-VOICE-01)
  | 'voice-speak-invoked'
  | 'voice-speak-silenced'
  // Walkthrough narration diagnostic — fires when getNarrationFor
  // returns empty so silent rapid-fire bugs can be triaged from the
  // audit log alone.
  | 'walkthrough-narration-empty'
  // Phase-transition narration trail (WO-PHASE-FIX-02)
  | 'phase-transition-detected'
  | 'phase-transition-suppressed'
  // Narration latency (WO-POLISH-03)
  | 'narration-latency'
  | 'position-read-composed'
  // Phase narration latency (WO-PHASE-LAG-01)
  | 'phase-narration-latency'
  // Walk-the-game review trail (WO-REVIEW-02)
  | 'review-opened'
  | 'review-narration-spoken'
  | 'review-nav'
  // Additional review trail (WO-REVIEW-02a)
  | 'review-segments-generated'
  // Per-phase milliseconds of one review prep (2026-09-23) — where the
  // "Preparing…" wait goes, forwarded to PostHog as `review_prep_timing`.
  | 'review-prep-timing'
  | 'review-segments-parse-failed'
  // Walk-mode exploration (better-move arrow → student plays it →
  // "Resume game" snap-back). Fires when the student drags a piece
  // on the arrow-active board, and again when they tap Resume (or
  // navigate away → auto-resume).
  | 'review-walk-explored'
  | 'review-walk-resumed'
  // User explicitly tapped the big green "Start" button on the
  // review summary card to enter the walk-phase UI (replaces the
  // prior auto-enter-on-prep behavior).
  | 'review-walk-started'
  // "Show me" punishment-line playout on review screen — Stockfish
  // auto-plays 1-4 plies from seg.fenAfter so the student sees why
  // their move was a mistake/blunder. Silent v1, standard cadence.
  | 'review-show-me-started'
  | 'review-show-me-finished'
  // Engine lines on the review screen (WO-REVIEW-02b)
  | 'review-engine-lines-analysis-started'
  | 'review-engine-lines-analysis-complete'
  | 'review-engine-lines-toggled'
  | 'review-engine-candidate-explored'
  // Position-narration Stockfish cache (WO-PHASE-PROSE-01)
  | 'narration-stockfish-cache-hit'
  // Coach opening intent (WO-COACH-OPENING-INTENT-01)
  | 'coach-opening-intent-set'
  | 'coach-opening-intent-consulted'
  | 'coach-opening-intent-cleared'
  // Unified coach memory (WO-COACH-MEMORY-UNIFY-01). Mirrors the
  // coach-opening-intent-* kinds but fires from the new store actions;
  // the old kinds stay defined for backward compatibility with
  // historical audit logs.
  | 'coach-memory-intent-set'
  | 'coach-memory-intent-consulted'
  | 'coach-memory-intent-cleared'
  | 'coach-memory-position-saved'
  | 'coach-memory-position-cleared'
  | 'coach-memory-position-restored'
  | 'coach-voice-marker-extracted'
  // Progressive hint tiers (WO-HINT-REDESIGN-01)
  | 'coach-memory-hint-requested'
  | 'coach-memory-hint-recorded'
  // Live coach interjections (WO-LIVE-COACH-01)
  | 'coach-memory-conversation-appended'
  | 'live-coach-trigger-fired'
  | 'live-coach-trigger-suppressed'
  // Coach Brain spine (WO-BRAIN-01)
  | 'coach-brain-ask-received'
  | 'coach-ask-steered'
  // Full ask→answer pair for durable conversation capture (David 2026-07-10:
  // "add the audit tools to tell what the asks are — full access to the
  // conversations"). Mirrored to PostHog as `coach_answer` carrying the
  // complete `askText` + `answerText`, so we can read every coach turn.
  | 'coach-brain-answered'
  | 'coach-brain-envelope-assembled'
  | 'coach-brain-provider-called'
  | 'coach-brain-provider-retry'
  | 'coach-brain-tool-called'
  // Coach-tab full audit #19 — split for filterability. The
  // catch-all `coach-brain-tool-called` covers successful
  // dispatches; these two distinguish (a) tool requests the spine
  // didn't even attempt because the tool was excluded by the
  // resilience-fallback caller or didn't exist in the registry,
  // and (b) tool requests that THREW (vs returned ok=false; the
  // latter has tool-call-error already).
  | 'coach-brain-tool-skipped'
  | 'coach-brain-tool-threw'
  | 'coach-llm-model-selected'
  | 'coach-llm-provider-error'
  | 'coach-brain-intent-routed'
  | 'coach-intent-router-input'
  | 'coach-brain-tool-parse-result'
  | 'chat-panel-message-received'
  | 'coach-brain-answer-returned'
  | 'coach-brain-leading-artifact-stripped'
  | 'coach-brain-empty-collapse-retry'
  // (WO-FOUNDATION-02 trace harness deleted — was emitting ~9 audits
  // per spine call, doubling audit log size with no production
  // value once the cerebrum-dispatch question was answered. Removed
  // per Coach-tab full audit item #30. Source-tagged audits like
  // coach-brain-* + coach-tool-callback-rejected cover the same
  // observability needs without the noise.)
  // Surface migration trail (WO-BRAIN-02 onwards). Fired once per call
  // from a surface that has been migrated to coachService.ask. Used in
  // production logs to confirm the migrated path is the one running.
  | 'coach-surface-migrated'
  | 'review-need-coverage'
  // Every decision the ONE deciding door makes (David 2026-09-20: "I want
  // audit tools on all algo based builds"). One row per ply, carrying which
  // gate closed it and how many facts survived — so the WEIGHTING can be
  // trended by an audit instead of judged by reading prose.
  | 'coach-decision'
  // One entry per burst of Learn door decisions (learnTurnDoor.decideTurn) —
  // offered / spoke / lead / held lanes, aggregated like coach-decision.
  | 'learn-turn-decision'
  // One entry per "Learn how to think" question (thinkingLessonSession) —
  // step, stage, key size, how it was answered, where the board came from.
  | 'thinking-lesson'
  // A "Learn how to think" tier opened (every step of the tier below proven).
  | 'thinking-tier-unlocked'
  | 'thinking-lesson-refill'
  /** Learn how to think: the engine's verdict on one board's answer key
   *  (`thinkingLessonStart.checkBoard`) — passed, or dropped before it is asked. */
  | 'thinking-key-check'
  // The transfer reading (thinkingLessonStart.loadThinkingTransfer): per
  // thinking step, did a step KNOWN in lessons reach the student's GAMES —
  // counts per class plus each step's before/after slip windows.
  | 'thinking-transfer'
  // THE ENGINE LINES A LEARN MISTAKE LINE WAS READ FROM (2026-10-01). A
  // reason like "d5 was their move, to win a piece" comes off the live,
  // time-boxed PV; a deeper read may refute it, and without the source line a
  // walk cannot tell a wrong reader from a shallow line. One row per spoken
  // mistake line: the board, the move, the best line and the reply line.
  | 'learn-reason-source'
  // One held row written by a Learn teaching lane (capabilityEvidence.recordLaneEvidence).
  | 'lane-evidence'
  // One ANSWER row (capabilityEvidence.recordAnswerEvidence): a lesson tap,
  // an Analysis Practice read or the Review reading card — KNOW evidence.
  | 'answer-evidence'
  | 'concept-srs-pulled'
  | 'review-voice-package'
  // How deep Stockfish searched and whether the answer SETTLED
  // (`searchUntilStable`, David 2026-09-27: "algo the stockfish depth"). One
  // row per search — so an audit can hold that verdicts were voiced off
  // settled searches and that sharp positions went deeper than quiet ones.
  | 'search-depth'
  | 'decisive-reason'
  | 'endgame-review'
  // ONE ENGINE STRENGTH (P0b, 2026-10-04): one row per opponent move — the
  // surface, its declared purpose, the student strength, the offset and the
  // target it played at — so an audit can hold that every sparring opponent
  // read the same number (`opponentMoveEvents`).
  | 'coach-opponent-strength'
  // One student turn READ by the ONE-CHAT parser in shadow (P0a, 2026-10-04):
  // today's fast-path lane, the parsed kind, validation, agreement, latency.
  // The switch to serve the reading is taken on these rows.
  | 'chat-turn'
  // The NEED score's per-term breakdown, AGGREGATED. One row per ply would
  // be hundreds of Dexie writes per review (`computeNeed` runs over every
  // move), so the subscriber buffers and emits ONE distribution per burst —
  // which is what the row is for anyway: which term carried the plies, how
  // often the prior stood in, what share cleared the bar.
  | 'coach-need-scores'
  // WHICH RUNG of the rating confidence chain answered at boot
  // (imported-games / coach-games / profile / default) and with what
  // sample. The rating's OUTPUT was always visible; which source
  // produced it never was, so a chain always falling through to the
  // default looked identical to one working.
  | 'player-rating-estimated'
  // The home-opening computer's pick per colour (WO-HOME-OPENING-01 A3):
  // candidates, floor, the chosen family and why — so an audit can prove a
  // 3-game line never wins and a student override sticks.
  | 'home-opening-chosen'
  // Which puzzle themes the next puzzles target, and which arm of the student's
  // record chose each (red = an open hole from games/drills/puzzles, weak =
  // a puzzle theme missed over a real sample, grey = never tried, rotated).
  | 'puzzle-themes-targeted'
  /** Deep Run asked for a depth + rating and the selector served one (or hit
   *  the pool's cap, so the rating climbs instead). David 2026-10-01. */
  | 'deep-run-step'
  /** A Learn move graded at play time and whether it earned a reward (only
   *  finds do: clear-best, only-move, a parried threat, a punish, a gem).
   *  David 2026-10-01. */
  | 'learn-reward'
  /** The read a Learn move was judged from, taken when the student moved:
   *  the coach-turn probe, the eval bar's, or none (then the move goes
   *  ungraded — no verdict, no reason, no reward). iOS engine reads 2026-10-20. */
  | 'learn-move-read'
  /** A Learn turn's late wave thrown away, with why: the student moved on
   *  before its reads landed, or it failed. Every silence names its gate. */
  | 'learn-turn-dropped'
  /** LEARN MISSIONS (WO-MISSIONS-01, 2026-10-21). A mission started (its
   *  announce), a student move checked against it (pending / miss / pass /
   *  incomplete — the runner's decision), a rewind answered (try again / play
   *  on), and the result written to the record. */
  | 'mission-started'
  | 'mission-checked'
  | 'mission-answered'
  | 'mission-result'
  /** The "no attacks on pieces" dial changed the coach's reply
   *  (`mission-dial-swap`), or every acceptable reply attacked a piece and the
   *  least costly was played (`mission-dial-forced`). */
  | 'mission-dial-swap'
  | 'mission-dial-forced'
  /** WO-MISSIONS-02: the coach planted the middlegame mission's free piece. */
  | 'mission-plant'
  /** WO-MISSIONS-02: the plant window closed with no free piece (reason counts). */
  | 'mission-plant-none'
  /** WO-CAMPAIGN-MASTER: a card's or boss's scorers changed the coach's move. */
  | 'mission-scored'
  /** WO-LEARN-FOCUS-01: the focus picked for a Learn game, and why; every
   *  focus chance judged (one row per chance); the coach punishing a focus
   *  miss; the coach steering into a defend question. */
  | 'learn-focus-chosen'
  | 'learn-focus-turn'
  // THE MISTAKE LADDER (COACH-PERSONA §4): one row per rung climbed on Hint.
  | 'mistake-ladder'
  /** The question before the student's move, decided by the record of the
   *  chance's skill (WO-COACH-NEXT-TO-YOU-01 C2/C3). */
  | 'learn-focus-question'
  /** A phase focus's skill scored on the student's move (develop and castle,
   *  the attack on the king, endgame technique — `focusRotation`). */
  | 'learn-focus-skill'
  /** The coach preferred an equal trade in an ending the student leads
   *  (`focusTrades`, the focus's trade preference). */
  | 'focus-trade'
  /** The coach's slip that opened its own king to the student's attack
   *  (`attackPlant`). */
  | 'focus-attack-plant'
  | 'focus-punish'
  /** A technique ending (`bestPlay` on): the coach played its engine-best move. */
  | 'mission-best-play'
  | 'focus-steer'
  /** The coach steered toward a positional skill the student's record still needs (WO-SET-WEAKNESS-01). */
  | 'skill-steer'
  /** The coach planted a chance on the student's side of the focus, or
   *  looked and why it planted none (`focusPlant`). */
  | 'focus-plant'
  | 'castle-watch'
  /** A move the coach stopped and the student took back: the grader's
   *  verdict (filed / duplicate / not a mistake / unpriced …), with the evals. */
  | 'taken-back-puzzle'
  /** A record writer turned away a row whose move was the coach's, not the
   *  student's (`recordSeat.isStudentsMove`). A backup that should never fire. */
  | 'record-seat-refused'
  /** The board bar's Theory view on Learn / Play: the lecture it played (or why none). */
  | 'theory-view'
  /** WO-COURSE-01 D: the club replies a tab's reply tree shows, in the order
   *  the student's band and their own games put them (`ReplyTree`). */
  | 'club-replies-ordered'
  /** WO-CAMPAIGN-MASTER: a card with a briefing / a scenario went live; the
   *  game's per-phase recap. */
  | 'mission-briefing'
  | 'mission-scenario'
  | 'mission-recap'
  /** WO-CAMPAIGN-MASTER Lane B: the auto-dial loop turned one dial. */
  | 'mission-dial-step'
  /** WO-CAMPAIGN-MASTER Lane E: a boss game began (its targets) and ended. */
  | 'boss-started'
  | 'boss-result'
  /** The Weaknesses heat map rendered: red / green / grey per skill and which
   *  turned green since the last visit (David 2026-10-01). */
  | 'heat-map-shown'
  // The nine skill meters as the Weaknesses page read them (2026-10-18): each
  // meter's rating, deviation, event count and level — the algo audit row.
  | 'skill-meters-shown'
  /** The student opened the Up-next pick (kind + key) — David 2026-10-01. */
  | 'up-next-opened'
  /** The day's ring frozen: which bites, from which parts of the record. */
  | 'up-next-chosen'
  /** Home's rotating suggestion this app open: the ranked families, the one
   *  skipped as last open's, the one shown. */
  | 'home-suggestion-chosen'
  /** Today's ring closed: trained days this week, gold week, opening earned. */
  | 'today-ring-closed'
  // Which games a batch analysis run picked and in what order (A2): the
  // home openings' games first, then newest — so an audit can prove the
  // priority instead of reading a progress label.
  | 'analysis-batch-ordered'
  // The Training Plan's home-opening sections as built (A4): per colour the
  // family, its analysed share and which rep kinds the record earned.
  | 'home-opening-plan-built'
  // The heat map's GREEN half: how many capability tags clear the proven
  // bar, how many carry a break, and the bar's own values. The bar is a
  // MEASURED number (the knee at posedImportance 80), so which side of it
  // the tags fall on is the thing that has to be trendable when it moves.
  | 'capability-heat-map'
  // Rolodex deep link (WO-ROLODEX-PLUMBING-01). Fires when /coach/play,
  // loaded with `?opening=<name>&mode=middlegame`, finishes walking the
  // book line onto the board. (The spoken entry beat that also used this
  // kind is deleted: Play volunteers nothing, WO-STORY-MATRIX-01 P1-1.)
  | 'rolodex-entry-beat'
  // Training Plan rolodex active-card pointer changes (WO-ROLODEX-UI-01
  // PR-1). Fires when a card becomes the front of its color's stack,
  // which is also the signal that bumps lastActiveRolodexColor (drives
  // the mobile manila-tab default). Filter on this kind to trace
  // "which card has been at the top of which folder over time."
  | 'coach-memory-rolodex-active-card-set'
  // Training Plan rolodex per-color custom drag order (WO-ROLODEX-
  // UI-01 PR-4). Fires every time the user reorders cards via the
  // long-press drag gesture OR the page's mount-time reconciliation
  // resolves a new sequence (prepending new favorites, pruning
  // unfavorited entries). Filter on this to trace "what's the user's
  // intentional repertoire arrangement vs the system's defaults."
  | 'coach-memory-rolodex-order-set'
  // Star animation when an opening is favorited from any surface
  // (WO-ROLODEX-UI-01 PR-5). Fires from StarAnimationLayer when a
  // source surface (OpeningCard, OpeningDetailPage, ProPlayerPage)
  // triggers a ghost slide toward the Coach nav tab. Always
  // accompanies the toggleFavorite that produced it; filter on this
  // when you want to confirm visual feedback rendered for a
  // favorite action vs just the underlying state change.
  | 'star-animation-triggered'
  // Coach-hub navigation (WO-COACH-UNIFY-01 audit item #15). Fires
  // when the user taps a tile on the Coach hub so a "I went to
  // Coach but ended up somewhere else" report has a trail.
  | 'coach-hub-tile-clicked'
  // GlobalCoachDrawer state transitions (WO-COACH-UNIFY-01 audit
  // item #16). Open / close / minimize / handoff-to-play are all
  // observable via this kind.
  | 'coach-drawer-state'
  | 'coach-drawer-handoff'
  // Tool callback rejections at the surface layer (WO-COACH-UNIFY-01
  // audit item #12). Distinguishes "spine rejected SAN" from
  // "surface rejected SAN" — the latter is what fires when the
  // SOVEREIGNTY check or chess.js refuses a move.
  | 'coach-tool-callback-rejected'
  // Walk-phase prep skipped (WO-COACH-UNIFY-01 audit item #26).
  // Distinguishes empty-segments / parse-failed / adapt-failed
  // from "still loading" so a "review never showed walk UI"
  // report has a concrete reason.
  | 'review-walk-skipped'
  | 'review-walk-merged'
  | 'review-turning-plan'
  | 'review-reads-depth'
  // Biweekly chess.com / lichess auto-import scheduler.
  | 'auto-import-completed'
  | 'auto-import-failed'
  // Stockfish performance instrumentation (WO-STOCKFISH-SWAP-AND-PERF).
  | 'stockfish-cache-hit'
  | 'stockfish-cache-miss'
  | 'stockfish-prefetch-fired'
  // Stockfish multi-thread / single-thread variant resolution
  // (WO-STOCKFISH-SAB-FALLBACK).
  | 'stockfish-variant-resolved'
  // Stockfish runtime fallback — multi-thread bundle was selected
  // (capabilities present) but failed at runtime, so the engine
  // re-spawned the single-threaded bundle. Capped at one attempt
  // per session. (WO-STOCKFISH-RUNTIME-FALLBACK).
  | 'stockfish-variant-fallback'
  /** The batch-analysis worker pool failed to spawn and fell back to the
   *  sequential singleton — the "stuck at 1" path. Was console-only until
   *  2026-09-05, which hid the asm spawn-timeout regression from every audit. */
  | 'analysis-pool-fallback'
  /** A board read (`boardReadOffThread`) ran its computers on the MAIN thread:
   *  no Worker here, the worker failed, or its input could not be cloned. */
  | 'board-read-worker-fallback'
  | 'analysis-pool-warmed'
  | 'analysis-game-done'
  | 'analysis-sweep-summary'
  /** Batch-analysis failure modes that used to end a run silently (walk
   *  2026-10-04 #17): a game that threw and was skipped, a wedged worker lost
   *  from the pool, the pool emptied mid-package (rest run sequentially), and
   *  a whole run rejecting. */
  | 'analysis-game-failed'
  | 'analysis-worker-lost'
  | 'analysis-pool-exhausted'
  | 'analysis-run-failed'
  | 'analysis-review-done'
  // Stockfish analysis stalled — the `go` command was sent but no
  // bestmove came back within the watchdog window. The dominant
  // symptom of a dead eval bar on iOS, where the lila/sf16-7 bridge
  // can fail silently. Surfaces WHY the bar is stuck at 0.0
  // (David 2026-06-15).
  | 'stockfish-analysis-stalled'
  // The same watchdog firing on a search that ran while the page was HIDDEN:
  // iOS froze the worker and the timer together, so the miss proves nothing
  // about the engine. Its own kind so it is a product event, never a
  // `$exception` that emails David (2026-11-25: backgrounded stalls were most
  // of his PostHog error mail).
  | 'stockfish-analysis-suspended'
  // The crash-loop breaker held heavy work because the last session's web
  // view was killed in front of the student (2026-11-25, sessionWatch).
  | 'crash-loop-breaker'
  | 'launch-landed-home'
  // A line from ANOTHER search reached an open read (its first move is not a
  // move of the read's side to move) and was ignored. The shared worker carries
  // no search id, so this counts how often two searches crossed (walk
  // 2026-10-07: a crossed read flipped a Learn verdict's sign).
  | 'stockfish-foreign-line'
  // OTA (Capgo capacitor-updater) lifecycle — emitted by otaObserver on native
  // to make "the OTA hasn't worked once" (David 2026-07-24) OBSERVABLE instead
  // of guessed. ota-boot carries the decisive per-launch snapshot (running vs
  // builtin bundle); the rest trace the update journey (available → download →
  // set → app-ready) and where it breaks (download/update-failed, or set with
  // no following app-ready = the auto-revert).
  | 'ota-boot'
  /** A downloaded-but-unapplied OTA bundle was applied at cold launch (or the
   *  attempt was skipped) — see otaObserver.installStagedBundleOnLaunch. */
  | 'ota-launch-install'
  | 'ota-update-available'
  | 'ota-download-complete'
  | 'ota-download-failed'
  | 'ota-update-failed'
  | 'ota-no-need-update'
  | 'ota-set'
  | 'ota-app-reloaded'
  | 'ota-app-ready'
  // Eval-bar caller-level miss: the bar requested an analysis but it timed
  // out / came back empty, so the bar never updated — distinct from an engine
  // crash (the engine may be fine but too slow for the 5s bar budget). Catches
  // the "engine works but eval bar frozen" class (David 2026-06-15 gap audit).
  | 'eval-bar-analysis-failed'
  // Coach-turn resilience — three-tier fallback chain that ensures
  // the coach never hangs mid-game when Stockfish stalls or any
  // other tool dispatch hangs. (WO-COACH-RESILIENCE).
  // Level 1: primary 15 s ask timed out; retrying without
  // stockfish_eval (the most common stall vector when the engine is
  // hung).
  | 'coach-move-stockfish-bypassed'
  // Level 2: Level 1 also timed out; retrying with NO data tools
  // and a system addendum telling the brain to play from its own
  // chess knowledge.
  | 'coach-move-llm-fallback'
  // Level 3: Level 2 also timed out; picking a deterministic legal
  // move from chess.js so the game never freezes. Last-resort.
  | 'coach-move-emergency-pick'
  // WO-DEEP-DIAGNOSTICS — diagnostic-only kinds added so the next
  // production cycle's audit log can definitively answer "which build
  // was the user on?", "what is Lichess actually returning?", "did
  // the voice intent dispatch reach the surface callback?".
  // -------------------------------------------------------------
  // App-boot snapshot. Fired once on first mount with: buildId, PWA
  // standalone-mode flag, SW state, navigator.onLine, user-agent.
  | 'app-boot'
  // Periodic JS-heap pressure snapshot (every 30 s from App.tsx).
  // Lets a post-crash audit-log dump show memory ramp in the
  // seconds leading up to a tab kill, not just the silence right
  // before the renderer died.
  | 'memory-snapshot'
  // Lichess health probe. Fires from a Settings → debug button OR
  // when fetchLichessExplorer / fetchCloudEval throws — captures the
  // exact error shape (name, message, cause, navigator.onLine, the
  // attempted URL, and the headers actually sent).
  | 'lichess-health-probe-result'
  // Voice flow trace. One entry per stage so a "voice take-back
  // didn't take back" report has a complete causal chain.
  | 'voice-transcript-received'
  | 'voice-route-result'
  | 'voice-callback-invoked'
  | 'voice-callback-result'
  | 'voice-game-state-after'
  // WO-REAL-FIXES — phase narration deterministic fallback. Fires
  // when the LLM call times out / errors and we render a built-in
  // transition template instead of leaving the user with silence.
  // Opening-tour wiring (WO-COACH-TOUR-WIRING). One entry per quiz
  // lifecycle stage so a "the coach asked me to play Nf3 and then
  // ignored my move" report has a complete causal chain. Also fires
  // when the coach kicks off a walkthrough from the chat surface.
  | 'quiz-started'
  | 'quiz-resolved'
  | 'quiz-cancelled'
  | 'walkthrough-started-from-coach'
  // WO-COACH-PERSONALITIES (PR B). Fires when the user picks a new
  // personality OR adjusts a dial in Settings — joined with the
  // existing coach-brain-envelope-assembled audits so a "why does the
  // coach sound different in this build?" report can be answered
  // by walking the timeline.
  | 'coach-personality-changed'
  // WO-COACH-OPPONENT-FX. Fires every time the coach commits a move on
  // the board. Confirms the coach-move FX path (sound + last-move
  // highlight) ran — joined with the absence/presence of a matching
  // voice/sound event in the next audit window to diagnose which leg
  // of the FX is missing if the user reports silence.
  | 'coach-move-fx-emitted'
  // WO-COACH-MATE-FLOOR. Fires when the coach's mate-floor safety
  // check vetoed the LLM's pick because it walked into a forced mate
  // (≤ 2 plies). Override is the engine bestmove. Counting these in
  // production tells us how often the LLM picks losing moves — a
  // high rate means the prompt or rating-tier calibration needs work.
  | 'coach-move-mate-floor-triggered'
  // WO-COACH-RATING-FLOOR. Fires when the coach's quality-floor safety
  // check vetoed the LLM's pick because the centipawn loss vs the
  // engine's bestmove exceeded the student's rating-tier threshold.
  // Counting these tells us whether the cp-loss thresholds are tuned
  // correctly per tier (too many at intermediate = floor too tight;
  // too few at master = floor too loose).
  | 'coach-move-quality-floor-triggered'
  // WO-COACH-PERSONALITY-VOICE. One entry per Polly speak() call with
  // the resolved voice + active personality + dial settings. Captures
  // the cross-product of voice × personality × dials in production so
  // we can see which combinations users actually run (and whether any
  // pairing produces empirically bad output we should warn about).
  // Joins with the existing `voice-speak-invoked` audit on timestamp
  // for the full picture.
  | 'coach-narration-spoken'
  // A Learn line the voice never reached: queued, then superseded by the next
  // move or a question (OS-1 replay 2026-10-19: verdicts logged as spoken at
  // enqueue were never voiced). Pairs with `coach-narration-spoken`, which is
  // now logged when the voice STARTS a line.
  | 'coach-narration-dropped'
  // What the BOARD said alongside the voice — the lead-the-eye arrows and
  // square highlights a narration lane painted. Pairs with the
  // `coach-narration-spoken` event on the same fen so an audit can prove the
  // locked rule held: every square the coach NAMED was also marked. A log with
  // narration events and no annotation events on the same turn is the exact
  // defect David caught on prod (2026-08-10) — four squares spoken, a bare
  // board.
  | 'coach-board-annotation'
  // WO-COACH-FX-DIAG. Diagnostic checkpoints inside the coach-turn
  // flow so the next audit log can pinpoint exactly where the FX
  // path breaks. Joined with the existing coach-move-fx-emitted
  // audit: if a checkpoint fires "reached applyCoachMove" but no
  // coach-move-fx-emitted follows, the bug is inside applyCoachMove
  // itself; if a "cancelled-at" checkpoint fires before the FX, the
  // coach-turn cleanup is firing too aggressively. Temporary —
  // remove once the FX-missing root cause is fixed and verified.
  | 'coach-turn-checkpoint'
  // Per-move narration audit (WO-MOVE-NARRATION-REENABLE). Fires from
  // CoachGamePage (blunder + non-blunder branches), narrateMove() in
  // coachAgentRunner, and CoachPlaySessionView whenever a move-level
  // speak is dispatched — and from the gating branch that skipped it
  // (verbosity 'off' / empty commentary / narrationMode disabled).
  // Joined with voice-speak-invoked so a "I have commentary on but
  // hear nothing after my move" report has a complete causal chain.
  | 'coach-move-narration-fired'
  | 'coach-move-narration-skipped'
  // board-reset-mid-game diagnosis (David 2026-05-31): which reset path
  // fired (handleRestart / handleColorChange) + a fresh-mount marker, so
  // an un-reproducible mid-game reset names its trigger in the stream.
  | 'coach-play-reset'
  | 'coach-play-mounted'
  // Opening auto-detection trail (WO-CONVERSATIONAL-OPENING-COACH).
  // Fires once per move from CoachGamePage when detectOpening() runs
  // against the SAN history. Captures: detected eco/name/plyCount and the
  // resolution source (URL subject vs committed intent vs auto-detect vs
  // nothing). The full-game audit asserts its games' openings are distinct
  // off these names.
  | 'coach-opening-auto-detected'
  // Find-the-Square drill (David's 2026-05-19 spec). Fires once per
  // round start with the target list — pair with downstream
  // findSquareAttempts rows in Dexie to reconstruct per-round timing.
  | 'find-square-round-start'
  // One row per round RESULT — completed (every target found) or missed
  // (the wrong square, with what was asked and what was clicked). Board
  // vision has no misconception tag, so this is its honest record: the
  // round-start row says what was asked, this one says how it went.
  | 'find-square-round-result'
  // Diagnostic audits added to identify root causes for user-reported
  // bugs WITHOUT guessing the fix. Each one captures the inputs that
  // would otherwise require speculation. Once the audit log shows the
  // failure mode for each, the next PR can fix from evidence.
  // -----------------------------------------------------------------
  // Review playback step trail. Fires from useReviewPlayback.commitPly
  // every time the ply changes — captures from-ply, to-ply, nav source
  // (goForward / goBack / goToStart / goToEnd / jumpToPly), the SAN at
  // the destination, and whether speech was requested. Diagnoses
  // "review skips two pieces" reports: if `to - from > 1` from a
  // goForward call, the bug is concrete.
  | 'review-playback-step'
  // Engine-lines layout state. Fires from CoachGameReview when the
  // engine-lines panel is toggled — captures viewport orientation,
  // viewport width/height, board container width before/after the
  // toggle. Diagnoses "showing lines shrinks the board" reports by
  // making the dimension diff measurable instead of subjective.
  | 'engine-lines-layout-state'
  // TTS overlap detection. Fires from voiceService.speakInternal when
  // a new speak() arrives while a previous utterance is still playing.
  // Captures the new utterance preview, the previous-tier (polly /
  // web-speech), and the caller source if available.
  // Diagnoses "two voices at once" reports — every overlap leaves a
  // record so we can see which surfaces are racing.
  | 'tts-concurrent-speak'
  // Tool-call error capture. Fires from coach/coachService.ask when a
  // tool invocation returns an error — captures tool name + full error
  // text + arguments. Diagnoses tool dispatch issues like the
  // "aiColor must be 'white' or 'black'" we saw on local_opening_book
  // by surfacing the exact arg that failed.
  | 'tool-call-error'
  // WO-PLAN-B coach-move fast path. Fires when the coach-turn skips
  // the LLM spine entirely and uses opening book / Stockfish bestmove
  // directly. Replaces 8s of multi-trip LLM tool dance with ~250ms of
  // deterministic move selection. Spine still runs as fallback if the
  // fast path can't produce a legal move.
  | 'coach-move-fastpath'
  // Coach FX cancellation race — fires when the coach-turn effect was
  // aborted (game.fen changed, useEffect re-fired) AFTER chess.js was
  // already mutated. We commit the FX path anyway to keep
  // gameState.moves in sync with the chess instance and to ensure the
  // last-move highlight, sound, narration, and move-list entry land
  // on the coach's move.
  | 'coach-move-fx-cancellation-ignored'
  // WO-NARR-POLICY-01 — proactive tactic alert spoken after the coach
  // sets up a threat on the board. Stockfish-driven (no LLM round-trip),
  // fires under verbosity in {'key-moments', 'every-move'}.
  | 'coach-tactic-alert-spoken'
  // Phase 5 visual-signature audits. Captured so a "this UI feels broken"
  // report has a concrete trail of what the user saw.
  // ---
  // route-changed: fires on every URL change. Lets a session reconstruct
  // navigation flow from the audit log alone (e.g., "user clicked the
  // Coach tab and ended up at /weaknesses" — was it a NavLink that
  // routed wrong, or a programmatic redirect?).
  | 'route-changed'
  // scroll-hint-state: fires when the gold-bar comet activates or
  // deactivates (overflow-detected, scroll-discovered, end-reached).
  // Diagnoses "the gold bar isn't moving" reports.
  | 'scroll-hint-state'
  // asset-load-error: fires when a piece sprite or other static asset
  // fails to load. Hooked into ConsistentChessboard's overlay path so
  // the Phase 1.3 bishop-sprite report has a Network-tab-like trail
  // even from a non-DevTools session.
  | 'asset-load-error'
  // /weaknesses (Game Insights) observability trail. The surface was
  // observability-blind before this audit — zero audit hooks meant
  // the audit stream couldn't see when the student refreshed the
  // report, kicked off background analysis, or routed a search
  // query. Each of these now fires a distinct kind so a "I tapped
  // analyze and nothing happened" report has a record.
  | 'weakness-report-refresh'
  | 'weakness-report-analyze-kickoff'
  | 'weakness-report-search-routed'
  | 'weakness-report-search-fallback'
  // ─── Tactics tab (TACTICS_SHOULD_WORK.md) ────────────────────────────
  // Mirrors the F1 fix from PR #504 (zero `logAppAudit` calls in
  // /weaknesses) — same disease applied across all 11 tactics
  // surfaces. The audit-stream live-watch couldn't see any tactics
  // interactions before this. One generic kind covers every surface
  // and step; the `source` field carries the specific surface +
  // action so downstream consumers can slice.
  | 'tactics-surface-event'
  // ─── Analytics backbone (ANALYTICS_AUDIT.md, Tier 1-3) ───────────────
  // The audit log already captures forensic events; these kinds carry
  // the *analytic* signal a coach brain or weakness/strength report
  // needs. Each is fire-and-forget on the user's interaction path.
  //
  // Tier 1 — confessed weakness signals.
  // `move-attempt`: emitted on EVERY move input across puzzle,
  //   walkthrough, endgame playout, and coach-play surfaces. Carries
  //   { surface, fen, attemptedSan, correctSan?, isCorrect,
  //     moveMethod: 'drag'|'click', timeFromPositionEnterMs,
  //     sourceId? (puzzleId/lessonId/gameId), tacticType?, phase? }.
  //   Drives moveAttemptsPerPuzzle, decision-reversal joins, hint
  //   effectiveness joins.
  | 'move-attempt'
  // `hint-revealed`: extended hint-system audit superseding the older
  //   `coach-memory-hint-{requested,recorded}` (kept for compat).
  //   Carries { source, surface, reason: 'student-tap'|'auto-reveal'|
  //   'coach-initiative', tier: 0|1|2|3, timeToRevealMs, fen,
  //   tacticType?, phase?, openingEco? }. Effectiveness joined at
  //   query time with the next move-attempt on the same FEN.
  | 'hint-revealed'
  // `coach-board-claim-blocked`: the runtime boardClaimValidator
  //   disproved a free-text board claim in live coach prose (an
  //   impossible pin, a piece named on a square it isn't on) and the
  //   offending sentence was dropped before being spoken / displayed.
  //   Carries { surface, sentence?, dropped?, violations[] }, fen. This
  //   is the observability signal for the live-prose hallucination class
  //   the build-time narrationAccuracy gate can't see.
  | 'coach-board-claim-blocked'
  // `position-dwell`: time spent on a position before leaving it
  //   (moved away, navigated, session-end). Cheap timer pattern —
  //   emit on exit, not entry. Carries { surface, fen, dwellMs,
  //   exitReason: 'moved'|'navigated'|'session-end' }.
  | 'position-dwell'
  // Tier 2 — high-volume engagement.
  // `engine-lines-dwell`: emitted when the engine-lines panel closes,
  //   with the duration it was open. Joins with the existing
  //   `review-engine-lines-toggled` for open-event metadata.
  | 'engine-lines-dwell'
  // `insights-tab-switched`: emitted on /weaknesses tab swap. The
  //   global `route-changed` audit doesn't see in-page tab state.
  | 'insights-tab-switched'
  // `endgame-playout-attempt`: emitted per attempt inside an endgame
  //   playout. Replaces the rollup-only `endgameProgress.totalWrongAttempts`
  //   with a per-attempt trail. Carries { lessonId, attemptedSan,
  //   isCorrect, attemptIndex, fen }.
  | 'endgame-playout-attempt'
  // Tier 3 — narration interaction.
  // `narration-replay`: student tapped replay on the last narration block.
  | 'narration-replay'
  // `narration-muted` / `narration-unmuted`: voice toggle audit.
  | 'narration-muted'
  | 'narration-unmuted'
  // Tier 4 — session shape.
  // `session-shape`: emitted on session end with surfaces visited +
  //   time per surface + dominant phase. Companion to db.sessions which
  //   is currently orphaned (write-only).
  | 'session-shape'
  // Tier 5 — second-pass additions (post-review).
  // `move-reversed`: drag-and-drop reversal — piece picked up, legal-move
  //   dots shown, piece returned without playing. The hesitation IS the
  //   signal. Carries { surface, fen, pickedUpSquare }.
  | 'move-reversed'
  // `puzzle-skipped`: skip button engaged. Different from wrong — an
  //   engagement weakness, not a skill weakness.
  | 'puzzle-skipped'
  // `repeat-mistake`: emitted when a previously-recorded mistake puzzle
  //   is attempted AGAIN and the student plays the SAME wrong move.
  //   Highest-signal weakness row — "you make the same mistake twice."
  | 'repeat-mistake'
  // `lesson-started` / `lesson-completed` / `lesson-abandoned`: per-
  //   walkthrough lifecycle. Abandon = exit before the final step.
  | 'lesson-started'
  | 'lesson-completed'
  | 'lesson-abandoned'
  // `coach-question-topic`: best-effort topic classification on
  //   `coach-brain-ask-received`. Captures what the student asks about
  //   — their questions reveal their gaps better than their moves.
  | 'coach-question-topic'
  // `srs-session-{start,complete}`: opening trainer review-session
  //   trail. Lets us see in the audit stream when David opens the
  //   trainer and how many cards he's clearing per session — useful
  //   signal for tuning the daily cap and the per-card budget.
  | 'srs-session-start'
  | 'srs-session-complete'
  // `analytics-self-audit`: emitted by the in-app AnalyticsAuditPanel
  //   when the user opens the coverage view. Lets the audit stream see
  //   that David is actively inspecting the analytic surface.
  | 'analytics-self-audit'
  // WO-COACH-MASTER-INTEGRATION — four-layer pipeline that grounds the
  //   coach in master-game data so it never invents SANs / frequencies
  //   / player names / years. The runtime instrument of CLAUDE.md G3.
  // `master-play-prefetch`: watcher kicked off a lookup ahead of the
  //   user asking. Details carry `trigger` ('move' / 'lookahead' /
  //   'walkthrough-preload'), `source` ('local' / 'lichess-live' /
  //   'none'), `latencyMs`, `cacheState` ('hit' / 'miss-fresh').
  | 'master-play-prefetch'
  // `master-play-lookup`: resolver call from pre-injection or the LLM
  //   tool path. Details carry `source`, `moveCount`, `totalGames`,
  //   `latencyMs`, `triggeredBy` ('pre-injection' / 'llm-tool-call' / …).
  | 'master-play-lookup'
  // `claim-validator-trip`: post-response gate caught an ungrounded
  //   chess claim. Details carry `kind` ('san' / 'numeric' / 'entity' /
  //   'comparative'), the claim text, the reason, and `retryNumber`.
  | 'claim-validator-trip'
  // `kid-question-answered`: the kid "Ask the Coach" box answered a question.
  //   Details carry `answerKind` (hint / where-can-it-go / is-it-safe /
  //   concept / look-at-board) — every answer is computed, so this row says
  //   WHICH computer answered (read by audit-kid-llm-hallucination.mjs).
  | 'kid-question-answered'
  // `master-play-enforcement-fallback`: 2-retry budget exhausted; the
  //   coach served the stock "I can't verify which moves are sound"
  //   response. Last-line G3 protection.
  | 'master-play-enforcement-fallback'
  // `coach-grounding-coverage`: which lane served a coach turn — the
  //   coverage telemetry for the grounding-inversion. `lane` in the summary:
  //   an assembler intent (grounded), `safe-default-position` (computed
  //   eval/best-move fallback), `safe-default-stock` (honest can't-verify),
  //   `conversational` / `conversational-stripped` (non-chess phrasing lane).
  //   Drives the free-LLM fall-through rate toward zero — see the coach
  //   grounding plan. Every unmapped chess turn should read grounded or stock,
  //   never a free-LLM chess answer.
  | 'coach-grounding-coverage'
  // `coach-setting-changed`: the coach mutated a user preference on command
  //   (settings-as-actions). `key` in the details names which pref changed
  //   (coachVoiceOn / coachNarration / showHints / cloudEnabled). Safe
  //   whitelist only — keys/backup/destructive are never reachable.
  | 'coach-setting-changed'
  // `coach-llm-call`: the grounding-inversion leak audit (STEP E). Fires on
  //   EVERY coach-facing LLM call with `grounded` in the summary/details:
  //   grounded=true  → the answer was COMPUTED in code and routed through the
  //                    `voiceFacts` chokepoint (the LLM only phrased facts).
  //   grounded=false → the LLM still reasoned/narrated freely (the general
  //                    chat fallback, or a grounded-by-injection narration
  //                    path like move commentary / reports). Details carry the
  //                    detected `intent`, the `surface`, and the raw question,
  //                    so audit-stream / PostHog show every remaining ungrounded
  //                    call as a closeable list. This is how "no LLM decisions
  //                    anywhere?" becomes a measured answer instead of a claim.
  | 'coach-llm-call'
  // Book grounding (chess-concepts.json — 7 Gutenberg classics).
  //   Fires whenever the coach OR the opening narrator injects a
  //   passage from Capablanca / Lasker / Staunton / Young / Edge /
  //   Bird into the LLM's system prompt. The audit's summary names
  //   the surface (`coachApi.bookGrounding` /
  //   `openingGenerator.bookGrounding`) and char count. Used to
  //   confirm the wiring is live + measure injection frequency.
  | 'book-grounding-injected'
  // Opening-play opponent move source trail. Fired by
  //   `coachGameEngine.getAdaptiveMove` for every move the opponent
  //   makes once past the canonical repertoire line. The `source`
  //   field tells you which layer answered: 'masters' (local DB or
  //   live Lichess masters), 'stockfish-best' / 'stockfish-variety'
  //   / 'stockfish-fallback', or 'random'. Diagnostic for "opponent
  //   doesn't use the DB" complaints.
  | 'coach-opponent-move-source'
  // The home steer's index was (re)built ahead of a move — colour, family,
  //   positions indexed, games read, buildMs and what triggered it (boot /
  //   import / mount / pick). A `home-steer-miss` with no warm row before it
  //   is a prewarm that never ran; one WITH a warm row is a real miss.
  | 'home-steer-warmed'
  // Both masters miss + masters lookup error variants — separate so
  //   you can tell "no data for this position" from "network /
  //   parser failure".
  | 'coach-opponent-masters-miss'
  | 'coach-opponent-masters-error'
  // Stockfish-side failure during opponent-move selection. Fires
  //   when analyzePosition rejects or times out and we have to fall
  //   through to getBestMove / random.
  | 'coach-opponent-stockfish-error'
  // Higher-level opponent-move audits emitted by the OpeningPlayMode
  //   dispatch site (one per move). Includes the source field from
  //   getAdaptiveMove plus the chosen UCI + opening context. Used by
  //   the play-mode regression audits.
  | 'opening-play-opponent-move'
  | 'opening-play-opponent-error'
  // Eval-bar pipe diagnostics for /openings/<id>/play. Distinguish
  //   normal updates from PrefetchDropped (expected during opponent
  //   brain calls) and hard errors.
  | 'opening-play-eval-updated'
  | 'opening-play-eval-prefetch-dropped'
  | 'opening-play-eval-error'
  // Audit-instrumentation phase-1 (2026-05-19): new event kinds added
  // alongside the audit fixes for the 9-bug rerun. Each one closes a
  // visibility gap surfaced while triaging the live audit log.
  //
  // chip-tap-resolved: emitted on every chip / picker-tile tap.
  //   Carries the chip text, the resolved opening name, and the
  //   resolution path (alias / fuzzy / canonical / context-aware /
  //   conversational). Was buried inside `coach-surface-migrated`
  //   before; standalone kind makes it queryable.
  | 'chip-tap-resolved'
  // discussion-voice-answer: a SPOKEN utterance routed into an open
  //   "why did you play that?" picker as the answer (turn-taking mic +
  //   the coach-asks-questions faucet, 2026-07-11). Queryable so the
  //   voice-vs-chip answer split is visible.
  | 'discussion-voice-answer'
  // user-retry-detected: when the same user types two semantically
  //   similar inputs within a short window, the previous turn
  //   probably mis-resolved. Surfaces the "I wanted the danish
  //   gambit" → second-try pattern from the live audit.
  | 'user-retry-detected'
  // followup-context-check: short follow-ups (< 5 words) after a
  //   state-changing turn. Compares the prior opening on the board
  //   against the opening the brain's reply assumes. Mismatch =
  //   context lost across turns.
  | 'followup-context-check'
  // scaffolding-stripped: every time sanitizeCoachText strips an
  //   opener like "Great question — " from the LLM response. Tracks
  //   the rate at which the LLM ignores the no-filler ban.
  | 'scaffolding-stripped'
  // san-to-speech: every sanitizeForTTS call that mutated SAN tokens
  //   into spoken text. Captures the SAN inputs and the rendered
  //   spoken outputs so bugs like Bug F's "Nb4 → knight to b" surface
  //   the moment they happen, not after the user reports them.
  | 'san-to-speech'
  // verbosity-response-length: per-turn rolling p50/p90 of response
  //   length per verbosity tier. When `brief` is averaging 250+ chars
  //   the LLM is ignoring the prompt and we know to strengthen rules.
  | 'verbosity-response-length'
  // voice-fallover: Polly → Web Speech / native voice transition.
  //   Today this is silent except for tts-failure entries; explicit
  //   kind makes the rate observable directly.
  | 'voice-fallover'
  // opening-cache: hit / miss / invalidated for the Dexie
  //   cachedOpenings store. Generation is the most expensive
  //   operation in the app; cache hit rate matters.
  | 'opening-cache-hit'
  | 'opening-cache-miss'
  | 'opening-cache-invalidated'
  // llm-token-usage: per LLM call — input tokens, output tokens,
  //   model, provider. Per-turn cost trend without reading invoices.
  | 'llm-token-usage'
  // audit-stream-truncated: emitted when the rolling 1000-entry
  //   buffer drops an event. Lets exports flag "you're looking at a
  //   partial view."
  | 'audit-stream-truncated'
  // audit-stream-post-failed: rollup event emitted every N audit-stream
  //   POST failures (or every M minutes) so we can tell "no events
  //   fired" from "the stream is broken" when the live-watch feed
  //   goes quiet.
  | 'audit-stream-post-failed'
  // audit-stream-remote-refused: this page carries an AUDIT marker (the TTS
  //   mute every audit injects, or a stamped run id) and its stream URL is
  //   neither the loopback sidecar nor this origin — so the remote POST was
  //   refused on the client (David 2026-09-19: "i no longer want audits to
  //   fill redis"). Local-only; emitted once per page.
  | 'audit-stream-remote-refused'
  // audit-stream-secret-healed: a stored per-profile secret was rejected
  //   (401/403) and the client adopted + persisted the build's baked
  //   secret instead — the self-repair for post-rotation stale devices.
  | 'audit-stream-secret-healed'
  // app-foreground / app-background: visibilitychange + pageshow/pagehide
  //   lifecycle events. Real-device audits need these to correlate
  //   "Bluetooth disconnect / ringer-switch wiped the speech queue"
  //   with the surface state at the moment it happened.
  | 'app-foreground'
  | 'app-background'
  // sw-lifecycle: service worker install / activate / update /
  //   skip-waiting events. Today these are silent and "is the new
  //   bundle live?" requires reading the network panel.
  | 'sw-lifecycle'
  // pwa lifecycle events: pwa-install / notification-permission /
  //   share-target invocation — Capacitor / PWA lifecycle that today
  //   is silent.
  | 'pwa-install-prompt'
  | 'pwa-installed'
  | 'notification-permission-changed'
  | 'share-target-invoked'
  // Misconception "money loop" instrumentation (2026-05-21). The faucet
  // → bucket → hub → mirror → drill pipeline emits these so the live
  // audit stream shows the loop firing during play. `faucet-slip-detected`
  // fires the moment a play surface raises a "why did you play that?"
  // prompt; `misconception-captured` when a tag is classified + written
  // to the bucket (source field names which faucet: discussion-practice /
  // game-review / auto-analysis); `misconception-drill-result` when an
  // SRS drill spaces a tag out or snaps it back; `todays-reps-built` when
  // the Training Plan assembles the day's reps from the bucket.
  | 'faucet-slip-detected'
  | 'misconception-captured'
  | 'student-record-load-failed'
  // Does teaching work? Per mistake kind, the slip rate before vs after the
  // coach taught it (`teachingEffectService`).
  | 'teaching-effect'
  | 'misconception-drill-result'
  | 'todays-reps-built'
  // Voice INPUT / mic instrumentation (David 2026-06-12 — the "weird iPhone"
  // mic blind spot). The mic stack (voiceInputService) previously emitted
  // NOTHING, so a dead mic on an unusual device left no trace in the audit
  // stream and could only be guessed at. These make every tap / start /
  // error / give-up visible: `mic-start-requested` carries the platform
  // capability snapshot (UA, standalone, has-SpeechRecognition, getUserMedia),
  // `mic-started` / `mic-start-failed` cover the start() outcome, `mic-error`
  // carries the RAW Web Speech error string (`not-allowed`, `service-not-allowed`
  // = iOS Dictation/Siri disabled, `network` = server-recognition unreachable,
  // `audio-capture`, `no-speech`, `language-not-supported`), and `mic-gave-up`
  // fires when auto-restart thrashes past the cap.
  | 'mic-start-requested'
  | 'mic-started'
  | 'mic-start-failed'
  | 'mic-error'
  | 'mic-gave-up'
  // Mic→coach pipeline visibility (David 2026-07-09): make every step past
  // `mic-started` observable so a "captured but no response" failure is
  // diagnosable from the stream. heard-speech = recognizer got a partial;
  // native-stopped = iOS ended the session (+ pending transcript);
  // final-dispatched = a final was dispatched (+ how many handlers received it).
  | 'mic-heard-speech'
  | 'mic-native-stopped'
  | 'mic-final-dispatched'
  // Billing / subscriptions (Productization Phase 4 — RevenueCat). Fired by
  // billingService. `billing-error` forwards to PostHog Error Tracking as a
  // defect; purchase/restore are conversion-funnel signals.
  | 'billing-error'
  | 'billing-purchase'
  | 'billing-restore'
  // Two-step App Store review prompt (reviewPromptService). `shown` = the soft
  // gate armed; `positive` = user tapped "yes" → native store dialog requested;
  // `negative` = user tapped "not really" → routed to private feedback.
  | 'review-prompt-shown'
  | 'review-prompt-positive'
  | 'review-prompt-negative';

export interface AuditEntry {
  timestamp: number;
  kind: AuditKind;
  category: AuditCategory;
  /** One-line summary — what went wrong. */
  summary: string;
  /** Origin file or subsystem label for triage. */
  source: string;
  /** Longer details (stack trace, FEN dump, raw response, etc.). */
  details?: string;
  /** Current FEN when relevant (narration / position / stockfish). */
  fen?: string;
  /** Extra free-form context from the caller. */
  context?: string;
  /** Route at capture time, for repro. */
  route?: string;
  /** The profile of the record row this entry reports, when it reports one
   *  (`recordProfile`). A CHILD's row is never forwarded to analytics
   *  (PLAN-KIDS-PERSONA §D1, `mirrorAuditEvent`). */
  recordProfile?: string;
  /** WO-DEEP-DIAGNOSTICS — auto-stamped by logAppAudit. The build
   *  this entry was generated under (`<git-sha>+<unix-ms>`).
   *  Production reports answer "which build was the user on?" by
   *  reading this field instead of guessing from timestamps. */
  buildId?: string;
  /** Audit-instrumentation phase-1 (2026-05-19): correlates every
   *  event that fires inside one conversational turn — user message
   *  → brain ask → tool calls → answer → voice → chips. Optional
   *  because not every event is part of a turn (boot-time, route
   *  changes, surface mounts). Callers that know they're inside a
   *  turn pass `turnId`; deeper non-turn-aware callers omit it.
   *  Tying events by turnId makes 300-event audit logs pivotable. */
  turnId?: string;
  /** Audit-instrumentation phase-1: auto-stamped by `logAppAudit`
   *  from a per-tab session identifier set at app boot. Lets us tell
   *  "all 300 events in one continuous session" vs "300 events
   *  scattered across 7 app launches" — important context when
   *  reading historical exports. */
  sessionId?: string;
  /** Full spoken-narration text (David 2026-06-06: "the full narration
   *  to be uploaded and stored in PostHog"). The `summary` only carries a
   *  40-char preview; this holds the complete spoken line so PostHog has
   *  the real text for narration-accuracy review. Forwarded by
   *  `analytics.buildEventProps` as `narration_text`. */
  narrationText?: string;
  /** Full conversation capture (David 2026-07-10: "full access to the
   *  conversations"). `askText` = the student's complete message this turn;
   *  `answerText` = the coach's complete reply. The `summary` only carries a
   *  60-char ask preview and no answer; these hold the real strings so PostHog
   *  stores the whole turn. Forwarded by `analytics.buildEventProps` as
   *  `ask_text` / `answer_text`. */
  askText?: string;
  answerText?: string;
  /** Who produced the ask text — the ONE `AskSource` union (typed / spoken /
   *  hint / canned-best-move / internal, WO-STANDARD-01 H6) — never a second
   *  copy that drifts. Forwarded as `ask_source` so the usage
   *  recipe counts questions a person asked, never a button's sentence. */
  askSource?: import('../coach/types').AskSource;
  /** In-app feedback reply-to + rating (QuickFeedbackButton / FeedbackForm).
   *  The user OPTIONALLY typed their email asking for a reply. Before this was
   *  forwarded, the address lived ONLY in the ephemeral audit-stream (wiped on
   *  deploy) and a mailto draft — so a native-iOS user who literally asked for
   *  a reply could never get one, because durable analytics never captured it
   *  (David 2026-08-27). Forwarded by `analytics.buildEventProps` as
   *  `feedback_email` / `feedback_rating` on the `feedback_submitted` event so
   *  the reply-to is retrievable from PostHog. Set ONLY on feedback entries. */
  feedbackEmail?: string;
  feedbackRating?: number | null;
}

let cachedBuildId: string | null = null;

/** Build identifier stamped into index.html at vite-build time as
 *  `<meta name="app-build-id">` — deliberately NOT a JS `define`, which
 *  renamed ~142 chunks on every build (see vite.config.ts `build-id-meta`).
 *  Falls back to 'unknown' in test / SSR contexts with no such tag.
 *  Exported so the BuildVersionWidget (and any debug surface) can
 *  display the running bundle hash without rummaging in audit rows. */
export function getBuildId(): string {
  if (cachedBuildId !== null) return cachedBuildId;
  try {
    const meta = typeof document !== 'undefined'
      ? document.querySelector('meta[name="app-build-id"]')
      : null;
    const content = meta?.getAttribute('content')?.trim();
    if (!content) return 'unknown';
    cachedBuildId = content;
    return content;
  } catch {
    return 'unknown';
  }
}

/** Per-tab session identifier set once at module load (= app boot in
 *  practice, since the JS bundle re-evaluates on every reload). Every
 *  audit event auto-stamps this so a 300-event export can be sliced
 *  into "events from one continuous session" buckets without guessing
 *  from timestamps. Cleared by full page reload (intentionally —
 *  reload starts a new session). */
const SESSION_ID: string = (() => {
  try {
    // Web Crypto preferred for unguessable session IDs; fall back to
    // Math.random in non-browser test contexts.
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    /* fall through to fallback */
  }
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
})();
/** Exported so debug surfaces / about-this-app screens can display the
 *  current session id (matches the field stamped on each event). */
export function getSessionId(): string {
  return SESSION_ID;
}

/** Monotonic per-tab turn counter. The chat surface bumps this once
 *  at the start of every `handleSubmit` to get a fresh turn id, then
 *  threads the id through every audit event in that turn. Stays in
 *  this module so multiple surfaces (CoachTeachPage, CoachGamePage,
 *  CoachReviewPage, etc.) can share the counter without coordinating
 *  through Zustand or React state. */
let nextTurnSeq = 0;
export function mintTurnId(prefix: string = 't'): string {
  nextTurnSeq += 1;
  return `${prefix}-${SESSION_ID.slice(0, 8)}-${nextTurnSeq}`;
}

/** Module-global "current turn id" — when a surface sets this at the
 *  start of a turn, every `logAppAudit` fire from any module during
 *  that turn picks it up automatically. Saves plumbing the turn id
 *  through every helper / service / hook. Cleared when the surface
 *  calls `clearCurrentTurnId()` at turn end.
 *
 *  Single-threaded by design: chat surfaces gate `handleSubmit` on a
 *  busy flag, so only one turn is "current" per surface at a time.
 *  If two surfaces overlap (unusual but possible during cross-surface
 *  voice fallover), the most recent caller wins — which is correct
 *  for the dominant audit consumer (the active surface). */
let currentTurnId: string | null = null;
export function setCurrentTurnId(id: string | null): void {
  currentTurnId = id;
}

/** Serializing chain for read-modify-write. Each logAppAudit call
 *  attaches its work to the chain so two concurrent calls can never
 *  interleave the read+push+put steps. Without this serialization,
 *  fire-and-forget writes (`void logAppAudit(...)`) raced and only
 *  the last writer's entry survived — the production audit log was
 *  silently losing every audit that fired alongside another (e.g.
 *  `coach-move-narration-fired` was always overwritten by the
 *  `voice-speak-invoked` audit emitted microseconds later from
 *  voiceService.speakInternal). Verified by appAuditor.test.ts —
 *  20 concurrent calls now persist all 20 entries; pre-fix only 1
 *  survived. Fire-and-forget callers continue to work unchanged. */
let auditWriteChain: Promise<void> = Promise.resolve();

/** One-shot latch: the rolling buffer drops one entry on every write
 *  once it's full, so emitting a truncation marker per drop floods the
 *  log (a production export was 151/301 markers). We emit a single
 *  "partial view" marker the first time we truncate this session —
 *  enough to flag the export as partial — and never again. Reset only
 *  by a full page reload (= a new module evaluation = a new session). */
let truncationMarkerEmitted = false;

// Local-persistence buffer (perf fix 2026-09-08). Each audit event used to do a
// full read-modify-write of the ~1MB log blob to IndexedDB, serialized on the
// main thread — dozens per coach turn, the primary "choppy" source. Instead we
// buffer entries in memory and flush them to Dexie in ONE write per burst,
// drained on a short debounce, on getAppAuditLog, and on page hide.
let pendingEntries: AuditEntry[] = [];
let auditFlushTimer: ReturnType<typeof setTimeout> | null = null;
const AUDIT_FLUSH_DEBOUNCE_MS = 2000;

function scheduleAuditFlush(): void {
  if (auditFlushTimer) return;
  if (typeof setTimeout === 'undefined') { void flushAppAuditLog(); return; }
  auditFlushTimer = setTimeout(() => { auditFlushTimer = null; void flushAppAuditLog(); }, AUDIT_FLUSH_DEBOUNCE_MS);
  (auditFlushTimer as { unref?: () => void }).unref?.();
}

/** Drain the buffered entries to Dexie in a single read-modify-write, applying
 *  the rolling cap + one-time truncation marker. Serialized through
 *  `auditWriteChain` so concurrent drains don't race. No-op when nothing is
 *  pending. Exported so callers (page hide, tests) can force a synchronous drain. */
async function flushAppAuditLog(): Promise<void> {
  if (auditFlushTimer) { clearTimeout(auditFlushTimer); auditFlushTimer = null; }
  if (pendingEntries.length === 0) return;
  const batch = pendingEntries;
  pendingEntries = [];
  const next = auditWriteChain.then(async () => {
    try {
      const current = await readLog();
      current.push(...batch);
      let trimmed = current.slice(-APP_AUDIT_LOG_MAX_ENTRIES);
      const dropped = current.length - trimmed.length;
      if (dropped > 0 && !truncationMarkerEmitted) {
        truncationMarkerEmitted = true;
        trimmed.push({
          timestamp: Date.now(),
          kind: 'audit-stream-truncated',
          category: 'subsystem',
          source: 'appAuditor.rollingBuffer',
          summary: `Rolling buffer reached its ${APP_AUDIT_LOG_MAX_ENTRIES}-entry cap — older entries are being dropped (partial view)`,
          buildId: getBuildId(),
          sessionId: SESSION_ID,
        });
        trimmed = trimmed.slice(-APP_AUDIT_LOG_MAX_ENTRIES);
      }
      await db.meta.put({ key: APP_AUDIT_LOG_META_KEY, value: JSON.stringify(trimmed) });
    } catch {
      /* swallow — auditor failures must not affect the feature path */
    }
  });
  auditWriteChain = next.catch(() => undefined);
  await next;
}

/** Log one entry. Fire-and-forget. Also streams the entry to
 *  `/api/audit-stream` when the user has opted in by setting
 *  `auditStreamUrl` + `auditStreamSecret` in localStorage. Stream
 *  failures are silent; the local Dexie log is still written. */
export function logAppAudit(
  // `route` is normally auto-derived from window.location, but a caller MAY
  // pass an explicit route (e.g. QuickFeedback capturing the route the user was
  // ON when they opened the panel, which can differ from the current location).
  entry: Omit<AuditEntry, 'timestamp' | 'buildId'>,
): Promise<void> {
  const filled: AuditEntry = {
    ...entry,
    timestamp: Date.now(),
    route: entry.route ?? (typeof window !== 'undefined' ? window.location?.pathname : undefined),
    buildId: getBuildId(),
    // sessionId is auto-stamped here — callers never pass it. Stays
    // stable for the lifetime of the JS module (per-tab session).
    sessionId: SESSION_ID,
    // turnId — caller-passed wins; otherwise inherit the current
    // turn id set by the surface (via setCurrentTurnId / runInTurn).
    turnId: entry.turnId ?? currentTurnId ?? undefined,
  };
  // Buffer locally + flush to Dexie in ONE write per burst (perf fix
  // 2026-09-08); the buffer drains on debounce, on getAppAuditLog, and on page
  // hide, so nothing is lost. Synchronous push here keeps concurrent callers
  // race-free (single-threaded JS) without a per-event read-modify-write.
  pendingEntries.push(filled);
  scheduleAuditFlush();
  // The open Learn game keeps its own copy, so the shared rolling log can
  // never push a game out of the record it is sent to explain.
  noteLearnEntry({
    kind: filled.kind, source: filled.source,
    summary: filled.narrationText ?? filled.summary,
    ...(filled.fen ? { fen: filled.fen } : {}),
    ...(filled.details ? { details: filled.details } : {}),
  });
  // Opt-in remote stream — used for live-watch sessions where Claude
  // polls the backend for new entries. Off by default. Independent of the
  // local write, so fire immediately.
  void streamAuditEntry(filled);
  // Productization Phase 1 — mirror curated high-signal kinds into
  // PostHog. No-op unless VITE_POSTHOG_KEY is set and the user hasn't
  // opted out; unmapped kinds return immediately. Never throws.
  mirrorAuditEvent(filled);
  // Keep the Promise<void> contract (callers `await logAppAudit(...)`) without a
  // real await — the local write is now deferred to the batched flush.
  return Promise.resolve();
}

// ─── Audit-stream config (Dexie-backed, was localStorage) ────────────
//
// CLAUDE.md "Do NOT — Use localStorage for anything (use Dexie)" rule.
// The audit-stream URL + secret moved from localStorage to
// `profile.preferences.auditStreamUrl` / `auditStreamSecret`. To keep
// `streamAuditEntry` cheap on the hot path (it runs on every
// `logAppAudit` call), we cache the values in a module-level variable.
// `NarrationAuditPanel` writes via `setAuditStreamConfig` which updates
// both Dexie AND the cache atomically; `App.init()` hydrates the cache
// once at boot via `loadAuditStreamConfig()`. Until that resolves,
// `streamAuditEntry` is a no-op — same effective behavior as
// "localStorage was empty," which is the default state.

interface AuditStreamConfig {
  url: string;
  secret: string;
}

let cachedStreamConfig: AuditStreamConfig | null = null;
let streamConfigHydrated = false;

/** Read the config from Dexie + populate the in-memory cache. Also
 *  performs a one-time migration of any existing `localStorage`
 *  values from the pre-Dexie era — if both keys are present in
 *  localStorage AND the Dexie profile has no values yet, copy them
 *  over and clear the localStorage entries. Idempotent: re-runs on
 *  boot are safe. */
export async function loadAuditStreamConfig(): Promise<AuditStreamConfig | null> {
  try {
    const profile = await db.profiles.get('main');
    let url = profile?.preferences.auditStreamUrl ?? null;
    let secret = profile?.preferences.auditStreamSecret ?? null;

    // One-time migration from localStorage. The old code stashed the
    // values under bare keys; copy them across, clear the originals,
    // never touch localStorage again.
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      const legacyUrl = localStorage.getItem('auditStreamUrl');
      const legacySecret = localStorage.getItem('auditStreamSecret');
      if (legacyUrl || legacySecret) {
        if (!url && legacyUrl) url = legacyUrl;
        if (!secret && legacySecret) secret = legacySecret;
        if (profile && (legacyUrl || legacySecret)) {
          try {
            await db.profiles.update(profile.id, preferencesPatch({ auditStreamUrl: url, auditStreamSecret: secret }));
          } catch {
            /* swallow — migration failure must not affect boot */
          }
        }
        try {
          localStorage.removeItem('auditStreamUrl');
          localStorage.removeItem('auditStreamSecret');
        } catch {
          /* swallow — localStorage may throw in private browsing */
        }
      }
    }

    // 🔒 STREAMING IS OPT-IN, OFF BY DEFAULT (David 2026-09-11: "i only want
    // the live audit stream to send to redis when i turn it on").
    //
    // There used to be a bake-in fallback here that adopted the build-time URL
    // + secret whenever this device had no per-profile config, so streaming was
    // ON for every device with zero setup. Three things were wrong with it:
    //
    //  1. COST. The stream's backing store is the SHARED Upstash notepad that
    //     also holds the LLM/TTS spend counter, the bell's messages and the
    //     referral credits — one 500k-command/month budget between them. Every
    //     device shipping every audit event (no severity filter, ~1 POST/sec
    //     per open page) is what exhausted it in July AND again in September;
    //     the casualties were the spend guard and David's own messages.
    //  2. IT MADE "OFF" INEXPRESSIBLE. `clearAuditStreamConfig` writes null,
    //     and null fell straight back through here to the baked value, so the
    //     Settings toggle silently turned itself back on at the next boot.
    //  3. IT WASN'T NEEDED. Other users' telemetry is PostHog's job (durable,
    //     already paid for); this stream is a LIVE-WATCH pipe for a device you
    //     are actively debugging. Post-deploy audits don't need it either —
    //     they record through their own loopback sidecar.
    //
    // So: no auto-enable. Streaming happens only when a URL + secret were
    // configured EXPLICITLY — by David in Settings, or by an audit pointing at
    // its own sidecar. The baked secret still exists for the one-tap enable in
    // NarrationAuditPanel and for the 401 auto-heal below; it just no longer
    // turns anything on by itself.
    //
    // The LOCAL Dexie log is unaffected and remains the source of truth — every
    // device keeps recording whether or not the pipe is open.

    streamConfigHydrated = true;
    cachedStreamConfig = url && secret ? { url, secret } : null;
    // Fresh config → give streaming another chance (the secret may have
    // changed since a prior 401 disabled it; the network may have recovered).
    streamAuthDisabled = false;
    streamNetworkDisabled = false;
    streamNetworkFailureStreak = 0;
    flushPreHydrationQueue();
    return cachedStreamConfig;
  } catch {
    streamConfigHydrated = true;
    cachedStreamConfig = null;
    // Even with no config the boot-window audits still need to be
    // dropped (not held forever), so flush the queue — the flush
    // routine itself short-circuits on null cfg.
    flushPreHydrationQueue();
    return null;
  }
}

/** Update both Dexie + the in-memory cache. The only writer is the
 *  NarrationAuditPanel; we expose this rather than letting the panel
 *  reach into the cache directly. */
export async function setAuditStreamConfig(url: string, secret: string): Promise<void> {
  cachedStreamConfig = url && secret ? { url, secret } : null;
  streamConfigHydrated = true;
  // Re-saving config clears a prior auth-disable latch so the new
  // secret gets a fresh attempt.
  streamAuthDisabled = false;
  // Late config-set after boot also triggers a flush in case any
  // audits queued before this point (rare but possible).
  flushPreHydrationQueue();
  try {
    const profile = await db.profiles.get('main');
    if (!profile) return;
    await db.profiles.update(profile.id, preferencesPatch({ auditStreamUrl: url || null, auditStreamSecret: secret || null }));
  } catch {
    /* swallow — config write failures must not affect the panel */
  }
}

/** Clear the audit-stream config from both Dexie + the in-memory cache. */
export async function clearAuditStreamConfig(): Promise<void> {
  cachedStreamConfig = null;
  streamConfigHydrated = true;
  streamAuthDisabled = false;
  try {
    const profile = await db.profiles.get('main');
    if (!profile) return;
    await db.profiles.update(profile.id, preferencesPatch({ auditStreamUrl: null, auditStreamSecret: null }));
  } catch {
    /* swallow */
  }
}

/** Pre-hydration replay queue. Audits emitted before
 *  `loadAuditStreamConfig()` finishes hydrating `cachedStreamConfig`
 *  used to be dropped silently — that meant every audit fired during
 *  the boot window (the first ~5–10s of TacticsPage mount, route
 *  changes, etc.) was invisible to the audit-stream live-watch.
 *  Surfaced by the tactics audit run: scenarios 02-hub-render and
 *  03-hub-search-typing showed 0 captured events while later
 *  scenarios all worked. Queue up to N pre-hydration emits and
 *  flush them once the config lands.
 */
const PREHYDRATE_QUEUE_LIMIT = 100;
const preHydrationQueue: AuditEntry[] = [];

/** Track audit-stream POST failures for the audit-stream-post-failed
 *  rollup. Per-call logging would recurse infinitely (the failure
 *  audit itself would try to stream). Instead we count failures and
 *  emit a single rollup event every N failures or every M minutes —
 *  whichever comes first. */
let streamPostFailureCount = 0;
let streamPostFailureLastReport = 0;
const STREAM_FAILURE_REPORT_THRESHOLD = 5;
const STREAM_FAILURE_REPORT_INTERVAL_MS = 60_000;

// Circuit-breaker for persistent NETWORK failures (status=null — endpoint
// unreachable from this origin / CORS-blocked). Unlike a 401 these can be
// transient, so reset on ANY success and latch off only after a run of
// consecutive failures — long enough to ride a blip, short enough to kill the
// per-audit retry storm within a turn (David 2026-06-15: 61 failed POSTs/
// session dragging the UI). Reset when the config is re-set.
let streamNetworkFailureStreak = 0;
let streamNetworkDisabled = false;
const STREAM_NETWORK_FAILURE_LIMIT = 20;

/** Latch set when the server rejects our secret (401/403). A wrong
 *  secret is deterministic — retrying on every audit can't fix it, it
 *  just floods the network and the failure rollup (a production export
 *  showed 26 repeated "5 POSTs failed", all HTTP 401). Once tripped we
 *  stop streaming for the session and emit one actionable rollup.
 *  Reset whenever the config is re-set (the user may have fixed the
 *  secret) via setAuditStreamConfig / loadAuditStreamConfig. */
let streamAuthDisabled = false;

// ── Remote batching ──────────────────────────────────────────────────────────
//
// 🔒 ONE POST PER BATCH TO PROD, ONE POST PER EVENT TO THE SIDECAR (2026-09-07).
// The stream's Redis backing (Upstash) bills per command and its free tier is
// 500,000 a month; it was found EXHAUSTED, with the bell and referral endpoints
// 500ing for every user on every boot. Every device streams every audit event
// (the secret is baked in), so per-event POSTs were the whole bill. A batch is
// one `rpush` server-side whatever its length.
//
// The local narration-listener sidecar (a Playwright audit points
// `auditStreamUrl` at 127.0.0.1) keeps the per-event POST: twenty-plus audit
// scripts read each event off the wire as a single object, and per-scenario
// attribution needs the event on the wire the moment it fires.
// 🔒 ONE COMMAND PER BATCH, AND BATCHES ARE WIDE (David 2026-09-11: "make sure
// we only send necessary information there").
//
// The server spends ~1 Redis command per POST, so the flush window IS the price.
// At 1s this was up to 60 commands/minute from a SINGLE open page — about eight
// simultaneous pages would consume the entire 500k/month budget that also holds
// the spend guard, the bell's messages and the referral credits. 5s cuts that
// ~5x and loses nothing: every entry still ships, just in fewer, fuller writes.
//
// Deliberately NOT a severity filter. Streaming is opt-in and off by default, so
// the only time this path runs is when David has turned it on to WATCH a device
// — and a live debugging watch that silently dropped the non-error events would
// be worse than useless. Volume is controlled by the batch width and by the
// stream being off, never by hiding events from the person watching.
const STREAM_BATCH_MAX_ENTRIES = 100;
const STREAM_BATCH_MAX_BYTES = 48_000; // keepalive bodies are capped at 64KB
const STREAM_BATCH_FLUSH_MS = 5_000;
let streamBatch: AuditEntry[] = [];
let streamBatchTimer: ReturnType<typeof setTimeout> | null = null;
let streamFlushHooksInstalled = false;

/** A loopback URL is the audit sidecar — everything else is the remote stream. */
export function isStreamSidecarUrl(url: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(url);
}

/**
 * 🔒 AN AUDIT CAN NEVER WRITE TO THE REMOTE STREAM (David 2026-09-19: "i no
 * longer want audits to fill redis"). Every browser-driving audit marks its
 * page — `muteTtsForAudit` sets `auditMuteTts` (gated by auditHarnessReach),
 * `stampAuditRunId` sets `auditRunId`. The same marker decides here: a marked
 * page may POST audit entries to the loopback sidecar, or to its own origin
 * (the route-capture audits fulfil that locally), and to nothing else. What it
 * does send carries `x-audit-marked`, and the server stores nothing that
 * carries it — so a route-capture audit that forgot its interceptor still
 * cannot reach Redis. Two gates, one marker, no per-script convention.
 */
export const AUDIT_MARKED_HEADER = 'x-audit-marked';

export function isAuditMarkedPage(): boolean {
  if ((globalThis as { __auditMuteTts?: unknown }).__auditMuteTts === true) return true;
  try {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    return ls?.getItem('auditMuteTts') === '1' || !!ls?.getItem('auditRunId');
  } catch {
    return false;
  }
}

// THE ENGINE'S TIMELINE (`engineLedger`) for the audit driver, on audit pages
// only — the coach never reads it.
if (typeof window !== 'undefined' && isAuditMarkedPage()) {
  (window as unknown as { __engineLedger?: typeof engineLedger }).__engineLedger = engineLedger;
}

function isOwnOriginUrl(url: string): boolean {
  try {
    return typeof location !== 'undefined' && new URL(url).origin === location.origin;
  } catch {
    return false;
  }
}

let remoteRefusalLogged = false;

function installStreamFlushHooks(): void {
  if (streamFlushHooksInstalled || typeof window === 'undefined') return;
  streamFlushHooksInstalled = true;
  const flush = (): void => { void flushStreamBatch(); };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
}

/** Post everything queued for the remote stream now (chunked to the keepalive
 *  body cap). Safe to call with an empty queue. */
export async function flushStreamBatch(): Promise<void> {
  if (streamBatchTimer) { clearTimeout(streamBatchTimer); streamBatchTimer = null; }
  const cfg = cachedStreamConfig;
  if (!cfg || streamBatch.length === 0) { streamBatch = []; return; }
  const queued = streamBatch;
  streamBatch = [];
  let chunk: AuditEntry[] = [];
  let bytes = 0;
  const chunks: AuditEntry[][] = [];
  for (const e of queued) {
    const size = JSON.stringify(e).length + 1;
    if (chunk.length > 0 && (chunk.length >= STREAM_BATCH_MAX_ENTRIES || bytes + size > STREAM_BATCH_MAX_BYTES)) {
      chunks.push(chunk); chunk = []; bytes = 0;
    }
    chunk.push(e); bytes += size;
  }
  if (chunk.length > 0) chunks.push(chunk);
  for (const c of chunks) await postToStream(cfg, c);
}

function enqueueForRemoteStream(entry: AuditEntry): void {
  streamBatch.push(entry);
  installStreamFlushHooks();
  if (streamBatch.length >= STREAM_BATCH_MAX_ENTRIES) { void flushStreamBatch(); return; }
  if (!streamBatchTimer) streamBatchTimer = setTimeout(() => { void flushStreamBatch(); }, STREAM_BATCH_FLUSH_MS);
}

async function streamAuditEntry(entry: AuditEntry): Promise<void> {
  if (typeof window === 'undefined') return;
  // Never recurse: the rollup event itself is part of the stream;
  // skipping it here prevents an infinite loop when the network is
  // genuinely broken.
  if (entry.kind === 'audit-stream-post-failed') return;
  // Auth was permanently rejected this session — don't keep hammering
  // the endpoint with a secret the server won't accept.
  if (streamAuthDisabled || streamNetworkDisabled) return;
  const cfg = cachedStreamConfig;
  if (!cfg) {
    // Boot window: hydration hasn't completed yet. Queue for replay
    // unless we've already hit the cap (defends against an
    // unbounded backlog when audit-stream is opt-out for this
    // session).
    if (!streamConfigHydrated && preHydrationQueue.length < PREHYDRATE_QUEUE_LIMIT) {
      preHydrationQueue.push(entry);
    }
    return;
  }
  if (!isStreamSidecarUrl(cfg.url)) {
    // The client half of the audit gate (see isAuditMarkedPage): a marked page
    // never batches toward a URL that is neither its sidecar nor its own
    // origin. Logged locally once so an audit reading the Dexie log can see
    // WHY the remote stayed silent instead of guessing.
    if (isAuditMarkedPage() && !isOwnOriginUrl(cfg.url)) {
      if (!remoteRefusalLogged && entry.kind !== 'audit-stream-remote-refused') {
        remoteRefusalLogged = true;
        void logAppAudit({
          kind: 'audit-stream-remote-refused',
          category: 'subsystem',
          source: 'appAuditor.streamAuditEntry',
          summary: `audit-marked page refused to stream to ${cfg.url}`,
        });
      }
      return;
    }
    enqueueForRemoteStream(entry);
    return;
  }
  await postToStream(cfg, entry);
}

/** One POST: a single entry (sidecar) or a batch (remote). */
async function postToStream(cfg: AuditStreamConfig, payload: AuditEntry | readonly AuditEntry[]): Promise<void> {
  if (streamAuthDisabled || streamNetworkDisabled) return;
  try {
    // keepalive bypasses the browser's per-origin connection pool
    // queue. Without it, an audit emitted during a fast user action
    // (tile click + immediate navigation) gets serialized behind
    // dozens of other queued fetches (asset loads, HMR pings) and
    // shows up on the wire 10+ seconds late. Playwright audit
    // scripts that attribute per-scenario events miss it entirely —
    // the audit-coach-play 2026-05-19 flake was traced to this
    // exact pattern: coach-hub-tile-clicked fired during the
    // coach-play-render scenario but the POST hit the wire during
    // move-3-Bc4 ~14s later. keepalive sends the request
    // immediately on a dedicated connection and lets it outlive
    // the page if needed.
    const response = await fetch(cfg.url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-audit-secret': cfg.secret,
        // The server half of the audit gate: /api/audit-stream stores nothing
        // that carries this header, so even an own-origin POST from an audit
        // whose route interceptor is missing never reaches Redis.
        ...(isAuditMarkedPage() ? { [AUDIT_MARKED_HEADER]: '1' } : {}),
      },
      body: JSON.stringify(payload),
      // 🔒 NOT for the sidecar (2026-09-24). Chrome caps in-flight keepalive
      // bodies at ~64 KB per page. A review's burst of decision rows blew
      // that cap, every POST over it threw, twenty in a row tripped the
      // breaker below, and the audit's own listener went deaf at ply 12 (11
      // lines captured vs 71 the run before) — reported as product reds. The
      // loopback sidecar is its own origin with its own connection pool, so
      // the queueing keepalive was added to dodge does not apply to it.
      keepalive: !isStreamSidecarUrl(cfg.url),
      // Best-effort: don't block on slow networks.
      signal: AbortSignal.timeout(4000),
    });
    // Audit-instrumentation phase-7 (2026-05-19): audit-stream POST
    // health. Previously we silently swallowed every failure mode
    // (network down, server 500, secret invalid). If the live-watch
    // feed went silent the only way to tell "no events fired" from
    // "stream is broken" was to read this file. Track non-2xx and
    // network errors; emit a rollup every N or every M minutes.
    if (!response.ok) {
      streamPostFailureCount += 1;
      // 401/403 = the configured `auditStreamSecret` doesn't match the
      // server's AUDIT_STREAM_SECRET. AUTO-HEAL first (David 2026-07-21 —
      // his device carried a pre-rotation secret and every boot logged
      // "streaming disabled" for weeks): when the failing secret differs
      // from the build's baked secret, adopt the baked one, persist it
      // over the stale stored value, and let the next audit retry. Only
      // when there is no different baked secret to adopt do we disable.
      if (response.status === 401 || response.status === 403) {
        const baked = typeof __AUDIT_STREAM_SECRET__ === 'string' ? __AUDIT_STREAM_SECRET__ : '';
        if (baked && cachedStreamConfig && cachedStreamConfig.secret !== baked) {
          cachedStreamConfig = { ...cachedStreamConfig, secret: baked };
          void (async () => {
            try {
              const profile = await db.profiles.get('main');
              if (profile) {
                await db.profiles.update(profile.id, preferencesPatch({ auditStreamSecret: baked }));
              }
            } catch { /* heal stays in-memory for this session */ }
          })();
          void logAppAudit({
            kind: 'audit-stream-secret-healed',
            category: 'subsystem',
            source: 'appAuditor.streamAuditEntry',
            summary: 'stored audit secret rejected — adopted the build\'s baked secret and persisted it',
          });
        } else {
          emitStreamAuthDisabledRollup(response.status);
        }
      } else {
        maybeEmitStreamFailureRollup(response.status, null);
      }
    } else {
      // Success → the endpoint is reachable; reset the network breaker.
      streamNetworkFailureStreak = 0;
    }
  } catch (err) {
    streamPostFailureCount += 1;
    streamNetworkFailureStreak += 1;
    // Latch streaming off after a sustained run of network failures so a
    // persistently-unreachable endpoint can't retry-storm on every audit.
    // Never for the loopback sidecar: it is the audit's own instrument, and a
    // latch there turns a transient burst into a silent rest of the run.
    if (streamNetworkFailureStreak >= STREAM_NETWORK_FAILURE_LIMIT && !isStreamSidecarUrl(cfg.url)) {
      streamNetworkDisabled = true;
    }
    maybeEmitStreamFailureRollup(null, err);
  }
}

/** Emit a rolled-up `audit-stream-post-failed` event when failure
 *  count crosses the threshold or enough time has passed. Resets the
 *  counter on emit. Best-effort — failures here are themselves
 *  silent (we'd be back to the original problem). */
function maybeEmitStreamFailureRollup(
  lastStatus: number | null,
  lastError: unknown,
): void {
  const now = Date.now();
  const shouldEmit =
    streamPostFailureCount >= STREAM_FAILURE_REPORT_THRESHOLD ||
    (streamPostFailureCount > 0 && now - streamPostFailureLastReport >= STREAM_FAILURE_REPORT_INTERVAL_MS);
  if (!shouldEmit) return;
  streamPostFailureLastReport = now;
  const count = streamPostFailureCount;
  streamPostFailureCount = 0;
  // Use logAppAudit so the failure rollup itself is in the local log
  // and reaches the stream on the next successful POST. The early
  // return at the top of streamAuditEntry breaks the recursion.
  void logAppAudit({
    kind: 'audit-stream-post-failed',
    category: 'subsystem',
    source: 'appAuditor.streamAuditEntry',
    summary: `${count} audit-stream POST(s) failed in the last ${STREAM_FAILURE_REPORT_INTERVAL_MS / 1000}s`,
    details: JSON.stringify({
      failureCount: count,
      lastStatus,
      lastError: lastError instanceof Error
        ? { message: lastError.message, name: lastError.name }
        : (lastError == null ? null : JSON.stringify(lastError)),
    }),
  });
}

/** Emit a single rollup when the audit-stream secret is rejected, then
 *  latch streaming off for the session. Idempotent — the latch makes
 *  the rollup fire exactly once even though many in-flight POSTs may
 *  each get a 401 before the latch is observed. */
function emitStreamAuthDisabledRollup(status: number): void {
  if (streamAuthDisabled) return;
  streamAuthDisabled = true;
  const count = streamPostFailureCount;
  streamPostFailureCount = 0;
  // The early-return at the top of streamAuditEntry breaks the recursion
  // (post-failed entries are never streamed).
  void logAppAudit({
    kind: 'audit-stream-post-failed',
    category: 'subsystem',
    source: 'appAuditor.streamAuditEntry',
    summary: `audit-stream secret rejected (HTTP ${status}) — streaming disabled for this session; set auditStreamSecret to match the server's AUDIT_STREAM_SECRET, then re-save in Settings`,
    details: JSON.stringify({ failureCount: count, lastStatus: status, authDisabled: true }),
  });
}

/** Flush any audits queued during the boot window. Called from
 *  `loadAuditStreamConfig` (and `setAuditStreamConfig`) once the
 *  in-memory cache lands. Idempotent. */
function flushPreHydrationQueue(): void {
  if (preHydrationQueue.length === 0) return;
  const drained = preHydrationQueue.splice(0, preHydrationQueue.length);
  // Drain sequentially (fire-and-forget for the caller). Sequential
  // matters when the secret is wrong: the first POST 401s and trips the
  // streamAuthDisabled latch, so the remaining queued entries short-
  // circuit instead of firing up to PREHYDRATE_QUEUE_LIMIT (100) doomed
  // POSTs in one synchronous burst.
  void (async (): Promise<void> => {
    for (const entry of drained) {
      await streamAuditEntry(entry);
    }
  })();
}

/** Read the full log, newest-last ordering preserved. */
export async function getAppAuditLog(): Promise<AuditEntry[]> {
  await flushAppAuditLog(); // drain the buffer so the read reflects everything logged
  return readLog();
}

/** Clear the log (and any buffered-but-unflushed entries). */
export async function clearAppAuditLog(): Promise<void> {
  if (auditFlushTimer) { clearTimeout(auditFlushTimer); auditFlushTimer = null; }
  pendingEntries = [];
  try {
    await db.meta.delete(APP_AUDIT_LOG_META_KEY);
  } catch {
    /* no-op */
  }
}

async function readLog(): Promise<AuditEntry[]> {
  try {
    const record = await db.meta.get(APP_AUDIT_LOG_META_KEY);
    if (!record) return [];
    // Legacy (pre-stringify) may have an array directly; accept defensively.
    if (Array.isArray(record.value)) return record.value as AuditEntry[];
    if (typeof record.value !== 'string') return [];
    const parsed: unknown = JSON.parse(record.value);
    return Array.isArray(parsed) ? (parsed as AuditEntry[]) : [];
  } catch {
    return [];
  }
}

/**
 * Register a console back-door on `window.__AUDIT__` so the log is
 * reachable from DevTools even when the Settings UI isn't:
 *
 *   await __AUDIT__.dump()       // full entries
 *   await __AUDIT__.copy()       // copies the markdown report to clipboard
 *   await __AUDIT__.clear()      // empty the log
 *   __AUDIT__.count()            // last-read count (updated on dump/copy)
 *
 * Idempotent. Safe to call multiple times. Installed on app boot.
 */
export function installConsoleBackdoor(): void {
  if (typeof window === 'undefined') return;
  const api = {
    dump: async (): Promise<AuditEntry[]> => {
      const log = await getAppAuditLog();
      (api as unknown as { count: () => number }).count = () => log.length;
       
      console.log('[appAuditor] dump:', log.length, 'entries', log);
      return log;
    },
    copy: async (): Promise<void> => {
      const log = await getAppAuditLog();
      const md = formatAuditLogAsMarkdown(log);
      try {
        await navigator.clipboard.writeText(md);
         
        console.log('[appAuditor] copied', log.length, 'entries to clipboard');
      } catch (err) {
         
        console.warn('[appAuditor] clipboard write failed:', err);
         
        console.log(md);
      }
    },
    clear: async (): Promise<void> => {
      await clearAppAuditLog();

      console.log('[appAuditor] cleared');
    },
    count: () => -1,
    // Hydration signal exposed for Playwright audit scripts. The
    // pre-hydration queue (line 782-806) buffers audits emitted
    // before `loadAuditStreamConfig()` resolves; once it fires
    // the queue flushes in one burst. Audit scripts that record
    // per-scenario need to wait for hydration before starting
    // captures, else the boot-window burst lands in some random
    // later scenario's window and breaks attribution. Confirmed
    // root cause of audit-coach-play's flaky failures 2026-05-19.
    isStreamHydrated: () => streamConfigHydrated,
    pendingStreamBufferSize: () => preHydrationQueue.length,
  };
  (window as unknown as { __AUDIT__: typeof api }).__AUDIT__ = api;
}

/** Minimal markdown serializer for the back-door `__AUDIT__.copy()`
 *  helper. Mirrors the UI panel's `formatLogAsMarkdown` without
 *  pulling the panel component into this service. */
function formatAuditLogAsMarkdown(log: AuditEntry[]): string {
  if (log.length === 0) return '# App audit log\n\n_No findings._\n';
  const blocks = [...log].reverse().map((entry, i) => {
    const ts = new Date(entry.timestamp).toISOString();
    return [
      `### Finding ${i + 1} — [${entry.category}/${entry.kind}]`,
      `- timestamp: \`${ts}\``,
      `- source: \`${entry.source}\``,
      entry.buildId ? `- build: \`${entry.buildId}\`` : '',
      entry.route ? `- route: \`${entry.route}\`` : '',
      entry.fen ? `- FEN: \`${entry.fen}\`` : '',
      entry.context ? `- context: \`${entry.context}\`` : '',
      ``,
      `**${entry.summary}**`,
      entry.details ? '\n```\n' + entry.details + '\n```' : '',
    ].filter(Boolean).join('\n');
  });
  return ['# App audit log', '', `Total: **${log.length}** entries.`, '', '## Findings', '', blocks.join('\n\n')].join('\n');
}

/**
 * Install global error hooks on app boot. Returns a cleanup function
 * that detaches them — the production app never cleans up, but tests
 * need teardown to avoid cross-test pollution.
 *
 * Hooks are idempotent: calling twice is safe (replaces prior handlers).
 */
export function installGlobalErrorHooks(): () => void {
  if (typeof window === 'undefined') return () => undefined;

  // Drain the audit buffer before the tab goes away, so a close/reload doesn't
  // lose the last debounce window of entries (perf fix 2026-09-08 pairs the
  // buffering with this flush). pagehide fires on iOS Safari where unload does not.
  const flushOnHide = (): void => { void flushAppAuditLog(); };
  window.addEventListener('pagehide', flushOnHide);
  window.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushOnHide(); });

  // Per-source rate limiter. When the same error message repeats from
  // the same source within ERROR_BURST_WINDOW_MS, only the first one
  // is fully logged + a single "burst" summary at the end. Without
  // this, an error-loop (Stockfish-wasm OOM caught 895k pageerrors in
  // a single audit run on 2026-05-14, AUDIT_HANDOFF.md §"Open prod
  // bug") would write a million Dexie rows + audit-stream POSTs in
  // seconds, blocking the main thread.
  const ERROR_BURST_WINDOW_MS = 5_000;
  const MAX_EVENTS_PER_BURST = 5; // first 5 verbatim, then coalesce
  type BurstState = { firstAt: number; count: number; lastLoggedAt: number };
  const bursts = new Map<string, BurstState>();

  const burstKey = (kind: string, summary: string): string => `${kind}::${summary.slice(0, 120)}`;

  function emitWithRateLimit(payload: {
    kind: AuditEntry['kind'];
    category: AuditEntry['category'];
    source: string;
    summary: string;
    details?: string;
  }): void {
    const now = Date.now();
    const key = burstKey(payload.kind, payload.summary);
    const state = bursts.get(key);
    if (!state || now - state.firstAt > ERROR_BURST_WINDOW_MS) {
      // Fresh burst window — log + reset counter.
      bursts.set(key, { firstAt: now, count: 1, lastLoggedAt: now });
      void logAppAudit(payload);
      return;
    }
    state.count += 1;
    // Within burst: log the first MAX_EVENTS_PER_BURST verbatim, then
    // suppress until the window closes. When it closes, emit ONE
    // coalesced summary so we don't lose the signal entirely.
    if (state.count <= MAX_EVENTS_PER_BURST) {
      state.lastLoggedAt = now;
      void logAppAudit(payload);
    } else if (state.count === MAX_EVENTS_PER_BURST + 1) {
      // First time we suppress in this burst — schedule the coalesced
      // summary for when the window closes. setTimeout is scheduled
      // ONCE per burst (because state.count crosses the threshold
      // exactly once).
      const burstStart = state.firstAt;
      setTimeout(() => {
        const final = bursts.get(key);
        if (!final || final.firstAt !== burstStart) return;
        const suppressed = final.count - MAX_EVENTS_PER_BURST;
        bursts.delete(key);
        if (suppressed <= 0) return;
        void logAppAudit({
          ...payload,
          summary: `${payload.summary} (×${final.count}, burst-coalesced)`,
          details: `${suppressed} additional ${payload.kind} events suppressed within ${ERROR_BURST_WINDOW_MS}ms window. ${payload.details ? `\n${payload.details}` : ''}`.trim(),
        });
      }, ERROR_BURST_WINDOW_MS - (now - state.firstAt));
    }
    // Else: silently drop — the coalesced summary is already scheduled.
  }

  const onError = (event: ErrorEvent): void => {
    const message = event.error instanceof Error ? event.error.message : event.message;
    const stack = event.error instanceof Error ? event.error.stack : undefined;
    emitWithRateLimit({
      kind: 'uncaught-error',
      category: 'runtime',
      source: event.filename ?? 'window.onerror',
      summary: message || 'Unknown error',
      details: [
        stack,
        event.filename ? `file: ${event.filename}:${event.lineno}:${event.colno}` : '',
      ].filter(Boolean).join('\n'),
    });
  };

  const onRejection = (event: PromiseRejectionEvent): void => {
    const reason = event.reason as unknown;
    const message = reason instanceof Error ? reason.message : String(reason);
    const stack = reason instanceof Error ? reason.stack : undefined;
    // Suppress the iOS-Safari `/sw.js load failed` transient class.
    // VitePWA's auto-injected registration races the page load on
    // cold-start; if the SW request hits a network blip or a CDN
    // cache miss the registration promise rejects. The browser
    // RETRIES on next visit and the SW activates fine — the audit
    // log just sees the rejection. Caught in 2026-05-18 audit
    // finding 195. Marking handled so it doesn't noise the
    // unhandled-rejection counter.
    if (/sw\.js[^a-zA-Z0-9]*(load failed|fetch.*failed|request.*failed|registration failed|FetchEvent failed)/i.test(message)) {
      event.preventDefault();
      return;
    }
    emitWithRateLimit({
      kind: 'unhandled-rejection',
      category: 'runtime',
      source: 'window.onunhandledrejection',
      summary: message || 'Unhandled promise rejection',
      details: stack,
    });
  };

  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onRejection);

  // Audit-instrumentation phase-7 (2026-05-19): app foreground /
  // background lifecycle. Real-device audits need these so we can
  // correlate "voice queue wiped" / "AVAudioSession route changed"
  // with the surface state when it happened. visibilitychange covers
  // the modern path; pageshow/pagehide are the fallback for older
  // Safari / Capacitor.
  const onVisibilityChange = (): void => {
    const visible = document.visibilityState === 'visible';
    void logAppAudit({
      kind: visible ? 'app-foreground' : 'app-background',
      category: 'subsystem',
      source: 'window.visibilitychange',
      summary: `visibility=${document.visibilityState}`,
      details: JSON.stringify({
        visibilityState: document.visibilityState,
        hidden: document.hidden,
      }),
    });
  };
  const onPageHide = (e: PageTransitionEvent): void => {
    void logAppAudit({
      kind: 'app-background',
      category: 'subsystem',
      source: 'window.pagehide',
      summary: `pagehide persisted=${e.persisted}`,
      details: JSON.stringify({ persisted: e.persisted }),
    });
  };
  const onPageShow = (e: PageTransitionEvent): void => {
    void logAppAudit({
      kind: 'app-foreground',
      category: 'subsystem',
      source: 'window.pageshow',
      summary: `pageshow persisted=${e.persisted}`,
      details: JSON.stringify({ persisted: e.persisted }),
    });
  };
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('pagehide', onPageHide);
  window.addEventListener('pageshow', onPageShow);

  // Service worker lifecycle. Each event tells us a different part
  // of the PWA refresh story — "is the new bundle live?" answers come
  // from `updatefound` + `controllerchange`.
  const swListeners: Array<() => void> = [];
  if ('serviceWorker' in navigator) {
    const onControllerChange = (): void => {
      // 🔒 `holdActive` means something different now (2026-09-19) and the old
      // reading is DELETED, not annotated: it used to be logged as "reload
      // DEFERRED: active session hold", back when the worker claimed the page
      // immediately and the hold only postponed the reload. That combination
      // is what froze the app — the hold kept a session alive on top of a
      // precache the new worker had already purged.
      //
      // The handover is now gated at the source (index.html): we do not ASK a
      // waiting worker to take over while a hold is held, and the reload after
      // controllerchange is unconditional. So a hold being active HERE is the
      // interesting case, not the normal one — it means the handover came from
      // outside this tab (another tab asked, or every client closed). Worth
      // recording precisely because it should be rare.
      const holdActive = window.__HOLD_SW_RELOAD__ === true;
      void logAppAudit({
        kind: 'sw-lifecycle',
        category: 'subsystem',
        source: 'navigator.serviceWorker.controllerchange',
        summary: `service worker controllerchange — new bundle took over, reloading${holdActive ? ' (EXTERNAL handover: a session hold was active)' : ''}`,
        details: JSON.stringify({
          newScriptURL: navigator.serviceWorker.controller?.scriptURL ?? null,
          holdActive,
        }),
      });
    };
    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
    swListeners.push(() => navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange));

    // Watch updatefound on each registration. We can't catch the
    // initial `install` from here (that fires inside the SW script
    // itself), but we can observe every UPDATE that the browser
    // detects post-boot.
    void navigator.serviceWorker.getRegistrations().then((regs) => {
      for (const reg of regs) {
        const onUpdateFound = (): void => {
          const installing = reg.installing;
          void logAppAudit({
            kind: 'sw-lifecycle',
            category: 'subsystem',
            source: 'serviceWorker.updatefound',
            summary: `service worker update detected (scope ${reg.scope})`,
            details: JSON.stringify({
              scope: reg.scope,
              installingState: installing?.state ?? null,
              scriptURL: installing?.scriptURL ?? null,
            }),
          });
          if (installing) {
            const onStateChange = (): void => {
              void logAppAudit({
                kind: 'sw-lifecycle',
                category: 'subsystem',
                source: 'serviceWorker.statechange',
                summary: `service worker state → ${installing.state}`,
                details: JSON.stringify({
                  scope: reg.scope,
                  state: installing.state,
                  scriptURL: installing.scriptURL,
                }),
              });
            };
            installing.addEventListener('statechange', onStateChange);
          }
        };
        reg.addEventListener('updatefound', onUpdateFound);
        swListeners.push(() => reg.removeEventListener('updatefound', onUpdateFound));
      }
    }).catch(() => undefined);
  }

  return () => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onRejection);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', onPageHide);
    window.removeEventListener('pageshow', onPageShow);
    for (const cleanup of swListeners) cleanup();
    bursts.clear();
  };
}

// ── THE DECIDING COMPUTER'S OWN TRAIL ───────────────────────────────────────
// Subscribed HERE rather than inside `coachDecider`, because that is a pure
// fact-computer and must not import the db to report on itself. The leaf event
// inverts the dependency: the decider emits, this listens.
//
// An emitter nobody listens to is decoration, which is the failure this whole
// build exists to avoid — so the subscription is at module load, not behind an
// init someone can forget to call. `appAuditor` is imported by every coach
// surface, so the wire exists wherever a decision can happen.
// The NEED terms, aggregated. A per-ply row here would drown the audit log
// (review computes need for every move), and the QUESTION is distributional
// anyway — "which term carried the ply" is not answerable one ply at a time.
// Buffer, then flush one summary per burst.
let needBuffer: NeedScoreRow[] = [];
let needFlush: ReturnType<typeof setTimeout> | null = null;

function flushNeedScores(): void {
  needFlush = null;
  const rows = needBuffer;
  needBuffer = [];
  if (rows.length === 0) return;
  // Per-term TOTAL and how often each term actually fired. A term with a big
  // total on few plies and one with a small total on every ply are different
  // algos; a mean alone cannot tell them apart.
  const totals: Record<string, number> = {};
  const fired: Record<string, number> = {};
  for (const r of rows) {
    for (const [name, v] of Object.entries(r.terms)) {
      totals[name] = (totals[name] ?? 0) + v;
      if (v !== 0) fired[name] = (fired[name] ?? 0) + 1;
    }
  }
  const spoke = rows.filter((r) => r.speak).length;
  const prior = rows.filter((r) => r.prior).length;
  void logAppAudit({
    kind: 'coach-need-scores',
    category: 'subsystem',
    source: 'needScore.computeNeed',
    summary: `${rows.length} plies scored — ${spoke} cleared the bar, ${prior} on the cold-start prior`,
    details: JSON.stringify({ plies: rows.length, spoke, prior, totals, fired, scores: rows.map((r) => r.score) }),
  });
}

onNeedScore((row) => {
  needBuffer.push(row);
  // Bounded: a pathological caller cannot grow this without limit.
  if (needBuffer.length >= 500) { if (needFlush) clearTimeout(needFlush); flushNeedScores(); return; }
  if (!needFlush) {
    needFlush = setTimeout(flushNeedScores, 1500);
    // Node only (tests, SSR): a pending flush must never hold the process
    // open. Telemetry that can extend a teardown is telemetry that changes
    // the thing it measures.
    (needFlush as unknown as { unref?: () => void }).unref?.();
  }
});

// 🚨 AGGREGATED, AND THE PER-ROW VERSION WAS A SHIPPED REGRESSION (measured
// 2026-09-21, A/B on one real game across two prod bundles). One `logAppAudit`
// per decision meant 54 extra audit entries on a single review — and with the
// narration-listener sidecar attached, the sidecar takes ONE POST PER EVENT.
// The same game that narrated 79 spoken lines on the previous bundle recorded
// 12 on the per-row build, and five narration rows went red with it.
//
// Whether the coach truly went quieter or the sidecar dropped events under the
// added volume, the cause is the same: a high-frequency emission on a pipe
// sized for low-frequency ones. `coach-need-scores` was aggregated for exactly
// this reason and the same reasoning simply was not carried across to
// decisions — the mistake was not seeing that they are the same shape.
//
// Per-row FIDELITY is kept: one entry carries the whole burst in `rows`, so
// every contract still reads posture/reason/quietBy/subsumed per decision.
let decisionBuffer: CoachDecisionRow[] = [];
let decisionFlush: ReturnType<typeof setTimeout> | null = null;

function flushCoachDecisions(): void {
  decisionFlush = null;
  const rows = decisionBuffer;
  decisionBuffer = [];
  if (rows.length === 0) return;
  const spoke = rows.filter((r) => r.speak).length;
  const byReason: Record<string, number> = {};
  for (const r of rows) if (!r.speak) byReason[r.reason] = (byReason[r.reason] ?? 0) + 1;
  void logAppAudit({
    kind: 'coach-decision',
    category: 'subsystem',
    source: 'coachDecider.decide',
    summary: `${rows.length} decision(s) — ${spoke} spoke, ${rows.length - spoke} silent${Object.keys(byReason).length ? ` (${JSON.stringify(byReason)})` : ''}`,
    details: JSON.stringify({ rows }),
  });
}

onCoachDecision((row) => {
  decisionBuffer.push(row);
  if (decisionBuffer.length >= 200) { if (decisionFlush) clearTimeout(decisionFlush); flushCoachDecisions(); return; }
  if (!decisionFlush) {
    decisionFlush = setTimeout(flushCoachDecisions, 1500);
    (decisionFlush as unknown as { unref?: () => void }).unref?.();
  }
});

// THE LEARN DOOR, aggregated the same way (a per-turn entry is the same
// high-frequency shape that once cost the narration its sidecar events).
let learnTurnBuffer: LearnTurnRow[] = [];
let learnTurnFlush: ReturnType<typeof setTimeout> | null = null;
function flushLearnTurns(): void {
  learnTurnFlush = null;
  const rows = learnTurnBuffer;
  learnTurnBuffer = [];
  if (rows.length === 0) return;
  void logAppAudit({
    kind: 'learn-turn-decision',
    category: 'subsystem',
    source: 'learnTurnDoor.decideTurn',
    summary: `${rows.length} turn(s) — ${rows.filter((r) => r.spoke.length > 0).length} spoke, ${rows.filter((r) => r.held.length > 0).length} held something`,
    details: JSON.stringify({ rows }),
  });
}
onLearnTurn((row) => {
  learnTurnBuffer.push(row);
  if (learnTurnBuffer.length >= 200) { if (learnTurnFlush) clearTimeout(learnTurnFlush); flushLearnTurns(); return; }
  if (!learnTurnFlush) {
    learnTurnFlush = setTimeout(flushLearnTurns, 1500);
    (learnTurnFlush as unknown as { unref?: () => void }).unref?.();
  }
});

// "Learn how to think" — one row per answered (or shown) lesson question.
// Few per session, so each is logged as it lands.
onThinkingLesson((row) => {
  void logAppAudit({
    kind: 'thinking-lesson',
    category: 'subsystem',
    source: 'thinkingLessonSession',
    summary: `${row.step} ${row.stage}: ${row.outcome} (${row.foundCount}/${row.keySize}, ${row.wrongCount} wrong, help=${row.help}, ${row.origin})`,
    details: JSON.stringify({ rows: [row] }),
  });
});

// The transfer reading — did a step the student KNOWS reach their GAMES? One
// row per changed reading (the reader dedupes repeats), as a distribution.
onThinkingTransfer((row) => {
  const c = row.counts;
  void logAppAudit({
    kind: 'thinking-transfer',
    category: 'subsystem',
    source: 'thinkingLessonStart.loadThinkingTransfer',
    summary: `transfer over ${row.games} analysed games: ${c.transferred} transferred, ${c['known-not-used']} known-not-used, ${c.unmeasured} unmeasured, ${c['not-known']} not-known, ${c.grey} grey`,
    details: JSON.stringify(row),
  });
});

// One row per opponent move. Moves are one per few seconds at most, so each
// is logged as it lands — the same cadence as the free-text source lines.
onOpponentMove((row) => {
  void logAppAudit({
    kind: 'coach-opponent-strength',
    category: 'subsystem',
    source: `engineStrength.${row.surface}`,
    summary: `${row.surface} (${row.purpose}) source=${row.source} student=${row.studentElo} ${row.difficulty} offset=${row.offset} target=${row.target ?? 'full'} engine=${row.engineElo ?? 'full'}`,
    details: JSON.stringify(row),
  });
});

// One row per student turn READ (ONE-CHAT shadow). Turns are few — one per
// question a person typed or spoke — so each is logged as it lands.
onChatTurn((row) => {
  void logAppAudit({
    kind: 'chat-turn',
    category: 'subsystem',
    source: 'dispatchCoachTurn.shadow',
    summary: `${row.surface} ${row.askSource}: fast=${row.fastPathLane} parsed=${row.parsedKind ?? 'none'} (${row.parseSource}${row.valid === false ? `, invalid ${row.invalidReason}` : ''}) ${row.agreed === null ? '' : row.agreed ? 'AGREE' : 'DISAGREE'} in ${row.latencyMs}ms`,
    details: JSON.stringify(row),
  });
});

// One row per settled-or-not search. Searches are few (one per question, one
// per review key moment), so each is logged as it lands.
onDecisiveReason((row) => {
  void logAppAudit({
    kind: 'decisive-reason',
    category: 'subsystem',
    source: `decisiveReason.${row.surface}`,
    summary: `${row.kind}${row.source ? `/${row.source}` : ''} gap=${row.gapCp}cp stake=${row.stakeCp ?? '-'} posed=${row.posedTag ?? '-'} ${row.outcome}`,
    details: JSON.stringify(row),
  });
});

// The endgame spaced-review ladder: each scheduling decision and each due list.
onEndgameReview((row) => {
  void logAppAudit({
    kind: 'endgame-review',
    category: 'subsystem',
    source: `endgameReview.${row.event}`,
    summary: row.event === 'scheduled'
      ? `${row.lessonId} ${row.clean ? 'clean' : 'mistakes'} rung ${row.stepBefore}→${row.stepAfter} (${row.intervalDays}d)`
      : `${row.lessons} lessons, ${row.positions} positions due`,
    details: JSON.stringify(row),
  });
});

onSearchDepth((row) => {
  void logAppAudit({
    kind: 'search-depth',
    category: 'subsystem',
    source: 'searchDepth.searchUntilStable',
    summary: `${row.purpose} sharp=${row.sharpness} floor=${row.minDepth} reached=${row.depthReached} ${row.stable ? 'settled' : `UNSETTLED (${row.reason})`} in ${row.elapsedMs}ms`,
    details: JSON.stringify(row),
  });
});
