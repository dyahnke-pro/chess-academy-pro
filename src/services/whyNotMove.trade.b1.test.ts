// A capture taken back is a trade, not a piece dropped (1671V8LrEwk 8…Nxc3 bxc3).
import { it, expect } from 'vitest';
import { whyNotMove } from './whyNotMove';

it('…Nxc3 bxc3 is an even trade: no "drops your knight"', () => {
  const fen = 'r1bqk2r/pppp1ppp/2n5/8/1bBPn3/2N2N2/PP1B1PPP/R2QK2R b KQkq - 1 8';
  const L = (cp: number, ucis: string) => ({ evaluation: cp, mate: null, moves: ucis.split(' ') });
  const reads = [
    L(-132, 'e4d2 d1d2 e8g8 d4d5 f8e8 c4e2 c6e5 e1g1'),
    L(-112, 'b4c3 d2c3 d7d5 c4b5 d8f6 b5c6 f6c6 e1g1'),
    L(-85, 'e8g8 c3e4 d7d5 d2b4 c6b4 e1g1 d5c4 f3e5'),
    L(-51, 'e4c3 b2c3 d7d5 c4d3 b4d6 e1g1 e8g8 f3g5'),
    L(-7, 'd7d5 c4d5 e4c3 d5c6 b7c6 b2c3 b4d6 d1a4'),
  ];
  const out = whyNotMove({ fen, student: 'b', rating: 1500, reads, played: 'Nxc3', priorMove: null });
  expect(out.some((w) => w.reason.kind === 'hangs')).toBe(false);
});

it('every try carries why it is weighed; a move with no reason is not a candidate', async () => {
  const { candidateWhyOf } = await import('./whyNotMove');
  expect(candidateWhyOf({ captured: undefined, san: 'Nc3' }, 'engine', 10)).toBe('equal');
  expect(candidateWhyOf({ captured: 'p', san: 'Bxf7+' }, 'forcing', 300)).toBe('tempting');
  expect(candidateWhyOf({ captured: undefined, san: 'Qb3' }, 'target', 90)).toBe('tempting');
  expect(candidateWhyOf({ captured: undefined, san: 'a3' }, 'engine', 60)).toBe('close');
  expect(candidateWhyOf({ captured: undefined, san: 'h3' }, 'eye', 120)).toBe('natural');
  expect(candidateWhyOf({ captured: undefined, san: 'h3' }, undefined, 120)).toBeNull();
});
