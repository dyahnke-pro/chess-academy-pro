// The gold decision-weight boards (DANYA_GOLD_DW=1): which decision read fires
// on each, with the move played from the board.
import { it, beforeAll } from 'vitest';
import fs from 'node:fs';
import { Chess } from 'chess.js';
import { __setLocalDbForTests } from './masterPlayLookup';
import { decisionWeightOf, realChoice, SAME_CHOICE_ES } from './evalWords';
import { expectedScore, seatCp } from './winChance';
import { habitMoments } from './habitMoments';
import { soundMasterRoads } from './openingTheory';

const RUN = process.env.DANYA_GOLD_DW === '1';
beforeAll(() => { if (RUN) __setLocalDbForTests(JSON.parse(fs.readFileSync('public/data/openings-masters-db.json', 'utf8'))); });
it.runIf(RUN)('gold decision-weight boards', () => {
  const dir = process.env.DANYA_FIRE_DIR ?? 'data/danya-build-benchmark';
  const reads = new Map<string, Array<{ uci: string[]; cp: number | null; mate: number | null }>>();
  for (const l of fs.readFileSync(`${dir}/reads.jsonl`, 'utf8').split('\n').filter(Boolean)) { const r = JSON.parse(l); reads.set(r.fen.split(' ').slice(0, 4).join(' '), r.lines); }
  const items = JSON.parse(fs.readFileSync(`${dir}/items.json`, 'utf8')) as Array<{ id: string; idea: string; kind: string; board: string; student: 'w' | 'b'; moves: Array<{ role: string; san: string; fenBefore: string }> }>;
  const out: string[] = [];
  for (const it of items.filter((x) => x.kind === 'decision-weight')) {
    const fired: string[] = [];
    for (const m of it.moves.filter((x) => x.fenBefore && x.san)) {
      const raw = reads.get(m.fenBefore.split(' ').slice(0, 4).join(' '));
      if (!raw) continue;
      const lines = raw.map((l, k) => ({ rank: k + 1, evaluation: l.cp ?? 0, mate: l.mate, moves: l.uci }));
      const mover = m.fenBefore.split(' ')[1] as 'w' | 'b';
      const es = (l: typeof lines[0]): number => expectedScore(seatCp(l, mover));
      const close = lines.filter((l) => l.mate == null && es(lines[0]) - es(l) < SAME_CHOICE_ES);
      if (decisionWeightOf(m.fenBefore, lines, m.san)) fired.push(`choice@${m.role}:${m.san}`);
      else if (close.length >= 2 && !realChoice(m.fenBefore, close.map((l) => l.moves[0]), m.san)) fired.push(`CUT-by-kind@${m.role}:${m.san}`);
      if (soundMasterRoads(m.fenBefore, lines)) fired.push(`sound-roads@${m.role}`);
      let after: typeof lines = [];
      try { const c = new Chess(m.fenBefore); c.move(m.san); const a = reads.get(c.fen().split(' ').slice(0, 4).join(' ')); if (a) after = a.map((l, k) => ({ rank: k + 1, evaluation: l.cp ?? 0, mate: l.mate, moves: l.uci })); } catch { /* */ }
      for (const h of habitMoments({ fenBefore: m.fenBefore, san: m.san, history: [], student: mover, before: lines, after })) {
        if (h.kind === 'think-budget') fired.push(`tb:${h.band}@${m.role}:${m.san}`);
        if (h.kind === 'won-not-simple') fired.push(`won-not-simple@${m.role}`);
      }
    }
    out.push(`${it.id} | ${it.idea.slice(0, 60)} | ${fired.join(' ') || '-'}`);
  }
  fs.writeFileSync(process.env.DANYA_GOLD_DW_OUT ?? '/tmp/b1/gold-dw.txt', out.join('\n'));
}, 600_000);
