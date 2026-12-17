// THE PROCESS CUE BEFORE THE MOVE (COACH-PERSONA §3, David 2026-12-17).
//
// A question about the PROCESS, asked before the student moves, only where it
// helps: a real decision (the board's own criticality says the choice
// matters) for a student whose threat-check record is red or grey. Fixed
// words that never name the threat, a piece or a square — the answer is still
// said only after the move. It fades with the record: amber and green are
// never asked (the expertise-reversal effect, Kalyuga: the prompt that
// carries a novice slows a stronger player down). Research: Heisman's safety
// check; Purdy's "what did their move change?"; fading scaffolds.
//
// PURE. The focus runner owns the spacing (one question every
// `ASK_SPACING_PLIES`, shared with its own asks, never two on one board).
import { Chess } from 'chess.js';
import { criticalityFromCandidates } from '../../services/criticalityScan';
import { rotateStem } from '../../utils/rotateStem';
import type { HeatState } from '../../services/holdRate';
import type { ReadLine } from './focusChances';

export const PROCESS_CUES: readonly string[] = [
  'Before you move: what did their last move change?',
  'Before you move: what can they do to you next?',
];

const MATE_CP = 10_000;

export interface ProcessCueInput {
  fen: string;
  student: 'w' | 'b';
  ply: number;
  /** The engine's lines on this board (white's view), or null before a read. */
  lines: readonly ReadLine[] | null;
  /** The student's threat-check standing (the defend seat's hold state). */
  threatState: HeatState;
  /** The ply of the last question asked before a move, focus or cue. */
  lastAskPly: number | null;
  /** The focus already asked on this board. */
  askedHere: boolean;
  spacing: number;
}

export interface ProcessCue { text: string; gapCp: number }

export function processCue(i: ProcessCueInput): ProcessCue | null {
  if (i.threatState !== 'red' && i.threatState !== 'grey') return null;
  if (i.askedHere) return null;
  if (i.lastAskPly !== null && i.ply - i.lastAskPly < i.spacing) return null;
  if (!i.lines || i.lines.length < 2) return null;
  try { if (new Chess(i.fen).turn() !== i.student) return null; } catch { return null; }
  const raw = i.lines.filter((l) => l.moves.length > 0).map((l) => ({
    uci: l.moves[0],
    cp: l.mate !== null ? (l.mate > 0 ? MATE_CP : -MATE_CP) : l.evaluation,
  }));
  const crit = criticalityFromCandidates(i.fen, raw);
  if (!crit || !crit.isCritical) return null;
  return { text: rotateStem(PROCESS_CUES, Math.floor(i.ply / 2)), gapCp: Number.isFinite(crit.gapCp) ? crit.gapCp : 9999 };
}
