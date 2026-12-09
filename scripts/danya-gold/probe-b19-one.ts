// Probe (Builder b19): every fact on one (fen, san) read, filtered by a regex on computer|claim|text.
// Args: <fen> <san> <student w|b> <video> [regex]
import { factsOn } from '../../src/test/danyaFactsOn';
const [fen, san, student, video, re] = process.argv.slice(2);
const rx = re ? new RegExp(re, 'i') : null;
const seen = new Set<string>();
for (const f of factsOn(fen, san, student as 'w' | 'b', { video }) as Array<{ computer: string; text: string; claims?: string[] }>) {
  const line = `${f.computer} [${(f.claims ?? []).join(' ')}] :: ${f.text}`;
  if (seen.has(line) || (rx && !rx.test(line))) continue; seen.add(line);
  console.log(line);
}
