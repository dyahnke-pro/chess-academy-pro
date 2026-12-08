// THE HELD-OUT VIDEOS STAY UNSEEN (the lead, 2026-12-08): the composer is
// judged on these eight of his videos, so no computer, fixture, gold row or
// script of the build may name one. The old shipped corpus (danya-teachings,
// voiced-*.json) predates the hold-out and is exempt.
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const HELD_OUT = ['1tbpB-Qrqds', '2cZZQyrF_HU', '3dnTa3IoD9g', '7f2sPY2U204', 'CZC9BI_joNU', 'EfHnGTCO1s4', 'KPFxQ-DpG3E', 'Nl9vUi1_ha0'];
const EXEMPT = (p: string): boolean => /src[\\/]data[\\/]danya-teachings\.json$/.test(p) || /[\\/]voiced-[^\\/]*\.json$/.test(p);

function* files(dir: string): Generator<string> {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) yield* files(p);
    else yield p;
  }
}

describe('held-out videos', () => {
  it('no held-out video id appears in src/ or scripts/danya-gold/', () => {
    const hits: string[] = [];
    for (const root of ['src', 'scripts/danya-gold']) {
      for (const p of files(root)) {
        if (EXEMPT(p) || p.endsWith('danyaHeldOut.gate.test.ts')) continue;
        const t = readFileSync(p, 'utf8');
        for (const id of HELD_OUT) if (t.includes(id)) hits.push(`${p}: ${id}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
