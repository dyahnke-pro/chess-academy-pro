/** Types for the transcript aligner, so the bench can read HIS WORDS at a move
 *  instead of our 20-word paraphrase of them (David 2026-12-04: "Not our short
 *  hand notes, but the YouTube video dump that's tied to fens"). */
export interface AlignedMove {
  /** 1-based ply of the move in the game the video walks. */
  ply: number;
  san: string;
  fenBefore: string;
  /** When in the video he says it, or null when the move is never said. */
  ms: number | null;
  words: number;
  /** His speech from the cue that names this move to the cue that names the
   *  next — empty when he never says the move. REFERENCE ONLY (§G9.1 step 8). */
  text: string;
}
export interface Aligned { videoId: string; cues: number; moves: AlignedMove[] }
export function alignMoves(videoId: string): Aligned;
export function gameOf(videoId: string): string[];
export function cuesOf(vttPath: string): Array<{ ms: number; text: string }>;
