/**
 * 🔒 A FAMILY'S SUB-LINES ARE "<name>: <sub>" (2026-12-06). The drill asked
 * only for "<name>, <sub>" children off the walkthrough's deep spine, so no
 * family had a drill: an App Store user's Italian Game drill failed with "no
 * database material". These pin the family read and its legality.
 */
import { describe, it, expect } from 'vitest';
import { Chess } from 'chess.js';
import { findSiblingExtensionBranches, shortestSameNamePgn } from './openingDetectionService';

function familyBranches(name: string): { ref: string; sans: string[]; lines: string[][] } {
  const ref = shortestSameNamePgn(name) ?? '';
  let b = findSiblingExtensionBranches(name, ref);
  if (b.length === 0) b = findSiblingExtensionBranches(name, ref, ': ');
  return { ref, sans: b.map((x) => x.san), lines: b.map((x) => [...ref.split(' '), x.san, ...x.extensionMoves]) };
}

describe('a family drills its colon sub-lines', () => {
  it.each(['Italian Game', 'Vienna Game', 'Sicilian Defense', 'Caro-Kann Defense', 'French Defense', 'Ruy Lopez'])(
    '%s has drill lines, every one legal from the family\'s own position',
    (name) => {
      const { lines } = familyBranches(name);
      expect(lines.length).toBeGreaterThan(1);
      for (const line of lines) {
        const c = new Chess();
        for (const m of line) expect(() => c.move(m), `${name}: ${line.join(' ')}`).not.toThrow();
      }
    },
  );

  it('the Italian Game branches from Bc4 into its named defences', () => {
    const { ref, sans } = familyBranches('Italian Game');
    expect(ref).toBe('e4 e5 Nf3 Nc6 Bc4');
    expect(sans).toEqual(expect.arrayContaining(['Bc5', 'Nf6']));
  });

  it('the fork picker\'s default read is unchanged: a family has no comma children', () => {
    expect(findSiblingExtensionBranches('Sicilian Defense', 'e4 c5')).toEqual([]);
  });
});
