import { readFileSync } from 'node:fs';
import { pushStopped } from '../src/services/pushStopped';
const reads = new Map<string, any>();
for (const d of ['r4']) for (const l of readFileSync(`data/danya-build-benchmark-${d}/reads.jsonl`, 'utf8').split('\n')) if (l) { const j = JSON.parse(l); reads.set(j.fen.split(' ').slice(0, 4).join(' '), j); }
const lines = (fen: string) => (reads.get(fen.split(' ').slice(0, 4).join(' '))?.lines ?? []).map((x: any) => ({ moves: x.uci, evaluation: x.cp, mate: x.mate }));
for (const [f, s] of [['rnbqk1nr/pp2ppbp/2pp2p1/8/3PP3/2N1B3/PPP2PPP/R2QKBNR w KQkq - 0 5','a4'],['r2q1rk1/pppbppbp/1n1p1np1/3P4/2P5/5NP1/PP1NPPBP/1RBQ1RK1 b - - 4 9','a5']]) console.log(s, pushStopped(f, s, lines(f), []));
