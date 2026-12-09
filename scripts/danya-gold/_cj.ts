import { choiceJudgement } from '../../src/services/engineJudgements';
import { readFileSync } from 'node:fs';
const key = (f: string) => f.split(' ').slice(0, 4).join(' ');
const fen = process.argv[2];
for (const n of ['reads.jsonl']) for (const l of readFileSync(`/home/claude/wt-r1/data/danya-build-benchmark-r7/${n}`, 'utf8').split('\n')) { if (!l) continue; const r = JSON.parse(l); if (key(r.fen) !== key(fen)) continue; console.log(JSON.stringify(choiceJudgement(fen, r.lines.map((x: any) => ({ evaluation: x.cp ?? 0, mate: x.mate, moves: x.uci }))))); }
