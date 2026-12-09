// Probe (Builder b19): factsOn on many (tag, fen, san, student, video) reads, filtered by a regex.
// Args: <cases.json> <regex>
import { readFileSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const cases = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Array<[string, string, string, 'w' | 'b', string?]>;
const rx = new RegExp(process.argv[3] ?? '.', 'i');
for (const [tag, fen, san, st, video] of cases) {
  console.log(`\n${tag}: ${san}`);
  const seen = new Set<string>();
  for (const f of factsOn(fen, san, st, { video: video ?? null }) as Array<{ computer: string; text: string; claims?: string[] }>) {
    const line = `${f.computer} [${(f.claims ?? []).slice(-1).join(' ')}] :: ${f.text}`;
    if (seen.has(line) || !rx.test(line)) continue; seen.add(line);
    console.log('  ', line);
  }
}
