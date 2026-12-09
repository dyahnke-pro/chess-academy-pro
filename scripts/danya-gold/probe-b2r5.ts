import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { factsOn } from '../../src/test/danyaFactsOn';
const gaps = JSON.parse(readFileSync('scripts/danya-gold/gaps-r5-board.json', 'utf8')) as any[];
const seats = JSON.parse(readFileSync('data/danya-build-benchmark-r5/seats.json', 'utf8'));
const only = process.env.IDS ? new Set(process.env.IDS.split(',')) : null;
const out: any[] = [];
const [SI, SN] = (process.env.SHARD ?? '0/1').split('/').map(Number);
const cache = new Map<string, string[]>();
let gi = -1;
for (const g of gaps) {
  if (only && !only.has(g.id)) continue;
  gi += 1;
  if (gi % SN !== SI) continue;
  const v = g.id.split('#')[0]; const n = +g.id.split('#')[1];
  const gold = (JSON.parse(readFileSync(`data/danya-gold-r5/${v}.json`, 'utf8')).ideas as any[])[n];
  const legal = (fen: string, m: string) => { try { new Chess(fen).move(m); return true; } catch { return false; } };
  const rows: any = { id: g.id, kind: g.kind, idea: g.idea, offBoard: g.offBoard, fen: g.fen, goldIdeaMatch: gold?.idea === g.idea, moves: gold?.moves, squares: gold?.squares, pieces: gold?.pieces, about: gold?.about, register: gold?.register, pairs: [] };
  rows.movesOnGold = (gold?.moves ?? []).map((m: string) => `${m}:${legal(g.fen, m) ? 'Y' : 'n'}`).join(' ');
  for (const [rf, san] of g.pairs) {
    rows.movesOnRead = (gold?.moves ?? []).map((m: string) => `${m}:${legal(rf, m) ? 'Y' : 'n'}`).join(' ');
    let facts: any[] = [];
    const ck = `${rf}|${san}`;
    if (cache.has(ck)) facts = cache.get(ck)!; else try { facts = factsOn(rf, san, seats[v]).map((f: any) => `${f.computer}: ${f.text}`); } catch (e) { facts = ['ERR ' + String(e).slice(0, 200)]; }
    cache.set(ck, facts);
    rows.pairs.push({ readFen: rf, san, facts: [...new Set(facts)] });
  }
  out.push(rows);
  console.error(g.id);
  writeFileSync(process.env.OUT ?? '/tmp/b2r5/probe.json', JSON.stringify(out, null, 1));
}
