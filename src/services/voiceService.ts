// AI voice synthesis — all coach speech goes through here
// Fallback chain: Amazon Polly → Web Speech API
// Only this file may call TTS APIs.

import { resolveVoiceSpeed, DEFAULT_VOICE_SPEED } from './voiceSpeed';
import { onCoachStop } from '../coach/coachStopEvents';
import { WEB_ORIGIN, isNativeApp } from '../utils/webOrigin';
import { speechService } from './speechService';
import { getSharedAudioContext, needsResume } from './audioContextManager';
import { stripCoachMarkup, formatForSpeech } from './sanitizeCoachText';
import { stripDisprovenSentences } from './boardClaimValidator';
import { db } from '../db/schema';
import type { CoachPersonality } from '../coach/types';
import { useAppStore } from '../stores/appStore';
import { resolveCoachNarration, applyBriefVoiceCap } from '../utils/coachNarration';
import { localizeSpokenText, spokenLanguageName } from './spokenLanguage';
import { dnaPass } from './dnaRules';
import { voiceExemptRoute } from './danyaIdeas';
import { inHisVoice } from './hisVoice';
import { SAN_MOVE_RE, PAWN_CAPTURE_RE, PROMOTION_RE, CASTLE_KING_RE, CASTLE_QUEEN_RE, SAN_SUFFIX_RE, spokenMark } from '../utils/spokenWords';
import { openSentence } from '../utils/openSentence';
import { withArticle } from '../utils/andList';

/** Shape of `window.ManagedMediaSource` on iOS Safari 17.1+. Not in
 *  lib.dom.d.ts yet, so we describe just the surface we use:
 *  constructor + static `isTypeSupported`, plus the two new
 *  lifecycle events on instances. The runtime object extends
 *  `MediaSource`, so we narrow to that for everything else. */
interface ManagedMediaSourceCtor {
  new (): MediaSource;
  isTypeSupported(type: string): boolean;
}

export function getManagedMediaSource(): ManagedMediaSourceCtor | null {
  if (typeof window === 'undefined') return null;
  const mms = (window as unknown as { ManagedMediaSource?: ManagedMediaSourceCtor }).ManagedMediaSource;
  return mms ?? null;
}

/** True for any iOS / iPadOS device (incl. iPad in desktop-UA mode and
 *  the Capacitor WKWebView). Pure so it can be unit-tested across UA
 *  strings. iOS is where Web Audio output is unreliable but the
 *  `<audio>` element always works — so it gates the element-playback
 *  path in speakCloud. */
export function isIosUserAgent(userAgent: string, hasTouchAndMac: boolean): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Mac') && hasTouchAndMac);
}

/** Build a fetch-abort signal that fires after `ms`. Uses the native
 *  `AbortSignal.timeout` when present (Safari 16+/Chrome) and falls
 *  back to a manual `AbortController` + `setTimeout` on older engines.
 *  iOS < 16 lacks `AbortSignal.timeout`; calling it there throws a
 *  `TypeError` synchronously, which previously killed every Polly fetch
 *  (and prefetch) on those devices and dead-ended in silence. */
export function createTimeoutSignal(ms: number): AbortSignal {
  const AS = AbortSignal as unknown as { timeout?: (ms: number) => AbortSignal };
  if (typeof AS.timeout === 'function') {
    return AS.timeout(ms);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(new DOMException('Timeout', 'TimeoutError')), ms);
  return controller.signal;
}

/** Pure decision function — does the runtime support progressive
 *  MP3 streaming? Extracted from the class so unit tests can probe
 *  every UA + capability combination without spinning a VoiceService.
 *
 *  Decision order (mirrors what the platform actually exposes):
 *    1. ManagedMediaSource present (iOS 17.1+): ask its
 *       `isTypeSupported` — that's the only path to streaming on iOS.
 *    2. No MediaSource at all (old Chrome / Firefox / Safari): false.
 *    3. iOS UA + no ManagedMediaSource (iOS < 17.1): false. The bare
 *       MediaSource on iOS is restricted in ways that break our
 *       pipeline.
 *    4. Everything else (desktop Chrome / Firefox / Safari + Android
 *       Chrome / Firefox / Samsung Internet): ask MediaSource's
 *       `isTypeSupported`. Android Chrome has supported audio/mpeg
 *       in MediaSource since ~Chrome 30, so this returns true on any
 *       modern Android device. */
export function canStreamProgressivePlaybackFor(
  hasMediaSource: boolean,
  mediaSourceIsTypeSupported: (type: string) => boolean,
  managedMediaSource: ManagedMediaSourceCtor | null,
  userAgent: string,
  hasTouchAndMac: boolean,
): boolean {
  if (managedMediaSource) {
    try { return managedMediaSource.isTypeSupported('audio/mpeg'); } catch { return false; }
  }
  if (!hasMediaSource) return false;
  const isIos = /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Mac') && hasTouchAndMac);
  if (isIos) return false;
  try {
    return mediaSourceIsTypeSupported('audio/mpeg');
  } catch {
    return false;
  }
}

// WO-COACH-PERSONALITY-VOICE — voice and personality are orthogonal
// dials. Each personality has a default voice (the one that matches
// its base mood best out of the box), but the user can override any
// pairing in Settings. The personality drives the *prompt* (what the
// coach says); the voice drives the *timbre* (who says it). Any voice
// can deliver any personality — Ruth doing drill-sergeant, Stephen
// doing edgy, etc.
const PERSONALITY_VOICE_DEFAULTS: Record<CoachPersonality, string> = {
  default: 'ruth',         // generative — warm low female (David's pick 2026-06-07: Joanna reverted)
  soft: 'joanna',          // neural — warm, encouraging female
  edgy: 'stephen',         // neural — dry, sharper male
  'drill-sergeant': 'matthew', // generative — direct, deep male
};

/** Per-personality SECONDARY voice — used for short alerts /
 *  interjections (tactic warnings, opponent-blunder live-coach
 *  calls) so a different timbre cuts through the main narration.
 *  Defaults pair a contrasting timbre (different gender / engine)
 *  for each personality. WO-VOICE-LAYER-01 (b). */
const PERSONALITY_SECONDARY_VOICE_DEFAULTS: Record<CoachPersonality, string> = {
  default: 'matthew',          // generative male contrasts Ruth (default primary)
  soft: 'stephen',             // neural male contrasts Joanna
  edgy: 'kendra',              // neural female contrasts Stephen
  'drill-sergeant': 'salli',   // neural female contrasts Matthew
};

/** Resolve which Polly voice to send to the API for the active
 *  personality. The user's per-personality override map (from
 *  Settings → Coach → Personality) wins when set; otherwise we use
 *  the personality's hardcoded default. The legacy `pollyVoice`
 *  preference acts as the "default personality" voice when no
 *  per-personality override exists for `default`. */
export function resolvePollyVoice(
  personality: CoachPersonality | undefined,
  personalityVoices: Partial<Record<CoachPersonality, string>> | undefined,
  legacyPollyVoice: string,
): string {
  const p: CoachPersonality = personality ?? 'default';
  const override = personalityVoices?.[p];
  if (override) return override;
  if (p === 'default') return legacyPollyVoice || PERSONALITY_VOICE_DEFAULTS.default;
  return PERSONALITY_VOICE_DEFAULTS[p];
}

/** Resolve the secondary voice (used for tactic alerts + short
 *  interjections so they cut through with a different timbre). When
 *  the user hasn't picked an override, falls back to
 *  PERSONALITY_SECONDARY_VOICE_DEFAULTS. WO-VOICE-LAYER-01 (b). */
function resolvePollySecondaryVoice(
  personality: CoachPersonality | undefined,
  secondaryVoices: Partial<Record<CoachPersonality, string>> | undefined,
): string {
  const p: CoachPersonality = personality ?? 'default';
  const override = secondaryVoices?.[p];
  if (override) return override;
  return PERSONALITY_SECONDARY_VOICE_DEFAULTS[p];
}

/** Absolute URL for cloud TTS — needed when running inside Capacitor WKWebView */
const VERCEL_ORIGIN = WEB_ORIGIN;

/** How long a FAILED warmup probe suppresses Polly before the next speak
 *  retries it. Short on purpose: a cold-boot network blip shouldn't cost the
 *  whole session its voice (David's native log, 2026-07-31). */
const WARMUP_RETRY_MS = 20_000;

/** The wait before the next probe after `failures` failed probes in a row:
 *  20 s, then doubling, capped at the cooldown ceiling. */
export function warmupRetryMs(failures: number): number {
  return Math.min(WARMUP_RETRY_MS * 2 ** Math.max(0, failures - 1), POLLY_COOLDOWN_MAX_MS);
}

/**
 * True when running inside the native (Capacitor) app, where the web assets
 * are served from a `capacitor://…` origin and `/api/tts` must be called
 * ABSOLUTELY against VERCEL_ORIGIN (a relative URL hits the local bundle,
 * which has no API → silent narration).
 *
 * Use Capacitor's official `isNativePlatform()` as the primary signal — it's
 * scheme-independent. The old check sniffed `window.location.protocol ===
 * 'capacitor:'`, which silently broke when the WKWebView served under a
 * different scheme/hostname (e.g. after the `server.hostname` change): native
 * was misdetected as web, the TTS URL went relative, and narration died on
 * device while the web kept working (David 2026-06-06). The protocol sniff is
 * kept as a defensive fallback. (David's app: no narration after the rebuild.)
 */
const isCapacitor = isNativeApp();

/** How the line is paced: `spike` lifts the decisive payoff, `critical` slows
 *  a moment the computer judged critical so the student hears it land. */
type ProsodyMode = 'spike' | 'critical';

export function getTtsUrl(text: string, voice: string, useSsml = true, style?: string, prosody?: ProsodyMode): string {
  const base = isCapacitor ? VERCEL_ORIGIN : '';
  // SSML default-on so Polly gets engine-aware structure (paragraph
  // on generative voices, prosody slowdown on neural). Short clips
  // / warmups opt out to avoid empty-SSML edge cases.
  // The optional `style` param tunes per-personality prosody on
  // Neural voices (rate / pitch / volume) — e.g., drill-sergeant ⇒
  // faster + louder, soft ⇒ gentler. Generative voices ignore it.
  const ssmlParam = useSsml ? '&ssml=1' : '';
  const styleParam = style ? `&style=${encodeURIComponent(style)}` : '';
  // Decisive-beat prosody spike (#25) — additive param; server applies a
  // slight rate/pitch lift on NEURAL voices only (generative voices ignore
  // prosody tags by engine design). Changes the cache key, correctly: a
  // spiked clip is a different clip.
  const prosodyParam = prosody ? `&prosody=${prosody}` : '';
  // CACHE GENERATION.
  //
  // v=2 (David 2026-08-07): he heard "the old Polly voice" on some lines and
  // the new Google voice on others in ONE session. Clips are CDN-cached
  // ~forever per URL, so everything cached before the 2026-08-04 Google
  // migration was still POLLY AUDIO.
  //
  // v=3 (David 2026-09-03): "still hearing a european accent … under the
  // opening tab". `/api/tts` picks the voice by DETECTING the passage's
  // language, and the detector was flipping plain English prose to a foreign
  // voice — Turkish `at` (horse) matching "aimed AT g7 … the queen AT f7",
  // Portuguese `no` matching "NO weak piece and NO weak squares", and a
  // Croatian surname (Vuković) matching Polish on its `ć`. 75 shipped passages,
  // most of the openings tab among them.
  //
  // Fixing the detector is NOT enough on its own: the wrong-accent audio is
  // already cached under this URL, and the detected language is not part of the
  // key — so the CDN would keep serving the Turkish clip and the fix would be
  // inaudible on exactly the passages he already played. The key has to change.
  //
  // Cost shape, so this is not mistaken for a spike: nothing re-synthesises up
  // front. Each line is re-billed once, the first time it is actually played
  // again — pay-as-played, proportional to real listening rather than to corpus
  // size. Still: ONE deliberate bump, never a casual one (the gen-rev cost rule).
  //
  // v=4 (David 2026-11-21: "increase voice speed JUST A TOUCH"): the server
  // speaks v=4 clips at the coach's pace (`COACH_PACE`, +5 rate points). The
  // pace is not in the cache key either, so the key changes once more — the
  // same pay-as-played re-bill, never a mix of two speeds in one lesson.
  return `${base}/api/tts?text=${encodeURIComponent(text)}&voice=${encodeURIComponent(voice)}${ssmlParam}${styleParam}${prosodyParam}&v=4`;
}

/** Lines at or under this length are synthesised whole — measured 2026-10-02,
 *  they already start in about a second, so splitting buys nothing. */
export const LONG_LINE_CHARS = 150;
/** A piece shorter than this is merged into the next, so a line never breaks
 *  into choppy fragments ("Right." / "Now look at e5."). */
const MIN_CHUNK_CHARS = 40;

/**
 * SENTENCE-FIRST FOR LONG LINES (David 2026-10-02: "Only where there is a
 * delay"). `/api/tts` synthesises the whole line before it sends a byte, so
 * the first sound waits ~0.6s + ~1s per 100 characters — 4-7s on an opening
 * beat or a review paragraph, measured against prod. Speaking the first
 * sentence alone puts sound out in about a second while the rest loads behind
 * it. Short lines come back as one piece, unchanged.
 */
