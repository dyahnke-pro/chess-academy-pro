import { describe, it, expect } from 'vitest';
import { statusBandChange } from './statusBand';

describe('statusBandChange', () => {
  it('a small swing across a line is not news (his Alapin, +3.00 → +2.73)', () => {
    expect(statusBandChange(273, 300)).toBe('');
  });
  it('down from winning to better never says the edge is gone', () => {
    const t = statusBandChange(150, 400);
    expect(t).not.toMatch(/level/);
    expect(t).toMatch(/still better/);
  });
  it('down to level says level', () => {
    expect(statusBandChange(0, 200)).toMatch(/level again/);
  });
});
