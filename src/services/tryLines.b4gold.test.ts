// HIS TRIES FIRE ON HIS OWN BOARDS (Danya gold r1, builder 4): each try is
// read on the board it is weighed on, from the bench's stored engine reads
// (tryLines.b4gold.reads.json — the fan / board reads of those boards), and
// said as "if …" with the line played out.
import { agreeing } from '../test/agreeingRead';
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { tryLines, type TryLine } from './tryLines';
import { renderTryLine } from './teachingSentence';
import type { WeighRead } from './weighedMoves';

const FX = JSON.parse(readFileSync('src/services/tryLines.b4gold.reads.json', 'utf8')) as Record<string, { fen: string; reads: WeighRead[] }>;
function said(id: string, student: 'w' | 'b', played: string | null = null): Array<TryLine & { text: string }> {
  const { fen, reads } = FX[id];
  return tryLines({ fen, reads, rating: 2000, played, confirm: agreeing(reads) }).map((t) => ({ ...t, text: renderTryLine(t, student, 0) }));
}

describe('his tries on his gold boards', () => {
  it('475QvJRimkI#143: after …Qb6 there is time for b4 (no serious threat)', () => {
    const t = said('143', 'w').find((x) => x.claim.kind === 'no-threat' && x.name === '…Qb6');
    expect(t?.text).toBe('If …Qb6, it hits your pawn on b2 but threatens nothing serious, so you have time for b4.');
    expect(t?.candidateWhy).toBeDefined();
  });
  it('475QvJRimkI#197: …Kc7 and …Nc5 in the top lines, nothing won: Black holds', () => {
    const t = said('197', 'w').find((x) => x.claim.kind === 'setup-holds');
    expect(t?.text).toBe('If they play …Kc7 and …Nc5, they hold: none of the best lines wins anything.');
  });
  it('475QvJRimkI#203: Qxh7 keeps White clearly better beside Qe6 — viable, not a step down', () => {
    const t = said('203', 'w', 'Qe6').find((x) => x.claim.kind === 'verdict' && x.name === 'Qxh7');
    expect(t?.claim).toMatchObject({ band: 'viable' });
    expect(t?.text).toBe('Qxh7 is a viable alternative to Qe6, about a pawn less, and you stay clearly better.');
  });
  it('6si_sctYAS0#130: …Nd8 guards e6, then c3 comes', () => {
    const t = said('130', 'w').find((x) => x.claim.kind === 'new-guard' && x.name === '…Nd8');
    expect(t?.text).toMatch(/^…Nd8 guards their pawn on e6, which nothing guarded before; then c3/);
  });
  it('26ZXZEiudhA#93: had …f6 come at move 18, e6 is loose but not won at once', () => {
    const t = said('93', 'w', 'f6').find((x) => x.claim.kind === 'loose-holds');
    expect(t?.text).toBe('If …f6, their pawn on e6 has no pawn left to guard it, but nothing wins it at once: Qe2 comes instead.');
  });
  it('no-threat stays quiet when the try wins a piece', () => {
    // the same board, a try that really threatens: nothing labelled no-threat on a capture
    expect(said('143', 'w').every((x) => x.claim.kind !== 'no-threat' || !/x/.test(x.name))).toBe(true);
  });
});
