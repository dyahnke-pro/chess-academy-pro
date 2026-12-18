// The misconception-tag engine — the shared bucket behind the weakness
// loop (David 2026-05-21). Three faucets write here (Discussion Practice
// live games, Game Review, import-time auto-analysis); the Training Plan
// reads here to prioritise drills. The taxonomy is the closed set in
// data/misconceptionTags.ts — this module never invents tags, it only
// stores, aggregates, and maps them to drills.

import { db } from '../db/schema';
import { gameDateMs } from '../utils/gameDate';
import { plyOfFen } from '../utils/plyOfFen';
import { logAppAudit } from './appAuditor';
import { isStudentsMove, type StudentSeat } from './recordSeat';
import { emitWeaknessModelChanged } from './weaknessModelEvents';
import { captureEvent } from './analytics';
import { isFixtureDerived } from './fixtureGames';
import type {
  MisconceptionTagRecord,
  MisconceptionSource,
} from '../types';
import {
  getMisconceptionTag,
  isMisconceptionTagId,
  MISCONCEPTION_RULES_REV,
  type MisconceptionTagDef,
} from '../data/misconceptionTags';
import { ofActiveProfile } from './recordProfile';

/** SRS spacing intervals (ms) indexed by masteryHits level. A misconception
 *  NEVER graduates out (David 2026-05-21: "it should never graduate out!
 *  just reduce the amount of times you see it"). Each success lengthens the
 *  interval; a miss snaps it back so you see it sooner. Level 0 = due now. */
export const SRS_INTERVALS_MS: readonly number[] = [
  0, // 0 — due immediately (fresh capture or just missed)
  1 * 24 * 60 * 60 * 1000, // 1 — 1 day
  3 * 24 * 60 * 60 * 1000, // 2 — 3 days
  7 * 24 * 60 * 60 * 1000, // 3 — 1 week
  16 * 24 * 60 * 60 * 1000, // 4 — ~2 weeks
  35 * 24 * 60 * 60 * 1000, // 5+ — ~5 weeks (cap)
];

const MAX_SRS_LEVEL = SRS_INTERVALS_MS.length - 1;
/** A miss drops the level back this far so the instance resurfaces soon. */
const MISS_LEVEL_DROP = 2;

/** Spacing interval (ms) for a given level, capped at the longest. */
function intervalForLevel(level: number): number {
  const i = Math.min(Math.max(level, 0), MAX_SRS_LEVEL);
  return SRS_INTERVALS_MS[i];
}

/** True when an instance is due to resurface. A missing dueAt (fresh capture
 *  or a legacy row from the old graduate-out model) counts as due — that's
 *  what guarantees nothing ever drops out of the loop permanently. */
export function isMisconceptionDue(rec: MisconceptionTagRecord, now: number = Date.now()): boolean {
  return rec.dueAt == null || rec.dueAt <= now;
}

