#!/usr/bin/env node
// FIT THE DECIDER'S PREFERENCE ON WHAT DANYA ACTUALLY TEACHES (David 2026-12-03:
// "Can you make the decider favor the things that Danya says?").
//
// Reads his hand-tagged per-move ideas (the `ideas/<videoId>.json` set from his
// speedrun notes — REFERENCE DATA, never spoken: CLAUDE.md's plagiarism guard)
// and our own said-facts from the bench dumps, rolls both into ONE family
// vocabulary, and emits the log-ratio prior per idea kind.
//
// Only the DERIVED STATISTIC is committed (`src/data/danya-idea-prior.json`) —
// a number per idea kind. His sentences never enter the repo.
//
//   node scripts/bench/fit-danya-prior.mjs <ideas-dir> <bench-dump-dir> [--write]
//
// MEASURED 2026-12-03 over 18,368 of his ideas (320 videos) against 2,836 of our
// said facts (nine Sicilian speedruns): we over-say plans 2.5x, structure 2.6x
// and development 2.4x; we under-say his method 0.4x (and what we do say there is
// candidate moves, not how to think), opening theory 0.4x, trades 0.5x. 40.7% of
// our said facts are the BOARD read, where his piece-placement plus structure is
// 13.5% of his teaching.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** HIS tagged kinds → the one family vocabulary. */
const HIS_FAMILY = {
  tactic: 'tactics', 'opening-theory': 'theory', 'move-order': 'theory', plan: 'plans',
  'piece-placement': 'placement', 'pawn-structure': 'structure', structure: 'structure',
  'thinking-habit': 'method', 'calculation-method': 'method', 'rule-of-thumb': 'method',
  'practical-psychology': 'method', 'time-management': 'method',
  'opening-principle': 'principles', 'king-safety': 'king', 'endgame-technique': 'endgame',
  conversion: 'endgame', 'trade-decision': 'trades', 'threat-defence': 'defence',
  prophylaxis: 'defence',
};

/** OUR `IdeaKind`s → the same families. A kind absent here is reported, never
 *  silently given a prior of 0. */
const OUR_FAMILY = {
  tactic: 'tactics', threat: 'tactics', pressure: 'tactics', 'win-material': 'tactics',
  mate: 'tactics', check: 'tactics', 'set-up': 'tactics',
  theory: 'theory', order: 'theory',
  plan: 'plans', eval: 'plans', prepare: 'plans',
  outpost: 'placement', route: 'placement', file: 'placement', diagonal: 'placement', space: 'placement',
  structure: 'structure', weakness: 'structure', 'passed-pawn': 'structure',
  choice: 'method',
  develop: 'principles', center: 'principles', tempo: 'principles',
  castle: 'king', 'king-safety': 'king', 'attack-king': 'king',
  promote: 'endgame', 'king-activity': 'endgame',
  trade: 'trades', recapture: 'trades',
  guard: 'defence', rescue: 'defence', prevent: 'defence', unpin: 'defence',
};

const share = (counts) => {
  const t = Object.values(counts).reduce((s, v) => s + v, 0);
  return Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, v / t]));
};

function hisShares(dir) {
  const fam = {}; const unmapped = {};
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) continue;
    let j; try { j = JSON.parse(readFileSync(join(dir, f), 'utf8')); } catch { continue; }
    for (const i of j.ideas ?? []) {
      const k = HIS_FAMILY[i.kind];
      if (!k) { unmapped[i.kind] = (unmapped[i.kind] ?? 0) + 1; continue; }
      fam[k] = (fam[k] ?? 0) + 1;
    }
  }
  return { shares: share(fam), counts: fam, unmapped };
}

