// Builds src/data/danya-idea-types.json: his idea types, one table, from the
// built fire rows (status unset, a real computer, a claim) of every
// scripts/danya-gold/fires*.json — computer → the claim shapes it says.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { ideaShape } from '../../src/services/danyaIdeas';
const dir = 'scripts/danya-gold';
const out: Record<string, Set<string>> = {};
for (const f of readdirSync(dir).filter((x) => /^fires.*\.json$/.test(x)).sort()) {
  let d: unknown;
  try { d = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')); } catch { continue; }
  const rows = (Array.isArray(d) ? d : (d as { rows?: unknown[] }).rows ?? []) as Array<Record<string, unknown>>;
  for (const r of rows) {
    const c = r.computer; const claim = r.claim;
    if (r.status != null || typeof c !== 'string' || typeof claim !== 'string' || c === '-' || c.startsWith('(')) continue;
    const s = ideaShape(claim);
    if (s.replace(/\b[mpsn]\b/g, '').trim().length < 3) continue;
    (out[c] ??= new Set()).add(s);
  }
}
const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, [...out[k]].sort()]));
writeFileSync('src/data/danya-idea-types.json', JSON.stringify(sorted, null, 1) + '\n');
console.log(Object.keys(sorted).length, 'computers,', Object.values(sorted).reduce((n, v) => n + v.length, 0), 'shapes');
