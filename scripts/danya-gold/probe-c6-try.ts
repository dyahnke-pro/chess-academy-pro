// Direct read of tryLines on one board with the bench reads (+ the played move's after-line).
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { tryLines } from '../../src/services/tryLines';
const DIR = process.env.DANYA_FACTS_DIR!;
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
const reads = new Map<string, any[]>();
for (const l of readFileSync(`${DIR}/reads.jsonl`, 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); reads.set(key(r.fen), r.lines); } catch { /* */ } }
const [fen, san] = [process.argv[2], process.argv[3]];
const c = new Chess(fen); const m = c.move(san); const after = c.fen();
const toW = (x: any) => ({ evaluation: x.cp ?? 0, mate: x.mate, moves: x.uci, earlier: null });
const before = (reads.get(key(fen)) ?? []).map(toW);
const aft = (reads.get(key(after)) ?? []);
console.log('before', before.map((r) => r.moves.slice(0, 4).join(' ') + ' ' + r.evaluation));
console.log('after', aft.map((r: any) => r.uci.slice(0, 6).join(' ') + ' ' + r.cp));
const all = [...before.filter((r) => r.moves[0] !== m.from + m.to), ...(aft[0] ? [{ evaluation: aft[0].cp, mate: aft[0].mate, moves: [m.from + m.to, ...aft[0].uci], earlier: null }] : [])];
for (const t of tryLines({ fen, reads: all, rating: 1500, played: san })) if (t.uci === m.from + m.to) console.log(t.claim.kind, JSON.stringify(t.claim).slice(0, 200));