function ourShares(dir) {
  const fam = {}; const byKind = {}; const unmapped = {};
  for (const f of readdirSync(dir)) {
    if (!f.startsWith('dump-') || !f.endsWith('.jsonl')) continue;
    for (const line of readFileSync(join(dir, f), 'utf8').trim().split('\n')) {
      let r; try { r = JSON.parse(line); } catch { continue; }
      for (const k of r.composer?.kept ?? []) {
        byKind[k.idea] = (byKind[k.idea] ?? 0) + 1;
        const g = OUR_FAMILY[k.idea];
        if (!g) { unmapped[k.idea] = (unmapped[k.idea] ?? 0) + 1; continue; }
        fam[g] = (fam[g] ?? 0) + 1;
      }
    }
  }
  return { shares: share(fam), counts: fam, byKind, unmapped };
}

const [ideasDir, dumpDir] = process.argv.slice(2);
if (!ideasDir || !dumpDir) { console.error('usage: fit-danya-prior.mjs <ideas-dir> <bench-dump-dir> [--write]'); process.exit(2); }
const his = hisShares(ideasDir);
const ours = ourShares(dumpDir);

// THE PRIOR IS A LOG-RATIO, CLAMPED. A family he says twice as often as we do
// earns +ln(2); one we say twice as often earns -ln(2). Clamped to ±1.0 so no
// single family can dominate the stakes, which still decide (G4.5.15 step 5).
const CLAMP = 1.0;
const prior = {}; const rows = [];
for (const fam of new Set([...Object.keys(his.shares), ...Object.keys(ours.shares)])) {
  const h = his.shares[fam] ?? 0;
  const o = ours.shares[fam] ?? 0;
  // An unsaid family gets his share as pure upside; an unsaid-by-him family is damped.
  const raw = Math.log((h + 0.005) / (o + 0.005));
  const p = Math.max(-CLAMP, Math.min(CLAMP, raw));
  rows.push({ fam, his: h, ours: o, prior: p });
  for (const [kind, g] of Object.entries(OUR_FAMILY)) if (g === fam) prior[kind] = Number(p.toFixed(3));
}
rows.sort((a, b) => b.his - a.his);
console.log('family'.padEnd(12) + 'HIS'.padStart(8) + 'OURS'.padStart(8) + 'PRIOR'.padStart(8));
for (const r of rows) console.log(r.fam.padEnd(12) + (r.his * 100).toFixed(1).padStart(7) + '%' + (r.ours * 100).toFixed(1).padStart(7) + '%' + r.prior.toFixed(3).padStart(8));
console.log('\nhis ideas:', Object.values(his.counts).reduce((s, v) => s + v, 0), '| our said facts:', Object.values(ours.counts).reduce((s, v) => s + v, 0));
if (Object.keys(his.unmapped).length) console.log('his kinds with no family (reported, never given a prior):', his.unmapped);
if (Object.keys(ours.unmapped).length) console.log('OUR said ideas with no family — FIX THE TABLE:', ours.unmapped);

if (process.argv.includes('--write')) {
  const out = {
    about: 'The decider\'s preference, FITTED on what Danya actually teaches (David 2026-12-03: "Can you make the decider favor the things that Danya says?"). One number per IdeaKind: ln(his share / our said share) at family grain, clamped to +-1.0 so the computed stakes still decide (G4.5.15 step 5). Regenerate with scripts/bench/fit-danya-prior.mjs. Only this derived statistic is committed; his sentences are reference data and never enter the repo (CLAUDE.md plagiarism guard).',
    fitted: '2026-12-03',
    hisIdeas: Object.values(his.counts).reduce((s, v) => s + v, 0),
    ourSaidFacts: Object.values(ours.counts).reduce((s, v) => s + v, 0),
    families: Object.fromEntries(rows.map((r) => [r.fam, { his: Number((r.his * 100).toFixed(2)), ours: Number((r.ours * 100).toFixed(2)), prior: Number(r.prior.toFixed(3)) }])),
    ideaPrior: prior,
  };
  writeFileSync('src/data/danya-idea-prior.json', `${JSON.stringify(out, null, 1)}\n`);
  console.log('\nwrote src/data/danya-idea-prior.json');
}
