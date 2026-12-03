/** DAVID'S REAL HEAT MAP — how many skills are GREEN on his own record.
 *
 *  His hypothesis (2026-12-03): "I feel the silent 25% in learn is from not
 *  speaking on heat map." The decision baseline runs a FRESH profile, so
 *  nothing there is green and the tape cannot test it. This reads his own
 *  drop and counts the states, so the answer is a measurement.
 *
 *  Run: DAVID_HEAT=1 npx vitest run src/services/davidHeatMap.measure.test.ts
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { summariseEvidence } from './capabilityEvidence';
import { holdState } from './holdRate';

const DROP = 'audit-reports/.fixtures/data-drop-david.json';
const RUN = process.env.DAVID_HEAT === '1';

describe.skipIf(!RUN)("david's heat map", () => {
  it('counts every skill state on his record', () => {
    expect(existsSync(DROP), `no drop at ${DROP}`).toBe(true);
    const drop = JSON.parse(readFileSync(DROP, 'utf8'));
    const rows = drop.stores?.capabilityEvidence ?? [];
    const slips = drop.stores?.misconceptionTags ?? [];
    expect(rows.length, 'no capability rows in the drop').toBeGreaterThan(0);

    for (const reading of ['use', 'know'] as const) {
      const profile = summariseEvidence(rows, reading === 'use' ? slips : [], {}, reading);
      const by: Record<string, string[]> = { green: [], short: [], red: [], grey: [] };
      const lines: string[] = [];
      for (const [tag, e] of profile) {
        const st = holdState(e.hold);
        by[st].push(tag);
        lines.push(`${st.padEnd(5)} ${tag.padEnd(34)} posed=${String(e.hold.posed).padStart(2)} held=${String(e.hold.held).padStart(2)} rate=${e.hold.rate === null ? '—' : (100 * e.hold.rate).toFixed(0) + '%'}`);
      }
      // eslint-disable-next-line no-console
      console.log(`\n=== ${reading.toUpperCase()} reading — ${profile.size} skills with any evidence ===`
        + `\ngreen ${by.green.length} | short ${by.short.length} | red ${by.red.length} | grey ${by.grey.length}\n`
        + lines.sort().join('\n')
        + `\nGREEN: ${by.green.join(', ') || '(none)'}`);
    }
  }, 120_000);
});
