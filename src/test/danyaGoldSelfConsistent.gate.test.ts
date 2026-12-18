// THE GOLD RECORD MAY NOT CONTRADICT ITSELF (David 2026-12-08, root cause of 475#184).
// "Black chose …Rde8 over …Be7" carried path …O-O-O Nc4 Rde8 (where his words fit) while its fen
// was the screen three plies earlier (he talks ahead of his clicks in review). Nothing compared
// the two, so a self-contradicting record passed as "ok". Every gold idea with a path must
// replay to its own fen; a record the words cannot place is held out as 'misfit', never kept.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { Chess } from 'chess.js';

const DIR = join(__dirname, '../../data/danya-gold-r1');
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');

describe('danya gold: every record agrees with itself', () => {
  for (const file of readdirSync(DIR).filter((f) => f.endsWith('.json'))) {
    it(file, () => {
      const v = file.replace(/\.json$/, '');
      const doc = JSON.parse(readFileSync(join(DIR, file), 'utf8')) as { ideas: Array<Record<string, unknown>> };
      let bank: Array<{ gameId: string; moves: Array<{ ply: number; fen: string }> }> = [];
      try { bank = JSON.parse(readFileSync(`/tmp/bank-boards/${v}.json`, 'utf8')).games; } catch { /* no bank here */ }
      const bad: string[] = [];
      doc.ideas.forEach((i, n) => {
        const path = i.path as string[] | undefined;
        if (!Array.isArray(path) || typeof i.fen !== 'string' || i.boardCheck === 'misfit') return;
        const m = /ply (\d+)/.exec(typeof i.pathFrom === 'string' ? i.pathFrom : '');
        let start: string | undefined;
        if (m) {
          start = bank.find((g) => !i.boardGame || g.gameId === i.boardGame)?.moves.find((x) => x.ply === Number(m[1]))?.fen;
          if (!start) return;  // the bank is not here: cannot check this record
        }
        const c = new Chess(start);
        try { for (const s of path) c.move(s); } catch { bad.push(`${v}#${n} path does not replay`); return; }
        if (key(c.fen()) !== key(i.fen)) bad.push(`${v}#${n} fen differs from its own path: ${String(i.idea).slice(0, 50)}`);
      });
      expect(bad).toEqual([]);
    });
  }
});
