import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Browser code has no `process`. A bare `process.env` read throws
// "process is not defined" in the app: on 2026-12-17 two debug lines did that
// on every Review ply and every chat answer (thoughtComposer, tryLines), and
// every unit test stayed green because vitest runs in Node. A read is allowed
// only behind a `typeof process` guard, in a comment, or in test-only files.
const TEST_ONLY = /(\.test\.|\.measure\.|\/test\/|\/data\/grounding\/)/;

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !TEST_ONLY.test(p)) out.push(p);
  }
  return out;
}

describe('no bare process.env in browser code', () => {
  it('every process.env read in src is guarded or in a comment', () => {
    const offenders: string[] = [];
    for (const file of walk('src', [])) {
      readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
        const code = line.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, '');
        if (!/process\.env/.test(code)) return;
        if (/typeof process/.test(code)) return;
        const prev = readFileSync(file, 'utf8').split('\n')[i - 1] ?? '';
        if (/typeof process/.test(prev)) return;
        offenders.push(`${file}:${i + 1}`);
      });
    }
    expect(offenders).toEqual([]);
  });
});
