// Noise (Builder A, r7): the share of r7's graded (board, move) pairs on which each r7 situationLesson trigger fires
// (no engine needed). Args: <jobs.json>
import { readFileSync } from 'node:fs';
import { situationLessons } from '../../src/services/situationLesson';
const jobs = JSON.parse(readFileSync(process.argv[2], 'utf8')) as Array<{ id: string; pairs: [string, string][] }>;
const pairs = new Set<string>();
for (const j of jobs) for (const [fen, san] of j.pairs) pairs.add(`${fen}|${san}`);
const S = new Set(['join-attack', 'open-centre', 'standoff', 'square-behind-push', 'far-ahead-convert', 'far-ahead-give-back', 'pawn-up-simple']);
const count = new Map<string, number>();
let n = 0;
for (const p of pairs) {
  const [fen, san] = p.split('|');
  const ls = situationLessons(fen, san);
  n += 1;
  const seen = new Set<string>();
  for (const l of ls) {
    if (!S.has(l.id)) continue;
    if (l.id === 'far-ahead-convert' || l.id === 'far-ahead-give-back') seen.add(`${l.id}${l.extraPiece ? ':extraPiece' : ''}${l.lead.includes('(for a pawn)') ? ':pieceForPawn' : ''}`);
    else seen.add(l.id);
  }
  for (const k of seen) count.set(k, (count.get(k) ?? 0) + 1);
}
console.log(`pairs ${n}`);
for (const [k, v] of [...count].sort()) console.log(`${k}: ${v} (${(100 * v / n).toFixed(1)}%)`);