export function splitSpokenChunks(text: string): string[] {
  const t = text.trim();
  if (t.length <= LONG_LINE_CHARS) return t ? [t] : [];
  const pieces = t.split(/(?<=[.!?]["')\]]?)\s+(?=\S)/u).map((x) => x.trim()).filter(Boolean);
  const out: string[] = [];
  let carry = '';
  for (const p of pieces) {
    const joined = carry ? `${carry} ${p}` : p;
    if (joined.length < MIN_CHUNK_CHARS) { carry = joined; continue; }
    out.push(joined);
    carry = '';
  }
  if (carry) {
    if (out.length > 0) out[out.length - 1] = `${out[out.length - 1]} ${carry}`;
    else out.push(carry);
  }
  return out;
}

/** Available Amazon Polly voices (served via /api/tts endpoint) */
export const CLOUD_VOICES = [
  { id: 'ruth',     name: 'Ruth',     description: 'Generative female', engine: 'generative' },
  { id: 'matthew',  name: 'Matthew',  description: 'Generative male',   engine: 'generative' },
  { id: 'danielle', name: 'Danielle', description: 'Generative female', engine: 'generative' },
  { id: 'gregory',  name: 'Gregory',  description: 'Generative male',   engine: 'generative' },
  { id: 'joanna',   name: 'Joanna',   description: 'Neural female',     engine: 'neural' },
  { id: 'stephen',  name: 'Stephen',  description: 'Neural male',       engine: 'neural' },
  { id: 'kendra',   name: 'Kendra',   description: 'Neural female',     engine: 'neural' },
  { id: 'kimberly', name: 'Kimberly', description: 'Neural female',     engine: 'neural' },
  { id: 'salli',    name: 'Salli',    description: 'Neural female',     engine: 'neural' },
  { id: 'joey',     name: 'Joey',     description: 'Neural male',       engine: 'neural' },
  { id: 'ivy',      name: 'Ivy',      description: 'Neural child',      engine: 'neural' },
  { id: 'kevin',    name: 'Kevin',    description: 'Neural child',      engine: 'neural' },
] as const;

// Web Speech fallback settings
const WEB_SPEECH_FALLBACK = { rate: 0.95, pitch: 0.78 };

/** Longest a device-voice line may take before it is cancelled: its own
 *  length at a slow pace, plus the iOS start-up delay. */
export function deviceVoiceBoundMs(text: string, rate: number): number {
  return 3000 + Math.ceil((text.length * 90) / Math.max(0.5, rate));
}

/** A line in another script is read by the system's own voice for it, never
 *  by the English voice the device tier prefers. */
function isLatinScript(text: string): boolean {
  return !/[^\t\n\r\u0020-\u024F\u1E00-\u1EFF\u2000-\u206F\u2190-\u21FF]/.test(text);
}

/** The device voice for one line, resolved when it ends or when its bound
 *  runs out (then cancelled) — whichever comes first. */
export async function speakDeviceVoiceBounded(text: string, rate: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const bound = new Promise<'timeout'>((resolve) => { timer = setTimeout(() => resolve('timeout'), deviceVoiceBoundMs(text, rate)); });
  try {
    const voice = isLatinScript(text) ? undefined : null;
    const won = await Promise.race([
      Promise.resolve().then(() => speechService.speak(text, { ...WEB_SPEECH_FALLBACK, rate, voice })).then(() => 'done' as const, () => 'done' as const),
      bound,
    ]);
    if (won === 'timeout') speechService.stop();
  } finally {
    if (timer) clearTimeout(timer);
  }
}


/** How long to cool down Polly after a failed call before trying again.
 *  A one-off 429 / 503 from AWS or a transient network hiccup shouldn't
 *  permanently disable Polly for the session — we retry after this
 *  window. Short enough that the user gets their premium voice back
 *  within a move or two; long enough to avoid hammering a broken
 *  endpoint. */
const POLLY_COOLDOWN_MS = 15_000;

// David 2026-07-24: "Remove all caps for now. I want to see the full work. We add
// back in when we know it works." The brief voice cap was clipping the review's
// rich teaching — the delta, the better-line walkout, the mistake reasoning, the
// threat defense — down to its first sentence before Polly ever spoke it (PostHog
// today showed 700→56, 354→71, 315→62 char clips). Disabled globally for now so
// every surface speaks the FULL narration. Flip back to `true` (or replace with a
// per-surface gate that exempts the review) once the full-length work is verified.
const NARRATION_BRIEF_CAP_ENABLED = false;
/** Min cooldown floor when honoring a server-supplied `Retry-After`.
 *  Below this, we still pause briefly so we don't pound the endpoint. */
const POLLY_COOLDOWN_MIN_MS = 3_000;
/** Max cooldown ceiling so a misconfigured Retry-After can't strand the
 *  session on Web Speech for minutes. */
const POLLY_COOLDOWN_MAX_MS = 120_000;

/** Voice delivery tier currently serving speak() calls. Exposed for
 *  UI so the Settings screen can show "Polly active" vs "Web Speech
 *  fallback". */
export type VoiceTier = 'cloud' | 'web-speech' | 'muted';

/** Human-readable cause for a Polly→Web-Speech fallover, for the
 *  `voice-fallover` audit SUMMARY (PostHog stores the summary, not details —
 *  David 2026-07-06). The summary is the ONLY place the cause survives, so it
 *  must name the real failing layer.
 *
 *  A 2xx `cloudStatus` means Polly's SERVER succeeded — so falling over on it
 *  is categorically a CLIENT-side playback failure (iOS `<audio>` decode wedge /
 *  AudioContext refusal), NOT an HTTP error. The prior logic printed
 *  `http ${status}` for ANY status, so a server-OK-but-iOS-couldn't-play beat
 *  was mislabeled "http 200" — masquerading a client failure as a server
 *  response (David 2026-07-17, the King's Indian Attack narration fallover). An
 *  explicit `error` always wins; otherwise only >=400 is a real HTTP cause. */
export function describePollyFalloverReason(
  diag: { error: string | null; cloudStatus: number | null; cloudAttempted?: boolean },
): string {
  if (diag.error) return diag.error;
  if (diag.cloudStatus && diag.cloudStatus >= 400) return `http ${diag.cloudStatus}`;
  if (diag.cloudStatus) return `client playback failed (server ok, http ${diag.cloudStatus})`;
  // No status AND no error means Polly was never ATTEMPTED — `isPollyLive()`
  // was false (warmup never succeeded, or a cooldown is latched), so
  // speakInternal skipped the tier entirely. Reporting that as "client
  // playback failed" sent this investigation looking for a decode bug that
  // wasn't there (David 2026-07-31).
  if (diag.cloudAttempted === false) return 'cloud voice not live (warmup failed or cooling down) — never attempted';
  return 'client playback failed (no server error)';
}

/** Map piece letters to spoken names. Applied right before TTS so
 *  nothing reaches the speech engine as "P" / "N" / "B" / "R" / "Q" /
 *  "K" — those sound wrong when read aloud. Upstream prompts and
 *  formatters also try to avoid them, but this is the last line of
 *  defense: regardless of source (LLM output that ignored the prompt,
 *  legacy code path, cached response), the student never hears
 *  "hanging P on e4". */
const PIECE_LETTER_NAMES: Record<string, string> = {
  P: 'pawn', N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king',
};

/** The SAN patterns themselves live in `utils/spokenWords` (one source for
 *  the voice and for every turn budget that counts spoken words). */
/** Piece letter immediately followed by a square in any bracketing —
 *  e.g. "P(f3)", "P [f3]", "P <f3>", "P →f3", "P->f3", "P—f3",
 *  "P (on f3)". Covers the "piece-and-location" shorthand that doesn't
 *  use the word "on" (or wraps it in parens). */
const PIECE_LETTER_ADJACENT_SQUARE_RE = /\b([PNBRQK])\s*[([<\-\u2013\u2014\u2192]+\s*(?:on\s+)?([a-h][1-8])\b/g;
/** Parenthesized bare piece letter: "piece at f3 (P)" → "piece at f3 (pawn)". */
const PIECE_LETTER_IN_PARENS_RE = /([([<])([PNBRQK])(?=[)\]>.,;:\s])/g;
/** Isolated piece-letter shorthand after a chess-context word. Kept
 *  narrow enough not to touch "Plan B" in non-chess prose, but broad
 *  enough to cover the verbs and qualifiers LLMs actually emit
 *  when they slip back into SAN shorthand. */
const PIECE_LETTER_AFTER_CONTEXT_RE =
  /\b(hanging|loose|dropped|undefended|attacked|captured|defended|protected|pinned|skewered|forked|trapped|weak|strong|passed|isolated|doubled|exposed|advanced|central|enemy|opposing|opponent's|white's|black's|white|black|the|a|an|my|your|their|our|his|her|its|that|this|these|those|both|either|neither|every|each|one|two|three|save|saving|protect|protecting|lose|losing|take|taking|grab|grabbing|trade|trading|exchange|exchanging|develop|developing|advance|advancing|push|pushing|promote|promoting|sacrifice|sacrificing|hang|hangs)\s+([PNBRQK])\b(?![-\u2011\p{L}])/giu;
/** Piece letter followed by an action word (on/to/at/from/hangs/etc.).
 *  Runs after the "after-context" pass so both halves of a sentence
 *  like "your P on f3" get caught. */
const ISOLATED_PIECE_LETTER_RE =
  /\b([PNBRQK])\b(?=\s+(?:on|to|at|from|of|takes|is|was|were|are|hangs|hanging|sits|sitting|stands|standing|attacks|attacking|defends|defending|moves|moved|moving|can|could|should|would|will|might|may|goes|going|covers|covering|controls|controlling|threatens|threatening|protects|protecting|supports|supporting)\b)/g;
/** Defense-in-depth second-layer check. Returns true if `text` still
 *  contains piece-letter shorthand that `sanitizeForTTS` should have
 *  expanded but didn't. The auditor wires this after every TTS call
 *  so a new LLM shape slipping past the sanitizer regexes surfaces
 *  in the app audit log. Independent of the narrationAuditor's
 *  factual-claim checks — different failure mode, same defense.
 *
 *  A letter followed by a hyphen is a FILE, never a piece: "their b-pawn",
 *  "the b-file", "b-knight to d2" are the sanitizer's correct output. Every
 *  prod sanitizer-leak alert of 2026-11-23..25 was one of those words (the
 *  case-insensitive "their b" matched), so the alarm reported no leak at all.
 *  Nor is a capital before an accented letter: "The Réti" (JS `\b` treats
 *  "é" as a non-word character, so "The R" read as a piece). */
const LEAK_DETECTOR_RE =
  /\b[PNBRQK]\s+(?:on|to|at|from|hangs|hanging|is|was|takes|attacks|defends|sits|stands|covers|controls|threatens|protects|supports)\b|\b(?:hanging|loose|dropped|undefended|attacked|captured|save|protect|lose|hang|the|a|an|my|your|their|our|his|her|weak|strong|enemy|opposing|black['\u2019]s|white['\u2019]s)\s+[PNBRQK]\b(?![-\u2010\u2011\u00C0-\u024F])/i;
export function detectSanitizerLeak(text: string): boolean {
  if (!text) return false;
  return LEAK_DETECTOR_RE.test(text);
}

/** Extracted by WO-COACH-NARRATION-06 so the piece-letter normalization
 *  is reusable by UI surfaces that render engine-output text without
 *  going through the TTS pipeline (blunder banners, hanging-piece
 *  alerts, tip bubbles). UI-safe: keeps SAN notation like "Nxf7"
 *  untouched and does NOT expand castling "O-O" — those read fine on
 *  screen and shouldn't be reshaped for visual display. Only the
 *  descriptive-prose shorthand ("White P on h7" → "White pawn on h7",
 *  "hanging N" → "hanging knight") is normalized.
 *  Pure function — safe to call on any string. */
function normalizePieceShorthand(text: string): string {
  if (!text) return text;
  let out = text;
  // Bracketed / arrowed piece-on-square shorthand: "P(f3)" → "pawn on f3".
  out = out.replace(PIECE_LETTER_ADJACENT_SQUARE_RE, (_, piece: string, square: string) => {
    const name = PIECE_LETTER_NAMES[piece] ?? piece;
    return `${name} on ${square}`;
  });
  // Bare piece letter in parens/brackets: "(P)" → "(pawn)".
  out = out.replace(PIECE_LETTER_IN_PARENS_RE, (_, bracket: string, piece: string) => {
    const name = PIECE_LETTER_NAMES[piece] ?? piece;
    return `${bracket}${name}`;
  });
  // Isolated piece letters after a chess-context word ("hanging P",
  // "save P", "the white B"). Case-insensitive so "White p" → "White pawn".
  out = out.replace(PIECE_LETTER_AFTER_CONTEXT_RE, (_, lead: string, piece: string) => {
    const name = PIECE_LETTER_NAMES[piece.toUpperCase()] ?? piece;
    return `${lead} ${name}`;
  });
  // Piece letter followed by an action word ("P on f3", "N attacks").
  out = out.replace(ISOLATED_PIECE_LETTER_RE, (_, piece: string) => PIECE_LETTER_NAMES[piece] ?? piece);
  return out;
}

/** Matches a full FEN string anywhere in prose — any of the 8 ranks
 *  followed by `w` or `b`, castling rights, and en-passant + halfmove
 *  + fullmove. Production audit (build 5df4252) showed the brain
 *  voicing the entire FEN string out loud as "rnbqkbnr slash pppppppp
 *  slash 8 slash 8 slash 4P3 slash..." — never wanted, always wrong.
 *  The brain shouldn't be including FENs in prose at all (the prompt
 *  rule says so), but this is the belt-and-suspenders strip in case
 *  it does. Optional surrounding backticks/quotes are also stripped. */
const FEN_PATTERN_RE = /[`'"]?\s*([rnbqkpRNBQKP1-8]+\/){7}[rnbqkpRNBQKP1-8]+\s+[wb]\s+[KQkq-]+\s+[a-h1-8-]+\s+\d+\s+\d+\s*[`'"]?/g;

const RANK_ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth'] as const;

/** Move-number prefix in spoken prose: "1.", "12.", "1...", "3…" when
 *  IMMEDIATELY followed by a SAN move token (piece letter, castle, or
 *  file+rank/capture). Stripped before TTS so Polly never voices the
 *  counter ("1.d4" → "one. d four"). The trailing lookahead is what
 *  keeps it from eating ordinary numbers ("$1.50", "step 1." with a
 *  space after). Black's "..." / "…" ellipsis is consumed too. */
const MOVE_NUMBER_PREFIX_RE = /\b\d{1,3}(?:\.\.\.|…|\.)(?=[NBRQKO]|[a-h][1-8x])/g;

/** Render a SAN disambiguation token as a leading, human-readable
 *  qualifier (returns "" for no disambiguation, else a trailing-space
 *  prefix that sits BEFORE the piece name):
 *    "b"  → "b-"             ("Nbd2" → "b-knight to d2")
 *    (A rank — "R1e2" — is read after the piece by the caller: "rook from the
 *    first rank to e2".)
 *    "h4" → "h4 "            (rare full-square disambig — read as-is)
 *  The single-file form is hyphenated ("b-file") deliberately so the
 *  case-insensitive sanitizer-leak detector never re-flags a lone "b"
 *  followed by an action word. */
function speakDisambiguation(disambig: string): string {
  if (!disambig) return '';
  // "the b-knight", "the f-rook" — how a coach says it (Blumenfeld walk F12:
  // "b-file knight to d7" / "f-file rook to d8" read like a spreadsheet).
  if (/^[a-h]$/.test(disambig)) return `${disambig}-`;
  return `${disambig} `;
}

/** A Black-move ellipsis with no move number in front, right before a SAN
 *  token: "…Nd4", "...e5". */
const BARE_BLACK_ELLIPSIS_RE = /(^|[\s(—–-])(?:\.\.\.|…)(?=[NBRQKO]|[a-h][1-8x])/g;

/** A sentence that begins with an expanded move: "knight to …", "castle …",
 *  "e-pawn takes …", "b-knight to …". */
const SENTENCE_START_EXPANSION_RE = /(^|[.!?]\s+)((?:[a-h]-)?(?:knight|bishop|rook|queen|king|pawn)\b|castle\b|[a-h]-pawn\b)/g;

/** Normalise LLM output so the spoken layer never has to read chess
 *  notation aloud. Pure function — safe to call on any string. Wraps
 *  normalizePieceShorthand with the TTS-only transforms (SAN expansion,
 *  castling → plain English, pawn-capture expansion). */
export function sanitizeForTTS(text: string): string {
  if (!text) return text;
  // Strip directive markup first ([VOICE: ...], [[ACTION:...]],
  // [BOARD: ...]) so it can never reach Polly. Per-surface strippers
  // exist (CoachTeachPage, CoachGameReview, sanitizeCoachStream) but
  // production audit showed at least one path — review walk segment
  // narration — bypassing them, and Polly was reading the markers
  // verbatim. This is the chokepoint that catches every caller.
  let out = stripCoachMarkup(text);
  // Strip markdown formatting tokens that Polly would otherwise voice
  // literally. Production audit (build 6459def+) Findings 9-10 caught
  // Polly speaking `**Here's why it hurts so bad for you:**` with the
  // raw asterisks because the streaming dispatchers feed chat-bubble
  // markdown straight to TTS. formatForSpeech strips bold/italic
  // markers and stray `*`/`_` runs without touching SAN notation.
  out = formatForSpeech(out);
  // FEN strings FIRST so they can't get tokenized into nonsense by the
  // SAN regex below (a FEN's "K" / "Q" / "B" / "N" letters look like
  // piece-letter SAN to the SAN_MOVE_RE pattern).
  out = out.replace(FEN_PATTERN_RE, '[the position]');
  // Move-number prefixes ("1.d4", "2.Nc3", "1...d5", "3…g3") BEFORE the
  // SAN expansion: Polly reads "1." as "one" → "one. d four", robotic.
  // The lookahead requires a real SAN token (piece/castle/file+rank)
  // right after the number+dot(s), so a decimal/list-marker ("$1.50",
  // "step 1.") never trips it. Strips the counter only, leaving the
  // move ("1.d4" → "d4", "1...d5" → "d5") for the SAN pass below. Prod
  // bug 2026-06-02: the chat brain spoke "Magnus plays 1.d4 and 2.c4".
  out = out.replace(MOVE_NUMBER_PREFIX_RE, '');
  // …and a bare Black-move ellipsis with no number ("…Nd4 heads for their
  // king") — the review read it aloud as a pause before the move
  // (chesscom-1040709576, 2026-10-13).
  out = out.replace(BARE_BLACK_ELLIPSIS_RE, '$1');
  // Castling (before piece-letter substitutions mangle the O's).
  out = out.replace(CASTLE_QUEEN_RE, 'castle queenside');
  out = out.replace(CASTLE_KING_RE, 'castle kingside');
  // Pawn captures: "exd5" → "e-pawn takes d5"
  const pawnExpansions: Array<{ san: string; spoken: string }> = [];
  // A CAPTURE NAMED AS A THING, NOT DONE (2026-11-07, David: "Speak in plain
  // English"): after "your"/"their" the move is the sentence's subject —
  // "Their exd5 opens the e-file" — and "takes" there makes two verbs
  // ("Their e-pawn takes d5 opens the e-file"). Said as "taking on" it reads
  // the way a person says it.
  const asNoun = (offset: number, whole: string): boolean => /\b(?:your|their)\s+$/i.test(whole.slice(0, offset));
  out = out.replace(PAWN_CAPTURE_RE, (san: string, file: string, dest: string, offset: number, whole: string) => {
    const spoken = asNoun(offset, whole) ? `${file}-pawn taking on ${dest}` : `${file}-pawn takes ${dest}`;
    pawnExpansions.push({ san, spoken });
    return spoken;
  });
  // Piece SAN: "Nxf7" → "knight takes f7", "Bc4" → "bishop to c4"
  const pieceExpansions: Array<{ san: string; spoken: string }> = [];
  out = out.replace(SAN_MOVE_RE, (san: string, piece: string, disambig: string, capture: string, dest: string, offset: number, whole: string) => {
    const name = PIECE_LETTER_NAMES[piece] ?? piece;
    // Disambiguation reads as a LEADING natural-language qualifier, not a
    // dangling letter after the piece name: "Nbd2" → "b-knight to d2"
    // (was the robotic "knight b to d2"). Besides reading like a human
    // coach, the leading-hyphenated form ("b-knight") dodges the
    // case-insensitive LEAK_DETECTOR_RE false-positive — the old trailing
    // "knight b to d2" had a lone "b to" that the leak auditor flagged as
    // un-expanded piece-letter shorthand (prod sanitizer-leak noise).
    const verb = capture === 'x' ? (asNoun(offset, whole) ? 'taking on' : 'takes') : 'to';
    // A RANK disambiguation reads after the piece: "R2b3" → "rook from the
    // second rank to b3". The leading form ("second-rank rook to b3") is not
    // how anyone says it (hand walk 2026-10-01, V2).
    const spoken = /^[1-8]$/.test(disambig)
      ? `${name} from the ${RANK_ORDINALS[Number(disambig) - 1]} rank ${verb} ${dest}`
      : `${speakDisambiguation(disambig)}${name} ${verb} ${dest}`;
    pieceExpansions.push({ san, spoken });
    return spoken;
  });
  // A PROMOTION IS WORDS TOO (prod Learn audit 2026-10-20: "G-pawn takes
  // h8=N wins your rook" — the pawn patterns stop at the square, so the "=N"
  // was read raw). The pawn reaches the square and makes the piece; a check
  // mark after it stays on the clause for the pass below. Said as a
  // participle so it agrees with any subject: "they play a1 and makes a
  // queen" was the review's line (2026-10-28) — "they play a1, making a
  // queen" reads right after "you", "they" or a bare move.
  out = out.replace(PROMOTION_RE, (_m, sq: string, piece: string) => `${sq}, making ${withArticle(PIECE_LETTER_NAMES[piece])}`);
  // CHECK AND MATE ARE WORDS, NOT PUNCTUATION. The SAN patterns above stop at
  // the destination square, so the `+`/`#` a real SAN carries survived into the
  // spoken string — David's 2026-08-11 game, from his own phone transcript:
  // "bishop to h7+ was a blunder", read aloud as "bishop to h seven plus". The
  // suffix is the most important thing about the move and it was the one part
  // the sanitizer handed over raw.
  //
  // Run AFTER both expansions so it sees "h7+" / "castle kingside+" rather than
  // "Bh7+", and anchored on a square or a castle so ordinary prose punctuation
  // is untouched. Comma before the word: TTS gives it the beat a check deserves.
  out = out.replace(SAN_SUFFIX_RE, (_m, move: string, mark: string, rest: string | undefined) => spokenMark(move, mark, rest));
  // A MOVE THAT OPENS A SENTENCE OPENS IT CAPITALISED (review of
  // chesscom-1040709576, 2026-10-13: "knight to c6 follows a rule worth
  // keeping"). The expansion above writes the piece name in lower case, so a
  // move at a sentence start produced a lower-case sentence on every surface.
  out = out.replace(SENTENCE_START_EXPANSION_RE, (_m, lead: string, word: string) => `${lead}${openSentence(word)}`);
  // Audit-instrumentation phase-1: log every SAN→speech expansion
  // pair so Bug F-style regressions ("Nb4" → "knight to b") surface
  // the moment they happen, not after the user reports them. Only
  // emits when at least one expansion fired (no audit noise on plain
  // prose). Dynamic import to avoid a top-level cycle.
  if (pawnExpansions.length + pieceExpansions.length > 0) {
    void import('./appAuditor').then(({ logAppAudit }) => {
      void logAppAudit({
        kind: 'san-to-speech',
        category: 'subsystem',
        source: 'sanitizeForTTS',
        summary:
          `expanded ${pieceExpansions.length + pawnExpansions.length} SAN token(s): ` +
          [...pieceExpansions, ...pawnExpansions]
            .slice(0, 4)
            .map(({ san, spoken }) => `${san}→"${spoken}"`)
            .join(', '),
        details: JSON.stringify({
          pieceExpansions,
          pawnExpansions,
          inputPreview: text.slice(0, 200),
          outputPreview: out.slice(0, 200),
        }),
      });
    }).catch(() => undefined);
  }
  return normalizePieceShorthand(out);
}

/** A tiny, fully-silent 8-bit PCM WAV as an object URL. Used only to
 *  "bless" the reused streaming <audio> element inside a user gesture on
 *  iOS — playing any real clip once inside a tap grants the element
 *  programmatic-play permission for the timer-driven narrations that
 *  follow (Watch-mode auto-play). Built lazily, once. */
let _silentClipUrl: string | null = null;
function getSilentClipUrl(): string | null {
  if (_silentClipUrl) return _silentClipUrl;
  if (typeof URL === 'undefined' || typeof Blob === 'undefined') return null;
  const sampleRate = 8000;
  const numSamples = 1;
  const buf = new ArrayBuffer(44 + numSamples);
  const view = new DataView(buf);
  const writeStr = (off: number, s: string): void => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM fmt chunk size
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byteRate = sampleRate * blockAlign
  view.setUint16(32, 1, true); // blockAlign
  view.setUint16(34, 8, true); // bits per sample
  writeStr(36, 'data');
  view.setUint32(40, numSamples, true);
  view.setUint8(44, 128); // 8-bit silence midpoint
  _silentClipUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  return _silentClipUrl;
}

/** THE SAY-ONCE GUARD's decision: drop a line spoken within the window —
 *  unless it repeats BY DESIGN (a Learn mission's fixed phrase, WO-MISSIONS-01). */
export function sayOnceBlocks(saidAt: number | undefined, now: number, windowMs: number, repeatOnPurpose: boolean): boolean {
  return !repeatOnPurpose && saidAt !== undefined && now - saidAt < windowMs;
}

class VoiceService {
  private currentSource: AudioBufferSourceNode | null = null;
  /** Set when the streaming-progressive-playback path (MediaSource +
   *  HTMLAudioElement) is in flight. Mutually exclusive with
   *  currentSource — the two playback paths never share an Audio
   *  pipeline. stop() must clear whichever one is live. */
  private currentAudioElement: HTMLAudioElement | null = null;
  /** A single, reused <audio> element for streaming Polly playback.
   *  iOS only "unlocks" an audio element for programmatic play() after
   *  it has played once inside a user gesture. Creating a fresh element
   *  per utterance (as we used to) meant auto-advancing lessons —
   *  where every beat after the first fires from a timer, not a tap —
   *  were silently blocked. Reusing one element keeps the unlock the
   *  first gesture earned, so the lecture keeps speaking on its own. */
  private streamAudioEl: HTMLAudioElement | null = null;
  /** Consecutive real (non-supersession) element-playback failures. iOS 18.7's
   *  audio decoder gets transiently WEDGED under rapid reuse of the shared
   *  <audio> element — once wedged it fails EVERY subsequent beat with
   *  MEDIA_ERR_DECODE (David 2026-07-08: 69 code=3 fallovers in one game). After
   *  a run of failures the element is provably useless, so we discard it and
   *  rebuild fresh (see playViaElement entry) to escape the wedge. Reset to 0 on
   *  any clean playback. */
  private consecutiveElementFailures = 0;
  /** True once the streaming element has been play()'d inside a real
   *  user gesture (iOS programmatic-play permission earned). */
  private streamingAudioPrimed = false;
  /** True once the global first-gesture bless listeners are attached. */
  private gestureUnlockInstalled = false;
  private abortController: AbortController | null = null;
  private playing = false;
  /** Singleton-level narration de-flood guard (David 2026-07-11: "the same
   *  line back to back to back in the same second is a separate issue").
   *  The per-component dedup in `useNarration` (a `useRef`) RESETS on
   *  remount — and an OTA reload / route churn remounts the coach surface
   *  several times in a couple seconds, so the same entry line re-fires
   *  as each fresh mount runs its narration effect with an empty guard.
   *  This guard lives on the ONE voiceService singleton, so it survives
   *  every remount and makes "same line 3× in a second" structurally
   *  impossible. Tracks the last text actually admitted to the speak
   *  pipeline + its timestamp. Explicit read-aloud taps (bypassVerbosity)
   *  skip it — those are deliberate user gestures, never a flood. */
  private lastAdmittedSpeak: { text: string; ts: number } | null = null;

  /** SAY-ONCE LEDGER — every line admitted recently, not just the last one.
   *
   * 🔒 THE 1.5s DE-FLOOD ABOVE DOES NOT COVER THIS (prod, week of 2026-09-11).
   * A real user heard the SAME sentence five times in 25 seconds:
   *   15:35:03 / :09 / :12 / :25 / :28
   *   "Watch out — if I play b6, moving from b7 to b6 reveals rook on b8…"
   * and four more lines the same way ("Your bishop to e4 — that's the
   * strongest move here." ×5). Every gap was 3–13s, so `DEDUP_WINDOW_MS`
   * (1500ms) let all of them through, and `lastAdmittedSpeak` holds ONE slot
   * so an A-B-A alternation defeats it entirely.
   *
   * A threat line re-fires because the threat is genuinely STILL LIVE — that
   * is correct to re-evaluate and wrong to re-speak verbatim. Nothing new has
   * happened, so saying the identical sentence again teaches nothing and reads
   * as a stuck record.
   *
   * Keyed on the exact text. Explicit taps (`bypassVerbosity`) skip it, so a
   * student who asks to hear something again always does. Bounded and pruned,
   * so a long session cannot grow it without limit. */
  private readonly spokenLedger = new Map<string, number>();

  /** How many lines are WAITING for their turn to speak.
   *
   *  🔒 NO RATE-LIMIT DROPS (David 2026-08-09: "Why are we still rate
   *  limiting?? I told you to remove that!"). The overlap and throttle guards
   *  used to `simulateSpeechDuration(text); return;` — wait exactly as long as
   *  speaking would have taken, and then say nothing. That reads as pacing and
   *  is actually a silent discard: his prod game lost three computed lines
   *  that way, two of them the most useful in the report ("you've got a skewer
   *  coming, 2 deep: Bb5, then Qd4"). The coach believed it had spoken.
   *
   *  Waiting serves the reason those guards existed BETTER than dropping did.
   *  They protect the iOS AVAudioSession from CONCURRENT decodes (the build-119
   *  mic crash), and speaking strictly one-at-a-time makes concurrency
   *  impossible by construction — where a rate limit only made it less likely,
   *  and paid for that with lost teaching.
   *
   *  Bounded so a runaway caller degrades into drops rather than a backlog the
   *  student hears minutes late. A drop here is AUDITED, because a silent one
   *  is exactly what caused this. */
  private speakWaiting = 0;

  private static readonly MAX_SPEAK_WAITING = 8;

  /** Resolve once nothing is being spoken, so the next line can take its turn.
   *  Capped: a stuck `playing` flag must delay a line, never strand it. */
  private async whenNotSpeaking(timeoutMs = 20_000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (this.playing && Date.now() < deadline) {
      await new Promise<void>((resolve) => { setTimeout(resolve, 80); });
    }
  }
  /** Window within which an IDENTICAL narration line is treated as a
   *  re-fire and dropped. Deliberately TIGHTER than the 6s per-component
   *  useNarration window: a real user replay (they listened, then tapped
   *  replay) is always >1.5s later, so 1.5s never blocks a replay — but
   *  the remount flood fires sub-second, so it's swallowed. The 6s
   *  per-component guard still handles slower same-content re-renders. */
  private static readonly DEDUP_WINDOW_MS = 1500;
  /** How long an IDENTICAL line stays said.
   *
   *  30s, and the number is a compromise between two real contracts. The
   *  observed defect repeated the same sentence five times across 25 seconds
   *  with a maximum gap of 13s, so anything under ~15s misses it. But the 1.5s
   *  `DEDUP_WINDOW_MS` above was chosen deliberately so a user REPLAY (listen,
   *  then tap replay) is never blocked, and a window of minutes would start
   *  swallowing those. 30s covers every repeat actually seen and still lets a
   *  line be said again when the student comes back to it.
   *
   *  This SUPERSEDES the narrower "may repeat after 1.5s" contract for the
   *  non-tap paths; explicit taps (`bypassVerbosity`) still skip the ledger
   *  entirely, which is what protects a deliberate replay. */
  private static readonly SAY_ONCE_WINDOW_MS = 30_000;
  /** Hard bound on the ledger so a long session cannot grow it without limit.
   *  Pruning is by age first; this is the backstop. */
  private static readonly SAY_ONCE_MAX_ENTRIES = 200;
  /** Minimum spacing between DISTINCT narration lines. Caps the rate so a
   *  burst of remounts / rapid tips can't stack clips faster than iOS
   *  AVAudioSession can decode them (the build-119 mic-crash root:
   *  narration fired faster than the shared audio session could keep up).
   *  Kept small (600ms) so it only trips on a same-instant burst — real
   *  sequential narration is spaced by playback duration, far beyond this.
   *  Read-aloud taps (bypassVerbosity) are exempt. */
  private static readonly THROTTLE_MS = 600;
  /** Monotonic counter incremented on every `stop()`. Speech chains
   *  can capture this when they queue an utterance and check it
   *  before actually playing — if it advanced, a stop() happened
   *  meanwhile (route change, mic barge-in, manual interrupt) and
   *  the queued utterance should abort. */
  private stopGeneration = 0;
  /** Bumped ONLY by a real stop — the public `stop()` (a lesson closing, a
   *  pause, the app backgrounding, a route change) — never by the internal
   *  supersede every new line performs to cut the clip before it. A line that
   *  is WAITING (translation, its turn, the spacing floor) when a real stop
   *  lands must die, not wake up and play over the screen the student moved
   *  to (David 2026-10-08: the closing beat of an opening started on the
   *  completed screen). `stopGeneration` cannot answer that: the next queued
   *  line's own supersede bumps it too, which would drop lines that are
   *  legitimately waiting their turn. */
  private cancelEpoch = 0;
  /** Read-only accessor for chain code. */
  get currentStopGeneration(): number {
    return this.stopGeneration;
  }

  constructor() {
    // Silence narration the moment the tab/app is backgrounded. A browser
    // tab-switch does NOT unmount React components, so the lesson's own
    // cleanup never fires and the audio would keep streaming in the hidden
    // tab (David 2026-06-18 "the narration is not stopping when I leave the
    // tab"). Pairs with the route-change stop in AppLayout for in-app nav.
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') this.stop();
      });
    }
    // "stop" / "shh" typed or said to the coach, on any surface.
    onCoachStop(() => this.stop());
  }
  // Default Polly playback rate. Bumped from 1.0 → 1.15 because the
  // User-configurable per-profile via `prefs.voiceSpeed` in Settings.
  // Default 1.0 (natural Polly rate); user request 2026-05-07: bumped
  // accelerated default down to natural pace.
  private speed = DEFAULT_VOICE_SPEED;
  /** Whether the Polly endpoint is currently considered usable. Set by
   *  warmup() on probe success, cleared (temporarily) by speakCloud on
   *  failure. Comes back automatically after POLLY_COOLDOWN_MS so a
   *  transient blip doesn't drop the user to Web Speech for the whole
   *  session. */
  private pollyAvailable = false;
  /** Warmup probes failed in a row — sets the backoff (`warmupRetryMs`). */
  private warmupFailures = 0;
  /** When non-null, Polly is in cooldown until this timestamp. Reads
   *  of `pollyAvailable` treat a past cooldown as expired and
   *  re-enable Polly automatically. */
  private pollyCooldownUntil: number | null = null;
  /** Tier actually used on the last successful speak() call. Read by
   *  the Settings UI to show which voice engine is active. */
  private lastTier: VoiceTier = 'muted';

  /** Max audio-cache entries before LRU eviction. ~50 entries ≈ 5-8MB
   *  depending on utterance length. Prior implementation was
   *  unbounded, which the perf audit flagged as a 90-min-session
   *  memory leak on iOS PWA (~15MB after 60+ narrations). */
  private static readonly AUDIO_CACHE_MAX_ENTRIES = 50;

  /** In-memory LRU cache of Polly audio buffers keyed by "voice:text".
   *  Map iteration order IS insertion order per spec, so the oldest
   *  entry is at the front. On hit we delete+reinsert to mark as
   *  most-recently-used; on eviction we drop the first (oldest) key. */
  private audioCache = new Map<string, ArrayBuffer>();

  /** Mark a cache entry as most-recently-used (move to end of Map). */
  private touchAudioCacheEntry(key: string): ArrayBuffer | undefined {
    const buf = this.audioCache.get(key);
    if (buf === undefined) return undefined;
    this.audioCache.delete(key);
    this.audioCache.set(key, buf);
    return buf;
  }

  /** Insert with LRU eviction of the oldest entry when over cap. */
  private setAudioCacheEntry(key: string, buf: ArrayBuffer): void {
    // Delete-and-reinsert guarantees MRU position even on overwrite.
    this.audioCache.delete(key);
    this.audioCache.set(key, buf);
    if (this.audioCache.size > VoiceService.AUDIO_CACHE_MAX_ENTRIES) {
      const oldest = this.audioCache.keys().next().value;
      if (oldest !== undefined) this.audioCache.delete(oldest);
    }
  }

  /** True when Polly is currently available (warmup succeeded and
   *  we're not in a failure cooldown). Used by the speakInternal
   *  chain and exposed to Settings UI for diagnostics. */
  isPollyLive(): boolean {
    if (this.pollyAvailable) return true;
    if (this.pollyCooldownUntil && Date.now() >= this.pollyCooldownUntil) {
      // Cooldown expired — optimistically clear the flag so the next
      // speak() tries Polly again. If it fails again we'll just come
      // back here on the next call.
      this.pollyCooldownUntil = null;
      this.pollyAvailable = true;
      return true;
    }
    return false;
  }

  /** Tier used on the last successful speak() call. */
  getCurrentTier(): VoiceTier {
    return this.lastTier;
  }

  /** Snapshot of the last speak() attempt — what text, what tier
   *  served it, whether Polly responded with audio, and any error
   *  message. Surfaced via a debug panel (?debug=1) so silent rapid-
   *  fire bugs can be diagnosed without DevTools access. */
  getLastSpeakDiagnostic(): {
    text: string;
    tier: VoiceTier;
    cloudAttempted: boolean;
    pollyOk: boolean | null;
    cloudStatus: number | null;
    audioContextState: string;
    error: string | null;
    timestamp: number;
  } {
    return { ...this.lastSpeakDiagnostic };
  }

  private lastSpeakDiagnostic: {
    text: string;
    tier: VoiceTier;
    cloudAttempted: boolean;
    pollyOk: boolean | null;
    cloudStatus: number | null;
    audioContextState: string;
    error: string | null;
    timestamp: number;
  } = {
    text: '',
    tier: 'muted',
    cloudAttempted: false,
    pollyOk: null,
    cloudStatus: null,
    audioContextState: 'unknown',
    error: null,
    timestamp: 0,
  };

  // Cached preferences to avoid DB read on every speak() call
  private cachedPrefs: {
    voiceEnabled: boolean;
    cloudEnabled: boolean;
    pollyVoice: string;
    /** WO-COACH-PERSONALITY-VOICE: cached for resolvePollyVoice() at
     *  speak time. Defaults to undefined / 'default' so behavior is
     *  unchanged for users who haven't touched personality settings. */
    coachPersonality: CoachPersonality | undefined;
    /** Per-personality voice override map. Empty / missing entries
     *  fall back to PERSONALITY_VOICE_DEFAULTS. */
    coachPersonalityVoices: Partial<Record<CoachPersonality, string>> | undefined;
    /** Per-personality SECONDARY voice override map. Used by speakAlert
     *  for tactic alerts / interjections. WO-VOICE-LAYER-01 (b). */
    coachPersonalitySecondaryVoices: Partial<Record<CoachPersonality, string>> | undefined;
    systemVoiceURI: string | null;
    voiceSpeed: number;
  } | null = null;
  private prefsCacheTime = 0;
  private static CACHE_TTL = 300_000; // 5 min — settings rarely change mid-session

  setSpeed(rate: number): void {
    this.speed = Math.max(0.5, Math.min(2.0, rate));
  }

  getSpeed(): number {
    return this.speed;
  }

  /** Pre-load voice preferences and warm up audio. Call early (e.g. on page mount).
   *  Probes the Polly endpoint — if reachable, enables Polly for the session.
   *  Otherwise Polly stays disabled so speak() falls through to Web Speech instantly. */
  async warmup(): Promise<void> {
    const prefs = await this.loadPrefs();
    // Prime the AudioContext so first decode isn't cold
    getSharedAudioContext();
    // Attach the first-gesture bless for the streaming <audio> element so
    // Watch-mode auto-play (timer-driven, no tap) isn't silently blocked
    // on iOS. Idempotent — only the first call installs the listeners.
    this.installStreamingAudioUnlock();

    // THE PROBE IS A REAL SYNTHESIS AND THE MUTE DID NOT COVER IT.
    //
    // Caught 2026-08-08 by a network-level tripwire on the live-game prod audit
    // (David: "make sure they don't cost me any money"): a muted run still sent
    // `/api/tts?text=.&voice=ruth&v=2&_cb=…`. Every other tier honours
    // `isAuditMuted`; this one is upstream of them all, so it slipped through —
    // and the cache-buster below means it can never be served from the CDN, so
    // it is a fresh one-character synthesis on EVERY page load rather than once
    // globally.
    //
    // Under audit mute there is nothing to warm: `speakInternal` skips every
    // synthesis tier, so probing whether Polly is reachable answers a question
    // no one will ask. Skipping keeps a muted audit at exactly zero billable
    // requests, which is the property the audit now asserts.
    if (prefs?.cloudEnabled && prefs.voiceEnabled && !this.isAuditMuted()) {
      // Probe Polly availability with a short timeout
      try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        // Probe uses plain text (SSML=false) — no need to pay the
        // SSML parse cost for a one-char warmup, and it avoids any
        // chance of empty-SSML edge cases on Polly.
        // Cache-bust the probe: the shared `text=.` URL is CDN-cached 24h, and a
        // cache entry populated by a no-origin/disallowed request lacks the
        // per-origin CORS header — which CORS-failed this probe on Android and
        // silently disabled Polly (the server now Vary's on Origin, but the
        // bust guarantees correct detection without waiting for the cache to
        // cycle). Negligible cost for a one-char synth.
        const url = `${getTtsUrl('.', prefs.pollyVoice, false)}&_cb=${Date.now()}`;
        const res = await fetch(url, { signal: controller.signal });
        clearTimeout(timeout);

        if (res.ok) {
          // The cloud voice is live — enable it and prime AudioContext
          this.pollyAvailable = true;
          this.warmupFailures = 0;
          const buf = await res.arrayBuffer();
          const ctx = getSharedAudioContext();
          try { await ctx.decodeAudioData(buf); } catch { /* tiny clip may fail — ok */ }
        } else {
          this.warmupFailed(`probe http ${res.status}`);
        }
      } catch (e) {
        this.warmupFailed(e instanceof Error ? e.message : String(e));
      }
    }
  }


  /** A failed warmup probe used to leave Polly disabled for the WHOLE session,
   *  silently: `pollyAvailable` stayed false and `pollyCooldownUntil` stayed
   *  null, so `isPollyLive()`'s recovery branch could never fire and every
   *  later narration fell to Web Speech with no diagnostic. David's native
   *  TestFlight log (2026-07-31) shows exactly that — 34 consecutive
   *  `voice-fallover` entries, all `cloudStatus: null`, all robotic.
   *
   *  One 3-second timeout at boot must not cost the session its voice. Set a
   *  SHORT cooldown so the next speak retries, and say so out loud: this is
   *  the single most consequential voice decision in the app and it had no
   *  audit trail at all. */
  private warmupFailed(reason: string): void {
    this.pollyAvailable = false;
    // 🔒 BACKED OFF, NEVER A FIXED 20 s LOOP (2026-11-26): a phone with no
    // route to the voice (an aborted probe on every try) re-probed every 20 s
    // for the whole session. Each failure in a row doubles the wait, up to the
    // cooldown ceiling; a success resets it.
    this.warmupFailures += 1;
    const wait = warmupRetryMs(this.warmupFailures);
    this.pollyCooldownUntil = Date.now() + wait;
    // Dynamic import — voiceService deliberately takes no hard dep on
    // appAuditor (see the note further down this file).
    void import('./appAuditor').then(({ logAppAudit }) => {
      void logAppAudit({
        kind: 'tts-failure',
        category: 'subsystem',
        source: 'voiceService.warmup',
        summary: `cloud voice warmup probe failed (${reason}, ${this.warmupFailures} in a row) — retrying in ${Math.round(wait / 1000)}s; narration is the device voice until then`,
      });
    }).catch(() => undefined);
  }

  /** iOS grants an <audio> element programmatic-play permission only
   *  after it has been play()'d inside a user gesture. Watch-mode
   *  lessons fire their FIRST narration from a timer (~800ms after the
   *  tap that opened the lesson), so the reused streaming element was
   *  never user-activated and stayed silent on iPhone. We attach
   *  one-shot capture listeners on the first interaction anywhere in the
   *  app — playing a silent clip on the element blesses it for every
   *  timer-driven narration that follows. Mirrors the AudioContext
   *  unlock in audioContextManager. */
  installStreamingAudioUnlock(): void {
    if (this.gestureUnlockInstalled || typeof document === 'undefined') return;
    this.gestureUnlockInstalled = true;
    const handler = (): void => {
      this.primeStreamingAudio();
      if (this.streamingAudioPrimed) {
        document.removeEventListener('touchstart', handler, true);
        document.removeEventListener('mousedown', handler, true);
        document.removeEventListener('keydown', handler, true);
      }
    };
    document.addEventListener('touchstart', handler, { passive: true, capture: true });
    document.addEventListener('mousedown', handler, { passive: true, capture: true });
    document.addEventListener('keydown', handler, { capture: true });
  }

  /** Play a silent clip on the streaming element inside a user gesture to
   *  earn iOS programmatic-play permission. No-op once primed, or while a
   *  real narration is already in flight (don't clobber live playback). */
  private primeStreamingAudio(): void {
    if (this.streamingAudioPrimed || this.isPlaying()) return;
    const url = getSilentClipUrl();
    if (!url) return;
    try {
      const audio = this.streamAudioEl ?? new Audio();
      this.streamAudioEl = audio;
      audio.muted = true;
      audio.src = url;
      // HTMLMediaElement.play() returns Promise<void> in every browser
      // we target — resolve = element is now user-activated.
      void audio
        .play()
        .then(() => {
          audio.pause();
          audio.muted = false;
          try {
            audio.removeAttribute('src');
            audio.load();
          } catch {
            /* fresh element */
          }
          this.streamingAudioPrimed = true;
        })
        .catch(() => {
          // Gesture wasn't sufficient (rare) — leave unprimed so the
          // next interaction retries.
          audio.muted = false;
        });
    } catch {
      /* best-effort — never let priming break the app */
    }
  }

  private async loadPrefs(): Promise<typeof this.cachedPrefs> {
    const now = Date.now();
    if (this.cachedPrefs && (now - this.prefsCacheTime) < VoiceService.CACHE_TTL) {
      return this.cachedPrefs;
    }
    const profile = await db.profiles.get('main');
    if (!profile) {
      this.cachedPrefs = null;
      return null;
    }
    // Cast to partial — old IndexedDB records may lack newer fields
    const prefs = profile.preferences as Partial<typeof profile.preferences>;
    // READ THE OLD KEY TOO. The Polly removal renamed this preference in the
    // code; every already-installed profile still had `pollyEnabled` on disk,
    // so this read `undefined ?? false` and the app went SILENT for existing
    // users on the next load (David, 2026-08-16: "My app is no longer talking
    // to me!!"). A Dexie v33 upgrade copies the value forward; this fallback is
    // what keeps a profile speaking BEFORE that upgrade runs, and what makes
    // the fix safe to ship without depending on migration order.
    //
    // Default TRUE, not false: the old default was true, and a rename must not
    // quietly turn a feature off for people who had it on.
    const legacyCloudEnabled = (profile.preferences as unknown as Record<string, unknown>).pollyEnabled;
    this.cachedPrefs = {
      voiceEnabled: prefs.voiceEnabled ?? true,
      cloudEnabled: prefs.cloudEnabled ?? (typeof legacyCloudEnabled === 'boolean' ? legacyCloudEnabled : true),
      pollyVoice: prefs.pollyVoice || 'ruth',
      coachPersonality: prefs.coachPersonality,
      coachPersonalityVoices: prefs.coachPersonalityVoices,
      coachPersonalitySecondaryVoices: prefs.coachPersonalitySecondaryVoices,
      systemVoiceURI: prefs.systemVoiceURI ?? null,
      voiceSpeed: resolveVoiceSpeed(prefs.voiceSpeed, prefs.voiceSpeedChosen),
    };
    this.prefsCacheTime = now;
    return this.cachedPrefs;
  }

  /** Invalidate cached preferences (call after settings change). */
  clearCache(): void {
    this.cachedPrefs = null;
    this.prefsCacheTime = 0;
    // Reset the de-flood memory so a fresh start (or test isolation)
    // doesn't drop the first line as a "re-fire" of a stale one.
    this.lastAdmittedSpeak = null;
    this.spokenLedger.clear();
  }

  /** Fire-and-forget audit log of every speak invocation so the next
   *  legacy-voice regression surfaces in one session instead of needing
   *  grep archaeology. Added by WO-LEGACY-VOICE-01. Dynamic import so
   *  voiceService doesn't take a hard dep on appAuditor (which pulls
   *  Dexie — can cold-start early in the app lifecycle). */
  private logSpeakInvoked(method: string, text: string): void {
    const preview = text.slice(0, 40);
    void import('./appAuditor').then(({ logAppAudit }) => {
      void logAppAudit({
        kind: 'voice-speak-invoked',
        category: 'subsystem',
        source: `voiceService.${method}`,
        summary: preview,
        details: text.length > 40 ? `length=${text.length}` : undefined,
      });
    }).catch(() => {
      // Never break speech on an audit-log failure.
    });
  }

  /** Kid-section voice lock (CLAUDE.md kids non-negotiable #4: "Voice is
   *  Ruth, default tone, no exceptions"). When set, the Polly path forces
   *  the Ruth voice + default prosody regardless of the profile's
   *  coachPersonality / per-personality voice overrides, so an adult-app
   *  personality voice can never bleed into kid mode. Set by KidLayout on
   *  mount, cleared on unmount — a single chokepoint so no kid call site
   *  can forget. */
  private kidVoiceLock = false;

  /** Force the Ruth voice for all speech while kid surfaces are mounted. */
  lockKidVoice(): void {
    this.kidVoiceLock = true;
  }

  /** Release the kid voice lock when leaving kid surfaces. */
  unlockKidVoice(): void {
    this.kidVoiceLock = false;
  }

  /** `sentenceFirst`: a long line COMPUTED on the spot (no one has heard it,
   *  so nothing has it cached) speaks its first sentence while the rest load.
   *  Opt-in: authored lines repeat across students and come back cached whole
   *  in ~0.3s, so they stay whole (David 2026-10-02: "Keep whole"). */
  async speak(text: string, opts?: { sentenceFirst?: boolean; computer?: string }): Promise<void> {
    this.logSpeakInvoked('speak', text);
    const o = { ...(opts?.sentenceFirst ? { sentenceFirst: true } : {}), ...(opts?.computer ? { computer: opts.computer } : {}) };
    return this.speakInternal(sanitizeForTTS(text), false, Object.keys(o).length > 0 ? o : undefined);
  }

  /** Speak only when nothing is currently playing — DROPS the request
   *  silently if audio is already in flight. Use this for per-move
   *  narrations where the user has explicitly asked the previous
   *  narration to keep playing through subsequent moves. WO-NARR-POLICY-05.
   *
   *  Production audit caught a long opening narration getting cut
   *  mid-sentence the moment the student made their next move,
   *  because every speak() runs `this.stop()` first. speakIfFree
   *  short-circuits before the stop, so the in-flight utterance
   *  finishes naturally. */
  async speakIfFree(text: string): Promise<void> {
    this.logSpeakInvoked('speakIfFree', text);
    if (this.isPlaying() || speechService.isSpeaking) {
      void import('./appAuditor').then(({ logAppAudit }) => {
        void logAppAudit({
          kind: 'voice-speak-invoked',
          category: 'subsystem',
          source: 'voiceService.speakIfFree',
          summary: `dropped (busy): ${text.slice(0, 40)}`,
          details: `length=${text.length} reason=already-playing`,
        });
      }).catch(() => undefined);
      return;
    }
    return this.speakInternal(sanitizeForTTS(text), false);
  }

  /** Speak once the current line has FINISHED — never cut it, never drop the
   *  new one (PostHog, David's phone, 2026-10-02: a puzzle's struggle coach
   *  fired over the wrong-try refutation and cut it mid-sentence). Waits while
   *  audio is in flight; gives up only when `stale()` says the moment has
   *  passed (a new try, a new puzzle) or after `maxWaitMs`. */
  async speakWhenIdle(text: string, opts?: { stale?: () => boolean; maxWaitMs?: number; onStart?: () => void }): Promise<void> {
    const deadline = Date.now() + (opts?.maxWaitMs ?? 20_000);
    while ((this.isPlaying() || speechService.isSpeaking) && Date.now() < deadline) {
      if (opts?.stale?.()) return;
      await new Promise((r) => setTimeout(r, 200));
    }
    if (opts?.stale?.()) return;
    opts?.onStart?.();
    this.logSpeakInvoked('speakWhenIdle', text);
    return this.speakInternal(sanitizeForTTS(text), false);
  }

  /** Speak using the personality's SECONDARY voice — for short tactic
   *  Speak regardless of the voiceEnabled preference.
   *  Used by streaming sentence chains, walkthroughs, voice-chat mic
   *  responses, and any callsite where the user has explicitly opted
   *  into the voice flow. Honors the Coach Narration = "silent" gate
   *  via speakInternal — silent always wins over force. */
  async speakForced(text: string, opts?: { prosodySpike?: boolean; prosodyCritical?: boolean; repeatOnPurpose?: boolean; computer?: string }): Promise<void> {
    this.logSpeakInvoked('speakForced', text);
    const prosody = opts?.prosodySpike ? { prosodySpike: true } : opts?.prosodyCritical ? { prosodyCritical: true } : {};
    const repeat = opts?.repeatOnPurpose ? { repeatOnPurpose: true } : {};
    const merged = { ...prosody, ...repeat, ...(opts?.computer ? { computer: opts.computer } : {}) };
    return this.speakInternal(sanitizeForTTS(text), true, Object.keys(merged).length > 0 ? merged : undefined);
  }

  /**
   * THE COACH'S WAY TO THE VOICE. Speak a verified package.
   *
   * David 2026-08-08: "We need to get back to packaging the spoken words. They
   * just need to be handed to Google instead of the llm."
   *
   * The package was what crossed the boundary while a phrasing model sat at it:
   * facts assembled in code, each speakable, each checked against the board it
   * came from, instructions kept out by construction. Removing the model from
   * the live lane did not move the package to the new consumer — it dropped it,
   * and 74 call sites went back to handing this service a bare string. A bare
   * string cannot be checked: it carries no board, so nothing downstream can
   * tell "the knight on f6 is loose" from the same sentence about another game.
   *
   * That is what this method exists to end. The package carries a FEN per fact
   * and has already refused anything false or unspeakable, so what arrives here
   * is speech that has been proven rather than trusted. `buildVoicePackage` is
   * ~0.2ms, so this costs nothing on the path that matters.
   *
   * A coach narration path that still calls `speakForced` with a raw string is
   * unmigrated, not exempt.
   */
  async speakPackage(pkg: { spoken: string; kept: Array<{ kind: string; text: string }> }): Promise<void> {
    if (!pkg.spoken.trim()) return;              // silence is a valid package

    // NOT TWICE. David 2026-08-08, from a ply-by-ply transcript of a Pirc: the
    // identical tactic note spoke on all SIXTEEN plies, and the opening note
    // nine times running. Every per-line gate passed it — each sentence was
    // true, speakable, and grounded — because repetition is not a property of
    // a line. It is a property of the STREAM, so it can only be caught where
    // the whole stream passes, which is here.
    //
    // A per-turn `seenIds` set exists at some call sites and is the right idea,
    // but it is per-surface and per-session-object: nothing stopped two
    // surfaces, or two turns, from saying the same sentence. This is the
    // backstop that does not depend on any caller remembering.
    const key = pkg.spoken.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 120);
    if (this.recentlySpoken.includes(key)) {
      void import('./appAuditor').then(({ logAppAudit }) => {
        void logAppAudit({
          kind: 'coach-narration-spoken',
          category: 'narration',
          source: 'voiceService.speakPackage.repeat',
          summary: `suppressed a repeat: ${pkg.spoken.slice(0, 120)}`,
          narrationText: pkg.spoken,
        });
      });
      return;
    }
    this.recentlySpoken.push(key);
    // Small window on purpose. A genuine teaching line CAN recur later in a
    // long game and be welcome then; what makes a coach sound broken is the
    // same sentence back-to-back.
    if (this.recentlySpoken.length > 12) this.recentlySpoken.shift();
    // Dynamic import, matching the rest of this file: voiceService must not
    // take a hard dependency on appAuditor.
    void import('./appAuditor').then(({ logAppAudit }) => {
      void logAppAudit({
        kind: 'coach-narration-spoken',
        category: 'narration',
        source: 'voiceService.speakPackage',
        summary: `${pkg.kept.map((f) => f.kind).join('+')} — ${pkg.spoken.slice(0, 200)}`,
        narrationText: pkg.spoken,
      });
    });
    return this.speakForced(pkg.spoken);
  }

  /**
   * Speak a long-form master-class lecture line. Bypasses the brief
   * voice cap (a lecture is opt-in long-form, unlike per-move coach
   * commentary) but fully honors the silent gate. Used only by the
   * opening LessonPlayer. See G5 — this is the one sanctioned exemption.
   */
  async speakLecture(text: string): Promise<void> {
    return this.speakInternal(sanitizeForTTS(text), false, { bypassBriefCap: true });
  }

  /**
   * Read a block of on-page text aloud on explicit user tap (the opening
   * detail page's "listen" / Classic-Wisdom buttons). These are a read-aloud
   * affordance, NOT in-game narration, so they are EXEMPT from the voice
   * verbosity settings entirely — silent AND brief (David 2026-05-24: "read
   * text on the opening page does not need to follow voice settings; voice
   * narration in game only"). Still bypasses the voiceEnabled master toggle
   * (force) like speakForced. Do NOT use for any in-game/coach narration.
   */
  async speakReadAloud(text: string): Promise<void> {
    this.logSpeakInvoked('speakReadAloud', text);
    return this.speakInternal(sanitizeForTTS(text), true, { bypassVerbosity: true });
  }

  /** A PASSAGE READ AS WRITTEN — a public-domain book the student asked to
   *  hear. The read-aloud exemption, plus the one exemption from the DNA pass:
   *  a quote is not the coach's voice, so it is never rephrased or cut. */
  async speakVerbatim(text: string): Promise<void> {
    this.logSpeakInvoked('speakVerbatim', text);
    return this.speakInternal(sanitizeForTTS(text), true, { bypassVerbosity: true, verbatim: true });
  }

  /**
   * Speak LLM-generated commentary that makes claims about the CURRENT board,
   * GROUNDED against `fen`. Any sentence that isn't true on the board (e.g.
   * "a pin was broken" with no pin, "the knight on f6" when f6 is empty) is
   * stripped before it's ever spoken. This is the single grounded-voice
   * primitive every live-board coach surface routes through, so the grounding
   * we built for the written coach also covers the SPOKEN coach everywhere —
   * not one surface at a time (David 2026-06-06: "EVERYTHING needs to be
   * grounded — is there ANY other voice that isn't?").
   *
   * Pass `fen = null` when there is no live board to check against (general
   * chat with no position) — it then behaves like a normal speak with no
   * stripping. Do NOT use this for AUTHORED / DB narration (lessons, model
   * games, kid stories): that prose is grounded by construction + the
   * narrationAccuracy gate, and board-stripping it against an unrelated FEN
   * would delete legitimate teaching — those use `speak()` / `speakLecture()`.
   */
  async speakGrounded(
    text: string,
    fen: string | null,
    opts?: { force?: boolean; bypassBriefCap?: boolean },
  ): Promise<void> {
    this.logSpeakInvoked('speakGrounded', text);
    let grounded = text;
    if (fen) {
      try {
        const res = stripDisprovenSentences(text, fen);
        grounded = res.clean;
        if (res.dropped.length > 0) {
          const { logAppAudit } = await import('./appAuditor');
          void logAppAudit({
            kind: 'claim-validator-trip',
            category: 'subsystem',
            source: 'voiceService.speakGrounded',
            summary: `stripped ${res.dropped.length} ungrounded sentence(s) before speaking`,
            fen,
            details: JSON.stringify({ dropped: res.dropped.map((d) => d.sentence).slice(0, 5) }),
          });
        }
      } catch { /* unparseable FEN — speak the raw text rather than go silent */ }
    }
    if (!grounded.trim()) return;
    // `bypassBriefCap` lets an explicit teaching explanation (the "why this was
    // the best move" on a drill/tactics solve) speak in FULL even when the user
    // picked "brief" — David 2026-09-12 chose the full grounded why on solve. It
    // still honors the SILENT gate (silent = no in-game voice, the hard G5
    // contract), which speakInternal enforces regardless.
    // A chat answer: any computer may answer a question (David 22:50), so the
    // his-ideas gate does not apply.
    return this.speakInternal(sanitizeForTTS(grounded), opts?.force ?? false, {
      bypassBriefCap: opts?.bypassBriefCap, answer: true,
    });
  }

  /** Utterances between speak and finish — INCLUDING the synthesis fetch,
   *  which `isPlaying()` cannot see (it flips only when audio starts). */
  private utterancesInFlight = 0;

  /**
   * NO TRANSITION CUTS THE VOICE (David 2026-10-02: "Auto advance needs to not
   * cut off narrations … Instant after last word can sound like cut off").
   * Resolves once nothing is being fetched or spoken, then holds a breath.
   * `graceMs` covers a line a just-rendered effect is about to start. The wait
   * is bounded so a wedged voice can never strand the screen.
   */
  /**
   * THE LINE ON ITS WAY REACHES THE SPEAKER FIRST (OS-18 replay 2026-10-20,
   * 14.Rd5: the verdict was handed to the voice at +4.7 s and started at
   * +9.2 s — every step between was a task queued behind seconds of the turn's
   * synchronous reads). Resolves once no line is between `speak` and its first
   * sound, so a caller can hold heavy work until the student is already
   * hearing. Waits a task first, so a line handed over in this tick has
   * entered the voice. Bounded so a wedged voice never strands the caller.
   */
  async untilOnAir(maxWaitMs: number): Promise<void> {
    const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
    const deadline = Date.now() + maxWaitMs;
    await sleep(0);
    // One line plays at a time; any other line in flight is still on its way
    // (a line waiting behind an earlier one was let go as "on air" while the
    // earlier one played — 14.Rd5 replay, 2026-10-20).
    const onItsWay = (): boolean => this.utterancesInFlight > (this.isPlaying() || speechService.isSpeaking ? 1 : 0);
    while (onItsWay() && Date.now() < deadline) await sleep(50);
  }

  async untilQuiet(opts?: { maxWaitMs?: number; breathMs?: number; graceMs?: number }): Promise<void> {
    const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
    const deadline = Date.now() + (opts?.maxWaitMs ?? 25_000);
    await sleep(opts?.graceMs ?? 300);
    const busy = (): boolean => this.utterancesInFlight > 0 || this.isPlaying() || speechService.isSpeaking;
    if (!busy()) return;
    while (busy() && Date.now() < deadline) await sleep(150);
    await sleep(opts?.breathMs ?? 800);
  }

  private async speakInternal(
    rawText: string,
    force: boolean,
    opts?: { useSecondary?: boolean; noFallback?: boolean; bypassBriefCap?: boolean; bypassVerbosity?: boolean; prosodySpike?: boolean; prosodyCritical?: boolean; sentenceFirst?: boolean; verbatim?: boolean; repeatOnPurpose?: boolean; answer?: boolean; computer?: string },
  ): Promise<void> {
    this.utterancesInFlight += 1;
    try {
      await this.speakInternalTracked(rawText, force, opts);
    } finally {
      this.utterancesInFlight -= 1;
    }
  }

  private async speakInternalTracked(
    rawText: string,
    force: boolean,
    opts?: { useSecondary?: boolean; noFallback?: boolean; bypassBriefCap?: boolean; bypassVerbosity?: boolean; prosodySpike?: boolean; prosodyCritical?: boolean; sentenceFirst?: boolean; verbatim?: boolean; repeatOnPurpose?: boolean; answer?: boolean; computer?: string },
  ): Promise<void> {
    // A real stop() while this line waits (below) cancels it — see cancelEpoch.
    const epochAtEntry = this.cancelEpoch;
    // ── ONE SPACE BETWEEN TWO SENTENCES (prod, week of 2026-09-11) ──────────
    // A user heard, as one run-on:
    //   "…and pauses so you can pick what to explore.Material is even, and…"
    // Two computed segments joined with no separator. It happens wherever two
    // producers are concatenated, so it is fixed HERE, at the one point every
    // spoken line passes through, rather than at each join — the same reason
    // the brief cap lives here.
    //
    // Deliberately narrow: a space is inserted only between sentence-ending
    // punctuation and an immediately following CAPITAL. A decimal ("3.5") is
    // followed by a digit and is untouched; so is an ellipsis mid-clause. The
    // normalised text is what the ledger and the cap then see, so a line that
    // differs only by this gap is correctly treated as the same line.
    let text = rawText.replace(/([.!?])([A-Z])/g, '$1 $2');
    // ── THE DNA, CODE SIDE, FOR EVERY SURFACE (David 2026-10-07: "All
    // narrations everywhere need to pass through this. On the code side, not
    // the llm side"). Sixty speaking files never reached the voice package's
    // door; every one of them reaches this line. The context-free rules run
    // here — move numbers rephrased away, a sentence of praise or interface
    // talk cut (the sentence, never the line). Say-once and rotated wording
    // need to know what a lesson already said and stay at the surface doors.
    // Kids keep milestone praise and tap instructions (their contract); a book
    // passage the student asked to hear is read as written.
    // ── ONLY HIS IDEAS ARE SPOKEN, AT THE ONE VOICE DOOR (David 2026-12-09
    // 22:48/22:52: "Any place the coach narrates needs to speak his ideas.
    // Except the opening tab"). The composer, the moment door and Learn's
    // turn door hold a fact that is not his by its computer (`hisVoice`); a
    // line handed straight to the voice — the puzzles, My Mistakes, the
    // trainers, any surface built later — is held here, sentence by sentence,
    // unless its words carry one of his idea shapes (`danyaIdeas`, the one
    // table). Exempt: a question answered (chat, `answer`), a passage the
    // student asked to hear (`bypassVerbosity`/`verbatim`), the Openings tab
    // and the kids' section (`voiceExemptRoute`).
    if (!opts?.answer && !opts?.bypassVerbosity && !opts?.verbatim
      && !voiceExemptRoute(typeof window !== 'undefined' ? window.location?.pathname : null)) {
      const parts = text.split(/(?<=[.!?])\s+/).filter((x) => x.trim());
      // BY STRUCTURE: a line that names its computer is decided by it, whole
      // (`hisVoice.inHisVoice`); only a line with no computer is read by its words.
      const byComputer = opts?.computer ? inHisVoice({ computer: opts.computer }) : null;
      const kept = byComputer === null ? parts.filter((x) => inHisVoice({ text: x })) : byComputer ? parts : [];
      if (kept.length < parts.length) {
        const held = parts.filter((x) => !kept.includes(x));
        void import('./appAuditor').then(({ logAppAudit }) => {
          void logAppAudit({ kind: 'voice-speak-invoked', category: 'subsystem', source: 'voiceService.speakInternal.notHisIdea', summary: `held ${held.length} sentence(s) not his idea`, narrationText: held.join(' ') });
        });
      }
      if (kept.length === 0) return;
      text = kept.join(' ');
    }
    {
      const kid = typeof window !== 'undefined' && window.location?.pathname?.startsWith('/kid');
      const dna = dnaPass(text, { kid, verbatim: opts?.verbatim });
      if (dna.refused.length > 0) {
        const cutFrom = text;
        void import('./appAuditor').then(({ logAppAudit }) => {
          void logAppAudit({
            kind: 'voice-speak-invoked',
            category: 'subsystem',
            source: 'voiceService.speakInternal.dna',
            summary: `dna cut ${dna.refused.length} sentence(s): ${dna.refused.join(', ')}`,
            narrationText: cutFrom,
          });
        }).catch(() => { /* telemetry never blocks the voice */ });
      }
      text = dna.text;
      if (!text) return;
    }
    // Coach Narration = "silent" is the highest-priority gate: when
    // the user has explicitly set Settings → Coach → Coach Narration
    // to Silent, NO coach-driven speech fires anywhere in the app,
    // regardless of the call site or the `force` flag. This catches
    // the long tail of speakForced/speakForcedPollyOnly/etc. call
    // sites that don't go through a per-site policy gate (the
    // CoachTeachPage welcome line, ack messages, streaming chat
    // sentences, voice-chat mic responses, etc.). Without this gate,
    // those 50+ call sites bypass the unified setting and the
    // "Silent" promise is incomplete. Logged as `voice-speak-silenced`
    // so audit traces still show the attempt was suppressed by policy.
    //
    // EXEMPTION (David 2026-05-24): the voice/verbosity settings govern
    // IN-GAME narration only. Explicit "read this text to me" buttons on the
    // opening detail page are a read-aloud affordance the user just tapped —
    // they bypass verbosity entirely (silent AND brief) via bypassVerbosity.
    // BACKGROUNDED = SILENT, unconditionally. The visibilitychange stop()
    // kills the CURRENT utterance, but auto-advancing surfaces (the
    // walkthrough loop, speech chains) queue the NEXT one and hidden-tab
    // JS keeps running — so the coach kept talking after leaving the app
    // (David 2026-07-31: "It doesn't stop when leaving the app"). Refuse
    // every new utterance while hidden; the app resumes speaking the
    // moment it's visible again.
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      return;
    }
    const narrationPrefs = useAppStore.getState().activeProfile?.preferences;
    const narrationVerbosity = resolveCoachNarration(narrationPrefs);
    if (narrationVerbosity === 'silent' && !opts?.bypassVerbosity) {
      void import('./appAuditor').then(({ logAppAudit }) => {
        void logAppAudit({
          kind: 'voice-speak-silenced',
          category: 'subsystem',
          source: 'voiceService.speakInternal',
          summary: `silenced by Coach Narration = "silent": "${text.slice(0, 40)}"`,
          details: `length=${text.length} force=${force}`,
        });
      }).catch(() => undefined);
      return;
    }

    // Verbosity hard-cap (Phase C of streaming-TTS standardization,
    // 2026-05-18). When the user set Coach Narration = "brief", clip
    // the spoken text to ≤2 sentences / ≤30 words even if the LLM
    // ignored the corresponding prompt rule (which production audit
    // caught it doing — 497-char responses on "short"). The chat
    // bubble still shows the full prose; only the VOICE respects
    // the brief budget. Audit when truncation fires so we observe
    // how often the brain violates the cap in prod.
    // The brief cap governs the coach's per-move commentary. An opt-in
    // opening MASTER CLASS is the opposite — a long-form lecture the
    // user explicitly chose to watch — so it bypasses the brief cap
    // (the silent gate above STILL applies). This is the single
    // sanctioned exemption to G5, used only by the lesson player.
    if (NARRATION_BRIEF_CAP_ENABLED && narrationVerbosity === 'brief' && !opts?.bypassBriefCap && !opts?.bypassVerbosity) {
      const cap = applyBriefVoiceCap(text, 'brief');
      if (cap.truncated) {
        void import('./appAuditor').then(({ logAppAudit }) => {
          void logAppAudit({
            kind: 'voice-speak-invoked',
            category: 'subsystem',
            source: 'voiceService.speakInternal.briefCap',
            summary: `brief-cap applied: ${cap.originalLength}→${cap.text.length} chars`,
            // Full text of the SUPPRESSED line — PostHog keeps it as narration_text
            // so an audit can prove what was dropped, not just that something was.
            narrationText: text,
            // Audit-instrumentation phase-1 (2026-05-19, Bug I): log
            // the FULL original text and the FULL clipped output so
            // we can review exactly what got lost without re-running
            // the surface. The previous 80-char preview hid the
            // critical end of long responses.
            details: JSON.stringify({
              originalLength: cap.originalLength,
              clippedLength: cap.text.length,
              fullOriginal: text,
              fullClipped: cap.text,
            }),
          });
        }).catch(() => undefined);
      }
      text = cap.text;
    }
    // Audit-driven (build 6459def+ Findings 5, 7): the streaming
    // sentence dispatchers can split text like "X . . . " into
    // single-period "sentences" (the SENTENCE_END_RE matches ` .` as
    // one space + terminator). Polly delivers each as an awkward
    // "period" beat. Skip any sanitized text with no letter/digit
    // content — `\p{L}\p{N}` covers Latin, Cyrillic, CJK, etc., so
    // Unicode-content prose still speaks. Pure punctuation, ellipses,
    // dashes, em-dashes, asterisks alone all silently drop.
    // SPEAK THE STUDENT'S LANGUAGE (David 2026-08-02: "make sure it's
    // everywhere"). Placed here, after the verbosity gate and the brief-cap, so
    // the cap's word budget is still measured on the English source and a line
    // policy would have suppressed is never translated. See `spokenLanguage`
    // for why this belongs at the voice chokepoint rather than at each of the
    // ~70 call sites. No-op — and no import cost — on English.
    if (spokenLanguageName()) {
      text = await localizeSpokenText(text);
      if (this.cancelEpoch !== epochAtEntry) return;
    }
    if (!/[\p{L}\p{N}]/u.test(text)) {
      void import('./appAuditor').then(({ logAppAudit }) => {
        void logAppAudit({
          kind: 'voice-speak-invoked',
          category: 'subsystem',
          source: 'voiceService.speakInternal',
          summary: `dropped (no speakable content): "${text.slice(0, 40)}"`,
          details: `length=${text.length} reason=no-alphanumeric`,
        });
      }).catch(() => undefined);
      return;
    }

    // ── Singleton narration de-flood (David 2026-07-11) ──────────────
    // Three guards, all on the ONE voiceService instance so they survive
    // the component remounts that defeat the per-component useNarration
    // dedup (an OTA reload / route churn remounts the coach surface a few
    // times in ~1s, re-running each fresh mount's narration effect with an
    // empty guard → the same line fires back-to-back-to-back in one second).
    // Explicit read-aloud taps (bypassVerbosity) are a deliberate user
    // gesture — never a flood — so they skip all three.
    if (!opts?.bypassVerbosity) {
      let now = Date.now();
      const last = this.lastAdmittedSpeak;
      // (1) DEDUP — identical line within the tight window = a remount
      // re-fire. Drop it. (A real replay is always >1.5s later.)
      if (last && last.text === text && now - last.ts < VoiceService.DEDUP_WINDOW_MS) {
        void import('./appAuditor').then(({ logAppAudit }) => {
          void logAppAudit({
            kind: 'voice-speak-invoked',
            category: 'subsystem',
            source: 'voiceService.speakInternal.dedup',
            summary: `dropped duplicate line within ${VoiceService.DEDUP_WINDOW_MS}ms: "${text.slice(0, 40)}"`,
            // Full text of the SUPPRESSED line — PostHog keeps it as narration_text
            // so an audit can prove what was dropped, not just that something was.
            narrationText: text,
            details: `sinceLastMs=${now - last.ts}`,
          });
        }).catch(() => undefined);
        return;
      }
      // (1b) SAY-ONCE — this exact line was already spoken recently, and not
      // by the slot above (which holds one entry for 1.5s). Nothing about the
      // board changed enough to make the same sentence new, so repeating it
      // verbatim is noise. AUDITED, never silent: a silent drop is what made
      // the rate-limit bug so expensive to find (see MAX_SPEAK_WAITING).
      // A line that repeats BY DESIGN skips this one guard and nothing else —
      // a Learn mission's miss phrase is fixed on purpose, the same words every
      // miss (WO-MISSIONS-01); the verbosity gates and the remount dedup above
      // still apply to it.
      const saidAt = this.spokenLedger.get(text);
      if (saidAt !== undefined && sayOnceBlocks(saidAt, now, VoiceService.SAY_ONCE_WINDOW_MS, !!opts?.repeatOnPurpose)) {
        void import('./appAuditor').then(({ logAppAudit }) => {
          void logAppAudit({
            kind: 'voice-speak-invoked',
            category: 'subsystem',
            source: 'voiceService.speakInternal.sayOnce',
            summary: `already said this line ${Math.round((now - saidAt) / 1000)}s ago: "${text.slice(0, 40)}"`,
            narrationText: text,
            details: `sinceSaidMs=${now - saidAt} windowMs=${VoiceService.SAY_ONCE_WINDOW_MS}`,
          });
        }).catch(() => undefined);
        return;
      }
      // (2) NO-OVERLAP — never start a narration clip while one is still
      // playing (let the current finish rather than cut it off and stack a
      // second voice). This is NOT gated on `force`: `force` here only
      // means "bypass the voiceEnabled master toggle" — it's the NORMAL
      // opt-in narration path (streaming sentences, walkthroughs, mic
      // replies), not a barge-in alert. Legitimate sequential narration
      // awaits each promise, so `playing` is already false between beats —
      // this only fires on a genuine overlap (the flood / a racing
      // `void speak(A); void speak(B)` caller). Callers that truly want to
      // interrupt (mic tap, route change, manual next) call stop() first,
      // which clears `playing`.
      if (this.playing) {
        void import('./appAuditor').then(({ logAppAudit }) => {
          void logAppAudit({
            kind: 'voice-speak-invoked',
            category: 'subsystem',
            source: 'voiceService.speakInternal.noOverlap',
            summary: `waiting behind the line already speaking: "${text.slice(0, 40)}"`,
            // Full text of the SUPPRESSED line — PostHog keeps it as narration_text
            // so an audit can prove what was dropped, not just that something was.
            narrationText: text,
            details: `prevTier=${this.lastTier}`,
          });
        }).catch(() => undefined);
        // WAIT YOUR TURN — do not discard. Auto-advance is voice-promise
        // gated (the locked strict-narration contract), so this must not
        // resolve instantly either: the chain would advance early and the next
        // beat's cleanup `stop()` would cut the still-playing sentence
        // mid-word (David 2026-08-05). Waiting for the line ahead satisfies
        // both — real pacing AND the words actually spoken.
        if (this.speakWaiting >= VoiceService.MAX_SPEAK_WAITING) {
          void import('./appAuditor').then(({ logAppAudit }) => {
            void logAppAudit({
              kind: 'voice-speak-invoked',
              category: 'subsystem',
              source: 'voiceService.speakInternal.queueFull',
              summary: `dropped — ${this.speakWaiting} lines already waiting: "${text.slice(0, 40)}"`,
              narrationText: text,
            });
          }).catch(() => undefined);
          await this.simulateSpeechDuration(text);
          return;
        }
        this.speakWaiting += 1;
        try {
          await this.whenNotSpeaking();
        } finally {
          this.speakWaiting -= 1;
        }
        if (this.cancelEpoch !== epochAtEntry) return;
        // The clock moved while waiting, so the throttle floor below must be
        // measured from now rather than from when this call arrived.
        now = Date.now();
      }
      // (3) THROTTLE — cap the rate of DISTINCT narration lines so a burst
      // of remounts / rapid tips can't stack clips faster than the iOS
      // AVAudioSession can decode them (the build-119 mic-crash root). Also
      // not gated on `force` (same reasoning). Real narration is naturally
      // spaced by playback duration, far beyond this small floor; only a
      // same-instant burst is close enough to trip it.
      if (last && now - last.ts < VoiceService.THROTTLE_MS) {
        void import('./appAuditor').then(({ logAppAudit }) => {
          void logAppAudit({
            kind: 'voice-speak-invoked',
            category: 'subsystem',
            source: 'voiceService.speakInternal.throttle',
            summary: `throttled line (<${VoiceService.THROTTLE_MS}ms since last): "${text.slice(0, 40)}"`,
            // Full text of the SUPPRESSED line — PostHog keeps it as narration_text
            // so an audit can prove what was dropped, not just that something was.
            narrationText: text,
            details: `sinceLastMs=${now - last.ts}`,
          });
        }).catch(() => undefined);
        // Wait out the remaining window, then SPEAK — the floor exists to
        // space clips for the iOS decoder, and waiting spaces them just as
        // well as dropping did without costing the student the line. (Dedup
        // above still drops, and should: a duplicate inside the tight window
        // is the same caller double-firing, not a second thing to say.)
        await new Promise<void>((resolve) => {
          setTimeout(resolve, VoiceService.THROTTLE_MS - (now - last.ts));
        });
      }
      // A cancelled line was never said — do not record it in the ledgers.
      if (this.cancelEpoch !== epochAtEntry) return;
      this.lastAdmittedSpeak = { text, ts: now };
      // Record in the say-once ledger too, pruning by age and then by size.
      this.spokenLedger.set(text, now);
      if (this.spokenLedger.size > VoiceService.SAY_ONCE_MAX_ENTRIES) {
        for (const [k, ts] of this.spokenLedger) {
          if (now - ts >= VoiceService.SAY_ONCE_WINDOW_MS) this.spokenLedger.delete(k);
        }
        // Still over after the age sweep — drop oldest-first until inside.
        while (this.spokenLedger.size > VoiceService.SAY_ONCE_MAX_ENTRIES) {
          const oldest = this.spokenLedger.keys().next().value;
          if (oldest === undefined) break;
          this.spokenLedger.delete(oldest);
        }
      }
    }

    this.lastSpeakDiagnostic = {
      text: text.slice(0, 80),
      tier: 'muted',
      cloudAttempted: false,
      pollyOk: null,
      cloudStatus: null,
      audioContextState: typeof AudioContext !== 'undefined'
        ? (((globalThis as unknown as { _sharedAudioContext?: AudioContext })._sharedAudioContext)?.state ?? 'no-context')
        : 'no-AudioContext',
      error: null,
      timestamp: Date.now(),
    };
    // Dev-mode guard: warn when a new speak fires while a previous one
    // is still playing. This is the root cause of every "two voices
    // overlap" bug we've fixed — callers doing `void speak(A)` then
    // `void speak(B)` without awaiting. The stop() below handles it
    // gracefully, but the warning helps catch the caller pattern
    // during development.
    if (import.meta.env.DEV && this.playing) {
      console.warn(
        '[VoiceService] speak() called while already playing — previous speech will be cut off.',
        'Caller should `await speak()` or chain with .then() to prevent overlap.',
        { newText: text.slice(0, 60) },
      );
    }
    // Production audit — same condition, persisted to the rolling app
    // audit log so "two voices at once" reports have a record of every
    // racing call (which surface fired the overlap, what was already
    // playing). The dev-mode warn above is invisible to production
    // users; this audit is what we read in the next "Copy for Claude"
    // export. Joins with voice-speak-invoked entries on timestamp for
    // the full racing-caller chain.
    if (this.playing) {
      void import('./appAuditor').then(({ logAppAudit }) => {
        void logAppAudit({
          kind: 'tts-concurrent-speak',
          category: 'subsystem',
          source: 'voiceService.speakInternal',
          summary: `force=${force} prevTier=${this.lastTier} newPreview="${text.slice(0, 40)}"`,
          details: JSON.stringify({
            force,
            prevTier: this.lastTier,
            newTextLength: text.length,
            newPreview: text.slice(0, 80),
          }),
        });
      }).catch(() => {
        // Never break speech on a logging failure.
      });
    }
    // Defense-in-depth: after sanitizeForTTS has run at the call site,
    // scan the result for piece-letter shorthand that still slipped
    // through. Different failure mode than narrationAuditor's
    // factual checks — this catches new LLM shapes the sanitizer
    // vocabulary doesn't know about yet. Fire-and-forget; never
    // blocks the speak path.
    if (detectSanitizerLeak(text)) {
      void import('./appAuditor').then(({ logAppAudit }) => {
        void logAppAudit({
          kind: 'sanitizer-leak',
          category: 'subsystem',
          source: 'voiceService.speakInternal',
          summary: 'Piece-letter shorthand survived sanitizeForTTS',
          details: `text: ${text.slice(0, 300)}`,
        });
      });
    }
    if (this.cancelEpoch !== epochAtEntry) return;
    this.haltPlayback();
    // The generation THIS utterance runs under. Any later stop()/speak()
    // bumps it — and every supersession check downstream (playViaElement,
    // the stream gates, the cached-clip path) then resolves `false`. That
    // `false` is INTENTIONAL ABANDONMENT, not a Polly failure — falling
    // over to Web Speech on it RESURRECTS the abandoned text in the robot
    // voice over the newer utterance. That was the live-prod fallover
    // flood (90 iOS `voice_fallover`s in 3 days, 11 in ONE second on
    // 2026-07-10 20:41:51 — a mass-superseded narration queue, each line
    // re-spoken by Web Speech). Guard every fallover on this generation.
    const genAtSpeak = this.stopGeneration;

    // TURN-TAKING GATE (2026-07-11): if the native mic recognizer is live,
    // tear it down BEFORE any audio starts — playback over a live recognizer
    // is the shared-AVAudioSession overlap that hard-crashed the iOS app
    // (proven both directions). The mic's conversation cycle re-arms itself
    // after this utterance finishes. Lazy import (mirror of the mic side's
    // lazy voiceService import) keeps the modules cycle-free; a failure here
    // must never block speech.
    try {
      const { voiceInputService } = await import('./voiceInputService');
      await voiceInputService.yieldForPlayback();
    } catch { /* mic module unavailable — nothing to yield */ }

    const prefs = await this.loadPrefs();
    if (!prefs) {
      this.speed = DEFAULT_VOICE_SPEED;
      await this.speakFallback(text);
      this.lastTier = 'web-speech';
      this.lastSpeakDiagnostic.tier = 'web-speech';
      this.lastSpeakDiagnostic.error = 'no prefs loaded';
      return;
    }

    if (!force && !prefs.voiceEnabled) {
      this.lastTier = 'muted';
      this.lastSpeakDiagnostic.tier = 'muted';
      this.lastSpeakDiagnostic.error = 'prefs.voiceEnabled is false';
      return;
    }

    // Register MediaSession pause/stop handlers so Bluetooth headset
    // play/pause buttons and OS-level media controls can interrupt
    // the coach. Without this, tapping pause on AirPods during a
    // narration does nothing (or falls through to the OS default).
    // Re-registered on every speak so handlers always reference the
    // current voiceService instance.
    this.configureMediaSession();

    this.speed = prefs.voiceSpeed;

    // ── AUDIT MUTE (David 2026-08-04: "I like that fix for the audit!! Lock it
    //    in!!!") ────────────────────────────────────────────────────────────
    //
    // An audit needs to know WHAT the coach said, not to hear it. The narration
    // listener reads the text out of the `coach-narration-spoken` audit event,
    // so the synthesis itself adds nothing to the signal — it only spends money.
    // Driving prod narration repeatedly through Playwright ran David $100 over
    // on TTS in a single day.
    //
    // So in audit mode we emit the SAME events with the SAME text and skip
    // every synthesis tier. The audit is byte-identical; the bill is zero.
    //
    // PROVIDER-AGNOSTIC ON PURPOSE, and deliberately placed ABOVE Tier 1. The
    // method below is still called `speakCloud` and the tier comment still says
    // "Amazon Polly", but that is legacy naming: since the provider-seam
    // migration the voice is GOOGLE CLOUD TTS, served behind `/api/tts` (a prod
    // probe returns `x-tts-source: google`). Muting here skips the `/api/tts`
    // request itself, so it costs nothing whichever provider is on the other
    // side — and it keeps working when the seam swaps again.
    //
    // The promise still resolves on a duration proportional to the text,
    // because auto-advance is VOICE-PROMISE GATED (the locked strict-narration
    // contract) — returning instantly would rip the walkthrough through its
    // beats and audit a pacing no user will ever see.
    if (this.isAuditMuted()) {
      void this.logNarrationSpoken(text, 'audit-muted', prefs);
      this.lastTier = 'muted';
      this.lastSpeakDiagnostic.tier = 'muted';
      await this.simulateSpeechDuration(text);
      return;
    }

    // Tier 1: Amazon Polly.
    if (prefs.cloudEnabled && this.isPollyLive()) {
      // WO-COACH-PERSONALITY-VOICE: resolve voice from active
      // personality + per-personality override map, falling back to
      // the legacy pollyVoice when on the 'default' personality with
      // no override.
      // WO-VOICE-LAYER-01 (b): when speakAlert was the entry point,
      // use the SECONDARY voice instead so short alerts cut through
      // main narration with a different timbre.
      // Kid voice lock (non-negotiable #4): kid surfaces ALWAYS speak in
      // Ruth, ignoring the profile's coachPersonality / override maps /
      // legacy pollyVoice so an adult personality voice can't leak in.
      const voiceForSpeak = this.kidVoiceLock
        ? PERSONALITY_VOICE_DEFAULTS.default
        : opts?.useSecondary
          ? resolvePollySecondaryVoice(
              prefs.coachPersonality,
              prefs.coachPersonalitySecondaryVoices,
            )
          : resolvePollyVoice(
              prefs.coachPersonality,
              prefs.coachPersonalityVoices,
              prefs.pollyVoice,
            );
      // Narration trace audit — captures the cross-product of voice ×
      // personality × dials at speak time. Loaded lazily so the audit
      // module isn't a hard import for the voice path.
      void this.logNarrationSpoken(text, voiceForSpeak, prefs);
      // WO-VOICE-LAYER-01 (a): per-personality SSML prosody. Neural
      // voices respect rate/pitch/volume so the same Joanna can sound
      // gentler under soft, clipped under drill-sergeant, etc.
      // Generative voices (Ruth/Matthew/Danielle/Gregory) ignore
      // prosody — pass the style through anyway for consistency.
      // Pass the personality as the Neural-prosody style ONLY for a
      // NON-default personality. 'default' (and the kid lock) apply no
      // prosody, but passing 'default' as a style appended "|default" to
      // the cache key and "&style=default" to the /api/tts URL — which
      // MISSED every prefetched entry (prefetchAudio keys WITHOUT a style)
      // and re-fetched each beat, adding lag. Normalising default →
      // undefined makes the live lookup hit the prefetched cache for an
      // instant blob playback (David 2026-06-09: reduce narration lag).
      const personalityStyle = this.kidVoiceLock
        ? undefined
        : prefs.coachPersonality && prefs.coachPersonality !== 'default'
          ? prefs.coachPersonality
          : undefined;
      const prosody: ProsodyMode | undefined = opts?.prosodySpike ? 'spike' : opts?.prosodyCritical ? 'critical' : undefined;
      const success = opts?.sentenceFirst
        ? await this.speakCloudChunked(text, voiceForSpeak, personalityStyle, prosody)
        : await this.speakCloud(text, voiceForSpeak, personalityStyle, prosody);
      if (success) {
        this.lastTier = 'cloud';
        this.lastSpeakDiagnostic.tier = 'cloud';
        return;
      }
      // SUPERSEDED ≠ FAILED: a stop()/newer speak() bumped the generation
      // while this utterance was fetching/playing. It was intentionally
      // abandoned — do NOT fall over to Web Speech (that re-speaks stale
      // text in the robot voice over the new utterance) and do NOT emit a
      // voice-fallover (it isn't one; it was polluting the telemetry).
      if (this.stopGeneration !== genAtSpeak) {
        this.lastTier = 'muted';
        this.lastSpeakDiagnostic.tier = 'muted';
        if (!this.lastSpeakDiagnostic.error) {
          this.lastSpeakDiagnostic.error = 'superseded mid-speak — abandoned, no fallover';
        }
        return;
      }
    }

    // Tier 2: Web Speech API. Skipped when the caller asked for
    // Polly-only mode (the streaming chain on /coach/teach passes
    // `noFallback: true` so a Polly cooldown doesn't cause the iOS
    // Safari speech-synth tail to overlap with the next Polly
    // sentence — that was the "two voices" complaint).
    if (opts?.noFallback) {
      this.lastTier = 'muted';
      this.lastSpeakDiagnostic.tier = 'muted';
      this.lastSpeakDiagnostic.error =
        'noFallback set; cloud voice failed; sentence skipped audibly';
      void import('./appAuditor').then(({ logAppAudit }) => {
        void logAppAudit({
          kind: 'polly-fallback',
          category: 'subsystem',
          source: 'voiceService.speakInternal',
          summary: 'cloud voice failed; noFallback skipped web-speech',
          details: `text: ${text.slice(0, 80)}`,
        });
      }).catch(() => undefined);
      return;
    }
    if (prefs.systemVoiceURI) {
      speechService.setVoice(prefs.systemVoiceURI);
    }
    // Audit-instrumentation phase-1 (2026-05-19): explicit
    // voice-fallover event when Polly fails over to Web Speech. The
    // existing polly-fallback event only fires on `noFallback`
    // skips; this catches the in-flow demotion that today is silent
    // unless someone reads the lastTier change.
    // Capture WHY Polly failed in the SUMMARY (PostHog stores summary, not
    // details — David 2026-07-06: 69 identical fallovers in one game with no
    // cause recorded). The reason distinguishes a server error (status/AWS
    // code) from a client-side iOS playback failure (element/stream), which is
    // the difference between "Polly is down" and "iOS WKWebView can't play it".
    const cloudReason = describePollyFalloverReason(this.lastSpeakDiagnostic);
    void import('./appAuditor').then(({ logAppAudit }) => {
      void logAppAudit({
        kind: 'voice-fallover',
        category: 'subsystem',
        source: 'voiceService.speakInternal',
        // Say what really happened (2026-10-18). With the Web Speech tier
        // switched off, nothing plays: the line is SKIPPED. The old summary
        // said "→ Web Speech" either way, so a silent skip read as a robot
        // voice nobody ever heard.
        summary: `cloud voice failed (${cloudReason}) → device voice for "${text.slice(0, 32)}"`,
        details: JSON.stringify({
          fromTier: 'cloud',
          toTier: 'web-speech',
          reason: cloudReason,
          cloudStatus: this.lastSpeakDiagnostic.cloudStatus ?? null,
          textLength: text.length,
          textPreview: text.slice(0, 120),
        }),
      });
    }).catch(() => undefined);
    // The Web Speech tier gets the SAME full-text narration record the Polly
    // and audit-mute tiers get. Until 2026-08-06 only those two called
    // `logNarrationSpoken`, so a device-TTS line reached PostHog as a 40-char
    // preview at best — whole lines missing from any transcript reconstructed
    // there. What was spoken is what is recorded, whichever tier spoke it.
    void this.logNarrationSpoken(text, 'web-speech', prefs);
    await this.speakFallback(text);
    this.lastTier = 'web-speech';
    this.lastSpeakDiagnostic.tier = 'web-speech';
    if (!this.lastSpeakDiagnostic.error) {
      this.lastSpeakDiagnostic.error =
        'fell through to the device voice (cloud voice failed)';
    }
  }

  /** Register MediaSession action handlers so BT headset / OS media
   *  controls can pause & stop the coach. Safe no-op when the API
   *  isn't available. Called on every speak() since the spec allows
   *  re-registering; browsers dedupe internally. */
  private configureMediaSession(): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      // A title makes the BT device show something meaningful on its
      // display when available (some models show track info).
      navigator.mediaSession.metadata = new MediaMetadata({
        title: 'Chess Academy Coach',
        artist: 'Voice narration',
      });
      navigator.mediaSession.setActionHandler('pause', () => this.stop());
      navigator.mediaSession.setActionHandler('stop', () => this.stop());
      // We don't implement play/seek because TTS isn't resumable in a
      // meaningful way (would require tracking sentence position).
      // Clearing these prevents BT "play" from triggering the OS
      // default (silent) behaviour and getting stuck.
      navigator.mediaSession.setActionHandler('play', null);
      navigator.mediaSession.setActionHandler('seekbackward', null);
      navigator.mediaSession.setActionHandler('seekforward', null);
    } catch {
      // MediaSession throws if a handler isn't supported on the
      // platform — safe to ignore, we fall through to default.
    }
  }

  stop(): void {
    this.cancelEpoch++;
    this.haltPlayback();
  }

  /** Cut whatever is playing. Used by `stop()` and by every new line to take
   *  over from the previous one — the latter must NOT cancel waiting lines. */
  private haltPlayback(): void {
    // Bump the generation counter FIRST so any queued chain sees the
    // bump before it would otherwise dispatch its next utterance.
    this.stopGeneration++;
    // Abort any in-flight Polly fetch
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }
    if (this.currentSource) {
      try {
        this.currentSource.stop();
      } catch {
        // Already stopped
      }
      this.currentSource = null;
    }
    if (this.currentAudioElement) {
      // Streaming-playback path — pause + drop the source. The
      // associated MediaSource + object URL revoke on the 'ended' /
      // 'error' handlers inside playAudioFromStream; we trigger
      // 'pause' here so a stop() mid-stream doesn't keep the
      // browser decoding the rest of the buffered MP3.
      try {
        this.currentAudioElement.pause();
        this.currentAudioElement.removeAttribute('src');
        this.currentAudioElement.load();
      } catch {
        // Already disposed
      }
      this.currentAudioElement = null;
    }
    this.playing = false;
    // Only call cancel() when something is actually speaking — avoids the
    // costly cancel()-induced delay on iOS/Safari when the queue is empty.
    if (speechService.isSpeaking) {
      speechService.stop();
    }
  }

  isPlaying(): boolean {
    return this.playing;
  }

  private pollyKey(text: string, voice: string): string {
    return `${voice}:${text}`;
  }

  /** Mark Polly as temporarily unavailable. Cleared automatically once
   *  the cooldown elapses (see isPollyLive). Replaces the legacy
   *  permanent-kill behavior that stranded users on Web Speech for the
   *  rest of the session after one transient failure.
   *
   *  `cooldownMs` defaults to POLLY_COOLDOWN_MS but callers can pass a
   *  shorter value when the server returned `Retry-After` — a Polly
   *  throttle that says "retry in 5s" shouldn't burn 15s of fallback
   *  voice. Clamped to [POLLY_COOLDOWN_MIN_MS, POLLY_COOLDOWN_MAX_MS]. */
  private coolDownPolly(reason: string, cooldownMs: number = POLLY_COOLDOWN_MS): void {
    const ms = Math.max(POLLY_COOLDOWN_MIN_MS, Math.min(POLLY_COOLDOWN_MAX_MS, cooldownMs));
    this.pollyAvailable = false;
    this.pollyCooldownUntil = Date.now() + ms;
    if (import.meta.env.DEV) {
      console.warn(
        `[VoiceService] Polly cooling down for ${Math.round(ms / 1000)}s — ${reason}`,
      );
    }
    // Fire the app auditor so Polly degradation is visible post-launch
    // even without console access. Dynamic import to avoid a circular
    // dependency at module-load time.
    void import('./appAuditor').then(({ logAppAudit }) => {
      void logAppAudit({
        kind: 'polly-fallback',
        category: 'subsystem',
        source: 'voiceService.speakCloud',
        summary: `cloud voice cooling down for ${Math.round(ms / 1000)}s`,
        details: reason,
      });
    });
  }

  /** Is this session an audit that must not spend a cent on TTS?
   *
   *  Set by the audit harness before the app boots:
   *      await context.addInitScript(() => {
   *        window.localStorage.setItem('auditMuteTts', '1');
   *      });
   *
   *  Deliberately a localStorage flag rather than an env var or a build flag:
   *  the audit drives the LIVE PRODUCTION bundle (that is the whole point of a
   *  post-deploy audit), so the switch has to be something a Playwright context
   *  can set on the real site. It is read once and cached — this sits on the
   *  hot path of every spoken line.
   *
   *  A real user never has this key. Nothing in the app writes it. */
  private auditMutedCache: boolean | null = null;

  /** Recently-spoken utterance keys, for the repeat guard in `speakPackage` —
   *  a rolling window of the last few packages. Per-game say-once lives with
   *  the game (WO-STORY-MATRIX-01 P1-8); the reset that was meant for it had
   *  no caller and is deleted (P1-1, 2026-10-30). */
  private recentlySpoken: string[] = [];

  private isAuditMuted(): boolean {
    // The in-memory flag the audit's init script ALSO sets. Storage can throw
    // or read empty under pressure (a wedging renderer, a locked-down
    // context) and the first read used to LATCH `false` for the whole
    // document — 60 real-voice lines were synthesised inside two "muted"
    // prod runs on 2026-09-06 exactly while their renderer was drowning in
    // leaked workers. A memory flag cannot be lost that way.
    const mem = (globalThis as { __auditMuteTts?: unknown }).__auditMuteTts === true;
    if (mem) return true;
    if (this.auditMutedCache !== null) return this.auditMutedCache;
    try {
      this.auditMutedCache = globalThis.localStorage?.getItem('auditMuteTts') === '1';
    } catch {
      return false; // no localStorage right now — decide again next time, never latch
    }
    return this.auditMutedCache;
  }

  /** Hold for roughly as long as the line would have taken to speak.
   *
   *  ~150 wpm is Polly's real pace for chess prose (see the READING_WPM notes
   *  in WalkthroughMode). Bounded at both ends so a one-word cue still yields a
   *  beat and a long keystone can't stall an audit for a minute. Cancellable by
   *  the same stop-generation counter every other tier respects, so a stop() or
   *  a superseding speak() cuts it short exactly as real audio would be cut. */
  private async simulateSpeechDuration(text: string): Promise<void> {
    const words = text.trim().split(/\s+/).filter(Boolean).length;
    const ms = Math.min(12_000, Math.max(400, Math.round((words / 150) * 60_000)));
    const genAtStart = this.stopGeneration;
    const step = 100;
    // A muted line is "playing" for its simulated duration, exactly as a real
    // one is — so `isPlaying()` (and everything that waits on it) behaves the
    // same in an audit as on a phone.
    this.playing = true;
    try {
      for (let waited = 0; waited < ms; waited += step) {
        if (this.stopGeneration !== genAtStart) return; // superseded — stop early
        await new Promise((r) => setTimeout(r, Math.min(step, ms - waited)));
      }
    } finally {
      if (this.stopGeneration === genAtStart) this.playing = false;
    }
  }

  /** WO-COACH-PERSONALITY-VOICE: emit a `coach-narration-spoken` audit
   *  with the resolved voice + active personality + dial settings.
   *  Fires once per Polly speak attempt regardless of whether the
   *  fetch / playback eventually succeeds — a separate `tts-failure`
   *  fires on actual error. */
  private async logNarrationSpoken(
    text: string,
    voice: string,
    prefs: NonNullable<typeof this.cachedPrefs>,
  ): Promise<void> {
    // When the voice took the line, before the awaits below (8.Bxf7+ replay: 1.1 s late).
    const startedAt = Date.now();
    try {
      const { logAppAudit } = await import('./appAuditor');
      // Re-read full prefs from the live store so we can include the
      // dial settings without forcing them through the cached prefs
      // object — the cache only holds the fields voiceService needs at
      // speak time.
      const profile = await db.profiles.get('main');
      const p = (profile?.preferences ?? {}) as Partial<{
        coachProfanity: string;
        coachMockery: string;
        coachFlirt: string;
      }>;
      const personality = prefs.coachPersonality ?? 'default';
      void logAppAudit({
        kind: 'coach-narration-spoken',
        category: 'subsystem',
        // Name the TIER that spoke. Every tier used to log as `speakCloud`, so
        // a Web Speech FALLOVER read as a cloud speak — on a 2026-09-19 tape it
        // looked like every sentence was synthesised twice. `audit-muted` keeps
        // the cloud label on purpose: the mute IS the cloud tier's stand-in
        // (same event, same text, zero bill — CLAUDE.md §G1) and thirty audits
        // key on `speakCloud` under it.
        source: voice === 'web-speech' ? 'voiceService.speakWebSpeech' : 'voiceService.speakCloud',
        summary: `voice=${voice} personality=${personality} text="${text.slice(0, 40)}"`,
        // FULL spoken line — stored in PostHog as `narration_text` so we can
        // review exactly what Ruth said (David 2026-06-06). The summary above
        // is just a preview; this is the real text.
        narrationText: text,
        details: JSON.stringify({
          voice,
          personality,
          profanity: p?.coachProfanity ?? 'none',
          mockery: p?.coachMockery ?? 'none',
          flirt: p?.coachFlirt ?? 'none',
          textLength: text.length,
          textPreview: text.slice(0, 120),
          startedAt,
        }),
      });
    } catch {
      // Audit failures must not break narration.
    }
  }

  /** Progressive MP3 playback supported here? Delegates to the pure
   *  helper `canStreamProgressivePlaybackFor` so the decision logic
   *  can be unit-tested across UA + capability combinations without
   *  instantiating a VoiceService. */
  private canStreamProgressivePlayback(): boolean {
    if (typeof window === 'undefined') return false;
    const hasMS = typeof window.MediaSource !== 'undefined';
    return canStreamProgressivePlaybackFor(
      hasMS,
      hasMS ? (t) => window.MediaSource.isTypeSupported(t) : () => false,
      getManagedMediaSource(),
      navigator.userAgent,
      'ontouchend' in document,
    );
  }

  /** True on iOS / iPadOS (incl. Capacitor WKWebView). On iOS the shared
   *  Web Audio AudioContext is unreliable — it can resume yet produce no
   *  audible output (a known footgun when the context is created before a
   *  user gesture, which `warmup()` does at mount). The `<audio>` element,
   *  by contrast, plays reliably once primed. So iOS Polly playback routes
   *  through `playViaElement` instead of `playAudioBuffer`. */
  private isIosPlatform(): boolean {
    if (typeof navigator === 'undefined' || typeof document === 'undefined') return false;
    return isIosUserAgent(navigator.userAgent, 'ontouchend' in document);
  }

  /** Forensic snapshot of an MP3 buffer we're about to hand to the iOS
   *  `<audio>` element — captured so a code=3 "Media failed to decode"
   *  failure can be root-caused: a server-side bad/empty body (INVALID
   *  header, wrong content-type) vs. a genuine client decode/race on a
   *  byte-valid clip. Attached to the tts-failure audit; no behavior change. */
  private audioSourceDiag(buf: ArrayBuffer, contentType: string | null): Record<string, unknown> {
    const head = new Uint8Array(buf.slice(0, 4));
    const isId3 = head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33; // "ID3"
    const isMpegSync = head[0] === 0xff && (head[1] & 0xe0) === 0xe0; // MPEG frame sync
    return {
      byteLength: buf.byteLength,
      contentType: contentType ?? 'none',
      mp3Header: isId3 ? 'id3' : isMpegSync ? 'mpeg-sync' : 'INVALID',
      headHex: Array.from(head).map((b) => b.toString(16).padStart(2, '0')).join(' '),
    };
  }

  /** Play a complete MP3 via the persistent, gesture-primed `<audio>`
   *  element — the same mechanism the Settings voice-test button uses,
   *  which is the ONLY audio path proven to work on the affected older
   *  iPhones (iOS where Web Audio output is dead). `src` may be a direct
   *  `/api/tts` URL (native progressive streaming, no fetch) or an
   *  object URL created from cached bytes; pass `isObjectUrl` so we
   *  revoke it when playback settles. Returns true on clean playback,
   *  false on error / autoplay rejection / a `stop()` mid-flight.
   *
   *  Bypasses Web Audio (`decodeAudioData` + AudioContext) entirely, so
   *  it is immune to both the silent-output footgun above AND the iOS
   *  hardware-mute switch (element playback counts as media). */
  private async playViaElement(src: string, isObjectUrl: boolean, sourceDiag?: Record<string, unknown>): Promise<boolean> {
    const myGen = this.stopGeneration;
    // If the shared element has failed repeatedly, its iOS decoder is wedged
    // and will fail every beat — discard it so we rebuild a fresh element and
    // escape the wedge (root-cause fix for the clustered code=3 runs). The
    // fresh element may need the next user gesture to unlock on iOS, but a
    // wedged element is already silent, so rebuilding can only help.
    if (this.consecutiveElementFailures >= 3 && this.streamAudioEl) {
      try { this.streamAudioEl.pause(); this.streamAudioEl.removeAttribute('src'); this.streamAudioEl.load(); } catch { /* gone */ }
      this.streamAudioEl = null;
      this.streamingAudioPrimed = false;
      this.consecutiveElementFailures = 0;
    }
    const audio = this.streamAudioEl ?? new Audio();
    this.streamAudioEl = audio;
    // Reset the shared, gesture-primed element by PAUSING only — do NOT
    // `removeAttribute('src') + load()` first. That kicked off an EMPTY-source
    // load that, on iOS, collided with the new `src =` assignment below and
    // surfaced as a spurious code=3 "Media failed to decode" on a byte-valid
    // clip — the intermittent failure testers hit under rapid back-to-back
    // beats (server body confirmed valid: id3 header, 20-77KB, audio/mpeg).
    // Assigning the real source and committing ONE clean `load()` (below)
    // replaces whatever the element previously held, with no racing empty-load.
    try { audio.pause(); } catch { /* fresh element */ }
    // Dispose a different in-flight element if one is live.
    if (this.currentAudioElement && this.currentAudioElement !== audio) {
      try { this.currentAudioElement.pause(); this.currentAudioElement.removeAttribute('src'); this.currentAudioElement.load(); } catch { /* gone */ }
    }
    audio.preload = 'auto';
    audio.src = src;
    audio.playbackRate = this.speed;
    // Single clean load of the COMPLETE object-URL (replaces the old
    // empty-load + implicit-load race). Errors surface via onerror below.
    try { audio.load(); } catch { /* will surface through onerror */ }
    this.currentAudioElement = audio;
    this.playing = true;

    return new Promise<boolean>((resolve) => {
      let settled = false;
      const finish = (ok: boolean): void => {
        if (settled) return;
        settled = true;
        this.playing = false;
        if (this.currentAudioElement === audio) this.currentAudioElement = null;
        audio.onended = null;
        audio.onerror = null;
        if (isObjectUrl) { try { URL.revokeObjectURL(src); } catch { /* already revoked */ } }
        resolve(ok);
      };
      audio.onended = (): void => { this.consecutiveElementFailures = 0; finish(true); };
      audio.onerror = (): void => {
        // A newer utterance (or a stop()) reset this shared element out from
        // under us — the resulting error is supersession, not a real playback
        // failure. Bail silently so it doesn't inflate the tts-failure signal.
        if (myGen !== this.stopGeneration) { finish(false); return; }
        const err = audio.error;
        const detail = `element playback error: code=${err?.code ?? '?'} ${err?.message ?? ''}`.trim();
        this.lastSpeakDiagnostic.error = detail;
        // Count the real failure so a persistent iOS decoder wedge (repeated
        // code=3) triggers the element rebuild at the next entry.
        this.consecutiveElementFailures += 1;
        // Observability: this is the iOS-audio failure mode. Emit a
        // streamed audit so it surfaces in the audit-stream / cron watch
        // instead of dying silently on the device.
        this.logElementPlaybackFailure(detail, isObjectUrl, sourceDiag);
        finish(false);
      };
      // A stop() (or rapid Next-press) between entry and here makes this
      // element stale — bail before it can overlap the next narration.
      if (myGen !== this.stopGeneration) {
        try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch { /* gone */ }
        finish(false);
        return;
      }
      void audio.play()
        .then(() => {
          // Re-check after the play() microtask — stop() may have fired.
          if (myGen !== this.stopGeneration) {
            try { audio.pause(); } catch { /* gone */ }
            finish(false);
          }
        })
        .catch((err: unknown) => {
          // An AbortError (or a generation bump) means a newer utterance/stop()
          // superseded this one mid-play() — intentional abandonment, NOT a
          // failure. Only a play() rejection while we're still the current
          // generation is a real iOS autoplay/decode problem worth surfacing.
          const aborted = err instanceof DOMException && err.name === 'AbortError';
          if (aborted || myGen !== this.stopGeneration) { finish(false); return; }
          const detail = `element play() rejected: ${err instanceof Error ? err.message : String(err)}`;
          this.lastSpeakDiagnostic.error = detail;
          this.consecutiveElementFailures += 1;
          this.logElementPlaybackFailure(detail, isObjectUrl, sourceDiag);
          finish(false);
        });
    });
  }

  /** Emit a streamed `tts-failure` audit when the iOS `<audio>`-element
   *  path fails (decode error, autoplay rejection). This is the exact
   *  failure mode behind "no audio on older iPhones," so it must reach
   *  the audit-stream / cron watch rather than dying on-device. */
  private logElementPlaybackFailure(
    detail: string,
    isObjectUrl: boolean,
    sourceDiag?: Record<string, unknown>,
  ): void {
    void import('./appAuditor').then(({ logAppAudit }) => {
      void logAppAudit({
        kind: 'tts-failure',
        category: 'subsystem',
        source: 'voiceService.playViaElement',
        summary: `iOS element playback failed [${isObjectUrl ? 'object-url' : 'tts-url'}]: ${detail.slice(0, 80)}`,
        details: JSON.stringify({
          detail,
          srcKind: isObjectUrl ? 'object-url' : 'tts-url',
          userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
          // Forensics on the exact bytes iOS rejected — names the layer:
          // INVALID header / wrong content-type ⇒ bad server body; a valid
          // header at a real byteLength ⇒ a client-side decode/race.
          ...(sourceDiag ? { audioSource: sourceDiag } : {}),
        }),
      });
    }).catch(() => undefined);
  }

  /** Stream Polly's MP3 chunks into a `<audio>` element via
   *  MediaSource so playback starts AS chunks arrive instead of
   *  after the full body downloads. Phase A.5 of the streaming-TTS
   *  standardization (CLAUDE.md G4). PR #615 streamed the response
   *  server-side; this is the client consumer that actually delivers
   *  the latency win.
   *
   *  Also accumulates chunks into a Uint8Array for caching — when
   *  the stream completes we write the combined buffer to the LRU
   *  so the NEXT speak of the same text hits cache and plays
   *  instantly via the existing playAudioBuffer path. */
  private async playAudioFromStream(
    response: Response,
    cacheKey: string,
  ): Promise<boolean> {
    if (!response.body) return false;
    // Snapshot the stop-generation at entry. Every async await below
    // checks against this; if a `stop()` (or rapid Next-press) bumped
    // the generation while we were waiting on sourceOpen / pump / play,
    // we bail out instead of starting a NEW audio element that would
    // overlap with the user's next narration.
    //
    // 2026-05-19 fix: rapid-Next-press race produced 3+ simultaneous
    // narrations from prior plies. Root cause: `currentAudioElement`
    // was only set AFTER the sourceOpen await, so stop() couldn't
    // find the in-flight element. Multiple plays slipped through.
    const myGen = this.stopGeneration;
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    // Reuse the single persistent element so the iOS gesture-unlock
    // earned by the first utterance carries to timer-driven ones (e.g.
    // an auto-advancing master class). Reset any prior stream on it
    // before attaching a new MediaSource.
    const audio = this.streamAudioEl ?? new Audio();
    this.streamAudioEl = audio;
    try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch { /* fresh element */ }
audio.playbackRate = this.speed;
    audio.preload = 'auto';
    // Track the audio element IMMEDIATELY so a concurrent stop() can
    // find and pause it. Previously this happened at line 1115 after
    // sourceOpen, creating a window where stop() saw `currentAudioElement
    // = null` and let the new element through.
    if (this.currentAudioElement && this.currentAudioElement !== audio) {
      try { this.currentAudioElement.pause(); this.currentAudioElement.removeAttribute('src'); this.currentAudioElement.load(); } catch { /* already gone */ }
    }
    this.currentAudioElement = audio;

    // Pick ManagedMediaSource on iOS Safari 17.1+, bare MediaSource
    // everywhere else. ManagedMediaSource adds two responsibilities:
    //   1. The audio element MUST disable remote playback before the
    //      MediaSource is wired up, or AirPlay routing tears the
    //      stream down on init.
    //   2. We can only `appendBuffer` while the source is in its
    //      "streaming" state; the platform fires `endstreaming` when
    //      memory pressure / buffer fill says back off, and
    //      `startstreaming` when it's safe to resume. Standard
    //      MediaSource has no such gate — appends are always allowed.
    const MMS = getManagedMediaSource();
    const usingManagedMediaSource = MMS !== null;
    const mediaSource: MediaSource = usingManagedMediaSource ? new MMS() : new MediaSource();
    if (usingManagedMediaSource) {
      // `disableRemotePlayback` is on HTMLMediaElement but the type
      // isn't always present in lib.dom; cast through `unknown`.
      (audio as unknown as { disableRemotePlayback: boolean }).disableRemotePlayback = true;
    }
    const objectUrl = URL.createObjectURL(mediaSource);
    audio.src = objectUrl;

    // ManagedMediaSource streaming-permission gate. Starts true; the
    // platform fires `endstreaming` to ask us to stop appending and
    // `startstreaming` to resume. `appendPermitted` is the latest
    // boolean; `whenPermitted` is a promise the pump can await when
    // the gate is closed. On non-iOS this gate stays open forever.
    let appendPermitted = true;
    let whenPermitted: Promise<void> = Promise.resolve();
    let resolveWhenPermitted: (() => void) | null = null;
    if (usingManagedMediaSource) {
      mediaSource.addEventListener('endstreaming', () => {
        if (!appendPermitted) return;
        appendPermitted = false;
        whenPermitted = new Promise<void>((resolve) => {
          resolveWhenPermitted = resolve;
        });
      });
      mediaSource.addEventListener('startstreaming', () => {
        if (appendPermitted) return;
        appendPermitted = true;
        if (resolveWhenPermitted) {
          resolveWhenPermitted();
          resolveWhenPermitted = null;
        }
      });
    }

    const sourceOpen = new Promise<void>((resolve, reject) => {
      mediaSource.addEventListener('sourceopen', () => resolve(), { once: true });
      mediaSource.addEventListener('error', () => reject(new Error('MediaSource error')), { once: true });
    });

    try {
      await sourceOpen;
    } catch {
      URL.revokeObjectURL(objectUrl);
      if (this.currentAudioElement === audio) this.currentAudioElement = null;
      return false;
    }
    // Generation check: stop() incremented stopGeneration while we
    // were awaiting sourceOpen → this audio is stale. Dispose and bail.
    if (myGen !== this.stopGeneration) {
      try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch { /* gone */ }
      URL.revokeObjectURL(objectUrl);
      if (this.currentAudioElement === audio) this.currentAudioElement = null;
      return false;
    }

    const sourceBuffer = mediaSource.addSourceBuffer('audio/mpeg');
    sourceBuffer.mode = 'sequence';

    // Tracks a mid-stream decode failure (iOS ManagedMediaSource's flaky
    // mode). Load-bearing: without it, this method returned `true` even after
    // the audio element errored — reporting SUCCESS on a clip the user never
    // heard, so speakCloud never fell back and the narration silently dropped.
    // That is the silent-drop class behind the voice_fallover flood (David
    // 2026-07-08 device data: iOS "Polly 200 OK but playback FAILED").
    let playbackErrored = false;
    const ended = new Promise<void>((resolve) => {
      const onEnded = (): void => {
        this.playing = false;
        this.currentAudioElement = null;
        URL.revokeObjectURL(objectUrl);
        resolve();
      };
      audio.addEventListener('ended', onEnded, { once: true });
      audio.addEventListener('error', () => {
        // Audio decode failed mid-stream. Flag it so we return false and
        // speakCloud self-heals to the reliable buffered-element path;
        // resolve so the awaiter unblocks; the cache write below won't fire.
        playbackErrored = true;
        this.lastSpeakDiagnostic.error =
          `stream playback error: code=${audio.error?.code ?? '?'} ${audio.error?.message ?? ''}`.trim();
        this.playing = false;
        this.currentAudioElement = null;
        URL.revokeObjectURL(objectUrl);
        resolve();
      }, { once: true });
    });

    // One more generation check before kicking off playback — covers
    // the small window between sourceOpen and addSourceBuffer.
    if (myGen !== this.stopGeneration) {
      try { audio.pause(); audio.removeAttribute('src'); audio.load(); } catch { /* gone */ }
      URL.revokeObjectURL(objectUrl);
      if (this.currentAudioElement === audio) this.currentAudioElement = null;
      return false;
    }
    this.playing = true;
    // currentAudioElement was set early at function entry; re-assert in
    // case a parallel call had replaced it (last-writer-wins is correct
    // here because the OLDER call gets bailed out by the generation
    // check above)
    this.currentAudioElement = audio;
    // Try to start playback once we have some data buffered. The
    // browser handles "wait until enough data" automatically — we
    // just call play() and let the audio element begin when ready.
    const playStartPromise = audio.play().catch((err: unknown) => {
      // Autoplay restriction (no user gesture). Log + resolve so the
      // pump below still runs and caches the data for a later
      // user-gestured replay.
      this.lastSpeakDiagnostic.error = `audio.play rejected: ${err instanceof Error ? err.message : String(err)}`;
      return undefined;
    });

    // Pump response body → SourceBuffer. Append serially because
    // appendBuffer is async (fires 'updateend') and overlapping
    // appends throw InvalidStateError. On ManagedMediaSource the
    // gate may close mid-pump (memory pressure) — we await
    // `whenPermitted` before each append so the platform stays in
    // charge of when bytes go in.
    const pumpResult = (async (): Promise<boolean> => {
      try {
        while (true) {
          // Per-iteration generation check — bail mid-pump if stop()
          // was called (e.g. user clicked Next again while bytes were
          // streaming). Without this, the loop keeps pushing bytes
          // into a SourceBuffer that nobody hears, until the response
          // body is exhausted.
          if (myGen !== this.stopGeneration) {
            try { void reader.cancel(); } catch { /* ignore */ }
            if (mediaSource.readyState === 'open') {
              try { mediaSource.endOfStream(); } catch { /* ignore */ }
            }
            return false;
          }
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          if (!appendPermitted) await whenPermitted;
          await new Promise<void>((resolve, reject) => {
            const onEnd = (): void => {
              sourceBuffer.removeEventListener('updateend', onEnd);
              resolve();
            };
            const onErr = (): void => {
              sourceBuffer.removeEventListener('error', onErr);
              reject(new Error('sourceBuffer error'));
            };
            sourceBuffer.addEventListener('updateend', onEnd, { once: true });
            sourceBuffer.addEventListener('error', onErr, { once: true });
            sourceBuffer.appendBuffer(value);
          });
        }
        if (mediaSource.readyState === 'open') {
          mediaSource.endOfStream();
        }
        return true;
      } catch {
        if (mediaSource.readyState === 'open') {
          try { mediaSource.endOfStream('decode'); } catch { /* ignore */ }
        }
        return false;
      }
    })();

    await playStartPromise;
    const pumpOk = await pumpResult;
    await ended;

    // The audio element errored mid-decode → the user heard nothing (or a
    // broken fragment). Report failure so speakCloud re-fetches and plays the
    // COMPLETE clip through the proven buffered-element path instead of
    // returning a phantom success. Don't cache a clip that just failed to play.
    if (playbackErrored) return false;

    // Cache the full audio for next speak of the same text. Only
    // when the pump completed cleanly — partial streams cached as
    // valid would replay broken on the next call.
    if (pumpOk && chunks.length > 0) {
      const totalLen = chunks.reduce((n, c) => n + c.byteLength, 0);
      const combined = new Uint8Array(totalLen);
      let offset = 0;
      for (const c of chunks) {
        combined.set(c, offset);
        offset += c.byteLength;
      }
      // Slice to ArrayBuffer (combined.buffer may be a shared
      // ArrayBuffer view; .slice() gives us a standalone copy).
      this.setAudioCacheEntry(cacheKey, combined.buffer.slice(combined.byteOffset, combined.byteOffset + combined.byteLength));
    }
    return true;
  }

  /** Clips being fetched ahead of time, by cache key — so the speak path waits
   *  for a fetch already in flight instead of paying for a second one. */
  private prefetchInflight = new Map<string, Promise<void>>();

  private cloudKey(text: string, voice: string, style?: string, prosody?: ProsodyMode): string {
    return this.pollyKey(text, voice) + (style ? `|${style}` : '') + (prosody ? `|${prosody}` : '');
  }

  /** Fetch one clip into the audio cache. Shares any fetch already in flight. */
  private fetchClipToCache(text: string, voice: string, style?: string, prosody?: ProsodyMode): Promise<void> {
    const key = this.cloudKey(text, voice, style, prosody);
    if (this.audioCache.has(key)) return Promise.resolve();
    const running = this.prefetchInflight.get(key);
    if (running) return running;
    const job = (async () => {
      try {
        const res = await fetch(getTtsUrl(text, voice, true, style, prosody), { signal: createTimeoutSignal(10_000) });
        if (!res.ok) return;
        const buf = await res.arrayBuffer();
        // A truncated body is not a clip (see playViaElementBuffered).
        if (buf.byteLength >= 512) this.setAudioCacheEntry(key, buf);
      } catch { /* a failed prefetch only means the speak path fetches it */ }
    })().finally(() => { this.prefetchInflight.delete(key); });
    this.prefetchInflight.set(key, job);
    return job;
  }

  /**
   * Speak a line through the cloud voice, sentence-first when it is long
   * (`splitSpokenChunks`). The first piece plays as soon as it is synthesised
   * while the rest are fetched behind it; each later piece is then a cache hit.
   * Returns false only when nothing was spoken, so the caller's fallback runs
   * exactly as it does for a whole line. A stop() or newer line ends the chain.
   */
  private async speakCloudChunked(text: string, voice: string, style?: string, prosody?: ProsodyMode): Promise<boolean> {
    const chunks = splitSpokenChunks(text);
    if (chunks.length <= 1 || this.audioCache.has(this.cloudKey(text, voice, style, prosody))) {
      return this.speakCloud(text, voice, style, prosody);
    }
    const gen = this.stopGeneration;
    // One at a time behind the first: the pieces arrive in the order they play.
    void (async () => {
      for (const c of chunks.slice(1)) {
        if (this.stopGeneration !== gen) return;
        await this.fetchClipToCache(c, voice, style, prosody);
      }
    })();
    try {
      for (let i = 0; i < chunks.length; i += 1) {
        const ok = await this.speakCloud(chunks[i], voice, style, prosody);
        if (this.stopGeneration !== gen) return i > 0 || ok;
        if (!ok) {
          if (i === 0) return false;
          // Part of the line already spoke — finish it in the device voice
          // rather than restart it from the top.
          this.playing = false;
          await this.speakFallback(chunks.slice(i).join(' '));
          return true;
        }
        // No gap between pieces for a waiting line to slip into.
        if (i < chunks.length - 1) this.playing = true;
      }
      return true;
    } finally {
      // Never leave the bridge flag up past the chain's own end.
      if (this.stopGeneration === gen) this.playing = false;
    }
  }

  private async speakCloud(text: string, voice: string, style?: string, prosody?: ProsodyMode): Promise<boolean> {
    // No speakable content (empty string, whitespace, or pure punctuation left by
    // a sentence-split) → never build a /api/tts URL for it. Prod returns 400 on
    // empty text, which littered the console with harmless resource errors and
    // tripped the review audit's no-errors gate. Mirrors the speakInternal guard;
    // \p{L}\p{N} keeps all real Unicode prose. Return false so callers fall
    // through exactly as they do on any Polly miss (David 2026-07-24).
    if (!/[\p{L}\p{N}]/u.test(text)) return false;
    this.lastSpeakDiagnostic.cloudAttempted = true;
    try {
      // Cache key includes style so a style change doesn't return
      // a stale audio buffer from an earlier prosody setting.
      const key = this.cloudKey(text, voice, style, prosody);
      const inflight = this.prefetchInflight.get(key);
      if (inflight) await inflight;
      const cachedBuffer = this.touchAudioCacheEntry(key);

      // Cache hit → play the buffered audio directly (no fetch). On iOS
      // (incl. prefetched lesson beats, which ALL land here) route the
      // cached bytes through the `<audio>` element via an object URL —
      // Web Audio is silent on the affected older iPhones. Desktop keeps
      // the decodeAudioData path, which is reliable there.
      if (cachedBuffer) {
        const genAtCached = this.stopGeneration;
        this.lastSpeakDiagnostic.pollyOk = true;
        this.lastSpeakDiagnostic.cloudStatus = 200;
        let played: boolean;
        if (this.isIosPlatform()) {
          const blobUrl = URL.createObjectURL(new Blob([cachedBuffer], { type: 'audio/mpeg' }));
          played = await this.playViaElement(blobUrl, true, this.audioSourceDiag(cachedBuffer, 'cached'));
        } else {
          played = await this.playAudioBuffer(cachedBuffer.slice(0));
        }
        if (played) return true;
        // A stop()/supersede while the cached clip was playing → intentionally
        // abandoned; do NOT refetch (that would overlap the next narration).
        if (this.stopGeneration !== genAtCached) return false;
        // Genuine cached-clip playback failure (the intermittent iOS element
        // decode flake). Evict the entry and RE-FETCH a fresh clip, playing it
        // through the proven buffered-element path, rather than dropping to
        // silence — self-heals the "cached audio playback failed" fallovers
        // (David 2026-07-08 device data). On desktop, fall through to the
        // network path below.
        this.audioCache.delete(key);
        this.lastSpeakDiagnostic.error = 'cached audio playback failed — refetching';
        if (this.isIosPlatform()) {
          return await this.playBufferedPollyFallback(getTtsUrl(text, voice, true, style, prosody), key);
        }
      }

      const url = getTtsUrl(text, voice, true, style, prosody);

      // iOS plays straight from the /api/tts URL via the primed <audio>
      // element. Native progressive streaming — playback starts as bytes
      // arrive, so no added lag — and it sidesteps the dead Web Audio
      // output, the AbortSignal.timeout footgun, AND the fragile
      // ManagedMediaSource streaming path (there's no fetch here at all).
      // This is the path the Settings voice-test button proves works.
      //
      // NATIVE iOS (Capacitor WKWebView) ALWAYS takes this path — never
      // the MediaSource streaming path below. On iOS 26 the WKWebView's
      // ManagedMediaSource append/sourceBuffer throws, which falls into
      // speakCloud's catch → coolDownPolly and silences narration entirely
      // while the Settings Preview (plain <audio>) still plays. Routing
      // native iOS through playViaElement off the direct URL fixes it
      // (David 2026-06-09: narration dead on iOS 26.5, Preview worked).
      // Web iOS Safari keeps the streaming path when ManagedMediaSource
      // is available; only the old-iOS / native cases use the element.
      if (this.isIosPlatform() && (isCapacitor || !this.canStreamProgressivePlayback())) {
        // iOS <audio src> CANNOT decode the chunked /api/tts stream (no
        // Content-Length → MEDIA_ERR_DECODE code=3 on iOS 26 — David
        // 2026-06-15: tts_failure [tts-url] "Media failed to decode"). Buffer
        // the full MP3 first and play a COMPLETE object-URL — the cached-
        // buffer branch above already does exactly this and works. Costs one
        // fetch of latency vs. silence. (Earlier code assumed native
        // progressive streaming off the direct URL works on iOS; the device
        // data proves it doesn't.)
        this.lastSpeakDiagnostic.pollyOk = true;
        return await this.playViaElementBuffered(url, key);
      }

      // Cache miss → fetch from /api/tts.
      this.abortController = new AbortController();
      const timeoutSignal = createTimeoutSignal(10_000);
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
      const combinedSignal = AbortSignal.any
        ? AbortSignal.any([this.abortController.signal, timeoutSignal])
        : this.abortController.signal;
      const response = await fetch(url, { signal: combinedSignal });
      this.lastSpeakDiagnostic.cloudStatus = response.status;
      this.lastSpeakDiagnostic.pollyOk = response.ok;
      // WHICH PROVIDER'S VOICE IS THIS? (David 2026-08-07: "I heard a weird
      // accent… the last narration switched to the old Polly voice" — and the
      // audit trail had no way to answer which line came from which provider.)
      // The server stamps X-TTS-Source per response; a CDN-cached clip keeps
      // the header it was cached with, so this attributes cached Polly-era
      // audio too. One event per line, forensics-only.
      const ttsSource = response.headers.get('x-tts-source');
      if (ttsSource && response.ok) {
        void import('./appAuditor').then(({ logAppAudit }) => {
          void logAppAudit({
            kind: 'coach-narration-spoken',
            category: 'narration',
            source: 'voiceService.ttsProvider',
            summary: `tts served by ${ttsSource}${Number(response.headers.get('age') ?? 0) > 0 ? ' (CDN-cached)' : ''}: "${text.slice(0, 60)}"`,
          });
        });
      }
      if (!response.ok) {
        // Pull the AWS error code + Retry-After hint the server now
        // attaches on failure (api/tts.ts catch block). Audit log
        // (2026-05-28) showed 10 generic "API error 500" cooldowns
        // with zero signal on what AWS was actually complaining about.
        // Capturing the error name + tuning the cooldown to the
        // server-supplied Retry-After fixes that: throttles back off
        // briefly, auth failures back off longer, and David's audit
        // pull now shows the AWS cause directly.
        const awsError = response.headers.get('X-TTS-Error-Name') ?? 'Unknown';
        const retryAfterRaw = response.headers.get('Retry-After');
        const retryAfterSec = retryAfterRaw ? Number(retryAfterRaw) : NaN;
        const cooldownMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? retryAfterSec * 1000
          : POLLY_COOLDOWN_MS;
        this.coolDownPolly(
          `API error ${response.status} aws=${awsError}${retryAfterRaw ? ` retry-after=${retryAfterRaw}s` : ''}`,
          cooldownMs,
        );
        this.lastSpeakDiagnostic.error = `cloud voice /api/tts returned ${response.status} (${awsError})`;
        return false;
      }

      // Progressive playback path (streaming-TTS standardization,
      // CLAUDE.md G4). MediaSource (desktop + Android) and
      // ManagedMediaSource (iOS Safari 17.1+) both start playing as
      // soon as ~5KB is buffered instead of waiting for the full
      // download. Falls back to the arrayBuffer path only on old
      // iOS that has neither.
      if (this.canStreamProgressivePlayback()) {
        const genAtStream = this.stopGeneration;
        this.abortController = null;
        const streamed = await this.playAudioFromStream(response, key);
        if (streamed) return true;
        // playAudioFromStream returns false only when playback never
        // STARTED: no body, a MediaSource sourceOpen error, or a
        // stop()/supersede bumped the generation. If we were superseded
        // or the user stopped us, this utterance is intentionally
        // abandoned — do NOT retry (retrying would re-introduce the
        // overlapping-narration flood that drops Polly to Web Speech).
        // Only on a genuine start failure with the generation still
        // current do we fall back to BUFFERED Polly before Web Speech
        // — David's chain (2026-05-31): streaming TTS → buffered Polly
        // → Web Speech. Keeps the good voice one tier longer.
        if (this.stopGeneration !== genAtStream) return false;
        return await this.playBufferedPollyFallback(url, key);
      }

      // Fallback: buffer the full MP3 then decode + play. Same path
      // as before A.5 — what iOS Safari and any client without
      // MediaSource support runs on. Server is still streaming the
      // body (PR #615); the win is partial but real (synthesis-
      // time and transit-time overlap even when the client buffers).
      const arrayBuffer = await response.arrayBuffer();
      this.abortController = null;
      this.setAudioCacheEntry(key, arrayBuffer);

      const played = await this.playAudioBuffer(arrayBuffer.slice(0));
      if (!played) {
        this.lastSpeakDiagnostic.error = 'AudioContext suspended (need user gesture)';
        // Audit so "no voice heard" reports have a trail. Production
        // audit (build 77d7b8f) showed coach-narration-spoken firing
        // 5x for a Catalan lesson with the user reporting silence —
        // could not distinguish "Polly fired and audio played fine"
        // from "Polly fetched audio but iOS AudioContext refused to
        // resume." This audit makes the second case visible.
        void import('./appAuditor').then(({ logAppAudit }) => {
          void logAppAudit({
            kind: 'tts-failure',
            category: 'subsystem',
            source: 'voiceService.speakCloud',
            summary: 'cloud voice fetched audio but AudioContext could not resume — audio not played',
            details: `text (first 80): ${text.slice(0, 80)}; voice=${voice}`,
          });
        }).catch(() => undefined);
        return false;
      }
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return false;
      }
      const msg = error instanceof Error ? error.message : String(error);
      this.lastSpeakDiagnostic.error = `cloud voice fetch threw: ${msg}`;
      this.coolDownPolly(msg);
      this.playing = false;
      this.currentSource = null;
      return false;
    }
  }

  /** iOS element playback off a COMPLETE, buffered MP3 (David 2026-06-15).
   *  iOS `<audio src>` cannot decode the chunked, Content-Length-less
   *  `/api/tts` stream — it throws MEDIA_ERR_DECODE (code=3) on iOS 26. So
   *  fetch the full body, cache it (subsequent identical utterances hit the
   *  cached-buffer fast path), and play a complete object-URL via the primed
   *  element. One fetch of latency vs. silence. NOT the banned server-buffered
   *  path (G4): the server still STREAMS the body; this buffers client-side. */
  private async playViaElementBuffered(url: string, cacheKey: string): Promise<boolean> {
    this.abortController = new AbortController();
    const combined = AbortSignal.any
      ? AbortSignal.any([this.abortController.signal, createTimeoutSignal(10_000)])
      : this.abortController.signal;
    const res = await fetch(url, { signal: combined });
    this.lastSpeakDiagnostic.cloudStatus = res.status;
    this.lastSpeakDiagnostic.pollyOk = res.ok;
    if (!res.ok) {
      this.lastSpeakDiagnostic.error = `iOS buffered /api/tts ${res.status}`;
      return false;
    }
    const buf = await res.arrayBuffer();
    this.abortController = null;
    const srcDiag = this.audioSourceDiag(buf, res.headers.get('content-type'));
    // A streamed /api/tts response that gets interrupted mid-flight resolves
    // arrayBuffer() with PARTIAL bytes (no throw) — a truncated MP3 that iOS
    // then rejects with MEDIA_ERR_DECODE (code=3). A real narration clip is
    // multiple KB; anything tiny is a truncated/empty body, not a decodable
    // clip. Don't cache or attempt to play garbage — fail clean so the caller
    // drops to Web Speech, and audit a DISTINCT reason so truncation is
    // separable from a genuine iOS decode failure in the telemetry.
    if (buf.byteLength < 512) {
      this.lastSpeakDiagnostic.error = `iOS buffered body too small (${buf.byteLength}B) — truncated /api/tts stream`;
      this.logElementPlaybackFailure(`empty/truncated body ${buf.byteLength}B`, true, srcDiag);
      return false;
    }
    this.setAudioCacheEntry(cacheKey, buf);
    const genBefore = this.stopGeneration;
    const blobUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
    const ok = await this.playViaElement(blobUrl, true, srcDiag);
    if (ok) return true;
    // A stop()/supersede caused the failure → abandon, don't retry.
    if (this.stopGeneration !== genBefore) return false;
    // Root cause (David 2026-07-08 device data): iOS 18.7 WKWebView throws
    // MEDIA_ERR_DECODE (code=3) on COMPLETE, valid Polly MP3 blobs — and the
    // failures CLUSTER within a game (69 in a row once), which is the tell that
    // the shared, rapidly-reused <audio> decoder gets transiently WEDGED under
    // back-to-back sentence-grained beats, not that any one clip is bad. So the
    // recovery is: let the decoder settle, then retry on a fresh blob URL — one
    // bounded retry clears the transient wedge far more often than not, turning
    // a silent drop into an audible beat. Bounded so a truly-undecodable clip
    // can't loop.
    await new Promise<void>((r) => { setTimeout(r, 160); });
    if (this.stopGeneration !== genBefore) return false;
    const retryUrl = URL.createObjectURL(new Blob([buf], { type: 'audio/mpeg' }));
    return this.playViaElement(retryUrl, true, srcDiag);
  }

  /** Buffered-Polly fallback (David 2026-05-31). Runs when the
   *  progressive-streaming path was available but failed to START on a
   *  streaming-capable device (e.g. a transient MediaSource sourceOpen
   *  error on iOS 17.1+). Plays the SAME Polly audio one tier lower —
   *  the full MP3 — before `speakInternal` would otherwise drop to the
   *  robotic Web Speech voice. This is the middle rung of the
   *  streaming-TTS → buffered-Polly → Web-Speech chain.
   *
   *  iOS routes through the gesture-primed `<audio>` element (native
   *  progressive playback off the `/api/tts` URL — the path proven to
   *  work on the affected iPhones; no Web Audio, no second fetch).
   *  Desktop re-fetches, buffers, decodes and plays via Web Audio, and
   *  caches the bytes for the next identical utterance. NOT the banned
   *  server-buffered `transformToByteArray` path (G4) — the server is
   *  still streaming; this is client-side native buffering only. */
  private async playBufferedPollyFallback(url: string, cacheKey: string): Promise<boolean> {
    try {
      if (this.isIosPlatform()) {
        // Buffer the complete MP3 — iOS can't decode the chunked /api/tts
        // stream via <audio src> (code=3). See playViaElementBuffered.
        return await this.playViaElementBuffered(url, cacheKey);
      }
      const res = await fetch(url, { signal: createTimeoutSignal(10_000) });
      this.lastSpeakDiagnostic.cloudStatus = res.status;
      if (!res.ok) {
        this.lastSpeakDiagnostic.error = `buffered cloud voice fallback /api/tts ${res.status}`;
        return false;
      }
      const arrayBuffer = await res.arrayBuffer();
      this.setAudioCacheEntry(cacheKey, arrayBuffer);
      const played = await this.playAudioBuffer(arrayBuffer.slice(0));
      if (!played) {
        this.lastSpeakDiagnostic.error ??= 'buffered cloud voice fallback: AudioContext could not resume';
      }
      return played;
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') return false;
      this.lastSpeakDiagnostic.error = `buffered cloud voice fallback threw: ${err instanceof Error ? err.message : String(err)}`;
      return false;
    }
  }

  /** Pre-fetch the cloud voice for lines a surface already knows it will say,
   *  so they play the moment they are asked for.
   *
   *  KEYED EXACTLY AS THE SPEAK PATH KEYS THEM (2026-10-02). This used to cache
   *  the RAW text under no style, while `speak` keys the SANITIZED, spaced,
   *  personality-styled text — so any line containing a move ("Qxd7" → "queen
   *  takes d7") was fetched twice and never hit. It now runs the same
   *  normalisation, voice and style, whole lines only (a preloaded line has no
   *  wait to cut). Audits and silent narration fetch nothing. */
  async prefetchAudio(texts: string[]): Promise<void> {
    if (this.isAuditMuted()) return;
    const prefs = await this.loadPrefs();
    if (!prefs?.cloudEnabled || !this.isPollyLive() || !prefs.voiceEnabled) return;
    const verbosity = resolveCoachNarration(useAppStore.getState().activeProfile?.preferences);
    if (verbosity === 'silent') return;
    // A translated line is a different string; it is fetched when it is said.
    if (spokenLanguageName()) return;

    const voice = this.kidVoiceLock
      ? PERSONALITY_VOICE_DEFAULTS.default
      : resolvePollyVoice(prefs.coachPersonality, prefs.coachPersonalityVoices, prefs.pollyVoice);
    const style = this.kidVoiceLock
      ? undefined
      : prefs.coachPersonality && prefs.coachPersonality !== 'default' ? prefs.coachPersonality : undefined;

    const pieces = new Set<string>();
    for (const raw of texts) {
      if (!raw) continue;
      const full = sanitizeForTTS(raw).replace(/([.!?])([A-Z])/g, '$1 $2');
      const variants = [full];
      if (NARRATION_BRIEF_CAP_ENABLED && verbosity === 'brief') {
        const cap = applyBriefVoiceCap(full, 'brief');
        if (cap.truncated) variants.push(cap.text);
      }
      for (const v of variants) {
        if (!/[\p{L}\p{N}]/u.test(v)) continue;
        pieces.add(v.trim());
      }
    }
    const todo = [...pieces].filter((c) => !this.audioCache.has(this.cloudKey(c, voice, style)));
    // Four at a time — the order they are asked for is roughly the order said.
    const BATCH = 4;
    for (let i = 0; i < todo.length; i += BATCH) {
      await Promise.allSettled(todo.slice(i, i + BATCH).map((c) => this.fetchClipToCache(c, voice, style)));
    }
  }

  /** Tier-2 fallback: Web Speech API (system speech synthesizer).
   *
   *  This path is reached ONLY when Polly fails — there's no "dual
   *  engine overlap" concern because by the time we get here, no other
   *  tier produced audio. Always-on so iOS audio-device failures (where
   *  AudioContext can't unlock) don't produce total silence — the user
   *  at least hears native speech.
   *
   *  Bounded (`speakDeviceVoiceBounded`) so a synthesis iOS never ends
   *  cannot hold its caller. */
  private async speakFallback(text: string): Promise<void> {
    // Audit-driven (build 6459def+ Finding 142): the master kill-switch
    // at line 113 is meant to disable the Web Speech tier entirely.
    // Currently only `speakQueuedForced` honors it — `speakFallback`
    // unconditionally calls `speechService.speak`, which on iOS Safari
    // can hang forever if synthesis is interrupted before producing
    // 'end' or 'error'. That hang propagates up to usePhaseNarration's
    // 60-second `withTimeout`, holding `isNarrating=true` (which gates
    // CoachGamePage board interactivity at line 4062) for the full
    // window — user reported as "board froze for a while after phase
    // shift." With the flag honored here, Polly failures result in
    // silent skips rather than UI-blocking hangs.
    // 🔒 THE LAST TIER SPEAKS — IN THE DEVICE VOICE, BOUNDED (2026-11-26).
    // With the kill-switch honoured here, every cloud failure SKIPPED the
    // line: 11 App Store users in 30 days heard silence where the coach
    // spoke ("cloud voice not live … line skipped, no fallback voice"). This
    // is the final tier — the cloud voice already failed, so nothing else is
    // playing this line (the old kill-switch for it is gone). The hang it guarded against is
    // bounded instead: a synthesis that never reports its end is cancelled
    // after its own length's worth of time, so no caller waits forever.
    await speakDeviceVoiceBounded(text, this.speed);
  }

  /**
   * Decode and play a Polly audio buffer. Returns true on successful
   * playback, false when the AudioContext couldn't be resumed (iOS
   * gesture restriction) — signals the caller to fall through to a
   * different tier for THIS call without disabling Polly.
   */
  private async playAudioBuffer(buffer: ArrayBuffer): Promise<boolean> {
    const ctx = getSharedAudioContext();

    if (needsResume(ctx)) {
      try {
        await ctx.resume();
      } catch {
        // iOS suspends the AudioContext when away from a user gesture
        // and resume() rejects outside one. Signal failure so the
        // caller can fall back to Web Speech (which has its own
        // gesture-unlock rules). Don't throw — this isn't a Polly
        // fault, it's a browser restriction.
        return false;
      }
      // Re-read state; resume() may have succeeded silently or left
      // the context still suspended depending on the browser.
      if (ctx.state !== 'running') {
        return false;
      }
    }

    const audioBuffer = await ctx.decodeAudioData(buffer);
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.playbackRate.value = this.speed;
    source.connect(ctx.destination);

    this.currentSource = source;
    this.playing = true;

    await new Promise<void>((resolve) => {
      source.onended = (): void => {
        this.playing = false;
        this.currentSource = null;
        resolve();
      };
      source.start();
    });
    return true;
  }
}

// Singleton
export const voiceService = new VoiceService();
