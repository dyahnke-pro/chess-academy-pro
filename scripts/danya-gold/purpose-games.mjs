// Rebuild each gold game's move list from the lesson notes and the video's
// beats (the board after ply p), searching up to three plies across a gap, so
// a spec entry can name a move by ply and carry its history. Offline helper.
import fs from 'node:fs';
import { Chess } from 'chess.js';
const place = (f) => f.split(' ')[0];
function search(fen, target, depth) {
  if (depth === 0) return place(fen) === target ? [] : null;
  const c = new Chess(fen);
  for (const m of c.moves()) { const d = new Chess(fen); d.move(m); const r = search(d.fen(), target, depth - 1); if (r) return [m, ...r]; }
  return null;
}
export function gamePath(video) {
  const inp = JSON.parse(fs.readFileSync(`/tmp/tgold/input/${video}.json`, 'utf8'));
  const after = new Map(); // ply -> placement of the board after that ply
  for (const m of inp.moments) if (!after.has(m.ply)) after.set(m.ply, place(m.fen));
  for (const n of inp.notes) after.set(Number(n.id.split('-').pop()) - 1, place(n.fenBefore));
  const c = new Chess(); const sans = [];
  for (;;) {
    const p = sans.length;
    const q = [...after.keys()].filter((k) => k > p && k - p <= 3).sort((a, b) => a - b);
    let path = null;
    for (const k of q) { path = search(c.fen(), after.get(k), k - p); if (path) break; }
    if (!path) break;
    for (const m of path) { c.move(m); sans.push(m); }
  }
  return sans;
}
if (process.argv[2]) console.log(gamePath(process.argv[2]).join(' '));
