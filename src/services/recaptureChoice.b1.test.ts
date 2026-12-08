// The recapture is a real decision (475QvJRimkI 10.Rxf3 / gxf3).
import { it, expect } from 'vitest';
import { recaptureChoice } from './tradeJudgement';
import { renderRecaptureChoice } from './teachingSentence';

const fen = 'r2qkb1r/pp1n1ppp/2p2n2/4p3/2BPP3/2P2b2/PP4PP/RNB1QRK1 w kq - 0 10';
const before = [
  { evaluation: 63, mate: null, moves: ['g2f3', 'e5d4', 'e4e5', 'f6d5'] },
  { evaluation: 35, mate: null, moves: ['f1f3', 'f8d6', 'c4b3', 'e8g8'] },
  { evaluation: -305, mate: null, moves: ['c4f7', 'e8f7', 'f1f3', 'f7g8'] },
];
it('Rxf3 or gxf3: gxf3 doubles the f-pawns and opens the g-file by the king', () => {
  const rc = recaptureChoice(fen, 'Rxf3', before);
  expect(rc).toMatchObject({ square: 'f3', pawnSan: 'gxf3', pieceSan: 'Rxf3', opensFile: 'g', doubledFile: null, nearKing: true });
  expect(renderRecaptureChoice({ mine: true, ...rc! })).toBe('Taking back on f3 is a real decision, not automatic: gxf3 opens the g-file in front of your king, while Rxf3 keeps the pawns whole. The engine rates the two about the same.');
});
it('no choice when the other capture is far worse', () => {
  expect(recaptureChoice(fen, 'Rxf3', [before[1], { evaluation: -200, mate: null, moves: ['g2f3'] }])).toBeNull();
});
