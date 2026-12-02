// HOW OFTEN DOES A LINE END IN A NET OR IN A WINNING ATTACK — measured on his
// own speedrun game before either read is wired to a surface.
//
// The last line read built in this branch (`linePoint`, the file a line opens)
// fired on 11 of 25 boards with near-identical wording, duplicated a sentence
// the exchange ledger already said, and reached the voice once in 33 turns. It
// was reverted. So this runs FIRST, on every stored line of his game, and
// prints every sentence for reading against its own board.
//
//   LINE_ENDS_MEASURE=1 npx vitest run src/services/lineEnds.measure.test.ts
//
// Writes audit-reports/bench/line-ends.json.
import { it, expect } from 'vitest';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { mateNetAtLineEnd, decisiveAttackAtLineEnd } from './lineEnds';
import { renderLineEnd } from './teachingSentence';

const GAME = 'audit-reports/bench/danya-bFLEuc7G7YA-game.json';
const READS = 'audit-reports/.fixtures/bench-danya-game/reads-0.jsonl';
const RUN = process.env.LINE_ENDS_MEASURE === '1' && existsSync(GAME) && existsSync(READS);

interface Ply { ply: number; fenBefore: string; san: string; side: 'w' | 'b' }
interface Read { uci: string; cp: number; mate: number | null; pv: string[] }

it.runIf(RUN)('a line ending in a net or a decisive attack, over his game', () => {
  const game = JSON.parse(readFileSync(GAME, 'utf8')) as { plies: Ply[] };
  const before = new Map<number, Read[]>();
  for (const l of readFileSync(READS, 'utf8').trim().split('\n')) {
    const r = JSON.parse(l) as { id: string; before?: Read[] };
    if (r.before?.length) before.set(Number(r.id.split('-').pop()), r.before);
  }

  interface Row { ply: number; played: string; seat: 'w' | 'b'; lead: string; cp: number; mate: number | null; line: string; endFen: string; net: string | null; attack: string | null }
  const rows: Row[] = [];
  let boards = 0;
  let lines = 0;
  for (const p of game.plies) {
    const rd = before.get(p.ply);
    if (!rd?.length) continue;
    boards += 1;
    // Every candidate's line, not only the best: his "if Bxb4, Nd5 leads to a
    // decisive attack" is said about a line that starts with a move he did NOT
    // recommend. The student is black or white by the ply's own seat.
    const student = p.side;
    for (const c of rd) {
      if (!c.pv?.length) continue;
      lines += 1;
      // The line's eval from the seat that moves first in it.
      const endCp = c.mate === null ? c.cp : (c.mate > 0 ? 10000 : -10000);
      const net = mateNetAtLineEnd(p.fenBefore, c.pv, student);
      const atk = decisiveAttackAtLineEnd(p.fenBefore, c.pv, student, endCp);
      if (!net && !atk) continue;
      const end = new Chess(p.fenBefore);
      const sans: string[] = [];
      for (const u of c.pv.slice(0, 12)) {
        try { const m = end.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length > 4 ? u[4] : undefined }); if (!m) break; sans.push(m.san); } catch { break; }
      }
      rows.push({
        ply: p.ply, played: p.san, seat: student, lead: c.uci, cp: c.cp, mate: c.mate,
        line: sans.join(' '), endFen: end.fen(),
        net: net ? renderLineEnd(net) : null, attack: atk ? renderLineEnd(atk) : null,
      });
    }
  }
  // EVERY CLAIM IS CHECKED AGAINST THE BOARD IT IS ABOUT — the END board, not
  // the one on screen. That is the whole risk in these two reads: the board
  // readers are measured, the ANCHOR is what is new. A square named with no
  // such piece on the end board is the false claim the 100% accuracy bar
  // forbids (every "<owner> <piece> on <sq>" and every named mate).
  const wrong: string[] = [];
  const KINDS: Record<string, string> = { pawn: 'p', knight: 'n', bishop: 'b', rook: 'r', queen: 'q', king: 'k' };
  for (const r of rows) {
    const said = r.net ?? r.attack ?? '';
    const b = new Chess(r.endFen);
    const seat = r.seat;
    const them: 'w' | 'b' = seat === 'w' ? 'b' : 'w';
    for (const m of said.matchAll(/(your|their) (pawn|knight|bishop|rook|queen|king) on ([a-h][1-8])/g)) {
      const at = b.get(m[3] as never);
      const owner = m[1] === 'your' ? seat : them;
      if (!at || at.type !== KINDS[m[2]] || at.color !== owner) wrong.push(`ply ${r.ply}: "${m[0]}" but ${m[3]} holds ${at ? `${at.color}${at.type}` : 'nothing'}`);
    }
    // A THREATENED mate is checked by handing the attacker the move (the null
    // move `matingNet` itself reads it through) — not by playing it as if it
    // were legal now, which is what the first wording claimed.
    for (const m of said.matchAll(/they threaten ([A-Z][a-h1-8x+=]*|[a-h][1-8x=]+[A-Z]?), checkmate/g)) {
      const parts = r.endFen.split(' ');
      parts[1] = parts[1] === 'w' ? 'b' : 'w';
      parts[3] = '-';
      let ok = false;
      try { ok = new Chess(parts.join(' ')).move(m[1]).san.endsWith('#'); } catch { ok = false; }
      if (!ok) wrong.push(`ply ${r.ply}: "they threaten ${m[1]}, checkmate" is not mate at the line's end`);
    }
    if (/\bmates\b/.test(said)) wrong.push(`ply ${r.ply}: a mate asserted as a move on offer: "${said}"`);
  }
  // eslint-disable-next-line no-console
  if (wrong.length) console.log(`[line-ends] FALSE CLAIMS:\n${wrong.join('\n')}`);
  expect(wrong).toEqual([]);

  const nets = rows.filter((r) => r.net).length;
  const atks = rows.filter((r) => !r.net && r.attack).length;
  mkdirSync('audit-reports/bench', { recursive: true });
  writeFileSync('audit-reports/bench/line-ends.json', JSON.stringify({ boards, lines, nets, attacks: atks, rows }, null, 2));
  // eslint-disable-next-line no-console
  console.log(`[line-ends] ${boards} boards, ${lines} lines read → ${nets} nets, ${atks} decisive attacks`);
  for (const r of rows) {
    // eslint-disable-next-line no-console
    console.log(`  ply ${r.ply} (${r.seat}) ${r.lead} cp=${r.cp}: ${r.line}\n      ${r.net ?? r.attack}`);
  }
});
