// CHECK THE REVIEW WALK'S MARKS against its words (G6 / Learn focus rule:
// every move a spoken line names gets an arrow, every square it names a
// highlight, nothing drawn that is not said, a line played out is arrowed
// move by move, every arrow starts on a piece of the side making that move on
// the board where that move is played).
// Reads the recorder's output (walk-marks.ts); resolves each named move on its
// own board independently of the app (chess.js only): a sentence's moves are
// tried on the board the previous move of the sentence reached, then on the
// board after the move, then on the board before it.
// usage: tsx scripts/danya-gold/check-marks.ts <marks.jsonl> <out.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess, type Square } from 'chess.js';
import { ruledOutSans } from '../../src/services/arrowEngine';

const [inp, out] = process.argv.slice(2);
type Row = { ply: number; san: string; fenBefore: string; fenAfter: string; narration: string | null; highlights: string[]; arrows: string[]; lines: string[][]; keySquares: string[] };
const rows = readFileSync(inp, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l) as Row);

const TOKEN = /…?(?:O-O-O|O-O|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8](?:=[QRBN])?|[a-h][1-8](?:=[QRBN])?)[+#]?/g;
// a bare square after one of these is a square, never a pawn move
const SQUARE_WORDS = new Set(['on', 'to', 'from', 'at', 'of', 'square', 'squares', 'and', 'or', 'toward', 'towards', 'via', 'the', 'takes', 'take', 'eyes', 'hits', 'covers', 'cover', 'guards', 'guard', 'clears', 'reaches', 'leaves', 'left', 'for', 'over', 'behind', 'beside', 'holes', 'hole', 'onto', 'into', 'against', 'past', 'prepares', 'way', 'aims', 'aimed', 'controls', 'heads', 'targets', 'supports', 'backs', 'only', 'off']);
type Move = { san: string; from: string; to: string; color: 'w' | 'b'; fen: string; where: 'after' | 'before' | 'line' };
const tryMove = (fen: string, san: string): { m: Move; after: string } | null => {
  try { const c = new Chess(fen); const mv = c.move(san.replace(/^…/, '')); return mv ? { m: { san: mv.san, from: mv.from, to: mv.to, color: mv.color, fen, where: 'line' }, after: c.fen() } : null; } catch { return null; }
};
const placement = (f: string): string => f.split(' ')[0];
const flip = (f: string | null): string | null => { if (!f) return null; const p = f.split(' '); p[1] = p[1] === 'w' ? 'b' : 'w'; p[3] = '-'; const x = p.join(' '); try { new Chess(x); return x; } catch { return null; } };

type Fail = { ply: number; sentence: string; kind: string; detail: string };
const fails: Fail[] = [];
let sentences = 0;
for (const r of rows) {
  if (!r.narration) continue;
  const lineArrows = new Set(r.lines.flat());
  const allArrows = new Set([...r.arrows, ...lineArrows]);
  const ends = new Set([...r.arrows, ...lineArrows].flatMap((a) => [a.slice(0, 2), a.slice(2, 4)]));
  const hl = new Set(r.highlights);
  const namedMoves: Move[] = [];
  const namedSquares = new Set<string>();
  let chain: string | null = null;
  for (const s of r.narration.split(/(?<=[.!?])\s+/)) {
    sentences += 1;
    const moveSquaresHere = new Set<string>();
    TOKEN.lastIndex = 0;
    let t: RegExpExecArray | null;
    const tokens: Array<{ san: string; idx: number }> = [];
    while ((t = TOKEN.exec(s)) !== null) {
      const prev = s.slice(Math.max(0, t.index - 20), t.index).trim().split(/\s+/).pop()?.toLowerCase().replace(/[,;:]$/, '') ?? '';
      const left = s[t.index - 1]; const right = s[t.index + t[0].length];
      if (left && /[A-Za-z0-9]/.test(left)) continue;
      if (right && /[A-Za-z0-9]/.test(right)) continue;
      const bare = /^[a-h][1-8]$/.test(t[0]);
      if (bare && SQUARE_WORDS.has(prev)) { namedSquares.add(t[0]); continue; }
      if (bare && /-$/.test(s.slice(0, t.index)) ) { namedSquares.add(t[0]); continue; }
      // a square in a list of squares ("b2, a3, d2 or e3", "(g1, e2, c3 and b5)"), or the subject
      // of a sentence ("c5 is held", "a6 and c6 are holes") is a square, never a pawn move
      if (bare) {
        const words = s.slice(Math.max(0, t.index - 24), t.index).trim().split(/\s+/);
        const w1 = words[words.length - 1] ?? ''; const w2 = words[words.length - 2] ?? '';
        const rest = s.slice(t.index + t[0].length, t.index + t[0].length + 40);
        const judged = /^\s+(?:is|was)\s+(?:stronger|better|cleaner|best|the\s+(?:better|best|only|right|stronger|main|usual)\s+move)/.test(rest);
        if (/^\(?[a-h][1-8],$/.test(w1) || (/^(?:and|or)$/.test(w1) && /^\(?[a-h][1-8],?$/.test(w2)) || /\($/.test(s.slice(0, t.index))
          || (!judged && /^\s+(?:is|are|was|were|stays|remains)\b/.test(rest)) || /^,?\s+(?:and|or)\s+[a-h][1-8]\s+(?:are|were)\b/.test(rest)) { namedSquares.add(t[0]); continue; }
      }
      tokens.push({ san: t[0], idx: t.index });
    }
    let first = true;
    let prevEnd = -1;
    for (const tk of tokens) {
      const gap = prevEnd >= 0 ? s.slice(prevEnd, tk.idx) : '';
      prevEnd = tk.idx + tk.san.length;
      const carried = !/\bor\b/.test(gap) && /\b(?:then|after)\b|:/.test(gap);
      const order = first ? [r.fenAfter, flip(r.fenAfter), r.fenBefore, chain] : [chain, carried ? flip(chain) : null, r.fenAfter, flip(r.fenAfter), r.fenBefore];
      let got: { m: Move; after: string } | null = null;
      for (const f of order) { if (!f) continue; got = tryMove(f, tk.san); if (got) break; }
      first = false;
      if (!got) {
        if (/^[a-h][1-8]$/.test(tk.san)) { namedSquares.add(tk.san); continue; }
        fails.push({ ply: r.ply, sentence: s, kind: 'unresolved-move', detail: tk.san });
        continue;
      }
      // the move just played, named again ("…and Qf3 spends it"), is lit by the board itself
      const playedAgain = tryMove(r.fenBefore, tk.san);
      // (its two squares are the board's last-move highlight, CoachGameReview `highlightSquares`)
      if (playedAgain && placement(playedAgain.after) === placement(r.fenAfter)) { chain = r.fenAfter; moveSquaresHere.add(playedAgain.m.from); moveSquaresHere.add(playedAgain.m.to); continue; }
      const where = placement(got.m.fen) === placement(r.fenAfter) ? 'after' : got.m.fen === r.fenBefore ? 'before' : 'line';
      const m: Move = { ...got.m, where };
      chain = got.after;
      // the move just played is lit by the board itself
      if (where === 'before' && m.san.replace(/[+#]/g, '') === r.san.replace(/[+#]/g, '')) continue;
      if (ruledOutSans(s).has(tk.san.replace(/[+#]/g, '').replace(/^…/, '')) || ruledOutSans(s).has(tk.san)) { if (r.arrows.includes(`${m.from}${m.to}`)) fails.push({ ply: r.ply, sentence: s, kind: 'ruled-out-arrowed', detail: m.san }); continue; }
      namedMoves.push(m);
      moveSquaresHere.add(m.from); moveSquaresHere.add(m.to);
      const k = `${m.from}${m.to}`;
      // (a) every named move is arrowed
      if (!allArrows.has(k)) fails.push({ ply: r.ply, sentence: s, kind: 'move-no-arrow', detail: `${m.san} (${k}, ${where})` });
      // a move inside a line must be drawn as a ply of a played-out line, not a static arrow on this board
      else if (where === 'line' && !lineArrows.has(k)) fails.push({ ply: r.ply, sentence: s, kind: 'line-move-static', detail: `${m.san} (${k}) drawn on the board on screen, played on a later board` });
    }
    // (b) every named square is lit (or an arrow end)
    for (const q of (s.match(/\b[a-h][1-8]\b/g) ?? [])) {
      if (moveSquaresHere.has(q)) continue;
      if (tokens.some((tk) => tk.san.replace(/[+#=QRBN]/g, '').endsWith(q) && !/^[a-h][1-8]$/.test(tk.san))) continue;
      namedSquares.add(q);
      if (!hl.has(q) && !ends.has(q)) fails.push({ ply: r.ply, sentence: s, kind: 'square-not-lit', detail: q });
    }
  }
  // (c) each static arrow starts on a piece of the mover's side on the board on screen (or, for the better move, the board before)
  const namedKeys = new Map(namedMoves.map((m) => [`${m.from}${m.to}`, m]));
  for (const a of r.arrows) {
    const m = namedKeys.get(a);
    const from = a.slice(0, 2) as Square;
    const onAfter = new Chess(r.fenAfter).get(from);
    if (!m) { fails.push({ ply: r.ply, sentence: '', kind: 'arrow-unnamed', detail: a }); continue; }
    if (!onAfter || onAfter.color !== m.color) fails.push({ ply: r.ply, sentence: '', kind: 'arrow-empty-or-wrong-side', detail: `${a} for ${m.san} (${m.where}); on screen: ${onAfter ? onAfter.color + onAfter.type : 'empty'}` });
  }
  // A line ply whose move the words name by its SAN on the line's own board is named, even when
  // the sentence skips the moves between ("Rg5+ and Qxf8+ two moves later"), which the chain above
  // cannot follow: each drawn line is replayed from the first board it is legal on.
  const unmarkSan = (x: string): string => x.replace(/^…/, '').replace(/[+#?!]/g, '');
  const tokensSaid = new Set((r.narration.match(TOKEN) ?? []).map(unmarkSan));
  for (const line of r.lines) {
    for (const start of [r.fenBefore, r.fenAfter, flip(r.fenAfter), flip(r.fenBefore)]) {
      if (!start) continue;
      try {
        const c = new Chess(start); const sans: string[] = [];
        // a threat line plays the same side twice ("Qe4 threatens Qh7"): the side to move turns over
        for (const a of line) {
          let mv; try { mv = c.move({ from: a.slice(0, 2), to: a.slice(2, 4), promotion: 'q' }); } catch { const f = flip(c.fen()); if (!f) throw new Error('no'); c.load(f); mv = c.move({ from: a.slice(0, 2), to: a.slice(2, 4), promotion: 'q' }); }
          sans.push(mv.san);
        }
        line.forEach((a, i) => {
          if (namedKeys.has(a) || !tokensSaid.has(unmarkSan(sans[i]))) return;
          namedKeys.set(a, { san: sans[i], from: a.slice(0, 2), to: a.slice(2, 4), color: 'w', fen: start, where: 'line' });
          // the chain read it on another board ("…and they answer Kxf7" after a skipped reply): the line has it
          const k = fails.findIndex((f) => f.ply === r.ply && (f.kind === 'unresolved-move' || f.kind === 'move-no-arrow') && unmarkSan(f.detail.split(' ')[0]) === unmarkSan(sans[i]));
          if (k >= 0) fails.splice(k, 1);
        });
        break;
      } catch { /* not this start */ }
    }
  }
  // A line said by its key moves ("Rg5+ and, two moves later, Qxf8+") is drawn in full (G6):
  // the plies between its first and last named move are said by that shape.
  const keyMoves = /\bmoves? later\b/.test(r.narration);
  for (const line of r.lines) {
    const namedAt = line.map((a, i) => (namedKeys.has(a) ? i : -1)).filter((i) => i >= 0);
    // the move just played, named, anchors a line that starts on the board after it
    const fromPlayed = (() => { try { return new Chess(r.fenAfter).move({ from: line[0].slice(0, 2), to: line[0].slice(2, 4), promotion: 'q' }) !== null && (r.narration.match(TOKEN) ?? []).some((x) => unmarkSan(x) === unmarkSan(r.san)); } catch { return false; } })();
    const lo = fromPlayed ? -1 : namedAt[0] ?? Infinity; const hi = namedAt[namedAt.length - 1] ?? -1;
    line.forEach((a, i) => { if (!namedKeys.has(a) && !(keyMoves && i > lo && i < hi)) fails.push({ ply: r.ply, sentence: '', kind: 'line-arrow-unnamed', detail: a }); });
  }
  // (d) every lit square is named in the words
  const wordsSquares = new Set(r.narration.match(/[a-h][1-8]/g) ?? []);
  for (const q of r.highlights) if (!wordsSquares.has(q)) fails.push({ ply: r.ply, sentence: '', kind: 'highlight-unnamed', detail: q });
}
const byKind: Record<string, number> = {};
for (const f of fails) byKind[f.kind] = (byKind[f.kind] ?? 0) + 1;
writeFileSync(out, JSON.stringify({ sentences, plies: rows.filter((r) => r.narration).length, byKind, fails }, null, 1));
console.log(sentences, 'sentences', JSON.stringify(byKind));
