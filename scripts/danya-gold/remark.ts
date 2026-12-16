// Recompute a marks recording's arrows/highlights from its saved words, with
// the app's segmentMarks as it is now, and (MODE=proposed) with the named
// lines drawn ply by ply (`namedLineMarks`) — the change segmentMarks needs
// (coordinator-owned): its static arrows lose the line plies flattened onto
// the board on screen, its lines gain the named lines, and the spoken line is
// drawn only when its moves are named by SAN (not by a bare square).
// usage: tsx scripts/danya-gold/remark.ts <marks.jsonl> <out.jsonl>
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { segmentMarks, segmentNamedArrows } from '../../src/services/coachFeatureService';
import { namedLineMarks } from '../../src/services/namedLineMarks';
import { extractMentionedSans } from '../../src/services/arrowEngine';
const [inp, out] = process.argv.slice(2);
const proposed = process.env.MODE === 'proposed';
const seat = (process.env.SEAT ?? 'white') as 'white' | 'black';
writeFileSync(out, '');
for (const l of readFileSync(inp, 'utf8').split('\n').filter(Boolean)) {
  const r = JSON.parse(l);
  const spokenLineArrows = (r.spokenLine as Array<{ uci: string; fenBefore: string }>).map((p) => { const c = new Chess(p.fenBefore); c.move({ from: p.uci.slice(0, 2), to: p.uci.slice(2, 4), promotion: p.uci[4] }); return { ...p, fenAfter: c.fen() }; });
  let lineArrows = spokenLineArrows;
  if (proposed) {
    const said = new Set(extractMentionedSans(r.narration ?? '').map((x: string) => x.replace(/^…/, '').replace(/[+#?!]/g, '')));
    const bySan = spokenLineArrows.some((a) => { try { const m = new Chess(a.fenBefore).move({ from: a.uci.slice(0, 2), to: a.uci.slice(2, 4), promotion: a.uci[4] }); return said.has(m.san.replace(/[+#]/g, '')); } catch { return false; } });
    if (!bySan) lineArrows = [];
  }
  const seg = { narration: r.narration, keySquares: r.keySquares, fenAfter: r.fenAfter, fenBefore: r.fenBefore, planArrows: r.planArrows.map((a: string) => ({ startSquare: a.slice(0, 2), endSquare: a.slice(2, 4), color: '#000' })), classification: r.classification, bestMoveUci: r.bestMoveUci, spokenLineArrows: lineArrows, spokenLineSaid: r.spokenLineSaid ?? undefined };
  const mk = segmentMarks(seg as never, seat);
  let arrows = mk.arrows.map((a) => `${a.startSquare}${a.endSquare}`);
  let lines = mk.lines.map((x) => x.map((a) => `${a.startSquare}${a.endSquare}`));
  if (proposed) {
    const flat = new Set(segmentNamedArrows(seg as never, seat).map((a) => `${a.startSquare}${a.endSquare}`));
    const nm = namedLineMarks(r.narration, r.fenAfter, r.fenBefore, seat);
    const keep = new Set(nm.arrows.map((a) => `${a.startSquare}${a.endSquare}`));
    const base = new Set((seg.planArrows as Array<{ startSquare: string; endSquare: string }>).map((a) => `${a.startSquare}${a.endSquare}`));
    arrows = arrows.filter((a) => !flat.has(a) || keep.has(a) || base.has(a));
    lines = [...lines, ...nm.lines.map((x) => x.arrows.map((a) => `${a.startSquare}${a.endSquare}`))];
  }
  writeFileSync(out, JSON.stringify({ ...r, arrows, lines, highlights: mk.highlights }) + '\n', { flag: 'a' });
}
console.log('done');
