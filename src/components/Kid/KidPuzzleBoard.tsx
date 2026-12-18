import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { captureEvent } from '../../services/analytics';
import { Chess } from 'chess.js';
import { KidChessboard } from '../Chessboard/KidChessboard';
import { usePieceSound } from '../../hooks/usePieceSound';
import type { MoveResult } from '../../hooks/useChessGame';
import type { PuzzleRecord } from '../../types';
import { kidHint, kidPraise, kidShowMe, type KidHabit, type KidStep } from '../../services/kidLadder';
import { recordKidPuzzle } from '../../services/kidRecord';
import { voiceService } from '../../services/voiceService';

// KidPuzzleBoard — the kid-safe puzzle board for /kid/* puzzle surfaces.
//
// Why this exists (CLAUDE.md kid non-negotiables #10/#12/#3): the adult
// `Puzzles/PuzzleBoard` publishes to the global coach drawer via
// `useBoardContext`, runs the adult struggle-coach (speaking
// CoachingTier prose), and renders `ControlledChessBoard` — all banned
// under /kid/. It also assumes the Lichess multi-move format and
// auto-plays moves[0], which left single-move (training) puzzles with no
// move for the kid. This board is simple by construction:
//   - KidChessboard only, no coach-state coupling, no adult voice.
//   - One move to find (kids practice the KEY move, not a full line).
//   - Format-aware: Lichess (moves≥2) pre-advances past the opponent's
//     setup move so the kid sees the tactic position; training (1 move)
//     is solver-to-move already.
//   - THE KID LADDER (PLAN-KIDS-PERSONA.md, `kidLadder.ts`): a miss lights
//     the winning piece and asks its habit in fixed words; the second miss
//     offers Show me (the child's tap, never automatic); a first-try solve
//     gets one plain process sentence, once per habit a sitting. Shown on
//     the board first, then said in ≤ 8 words of text — no notation.

/** Minimal outcome the kid puzzle pages need. */
export interface KidPuzzleOutcome {
  correct: boolean;
}

interface KidPuzzleBoardProps {
  puzzle: PuzzleRecord;
  onComplete: (outcome: KidPuzzleOutcome) => void;
  /** Wrong attempts before the puzzle is marked failed (default 3: the hint
   *  after the first miss, Show me offered after the second). */
  maxWrongAttempts?: number;
}

interface ResolvedPuzzle {
  /** Position the kid plays from (after the opponent's setup move). */
  startFen: string;
  /** The one move the kid must find (from/to + optional promotion). */
  solve: { from: string; to: string; promotion?: string };
  /** The opponent's setup move, to highlight what just happened. */
  setupHighlight: { from: string; to: string } | null;
}

function parseUci(uci: string): { from: string; to: string; promotion?: string } | null {
  if (!uci || uci.length < 4) return null;
  return {
    from: uci.slice(0, 2),
    to: uci.slice(2, 4),
    promotion: uci.length === 5 ? uci[4] : undefined,
  };
}

function resolvePuzzle(puzzle: PuzzleRecord): ResolvedPuzzle | null {
  const moves = puzzle.moves.trim().split(/\s+/).filter(Boolean);
  if (moves.length === 0) return null;
  const hasSetup = moves.length >= 2;
  const setup = hasSetup ? parseUci(moves[0]) : null;
  const solve = parseUci(hasSetup ? moves[1] : moves[0]);
  if (!solve) return null;
  try {
    const chess = new Chess(puzzle.fen);
    if (setup) {
      const applied = chess.move({ from: setup.from, to: setup.to, promotion: setup.promotion });
      if (!applied) return null;
    }
    return {
      startFen: chess.fen(),
      solve,
      setupHighlight: setup ? { from: setup.from, to: setup.to } : null,
    };
  } catch {
    return null;
  }
}

