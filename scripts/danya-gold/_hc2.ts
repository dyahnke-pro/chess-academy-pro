import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { phaseOfFen } from '../../src/services/boardConcepts';
const rows = readFileSync('audit-reports/mirror/walk--PmStO-m1Eu4.v3.jsonl', 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
let last = '';
for (const r of rows) { const p = phaseOfFen(r.fen); if (p !== last) { console.log(r.ply, p); last = p ?? ''; } }
