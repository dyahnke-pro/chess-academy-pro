// Noise (Builder b19 r6): how often each choice judgement fires on the 609 bench boards.
import { choiceJudgement } from '../../src/services/engineJudgements';
import { readFileSync } from 'node:fs';
const n: Record<string, number> = {}; let tot = 0;
for (const l of readFileSync(process.env.READS ?? '/home/claude/wt-r1/data/danya-build-benchmark-r7/reads.jsonl', 'utf8').split('\n')) { if (!l) continue; const r = JSON.parse(l); tot++; const j = choiceJudgement(r.fen, r.lines.filter((x: any) => x.uci.length).map((x: any) => ({ evaluation: x.cp ?? 0, mate: x.mate, moves: x.uci }))); if (j && j.kind === 'choice') n[j.verdict] = (n[j.verdict] ?? 0) + 1; }
console.log(tot, n);