export function newMisconceptionId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `mc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

interface LogMisconceptionInput {
  /** REQUIRED — whose record the row joins (`recordProfile`). */
  profileId: string;
  tag: string;
  source: MisconceptionSource;
  fen: string;
  /** REQUIRED — the seat the student played. A slip whose move (the one played
   *  from `fen`) is the other side's is refused (`recordSeat`): the record
   *  holds the student's mistakes only, never the coach's. `'answer'` marks a
   *  wrong answer to a coach's question, which is not a move. */
  studentSeat: StudentSeat | 'answer';
  /** The specific fundamental the attributor proved (FundamentalId), when known
   *  — finer than `tag`, for the per-fundamental scorecard. */
  fundamentalId?: string;
  customLabel?: string;
  playedSan?: string;
  bestSan?: string;
  cpLoss?: number;
  /** See `MisconceptionTagRecord.grade`. */
  grade?: 'inaccuracy' | 'mistake' | 'blunder';
  gamePhase?: 'opening' | 'middlegame' | 'endgame';
  moveNumber?: number;
  openingId?: string;
  openingName?: string;
  userReason?: string;
  coachNote?: string;
  sourceGameId?: string;
  /** When the move was played (the game's date + ply) — see the record. */
  playedAt?: number;
  /** Whether this counts toward the formal weakness profile. Default true.
   *  Pass false to log a display-only slip (un-learned line) that shows in
   *  Thinking Errors but doesn't inflate the weakness analysis. */
  counted?: boolean;
  /** See `MisconceptionTagRecord.attributionPending` — the classifier ran
   *  without a best move, so the tag must be re-attributed when one lands. */
  attributionPending?: boolean;
  takenBack?: boolean;
  /** Taken back by the student's own Takeback (`MisconceptionTagRecord.ownTakeback`). */
  ownTakeback?: boolean;
  /** The coach told the student this moment first: filed, never counted by the
   *  hold rate (`MisconceptionTagRecord.prompted`). */
  prompted?: boolean;
  /** See `MisconceptionTagRecord.setup`. */
  setup?: boolean;
}

/** The day a stored game was played, plus the move's ply so its slips keep
 *  move order. Undefined when the game is not stored or has no date. */
async function storedGamePlayedAt(gameId: string, fen: string | undefined): Promise<number | undefined> {
  const game = await db.games.get(gameId).catch(() => undefined);
  const day = gameDateMs(game?.date);
  return day === undefined ? undefined : day + (fen ? plyOfFen(fen) : 0);
}

/** Persist one tagged misconception. Rejects a tag outside the closed
 *  set (an LLM hallucination guard) and requires a customLabel when the
 *  tag is the 'other' catch-all. Returns the stored record, or null
 *  when the input fails validation. */
export async function logMisconception(
  input: LogMisconceptionInput,
): Promise<MisconceptionTagRecord | null> {
  if (!isMisconceptionTagId(input.tag)) return null;
  if (input.tag === 'other' && !input.customLabel?.trim()) return null;
  // 'answer': a wrong answer to a question the coach asked (a lesson tap) is
  // not a move, and may be about either side's pieces — the student's by
  // construction, as `recordAnswerEvidence` is.
  if (input.studentSeat !== 'answer' && !isStudentsMove(input.fen, input.studentSeat, 'misconception', input.playedSan)) return null;
  // DATED BY ITS GAME (the lead, 2026-10-20). A slip read from a stored game —
  // a review of last week's game, the import sweep — was played on that game's
  // day, not today; the hold rate orders the record by it. A live game is not
  // stored until it ends, so its slips keep their capture time.
  const playedAt = input.playedAt ?? (input.sourceGameId ? await storedGamePlayedAt(input.sourceGameId, input.fen) : undefined);

  const record: MisconceptionTagRecord = {
    id: newMisconceptionId(),
    profileId: input.profileId,
    tag: input.tag,
    fundamentalId: input.fundamentalId,
    customLabel: input.tag === 'other' ? input.customLabel?.trim() : undefined,
    ...(input.setup ? { setup: true as const } : {}),
    source: input.source,
    createdAt: Date.now(),
    fen: input.fen,
    playedSan: input.playedSan,
    bestSan: input.bestSan,
    cpLoss: input.cpLoss,
    ...(input.grade ? { grade: input.grade } : {}),
    gamePhase: input.gamePhase,
    moveNumber: input.moveNumber,
    openingId: input.openingId,
    openingName: input.openingName,
    userReason: input.userReason?.trim() || undefined,
    coachNote: input.coachNote?.trim() || undefined,
    sourceGameId: input.sourceGameId,
    ...(playedAt !== undefined ? { playedAt } : {}),
    ...(input.takenBack ? { takenBack: true as const } : {}),
    ...(input.ownTakeback ? { ownTakeback: true as const } : {}),
    ...(input.prompted ? { prompted: true as const } : {}),
    status: 'open',
    masteryHits: 0,
    dueAt: Date.now(), // due immediately on first capture
    counted: input.counted ?? true,
    // Only ever TRUE on the record — a false would read as "attributed" to a
    // reader that checks presence, and absent already means that.
    ...(input.attributionPending ? { attributionPending: true } : {}),
    rulesRev: MISCONCEPTION_RULES_REV,
  };
  await db.misconceptionTags.add(record);
  emitWeaknessModelChanged();
  void logAppAudit({
    kind: 'misconception-captured',
    category: 'subsystem',
    source: `misconceptionService.logMisconception:${input.source}`,
    recordProfile: record.profileId,
    summary: `tag=${record.tag} bucket=${getMisconceptionTag(record.tag)?.bucket ?? 'uncategorized'} cpLoss=${record.cpLoss ?? 'n/a'} phase=${record.gamePhase ?? 'n/a'}`,
    fen: record.fen,
    details: JSON.stringify({
      tag: record.tag,
      customLabel: record.customLabel,
      source: record.source,
      playedSan: record.playedSan,
      bestSan: record.bestSan,
      openingName: record.openingName,
      sourceGameId: record.sourceGameId,
    }),
  });
  // Structured weakness event for CROSS-USER meta-analysis (David 2026-07-28:
  // "which themes pop up across all users"). Clean queryable props (not the
  // audit summary string) so PostHog can rank buckets/tags across everyone.
  captureEvent('weakness_captured', {
    tag: record.tag,
    bucket: getMisconceptionTag(record.tag)?.bucket ?? 'uncategorized',
    phase: record.gamePhase,
    cp_loss: record.cpLoss,
    opening_id: record.openingId,
    opening_name: record.openingName,
    source: record.source,
  });
  return record;
}

/** Every slip recorded for one game (the review asks its lesson question from
 *  these: the tag game analysis filed at a board names the habit it missed). */
/** The student took this move back after its slip was filed: the rows stay
 *  on the record (a slip is a slip), marked as taken back. Returns how many. */
export async function markSlipTakenBack(gameId: string, fen: string, playedSan: string): Promise<number> {
  const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
  const rows = (await db.misconceptionTags.where('sourceGameId').equals(gameId).toArray())
    .filter((r) => key(r.fen ?? '') === key(fen) && r.playedSan === playedSan && !r.ownTakeback);
  for (const r of rows) await db.misconceptionTags.update(r.id, { takenBack: true, ownTakeback: true });
  if (rows.length > 0) emitWeaknessModelChanged();
  return rows.length;
}

/** After their own takeback the student pressed Hint at that board: the slip
 *  weighs in full again. Returns how many rows. */
export async function markSlipHinted(gameId: string, fen: string, playedSan: string): Promise<number> {
  const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
  const rows = (await db.misconceptionTags.where('sourceGameId').equals(gameId).toArray())
    .filter((r) => key(r.fen ?? '') === key(fen) && r.playedSan === playedSan && r.ownTakeback && !r.hinted);
  for (const r of rows) await db.misconceptionTags.update(r.id, { hinted: true });
  if (rows.length > 0) emitWeaknessModelChanged();
  return rows.length;
}

export async function getMisconceptionsForGame(gameId: string): Promise<MisconceptionTagRecord[]> {
  return db.misconceptionTags.where('sourceGameId').equals(gameId).toArray();
}

/** True when this game's slips COUNT toward the weakness profile — i.e. the
 *  student has reviewed it (C1). A batch sweep writes `counted: false`; the
 *  review's sweep upgrades those, so "already in your weaknesses" is a claim
 *  about counted rows, not about any row. */
export async function hasCountedMisconceptionsForGame(gameId: string): Promise<boolean> {
  const rows = await db.misconceptionTags.where('sourceGameId').equals(gameId).toArray();
  return rows.some((r) => r.counted !== false);
}

export interface MisconceptionAggregate {
  tag: string;
  def: MisconceptionTagDef | null;
  /** For `other`, the most recent free-text label; else the def label. */
  label: string;
  bucket: string;
  /** Total instances logged for this tag (any status). */
  total: number;
  /** Instances DUE to resurface right now. Drives the headline ranking.
   *  Spaced-out instances drop to 0 today but reappear when they come
   *  due again — a tag never permanently graduates out. */
  openCount: number;
  /** The same open slips WEIGHTED (`slipWeight` — an inaccuracy is half), so
   *  a run of small leaks ranks below the same number of mistakes. */
  openWeight: number;
  lastSeenAt: number;
  /** A few representative records (most recent first), for the UI. */
  examples: MisconceptionTagRecord[];
  /** DISTINCT games the instances came from, over EVERY record — not the
   *  capped `examples` (C10). Empty when no record carries a game id. */
  gameIds: string[];
  /** ms of the latest drill on any instance; null = never drilled. */
  lastDrilledAt: number | null;
}

/** Map a game phase to the weakness bucket an unclassifiable slip in that
 *  phase belongs to — so the honest `other` fallback files under Opening /
 *  Positional / Endgame instead of the generic Uncategorized (David
 *  2026-06-11). Middlegame maps to `positional` (there is no middlegame
 *  bucket). Returns null when the phase is unknown (legacy records). */
function phaseToBucket(
  phase: 'opening' | 'middlegame' | 'endgame' | undefined,
): string | null {
  if (phase === 'opening') return 'opening';
  if (phase === 'endgame') return 'endgame';
  if (phase === 'middlegame') return 'positional';
  return null;
}

/** Aggregate the bucket into one row per tag, ranked by DUE count (the
 *  Training Plan's headline order). Well-spaced tags sink to the bottom
 *  today but resurface when due — they never graduate out. `other` rows
 *  are grouped by their free-text label so distinct uncategorised errors
 *  stay distinct for later promotion. */
export async function getMisconceptionProfile(
  opts?: { countedOnly?: boolean },
): Promise<MisconceptionAggregate[]> {
  return aggregateMisconceptions(await db.misconceptionTags.toArray().then(ofActiveProfile), opts);
}

/** The profile from rows already read — so a caller that holds the store's
 *  rows (the weakness spine) never reads the whole store a second time. On a
 *  real library that second copy was thousands of rows held twice at once on
 *  /weaknesses (2026-11-25, an iPhone whose web view reloaded there). */
export function aggregateMisconceptions(
  tagRows: readonly MisconceptionTagRecord[],
  opts?: { countedOnly?: boolean },
): MisconceptionAggregate[] {
  const now = Date.now();
  // 🔒 FIXTURES ARE NOT THE STUDENT (D5, 2026-09-22): a slip captured while
  // reviewing a seeded `sample-*` game is a slip in a DEMO, so it never enters
  // the student's misconception profile — display or weakness analysis alike.
  const raw = tagRows.filter((r) => !isFixtureDerived(r));
  // The Thinking-Errors display reads everything; the weakness analysis passes
  // countedOnly so display-only (un-learned) slips don't inflate the formal
  // weakness profile. Legacy rows have no `counted` field → treated as counted.
  const all = opts?.countedOnly ? raw.filter((r) => r.counted !== false) : raw;
  const groups = new Map<string, MisconceptionTagRecord[]>();
  for (const rec of all) {
    // Keep distinct free-text labels separate within the 'other' tag.
    const key = rec.tag === 'other' ? `other:${rec.customLabel ?? 'unlabelled'}` : rec.tag;
    const arr = groups.get(key);
    if (arr) arr.push(rec);
    else groups.set(key, [rec]);
  }

  const rows: MisconceptionAggregate[] = [];
  for (const [, records] of groups) {
    records.sort((a, b) => b.createdAt - a.createdAt);
    const head = records[0];
    const def = getMisconceptionTag(head.tag);
    const due = records.filter((r) => isMisconceptionDue(r, now));
    const openCount = due.length;
    const openWeight = due.reduce((w, r) => w + slipWeight(r), 0);
    rows.push({
      tag: head.tag,
      def,
      label: head.tag === 'other'
        ? (head.customLabel ?? 'Uncategorized')
        : (def?.label ?? head.tag),
      // A motif we COULD pin gets its taxonomy bucket. The honest `other`
      // fallback (a real slip we couldn't pin) is filed under its PHASE's
      // bucket — an endgame slip shows the Endgame chip, not Uncategorized
      // (David 2026-06-11). The record already carries gamePhase, so this is
      // a display derivation, not an invented classification.
      bucket: head.tag === 'other'
        ? (phaseToBucket(head.gamePhase) ?? (def?.bucket ?? 'uncategorized'))
        : (def?.bucket ?? 'uncategorized'),
      total: records.length,
      openCount,
      openWeight,
      lastSeenAt: head.createdAt,
      examples: records.slice(0, 5),
      gameIds: [...new Set(records.map((r) => r.sourceGameId).filter((id): id is string => !!id))],
      lastDrilledAt: records.reduce<number | null>(
        (m, r) => (typeof r.lastDrilledAt === 'number' && (m === null || r.lastDrilledAt > m) ? r.lastDrilledAt : m),
        null,
      ),
    });
  }

  rows.sort((a, b) => {
    if (b.openWeight !== a.openWeight) return b.openWeight - a.openWeight;
    return b.lastSeenAt - a.lastSeenAt;
  });
  return rows;
}

/** Record the outcome of a drill aimed at a tag. A success SPACES every
 *  currently-due instance of that tag further out (the interval lengthens
 *  with the SRS level); a miss snaps it back so it resurfaces soon. The
 *  instance NEVER graduates out — you just see it less often as you fix it
 *  (David 2026-05-21). Only due instances move, so spacing one out doesn't
 *  reset the ones already resting. */
export async function recordTagDrillResult(tag: string, success: boolean): Promise<void> {
  const now = Date.now();
  const due = await db.misconceptionTags
    .where('tag').equals(tag)
    .filter((r) => isMisconceptionDue(r, now))
    .toArray();
  for (const rec of due) {
    if (success) {
      const level = Math.min(rec.masteryHits + 1, MAX_SRS_LEVEL);
      await db.misconceptionTags.update(rec.id, {
        masteryHits: level,
        status: 'improving',
        dueAt: now + intervalForLevel(level),
        lastDrilledAt: now,
      });
    } else {
      const level = Math.max(0, rec.masteryHits - MISS_LEVEL_DROP);
      await db.misconceptionTags.update(rec.id, {
        masteryHits: level,
        status: level === 0 ? 'open' : 'improving',
        dueAt: now, // due again immediately — see it sooner
        lastDrilledAt: now,
      });
    }
  }
  if (due.length > 0) emitWeaknessModelChanged();
  void logAppAudit({
    kind: 'misconception-drill-result',
    category: 'subsystem',
    source: 'misconceptionService.recordTagDrillResult',
    summary: `tag=${tag} success=${success} spaced=${due.length} instance(s)`,
    details: JSON.stringify({ tag, success, affected: due.length }),
  });
}

// DELETED 2026-09-19 — `TagDrillPlan` + `mapTagToDrills`.
//
// They had ZERO production callers. `bucketPipelineAudit` was the only one,
// so the audit graded a join no student ever reached, while the student's real
// path (`mistakePuzzleService.getMisconceptionDrillPuzzles`) SKIPS rows missing
// `bestSan`/`playedSan` that this kept. A tag whose rows carried no best move
// therefore read DRILLABLE to the audit and showed "No drillable positions yet"
// on the surface — the dead end was invisible precisely where it happened.
//
// Removed rather than left beside the real one: two joins answering one
// question is the drift the rot rule exists to prevent, and a dead export is
// an invitation to wire it back. Proof of the divergence, kept as the gate:
// `drillJoinDivergence.test.ts`.

/** HOW MUCH ONE SLIP COUNTS (David 2026-10-18: "capture all mistakes and
 *  inaccuracies"). An inaccuracy is recorded — a strong player loses to a run
 *  of small leaks, never to one blunder — at half weight, so two of them on a
 *  skill count as one mistake. Every reader that sums slips reads this. */
export function slipWeight(r: Pick<MisconceptionTagRecord, 'grade' | 'ownTakeback' | 'hinted'>): number {
  return (r.grade === 'inaccuracy' ? 0.5 : 1) * takebackWeight(r);
}

/** What the student's own takeback leaves of a miss (David 2026-11-07:
 *  "weighted 0.5 if back button is pressed and full weight if back and hint
 *  are pressed"): half, unless they pressed Hint at that board after it. */
export const OWN_TAKEBACK_WEIGHT = 0.5;
export function takebackWeight(r: { ownTakeback?: true; hinted?: true }): number {
  return r.ownTakeback && !r.hinted ? OWN_TAKEBACK_WEIGHT : 1;
}
