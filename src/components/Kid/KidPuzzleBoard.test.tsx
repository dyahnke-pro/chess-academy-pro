// The kid puzzle board's ladder is SAID, in Ruth (kids non-negotiable 4), and
// lands on the child's own record (PLAN-KIDS-PERSONA). Before this build the
// ladder line was only printed, and the kid puzzles recorded nothing.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '../../test/utils';
import { KidPuzzleBoard } from './KidPuzzleBoard';
import { db } from '../../db/schema';
import { buildMoveResult, buildPuzzleRecord } from '../../test/factories';
import type { MoveResult } from '../../hooks/useChessGame';
import { KID_PROFILE_ID } from '../../services/recordProfile';

let onMove: ((m: MoveResult) => void) | undefined;
vi.mock('../Chessboard/KidChessboard', () => ({
  KidChessboard: ({ onMove: cb }: { onMove?: (m: MoveResult) => void }) => { onMove = cb; return <div data-testid="kid-board" />; },
}));
const { speakKid } = vi.hoisted(() => ({ speakKid: vi.fn().mockResolvedValue(undefined) }));
vi.mock('../../services/voiceService', async () => {
  const { buildVoiceServiceMock } = await import('../../test/mocks/voice-service');
  return { voiceService: buildVoiceServiceMock({ speakKid }) };
});
vi.mock('../../hooks/usePieceSound', () => ({ usePieceSound: () => ({ playMoveSound: vi.fn(), playErrorPing: vi.fn(), playSuccessChime: vi.fn() }) }));

// 1.e4 e5 2.Nf3 Nc6 3.Bc4 Nd4 — nothing guards e5: White to take the free pawn.
// (1.e4 d5 exd5 is a trade, …Qxd5 — not "for free", comb 15.)
const FEN = 'r1bqkbnr/pppp1ppp/8/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

describe('KidPuzzleBoard — the ladder said and recorded', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    speakKid.mockClear();
  });

  it('a miss speaks the hint in Ruth; Show me speaks the move and files a miss on the child\'s profile', async () => {
    const puzzle = buildPuzzleRecord({ id: 'kp1', fen: FEN, moves: 'f3e5' });
    render(<KidPuzzleBoard puzzle={puzzle} onComplete={vi.fn()} />);
    await act(async () => { onMove?.(buildMoveResult({ san: 'a3', from: 'a2', to: 'a3' })); });
    await waitFor(() => expect(speakKid).toHaveBeenCalledWith('Can I take something and lose nothing back?', { personality: 'default' }));
    await act(async () => { onMove?.(buildMoveResult({ san: 'a3', from: 'a2', to: 'a3' })); });
    fireEvent.click(await screen.findByTestId('kid-show-me'));
    await waitFor(() => expect(speakKid).toHaveBeenLastCalledWith('Your knight takes the pawn.', { personality: 'default' }));
    await waitFor(async () => {
      const rows = await db.capabilityEvidence.toArray();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ profileId: KID_PROFILE_ID, outcome: 'broken', prompted: false, tag: 'missed-your-free-piece' });
    });
  });
});