export function KidPuzzleBoard({
  puzzle,
  onComplete,
  maxWrongAttempts = 3,
}: KidPuzzleBoardProps): JSX.Element | null {
  const resolved = useMemo(() => resolvePuzzle(puzzle), [puzzle]);
  const { playMoveSound, playErrorPing, playSuccessChime } = usePieceSound();

  // boardKey remounts KidChessboard back to startFen after a wrong move.
  const [boardKey, setBoardKey] = useState(0);
  const [solved, setSolved] = useState(false);
  const wrongAttemptsRef = useRef(0);
  const [misses, setMisses] = useState(0);
  const [step, setStep] = useState<KidStep | null>(null);
  // Praise once per habit in a sitting (this board's life), never per move.
  const praisedRef = useRef<Set<KidHabit>>(new Set());

  // Reset per puzzle.
  useEffect(() => {
    wrongAttemptsRef.current = 0;
    setMisses(0);
    setStep(null);
    setSolved(false);
    setBoardKey((k) => k + 1);
  }, [puzzle.id]);

  // Show, then say: the ladder line is spoken when it lands on the board, in
  // Ruth, the default personality (kids non-negotiable 4). The words do not change.
  useEffect(() => {
    if (step?.text) void voiceService.speakKid(step.text, { personality: 'default' });
  }, [step]);

  const highlights = useMemo(() => {
    // Show first: what the line names is lit while it is shown.
    if (step) return step.light.map((square) => ({ square, color: 'rgba(52, 211, 153, 0.55)' }));
    if (!resolved?.setupHighlight) return undefined;
    const { from, to } = resolved.setupHighlight;
    return [
      { square: from, color: 'rgba(250, 204, 21, 0.35)' },
      { square: to, color: 'rgba(250, 204, 21, 0.45)' },
    ];
  }, [resolved, step]);

  const showMe = useCallback((): void => {
    if (!resolved || solved) return;
    setStep(kidShowMe(resolved.startFen, resolved.solve));
    setSolved(true);
    void recordKidPuzzle({ fen: resolved.startFen, solve: resolved.solve, solved: false, misses: wrongAttemptsRef.current, showedMe: true });
    onComplete({ correct: false });
  }, [resolved, solved, onComplete]);

  const handleMove = useCallback(
    (move: MoveResult): void => {
      if (!resolved || solved) return;
      const { solve } = resolved;
      const isCorrect =
        move.from === solve.from &&
        move.to === solve.to &&
        (!solve.promotion || move.promotion === solve.promotion);

      if (isCorrect) {
        captureEvent('kid_puzzle_completed', { correct: true });
        const praise = kidPraise(resolved.startFen, solve, wrongAttemptsRef.current === 0, praisedRef.current);
        if (praise) praisedRef.current.add(praise.habit);
        setStep(praise ? { text: praise.text, light: [] } : null);
        setSolved(true);
        // On the child's own record: unaided = held, after the hint = prompted.
        void recordKidPuzzle({ fen: resolved.startFen, solve, solved: true, misses: wrongAttemptsRef.current, showedMe: false });
        playSuccessChime();
        onComplete({ correct: true });
        return;
      }

      // Wrong — sound, reset the board to the tactic position, let the
      // kid try again. Fail the puzzle after maxWrongAttempts.
      wrongAttemptsRef.current += 1;
      setMisses(wrongAttemptsRef.current);
      // The hint after the FIRST miss: the winning piece lit, its habit asked.
      if (wrongAttemptsRef.current === 1) setStep(kidHint(resolved.startFen, solve));
      playErrorPing();
      setBoardKey((k) => k + 1);
      if (wrongAttemptsRef.current >= maxWrongAttempts) {
        setSolved(true);
        void recordKidPuzzle({ fen: resolved.startFen, solve, solved: false, misses: wrongAttemptsRef.current, showedMe: false });
        onComplete({ correct: false });
      }
    },
    [resolved, solved, onComplete, maxWrongAttempts, playErrorPing, playSuccessChime],
  );

  // Degenerate data (no legal solver move) — surface nothing rather than
  // a broken board; the parent's batch skips past it.
  if (!resolved) return null;

  const kidColor: 'white' | 'black' =
    resolved.startFen.split(' ')[1] === 'w' ? 'white' : 'black';

  return (
    <div className="w-full md:max-w-[420px] mx-auto" data-testid="kid-puzzle-board">
      <KidChessboard
        key={boardKey}
        initialFen={resolved.startFen}
        orientation={kidColor}
        interactive={!solved}
        onMove={(m) => {
          playMoveSound(m.san);
          handleMove(m);
        }}
        annotationHighlights={highlights}
      />
      {step?.text && (
        <p className="mt-3 text-center text-lg font-semibold" data-testid="kid-ladder-line">{step.text}</p>
      )}
      {!solved && misses >= 2 && (
        <button type="button" onClick={showMe} data-testid="kid-show-me"
          className="mt-3 mx-auto block px-5 py-2 rounded-2xl border-2 border-emerald-500/40 bg-emerald-500/10 font-bold">
          Show me
        </button>
      )}
    </div>
  );
}
