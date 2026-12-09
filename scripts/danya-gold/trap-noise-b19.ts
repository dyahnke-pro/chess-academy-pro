// Noise (Builder b19 r6): how many bench boards the trapped-piece read finds anything on.
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { trappedOn } from '../../src/services/tryLines';
let tot = 0, hit = 0;
for (const l of readFileSync('/home/claude/wt-r1/data/danya-build-benchmark-r7/reads.jsonl', 'utf8').split('\n')) { if (!l) continue; tot++; const r = JSON.parse(l); if (trappedOn(new Chess(r.fen)).length) { hit++; if (hit <= 5) console.log(r.fen, JSON.stringify(trappedOn(new Chess(r.fen)))); } }
console.log(hit, '/', tot);
