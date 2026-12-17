import { useState, useCallback } from 'react';
import { stockfishEngine } from '../services/stockfishEngine';
import type { MoveResult } from './useChessGame';
import type { BoardAnnotationCommand } from '../types';
import { answerShown, liveMovePrice } from '../services/coachDecider';
import { refuteWrongTry } from '../services/puzzleTeaching';
import { Chess } from 'chess.js';

/** The engine's move said as a player says it (SAN), never raw UCI. */
function uciToSan(fen: string, uci: string): string | null {
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })?.san ?? null;
  } catch { return null; }
}

/** The depth a practice answer is read and priced at. */
const PRACTICE_DEPTH = 16;

interface PracticePositionState {
  fen: string;
  label: string;
}

interface PracticeResult {
  type: 'correct' | 'wrong' | 'reveal';
  message: string;
  bestMoveUci?: string;
}

interface UsePracticePositionReturn {
  practicePosition: PracticePositionState | null;
  practiceAttempts: number;
  handlePracticeMove: (moveResult: MoveResult) => Promise<PracticeResult>;
  exitPractice: () => void;
  setPracticeFromAnnotation: (commands: BoardAnnotationCommand[]) => void;
}

/**
 * Reusable hook for practice position evaluation.
 * Extracted from CoachGamePage — usable by any page that has a board.
 *
 * Accepts moves within 150cp of the best Stockfish move (allows coach-suggested
 * moves that aren't the engine's absolute #1 pick).
 */
export function usePracticePosition(): UsePracticePositionReturn {
  const [practicePosition, setPracticePosition] = useState<PracticePositionState | null>(null);
  const [practiceAttempts, setPracticeAttempts] = useState(0);

  const exitPractice = useCallback(() => {
    setPracticePosition(null);
    setPracticeAttempts(0);
  }, []);

  const setPracticeFromAnnotation = useCallback((commands: BoardAnnotationCommand[]) => {
    for (const cmd of commands) {
      if (cmd.type === 'practice' && cmd.fen) {
        setPracticePosition({ fen: cmd.fen, label: cmd.label ?? 'Practice position' });
        setPracticeAttempts(0);
        return;
      }
      if (cmd.type === 'clear') {
        setPracticePosition(null);
        setPracticeAttempts(0);
      }
    }
  }, []);

  const handlePracticeMove = useCallback(async (moveResult: MoveResult): Promise<PracticeResult> => {
    if (!practicePosition) {
      return { type: 'wrong', message: 'No practice position active.' };
    }

    try {
      // Analyze the position BEFORE the player's move to get the best eval
      const analysisBefore = await stockfishEngine.analyzePosition(practicePosition.fen, PRACTICE_DEPTH);
      const bestMoveUci = analysisBefore.bestMove;
      const playerUci = `${moveResult.from}${moveResult.to}${moveResult.promotion ?? ''}`;

      // Check if player played the exact best move or one of the top lines
      const isExactMatch = playerUci === bestMoveUci;
      const isTopLine = analysisBefore.topLines.some((line) => line.moves[0] === playerUci);

      if (isExactMatch || isTopLine) {
        exitPractice();
        return { type: 'correct', message: 'Correct! Great find! Well done!', bestMoveUci };
      }

      // Player didn't play a top line — price their actual move against the
      // best one in ONE search (#2 root cause 4), never the read before minus a
      // separate read after. An unpriced move is not "correct".
      const price = await liveMovePrice(practicePosition.fen, playerUci, analysisBefore, PRACTICE_DEPTH);
      if (price && price.costCp < 150) {
        exitPractice();
        return { type: 'correct', message: 'Correct! That\'s a strong move! Well done!', bestMoveUci };
      }

      // Move is significantly worse — wrong answer
      const newAttempts = practiceAttempts + 1;
      setPracticeAttempts(newAttempts);

      if (newAttempts >= 3) {
        exitPractice();
        return {
          type: 'reveal',
          message: answerShown(practicePosition.fen, uciToSan(practicePosition.fen, bestMoveUci) ?? bestMoveUci),
          bestMoveUci,
        };
      }

      // THE WHY OF THE TRY (one coach): the puzzle family's one reader, which
      // opens with the why unit — what the try allowed — and never names the
      // answer (the student still has tries left).
      const refuted = await refuteWrongTry({
        fenBefore: practicePosition.fen, wrongSan: moveResult.san,
        analyse: async (fen) => {
          if (fen === practicePosition.fen) { const l = analysisBefore.topLines[0]; return l?.moves.length ? { moves: l.moves, cpWhite: l.evaluation ?? null } : null; }
          const a = await stockfishEngine.analyzePosition(fen, PRACTICE_DEPTH);
          const l = a.topLines[0];
          return l?.moves.length ? { moves: l.moves, cpWhite: l.evaluation ?? null } : null;
        },
      }).catch(() => null);
      const left = `${3 - newAttempts} attempt${3 - newAttempts !== 1 ? 's' : ''} left`;
      return {
        type: 'wrong',
        message: refuted ? `${refuted.text} Try again (${left}).` : `Not quite — try again! (${left})`,
      };
    } catch {
      exitPractice();
      return { type: 'wrong', message: 'That position couldn\'t be analyzed.' };
    }
  }, [practicePosition, practiceAttempts, exitPractice]);

  return {
    practicePosition,
    practiceAttempts,
    handlePracticeMove,
    exitPractice,
    setPracticeFromAnnotation,
  };
}
