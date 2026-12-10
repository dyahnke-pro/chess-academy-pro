// fixer "else": facts with no idea kind on a board (they crash the Review walk's record lookup).
import { readFileSync } from 'node:fs';
const rows = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Array<{ fen: string; san: string; student: 'w' | 'b' }>;
(async () => {
  const { factsOn } = await import('../../src/test/danyaFactsOn');
  const { IDEA_SKILL } = await import('../../src/services/thoughtComposer');
  for (const r of rows) {
    const all = factsOn(r.fen, r.san, r.student, {});
    for (const f of all) if (!(IDEA_SKILL as Record<string, unknown>)[(f as { idea?: string }).idea ?? '']) console.log('NOIDEA', f.computer, (f as { source?: string }).source, JSON.stringify((f as { idea?: string }).idea), '|', f.text.slice(0, 100));
    console.log('checked', r.san, all.length);
  }
})();
