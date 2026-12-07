// THE PROOF CENSUS (WO-WHY-01, 2026-12-05): on one game, every fact the move's
// fact set makes, by computer, with the kind of reason it carries — a line, a
// count, squares that only restate the claim, or none. Off by default:
// PROOF_FILE=<game.json> npx vitest run src/services/proofCensus.measure.test.ts
import { it } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { replayPlies, linesOf, type ReplayGame } from '../test/replayGame';
import { moveThoughtFacts } from './moveThoughtFacts';
import { isProof } from './proof';

const FILE = process.env.PROOF_FILE;
it.skipIf(!FILE)('every fact and the reason it carries', async () => {
  const { setOpeningIdentity } = await import('./openingIdentity');
  const { setOpeningPositions } = await import('./openingPositions');
  setOpeningIdentity(JSON.parse(readFileSync('public/data/opening-identity.json', 'utf8')));
  setOpeningPositions(JSON.parse(readFileSync('public/data/opening-positions.json', 'utf8')) as Record<string, [string, number]>);
  const g = JSON.parse(readFileSync(FILE as string, 'utf8')) as ReplayGame & { id: string };
  const rows: Array<{ ply: number; san: string; computer: string; source: string; idea: string; proof: string; text: string; proofText: string }> = [];
  for (const p of replayPlies(g)) {
    const facts = moveThoughtFacts({
      studentRating: 400, register: 'review', soundPlies: null, unpricedCredit: 'refused', moveReads: false, poolDepth: false,
      namesPlayedMove: true, plainThreatsSeen: false, story: true, theory: true, tense: 'now',
      fenBefore: p.fenBefore, san: p.san, moverIsStudent: p.own, prev: p.prev, line: p.line, history: p.history, theirLast: p.theirLast, phrases: null,
      reads: { before: linesOf(p.before), after: linesOf(p.after), passBefore: [], passAfter: [] }, costCp: p.costCp,
    });
    for (const f of facts) {
      const pr = f.proof;
      let kind: string;
      if (!isProof(pr)) kind = `none:${(pr as { none: string } | null)?.none ?? 'missing'}`;
      else if (pr.kind === 'squares' && (pr.full.trim() === f.text.trim() || f.text.includes(pr.short.trim()))) kind = 'self';
      else kind = pr.kind;
      rows.push({ ply: p.ply, san: p.san, computer: f.computer, source: f.source, idea: f.idea, proof: kind, text: f.text, proofText: isProof(pr) ? pr.full : '' });
    }
  }
  mkdirSync('audit-reports', { recursive: true });
  writeFileSync(`audit-reports/proof-census-${g.id}.json`, JSON.stringify(rows, null, 1));
}, 1_800_000);
