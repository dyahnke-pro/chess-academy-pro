/**
 * The coach's speaking speed — ONE rule, read by every voice path
 * (David 2026-12-06: match Naroditsky's pace, "good to go").
 *
 * Measured: his 19 speedrun transcripts run ~180 words a minute overall and
 * ~230 inside a stretch of talking; our cloud voice at 1.0 measured 163. The
 * default is 1.15 (~190), not his full pace — he talks fast because the
 * viewer watches his hands; a beginner hearing squares at 230 loses them. A
 * player can turn it up in Settings in 0.05 steps.
 *
 * Existing installs stored 1.0 as the OLD default without choosing it, so a
 * stored 1.0 reads as the new default unless the student moved the slider
 * (`voiceSpeedChosen`).
 */
export const DEFAULT_VOICE_SPEED = 1.15;
export const VOICE_SPEED_MIN = 0.75;
export const VOICE_SPEED_MAX = 1.5;
export const VOICE_SPEED_STEP = 0.05;

const OLD_DEFAULT = 1.0;

export function resolveVoiceSpeed(stored: number | undefined | null, chosen: boolean | undefined): number {
  if (typeof stored !== 'number' || !Number.isFinite(stored) || stored <= 0) return DEFAULT_VOICE_SPEED;
  if (stored === OLD_DEFAULT && !chosen) return DEFAULT_VOICE_SPEED;
  return Math.min(VOICE_SPEED_MAX, Math.max(VOICE_SPEED_MIN, stored));
}
