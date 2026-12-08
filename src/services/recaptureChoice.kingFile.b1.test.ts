// The recapture is a real decision: gxf3 would open the g-file in front of your king (475QvJRimkI 10.Rxf3).
import { it, expect } from 'vitest';
import { recaptureChoice } from './recaptureChoice';

it('Rxf3, not gxf3, which would open the g-file in front of your king', () => {
  const fen = 'r2qkb1r/pp1n1ppp/2p2n2/4p3/2BPP3/2P2b2/PP4PP/RNB1QRK1 w kq - 0 10';
  expect(recaptureChoice(fen, 'Rxf3', null, true, 28, 'refused')).toBe('Rxf3, not gxf3, which would open the g-file in front of your king.');
});
