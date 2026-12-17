/**
 * useWrongTryRefutation — the ONE wrong-try teacher every Tactics board uses
 * (David 2026-10-01: "Refute it, keep the answer").
 *
 * The board calls `refute(fenBefore, wrongSan)` while the wrong move is still
 * on the board. The engine's reply line is computed (`refuteWrongTry`) and the
 * refutation returned for the board to show and speak; the board marks it as
 * it is said (`refutationArrows` through `useLiveMarks`, 2026-11-08: the hook
 * used to put the arrows up the moment the read landed, before the voice).
 * The text stays until the next move so a student with voice off still reads
 * it.
 *
 * Engine reads are QUEUED (never cancel the hint or the coach's read) and
 * capped: a slow engine must never freeze the puzzle. No
 * answer in time → null, and the board keeps its own nudge.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { stockfishEngine } from '../services/stockfishEngine';
import { refuteWrongTry, solvedDrillConcept, type WrongTryRefutation, type PuzzleLineAnalyser } from '../services/puzzleTeaching';
import { offLineWhy } from '../services/whyUnit';

const REFUTE_DEPTH = 12;
const REFUTE_BUDGET_MS = 3000;

const engineLineAnalyser: PuzzleLineAnalyser = async (fen) => {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), REFUTE_BUDGET_MS));
  const read = stockfishEngine.queueAnalysis(fen, REFUTE_DEPTH)
    .then((a) => (a.topLines[0]?.moves?.length ? { moves: a.topLines[0].moves, cpWhite: a.topLines[0].evaluation ?? a.evaluation ?? null, earlier: a.topLines[0].earlier?.moves ?? null } : null))
    .catch(() => null);
  return Promise.race([read, timeout]);
};

interface WrongTryState {
  text: string | null;
  refute: (fenBefore: string, wrongSan: string) => Promise<WrongTryRefutation | null>;
  /** Everything off (the next move, or a new puzzle). */
  clear: () => void;
}

export function useWrongTryRefutation(analyse: PuzzleLineAnalyser = engineLineAnalyser): WrongTryState {
  const [text, setText] = useState<string | null>(null);
  const token = useRef(0);
  // WARM THE ENGINE ON MOUNT (hand walk 2026-10-01: the FIRST wrong try of a
  // session drew nothing — the engine was still loading and missed the 3s
  // cap). A depth-1 read of the start position costs nothing and is queued, so
  // it never cancels anything.
  useEffect(() => {
    if (analyse !== engineLineAnalyser) return;
    // A warm-up may never break the board it serves: deferred, so a missing or
    // throwing engine (a test mock without queueAnalysis) lands in the catch.
    void Promise.resolve()
      .then(() => stockfishEngine.queueAnalysis('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 1))
      .catch(() => null);
  }, [analyse]);

  const refute = useCallback(async (fenBefore: string, wrongSan: string): Promise<WrongTryRefutation | null> => {
    const mine = ++token.current;
    const r = await refuteWrongTry({ fenBefore, wrongSan, analyse });
    if (mine !== token.current) return null; // superseded by a newer try or a clear
    if (!r) { setText(null); return null; }
    setText(r.text);
    return r;
  }, [analyse]);

  const clear = useCallback(() => { token.current += 1; setText(null); }, []);

  return { text, refute, clear };
}

/** The concept behind a solved student-to-move drill, through the same door. */
export function useSolvedDrillConcept(solved: boolean, setupFen: string, solutionSan: readonly string[], themes?: string[]): string | null {
  return useMemo(
    () => (solved ? solvedDrillConcept(setupFen, solutionSan, themes)?.spoken ?? null : null),
    [solved, setupFen, solutionSan, themes],
  );
}

/** A MOVE OFF A TAUGHT LINE (the Openings tab's Learn and Practice): the why
 *  unit against the lesson's move when the engine says it costs (past
 *  `floorCp`), else "playable, but not this lesson's line" — one source with
 *  every other surface (`whyUnit.offLineWhy`). */
export function useOffLineWhy(floorCp: number, analyse: PuzzleLineAnalyser = engineLineAnalyser): { text: string | null; explain: (fenBefore: string, playedSan: string, lineSan: string) => Promise<void>; clear: () => void } {
  const [text, setText] = useState<string | null>(null);
  const token = useRef(0);
  const explain = useCallback(async (fenBefore: string, playedSan: string, lineSan: string): Promise<void> => {
    const mine = ++token.current;
    const r = await offLineWhy({ fenBefore, playedSan, lineSan, floorCp, analyse: async (fen) => { const x = await analyse(fen); return x && 'moves' in x ? { moves: x.moves, cpWhite: x.cpWhite } : null; } }).catch(() => null);
    if (mine !== token.current) return;
    setText(r?.text ?? null);
  }, [analyse, floorCp]);
  const clear = useCallback(() => { token.current += 1; setText(null); }, []);
  return { text, explain, clear };
}
