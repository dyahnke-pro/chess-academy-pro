// fixer "else": print what Review says (and optionally what is computed) on a board.
// Usage: tsx else-probe.ts <rowsJson>   rows: [{fen,san,student,video,grep?,all?}]
import { readFileSync } from 'node:fs';
const rows = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Array<{ id?: string; fen: string; san: string; student: 'w' | 'b'; video?: string; grep?: string; all?: boolean }>;
(async () => {
  if (process.env.DANYA_IDEA_TRAP) { const tc = await import('../../src/services/thoughtComposer'); Object.setPrototypeOf(tc.IDEA_SKILL, new Proxy({}, { get(_t, k) { if (typeof k === 'string') console.error('UNKNOWN IDEA', JSON.stringify(k)); return { student: null, opponent: null }; } })); }
  const { spokenOn, factsOn } = await import('../../src/test/danyaFactsOn');
  for (const r of rows) {
    const re = r.grep ? new RegExp(r.grep, 'i') : null;
    console.log('=====', r.id ?? '', r.san, r.fen);
    if (r.all) {
      const all = factsOn(r.fen, r.san, r.student, { video: r.video || null });
      for (const f of all) if (!re || re.test(f.text) || re.test(f.computer)) console.log('  C', f.computer, '|', f.text);
    }
    const s = spokenOn(r.fen, r.san, r.student, { video: r.video || null });
    console.log('--- review said', s.review.length);
    for (const f of s.review) if (!re || re.test(f.text) || re.test(f.computer)) console.log('  R', f.computer, '|', f.text);
  }
})();
