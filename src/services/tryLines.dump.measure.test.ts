// Dump every try line on the try-gold boards (offline inspection only).
// Run: TRY_DUMP=1 npx vitest run src/services/tryLines.dump.measure.test.ts
import { describe, it } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { tryLines } from './tryLines';
import { renderTryLine } from './teachingSentence';
import type { WeighRead } from './weighedMoves';

describe.skipIf(process.env.TRY_DUMP !== '1')('try dump', () => {
  it('dumps', () => {
    const R = JSON.parse(readFileSync('src/test/fixtures/try-gold-reads.json', 'utf8')) as Record<string, WeighRead[]>;
    const out: Record<string, string[]> = {};
    for (const [fen, reads] of Object.entries(R)) {
      const student = fen.split(' ')[1] as 'w' | 'b';
      out[fen] = tryLines({ fen, reads, rating: 1500, played: null }).map((t) => `[${t.claim.kind}] ${renderTryLine(t, student, 0)}`);
    }
    writeFileSync('/tmp/trywork/dump.json', JSON.stringify(out, null, 1));
  }, 600_000);
});
