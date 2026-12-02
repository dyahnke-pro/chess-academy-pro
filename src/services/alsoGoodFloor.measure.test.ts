// THE SAME-WORTH LANE'S CANDIDATE FLOOR, measured on his own game.
//
// `ALSO_GOOD_P_FLOOR` was set from TWO of his pairs (36% and 65%, per its own
// comment). The bench's dump found two more — …Nb6 against …e6 and …Be6
// against …Bg4, both at 6.8% — which the 0.1 floor drops, so half the observed
// evidence sat outside it. This prints what each floor admits over all 25
// noted boards, so the number is chosen on the firing rate rather than on the
// two cases that prompted it.
//
//   ALSO_GOOD_FLOOR=1 npx vitest run src/services/alsoGoodFloor.measure.test.ts
import { it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { moveDifference, SAME_WORTH, GOOD_MOVE, BOTH_LOSE, type WeighRead } from './weighedMoves';
import { expectedScore, seatCp } from './winChance';
import { humanMoveProbabilities } from './humanMove';

const READS = 'audit-reports/.fixtures/danya-bench/reads-0.jsonl';
const DUMP = '/tmp/claude-0/bench-dump.jsonl';
const RUN = process.env.ALSO_GOOD_FLOOR === '1' && existsSync(READS) && existsSync(DUMP);

it.runIf(RUN)('what each candidate floor admits, over his 25 boards', () => {
  const reads = new Map<string, WeighRead[]>();
  for (const l of readFileSync(READS, 'utf8').trim().split('\n')) {
    const r = JSON.parse(l) as { id: string; before?: Array<{ uci: string; cp: number; mate: number | null; pv: string[] }> };
    if (r.before?.length) reads.set(r.id, r.before.map((c) => ({ evaluation: c.cp, mate: c.mate, moves: c.pv })));
  }
  const boards = (readFileSync(DUMP, 'utf8').trim().split('\n'))
    .map((l) => JSON.parse(l) as { id: string; san: string; fenBefore: string });

  for (const floor of [0.1, 0.05, 0.02]) {
    const fired: string[] = [];
    for (const b of boards) {
      const rs = reads.get(b.id);
      if (!rs || rs.length < 2) continue;
      let played: ReturnType<Chess['move']> | null = null;
      try { played = new Chess(b.fenBefore).move(b.san); } catch { continue; }
      if (!played) continue;
      const mover = played.color;
      const es = (r: WeighRead): number => expectedScore(seatCp(r, mover));
      const playedUci = `${played.from}${played.to}${played.promotion ?? ''}`;
      const playedRead = rs.find((r) => r.moves[0] === playedUci);
      if (!playedRead) continue;
      const best = Math.max(...rs.map(es));
      const playedEs = es(playedRead);
      if (best - playedEs > GOOD_MOVE || playedEs < BOTH_LOSE) continue;
      // MIRROR `readCandidates` EXACTLY: the probability is the model's over
      // the MOVES READ (5 here), not over every legal move. Reading it off
      // `candidateMoves` instead gave 0.068 for his …Nb6 — normalised across
      // 13 legal moves — and that number is not what the lane ever sees.
      const uniq = rs.filter((r, i) => !!r.moves[0] && rs.findIndex((x) => x.moves[0] === r.moves[0]) === i);
      const probs = new Map(humanMoveProbabilities(b.fenBefore, uniq.map((r) => ({ uci: r.moves[0], cp: seatCp(r, mover) })), 1500).map((r) => [r.uci, r.p]));
      for (const read of uniq) {
        const uci = read.moves[0];
        if (!uci || uci === playedUci) continue;
        let cm: ReturnType<Chess['move']> | null = null;
        try { cm = new Chess(b.fenBefore).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.length > 4 ? uci[4] : undefined }); } catch { continue; }
        if (!cm) continue;
        const real = probs.get(uci) ?? 0;
        if (real < floor) continue;
        const ce = es(read);
        if (Math.abs(ce - playedEs) > SAME_WORTH || best - ce > GOOD_MOVE) continue;
        const d = moveDifference(b.fenBefore, played.san, cm.san, 'your', { a: playedRead.moves.slice(1), b: read.moves.slice(1) });
        fired.push(`  ${b.id} ${b.san} vs ${cm.san} (p=${real.toFixed(3)}) ${d ? `[${d.kind}] ${d.text}` : '(no difference — silent)'}`);
      }
    }
    const said = fired.filter((f) => !f.includes('(no difference'));
    // eslint-disable-next-line no-console
    console.log(`\n=== floor ${floor}: ${fired.length} pairs pass the score gates, ${said.length} have a difference to say\n${said.join('\n') || '  (none)'}`);
  }
});
