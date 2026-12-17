// THE TRY-PRICE TRUTH CHECK (coordinator 2026-12-17): every try price SPOKEN in a
// recorded walk ("…e5 is a clear step down from …Rad8", "Nothing else comes close to
// Qg5: Rxd6 … about two pawns worse", "In theory …Rad8 and …Bc6 come to the same")
// re-read at depth 18 by the local engine; a sentence whose grade words the depth-18
// read does not give is flagged. Strict = the exact band; the margin column also
// allows a band next door when the cost sits within 10cp of the line between them.
// usage: tsx try-price-truth.ts <out.json> <walk.jsonl|walk-lines.jsonl|probe.jsonl[:map.json]> …
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Chess } from 'chess.js';
import { decidesAlike } from '../../src/services/winChance';
import { tryStandingOf } from '../../src/services/tryLines';
const DEPTH = Number(process.env.TRUTH_DEPTH ?? 18);
const CACHE_F = process.env.TRUTH_CACHE ?? '/tmp/try-price-truth-cache.json';
const cache: Record<string, Array<{ u: string; cp: number | null; mate: number | null }>> = existsSync(CACHE_F) ? JSON.parse(readFileSync(CACHE_F, 'utf8')) : {};
const MATE = 100000;
function sf(fen: string, moves: string[] | null, multipv: number): Array<{ u: string; cp: number | null; mate: number | null }> {
  const k = `${fen}|${DEPTH}|${(moves ?? []).join(',')}|${multipv}`;
  if (cache[k]) return cache[k];
  const r = JSON.parse(execFileSync('python3', ["scripts/danya-gold/sf-read.py", fen, String(DEPTH), (moves ?? []).join(','), String(multipv)], { encoding: 'utf8' })) as Array<{ u: string; cp: number | null; mate: number | null }>;
  cache[k] = r;
  return r;
}
// side-to-move view
const val = (x: { cp: number | null; mate: number | null }): number => (x.mate !== null ? (x.mate > 0 ? MATE - x.mate : -MATE - x.mate) : x.cp!);
const ucOf = (fen: string, san: string): string | null => { if ((fen.split(' ')[1] === 'b') !== san.startsWith('…')) return null; try { const m = new Chess(fen).move(san.replace(/^…/, '')); return m.from + m.to + (m.promotion ?? ''); } catch { return null; } };
const band = (cost: number, isBest: boolean, same: boolean, decided: boolean): string => isBest ? 'best' : decided && cost >= 25 ? 'decides' : cost < 25 ? 'close' : cost < 60 ? 'playable' : cost < 150 ? (same ? 'viable' : 'worse') : 'bad';
const tailBand = (s: string): string | null => { const m = /and (?:you|they) stay (a little better|clearly better|winning)|and the game stays about level|forced mate/.exec(s); if (!m) return null; return m[1] ?? (m[0].includes('level') ? 'level' : 'mate'); };
type Row = { fen: string; text: string; src: string; where: string };
const rows: Row[] = [];
const SAN = '(…?(?:[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|O-O(?:-O)?)[+#]?)';
for (const arg of process.argv.slice(3)) {
  const [f, map] = arg.split(':');
  const fenById = new Map<number, string>();
  if (map) { const m = JSON.parse(readFileSync(map, 'utf8')); for (const r of (m.records ?? m.ideas ?? m)) if (r.board?.fen) fenById.set(r.id, r.board.fen); }
  for (const l of readFileSync(f, 'utf8').split('\n')) {
    if (!l) continue;
    const r = JSON.parse(l);
    const fens: string[] = [];
    if (r.fen) { fens.push(r.fen); try { const c = new Chess(r.fen); c.move(r.san); fens.push(c.fen()); } catch { /* */ } }
    if (r.fenBefore) fens.push(r.fenBefore);
    if (r.fenAfter) fens.push(r.fenAfter);
    if (r.id !== undefined && fenById.get(r.id)) fens.push(fenById.get(r.id)!);
    const said = [...(r.said ?? []), ...(r.saidLive ?? [])];
    for (const s of said) {
      if (s.computer && s.computer !== 'tryLines' && !/engine|come to the same|Nothing else comes close/.test(s.text)) continue;
      for (const fen of fens) rows.push({ fen, text: s.text, src: f.split('/').pop()!, where: r.ply !== undefined ? `ply ${r.ply}` : r.id !== undefined ? `id ${r.id}` : `${r.san ?? ''}` });
    }
  }
}
type Flag = { where: string; src: string; text: string; why: string; margin: boolean };
const flags: Flag[] = []; let checked = 0;
const seen = new Set<string>();
for (const r of rows) {
  const k = `${r.text}|${r.fen}`; if (seen.has(k)) continue;
  const mover = r.fen.split(' ')[1] as 'w' | 'b';
  let m: RegExpExecArray | null;
  const verdict = new RegExp(`^${SAN} is (the engine's own choice|one of the engine's top moves here, with ${SAN} just as good|about as good as ${SAN}|playable, a little below ${SAN}|a viable alternative to ${SAN}|a clear step down from ${SAN}|a real mistake: the engine prefers ${SAN}|decides the game as surely as ${SAN})`);
  const alone = new RegExp(`^Nothing else comes close to ${SAN}: ${SAN}, the next best, is (a little|about half a pawn|about a pawn|about [a-z]+ pawns) worse`);
  const same = new RegExp(`^In theory (.+) come to the same`);
  const x = (m = verdict.exec(r.text)) ? 'v' : (m = alone.exec(r.text)) ? 'a' : (m = same.exec(r.text)) ? 's' : null;
  if (!x || !m) continue;
  if (x === 'v') {
    const tryU = ucOf(r.fen, m[1]);
    const refSan = m[3] ?? m[4] ?? m[5] ?? m[6] ?? m[7] ?? m[8] ?? m[9];
    const refU = refSan ? ucOf(r.fen, refSan) : null;
    if (!tryU || (refSan && !refU)) continue;
    seen.add(k); checked += 1;
    const root = sf(r.fen, null, 3);
    const pair = sf(r.fen, [tryU, ...(refU ? [refU] : [])], refU ? 2 : 1);
    const T = pair.find((p) => p.u === tryU); const R = refU ? pair.find((p) => p.u === refU) : root[0];
    if (!T || !R || !root[0]) continue;
    const top = Math.max(val(root[0]), ...pair.map(val));
    const stated = /own choice|top moves/.test(m[2]) ? 'best' : /about as good/.test(m[2]) ? 'close' : /playable/.test(m[2]) ? 'playable' : /viable/.test(m[2]) ? 'viable' : /step down/.test(m[2]) ? 'worse' : /real mistake/.test(m[2]) ? 'bad' : 'decides';
    const cost = Math.max(0, val(R) - val(T));
    const isBest = stated === 'best' ? top - val(T) <= (/top moves/.test(m[2]) ? 20 : 10) : false;
    const toW = (p: typeof T): { cp: number | null; mate: number | null } => ({ cp: p.cp === null ? null : mover === 'w' ? p.cp : -p.cp, mate: p.mate === null ? null : mover === 'w' ? p.mate : -p.mate });
    const ts = tryStandingOf(toW(T).cp, toW(T).mate, mover); const bs = tryStandingOf(toW(R).cp, toW(R).mate, mover);
    const decided = decidesAlike(val(R), val(T));
    const sameSt = decided || (!!ts && !!bs && ts.ahead && bs.ahead && ts.band === bs.band && ts.band !== 'level');
    const got = stated === 'best' ? (isBest ? 'best' : 'not-best') : band(cost, false, sameSt, decided);
    const refTop = stated === 'best' || top - val(R) <= 20;
    const tb = tailBand(r.text); const ttb = ts ? ({ level: 'level', little: 'a little better', clearly: 'clearly better', winning: 'winning', 'mate-for': 'mate', 'mate-against': 'mate' } as Record<string, string>)[ts.band] : null;
    const why: string[] = [];
    if (got !== stated) why.push(`band ${stated} → d${DEPTH} ${got} (cost ${cost}cp)`);
    if (!refTop) why.push(`${refSan} is not the engine's top at d${DEPTH} (${top - val(R)}cp below)`);
    if (tb && ttb && tb !== ttb) why.push(`standing '${tb}' → d${DEPTH} '${ttb}'`);
    if (why.length) {
      // inside the read's noise: the cost within 10cp of a band line, the try within 10cp of the top, the
      // standing within 10cp of its line, the named best within 10cp of the top beyond the tie bar
      const edges = [25, 60, 150]; const sEdges = [40, 120, 300];
      const bandOk = got === stated || (stated === 'best' ? top - val(T) <= 20 : edges.some((e) => Math.abs(cost - e) <= 10));
      const refOk = refTop || top - val(R) <= 30;
      const standOk = !(tb && ttb && tb !== ttb) || (T.mate === null && sEdges.some((e) => Math.abs(Math.abs(val(T)) - e) <= 10));
      const margin = bandOk && refOk && standOk;
      flags.push({ where: r.where, src: r.src, text: r.text, why: why.join('; '), margin });
    }
  } else if (x === 'a') {
    const bu = ucOf(r.fen, m[1]); const nu = ucOf(r.fen, m[2]);
    if (!bu || !nu) continue;
    seen.add(k); checked += 1;
    const root = sf(r.fen, null, 2); const pair = sf(r.fen, [bu, nu], 2);
    const B = pair.find((p) => p.u === bu); const N = pair.find((p) => p.u === nu);
    if (!B || !N) continue;
    const gap = val(B) - val(N);
    const w = B.mate !== null ? 'mate' : gap < 40 ? 'a little' : gap < 75 ? 'about half a pawn' : gap < 150 ? 'about a pawn' : `about ${['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'][Math.round(gap / 100)] ?? 'many'} pawns`;
    const why: string[] = [];
    if (root[0]?.u !== bu && val(root[0]) - val(B) > 10) why.push(`${m[1]} is not the engine's top at d${DEPTH}`);
    if (w !== m[3]) why.push(`gap '${m[3]}' → d${DEPTH} '${w}' (${B.mate !== null ? `mate in ${B.mate}` : `${gap}cp`})`);
    if (why.length) flags.push({ where: r.where, src: r.src, text: r.text, why: why.join('; '), margin: false });
  } else {
    const sans = m[1].split(/, | and /).map((z) => z.trim()).filter(Boolean);
    const us = sans.map((z) => ucOf(r.fen, z));
    if (us.some((u) => !u)) continue;
    seen.add(k); checked += 1;
    const ps = sf(r.fen, us as string[], us.length); const root = sf(r.fen, null, 1);
    if (ps.length < us.length) continue;
    const vs = ps.map(val); const spread = Math.max(...vs) - Math.min(...vs); const below = val(root[0]) - Math.max(...vs);
    if (spread > 20 || below > 20) flags.push({ where: r.where, src: r.src, text: r.text, why: `spread ${spread}cp, ${below}cp below the top at d${DEPTH}`, margin: spread <= 30 && below <= 30 });
  }
}
writeFileSync(CACHE_F, JSON.stringify(cache));
writeFileSync(process.argv[2], JSON.stringify({ depth: DEPTH, checked, flagged: flags.length, strictOutsideMargin: flags.filter((f) => !f.margin).length, flags }, null, 1));
console.log(`checked ${checked} price sentences at depth ${DEPTH}: ${flags.length} disagree (${flags.filter((f) => !f.margin).length} outside the 10cp margin)`);
