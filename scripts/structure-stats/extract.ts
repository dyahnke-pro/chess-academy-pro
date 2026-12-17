// THE MASTER GAMES, READ FOR THE POPULATION COUNTS (`structureStats`): every
// game of the model-game sample (public/data/model-games/games, 54,816 master
// games) replayed once; per game, the first ply each named structure / shape
// stands and the pieces two plies later (still standing), the d5 knight sacrifice against
// …e6 by where White's c-pawn stands, the squares the knights reach while each
// structure stands, and the stable material balances.
// usage: npx tsx scripts/structure-stats/extract.ts <out.jsonl>
import { readFileSync, readdirSync, appendFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { structureNamesOn, shapeNamesOn } from '../../src/services/namedStructure';

const out = process.argv[2];
writeFileSync(out, '');
const dir = 'public/data/model-games/games';
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
let n = 0;
const CACHE = new Map<string, { s: string[]; sh: string[] }>();
const t0 = Date.now();
const PIECES = (c: Chess): string[] => { const o: string[] = []; for (const row of c.board()) for (const x of row) if (x && x.type !== 'k') o.push(`${x.color}${x.type.toUpperCase()}@${x.square}`); return o; };
const matKey = (fen: string): string => {
  const m: Record<string, number> = {};
  for (const ch of fen.split(' ')[0]) if ('QRBNqrbn'.includes(ch)) m[ch] = (m[ch] ?? 0) + 1;
  const side = (up: boolean): string => ['q', 'r', 'b', 'n'].map((t) => `${t.toUpperCase()}${m[up ? t.toUpperCase() : t] ?? 0}`).join('');
  return `${side(true)}|${side(false)}`;
};
for (const f of files) {
  const games = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')) as Record<string, { sans: string; result: string; year: number }>;
  for (const [id, g] of Object.entries(games)) {
    const sans = g.sans.split(' ').filter(Boolean);
    const c = new Chess();
    const structs: Record<string, { ply: number; pieces: string[] }> = {};
    const first: Record<string, number> = {};
    const visits: Record<string, Set<string>> = {};
    const shapes: Record<string, number> = {};
    const nd5: Record<string, [number, number]> = {};
    const imb = new Set<string>();
    let lastKey = ''; let run = 0;
    for (let k = 0; k < sans.length; k += 1) {
      const fen = c.fen();
      const ply = k;
      // the d5 knight sacrifice against …e6, White to move
      if (fen.split(' ')[1] === 'w') {
        const at = (sq: string): string => { const p = c.get(sq as never) as { color: string; type: string } | undefined; return p ? `${p.color}${p.type}` : ''; };
        if (at('c3') === 'wn' && !at('d5') && at('e6') === 'bp' && at('d6') === 'bp' && at('e4') === 'wp') {
          const wc = ['c2', 'c3', 'c4', 'c5'].find((s) => at(s) === 'wp') ?? 'none';
          const bc = ['c7', 'c6', 'c5', 'c4'].some((s) => at(s) === 'bp');
          const wd = ['d2', 'd3', 'd4'].some((s) => at(s) === 'wp');
          if (!bc && !wd) {
            const e = nd5[wc] ?? [0, 0];
            e[0] = 1;
            if (sans[k] === 'Nd5' || sans[k] === 'Ncd5' || sans[k] === 'Nd5+' || sans[k] === 'Ncd5+') e[1] = 1;
            nd5[wc] = e;
          }
        }
      }
      if (ply <= 80) {
        // the rules read pawns only: one read per pawn placement
        const pk = fen.split(' ')[0].replace(/\d/g, (d) => '.'.repeat(Number(d))).replace(/[^pP/]/g, '.');
        let hit = CACHE.get(pk);
        if (!hit) { hit = { s: structureNamesOn(fen), sh: shapeNamesOn(fen).map((x) => `${x.name}:${x.kind}:${x.stands}`) }; CACHE.set(pk, hit); }
        // the pieces two plies after the structure forms (the capture that formed
        // it taken back), while it still stands
        for (const s of hit.s) if (first[s] === undefined) first[s] = ply;
        for (const s of hit.s) if (!structs[s] && ply >= first[s] + 2) structs[s] = { ply, pieces: PIECES(c) };
        // the squares the knights reach while the structure stands
        if (hit.s.length > 0) for (const col of ['w', 'b'] as const) for (const sq of c.findPiece({ type: 'n', color: col })) for (const s of hit.s) (visits[s] ??= new Set()).add(`${col}N@${sq}`);
        for (const key of hit.sh) if (shapes[key] === undefined) shapes[key] = ply;
      }
      const mk = matKey(fen);
      if (mk === lastKey) run += 1; else { lastKey = mk; run = 1; }
      if (run === 4) imb.add(mk);
      try { c.move(sans[k]); } catch { break; }
    }
    appendFileSync(out, JSON.stringify({ id: `${f}:${id}`, first: sans[0] ?? null, year: g.year, result: g.result, structs, shapes, nd5, imb: [...imb], visits: Object.fromEntries(Object.entries(visits).map(([k, v]) => [k, [...v]])) }) + '\n');
    n += 1;
    if (n % 2000 === 0) console.log(`${n} games ${(Date.now() - t0) / 1000}s`);
  }
}
console.log('DONE', n);
