// Builder 2: how often each new computer fires on the 3,702 bench boards
// (data/danya-build-benchmark/reads.jsonl), read on the engine's best move.
//   B2_FIRE=1 npx vitest run src/services/b2FireRate.measure.test.ts
import { it } from 'vitest';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { purposeIdeas } from './purposeIdeas';
import { planIdeas } from './planIdeas';
import { moveStops } from './moveStops';
import { breakPrep } from './breakTiming';
import { handsSquareReason } from './whyNotMove';

it.runIf(process.env.B2_FIRE === '1')('fire rates', { timeout: 3_600_000 }, () => {
  const rows = readFileSync('data/danya-build-benchmark/reads.jsonl', 'utf8').split('\n').filter(Boolean);
  const n: Record<string, number> = {};
  const hit = (k: string): void => { n[k] = (n[k] ?? 0) + 1; };
  let boards = 0; let withAfter = 0;
  const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
  const byKey = new Map<string, Array<{ moves: string[]; cp: number | null; mate: number | null }>>();
  for (const l of rows) { try { const r = JSON.parse(l); byKey.set(key(r.fen), r.lines.filter((x: { uci: string[] }) => x.uci.length).map((x: { uci: string[]; cp: number | null; mate: number | null }) => ({ moves: x.uci, cp: x.cp, mate: x.mate }))); } catch { /* skip */ } }
  for (const l of rows) {
    let r: { fen: string; lines: Array<{ uci: string[]; cp: number | null; mate: number | null }> };
    try { r = JSON.parse(l); } catch { continue; }
    const lines = r.lines.filter((x) => x.uci.length);
    if (!lines.length) continue;
    boards += 1;
    const an = lines.map((x, k) => ({ rank: k + 1, evaluation: x.cp ?? 0, mate: x.mate, moves: x.uci }));
    const el = lines.map((x) => ({ moves: x.uci, cp: x.cp, mate: x.mate }));
    let san: string; let fenAfter: string; let mv;
    try { const c = new Chess(r.fen); const u = lines[0].uci[0]; mv = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); san = mv.san; fenAfter = c.fen(); } catch { continue; }
    const only = process.env.B2_ONLY;
    if (only === 'plankinds') {
      const la = byKey.get(key(fenAfter)) ?? [];
      if (!la.length) { continue; }
      withAfter += 1;
      try {
        const pk = planIdeas({ fen: fenAfter, prior: { fenBefore: r.fen, san }, lines: la, priorLines: el });
        for (const k of new Set(pk.map((p) => p.kind))) hit(`kind.${k}`);
        if (pk.length) hit('plan.ANY');
      } catch { /* skip */ }
      continue;
    }
    if (only === 'kicktry') { try { if (planIdeas({ fen: r.fen, prior: null, lines: el }).some((p) => p.kind === 'if-kicked' && !p.played)) hit('plan.if-kicked-try'); } catch { /* skip */ } continue; }
    if (only === 'capture') { try { if (moveStops(r.fen, san, true).some((s) => s.kind === 'capture')) hit('moveStops.capture'); } catch { /* skip */ } continue; }
    try {
      const ps = purposeIdeas({ fenBefore: r.fen, san, lines: [], before: an, after: [], passAfter: [] });
      for (const k of ['room', 'wrongWing', 'releasesTension', 'takesRetreat'] as const) if (ps.some((p) => p.kind === k)) hit(`purpose.${k}`);
      if (ps.length) hit('purpose.ANY');
    } catch { /* skip */ }
    try { if (moveStops(r.fen, san, true).some((s) => s.kind === 'capture')) hit('moveStops.capture'); } catch { /* skip */ }
    try { if (breakPrep(r.fen, san, [])?.reason === 'backs-square') hit('breakPrep.backs-square'); } catch { /* skip */ }
    try {
      const c = new Chess(r.fen);
      if (lines.slice(1, 4).some((x) => { const m = c.moves({ verbose: true }).find((y) => y.from + y.to === x.uci[0].slice(0, 4)); const h = m ? handsSquareReason(r.fen, m) : null; return h?.kind === 'hands-square' && h.piece === 'rook'; })) hit('whyNot.hands-square-rook');
    } catch { /* skip */ }
    try {
      const la = byKey.get(key(fenAfter)) ?? [];
      if (la.length) withAfter += 1;
      const pk = planIdeas({ fen: fenAfter, prior: { fenBefore: r.fen, san }, lines: la });
      if (pk.some((p) => p.kind === 'storm-slow' && !!p.storm)) hit('plan.storm-supported(after-read boards)');
      if (pk.some((p) => p.kind === 'central-squares')) hit('plan.central-squares(after-read boards)');
      if (pk.some((p) => p.kind === 'if-kicked' && p.played)) hit('plan.if-kicked-played');
      if (pk.some((p) => p.kind === 'tension-gone')) hit('plan.tension-gone');
      if (pk.some((p) => p.kind === 'move-order')) hit('plan.move-order(no book loaded)');
      const pb = planIdeas({ fen: r.fen, prior: null, lines: el });
      if (pb.some((p) => p.kind === 'storm-slow' && !!p.storm?.hope)) hit('plan.storm-hope');
      if (pb.some((p) => p.kind === 'develop-next' && !!p.then)) hit('plan.develop-next-target');
      if (pb.some((p) => p.kind === 'if-kicked' && !p.played)) hit('plan.if-kicked-try');
      if (pb.length) hit('plan.ANY(all planIdeas kinds)');
    } catch { /* skip */ }
  }
  console.log('BOARDS', boards, 'WITH_AFTER_READ', withAfter);
  const den = process.env.B2_ONLY === 'plankinds' ? withAfter : boards;
  for (const [k, v] of Object.entries(n).sort((a, b) => b[1] - a[1])) console.log('FIRE', k, v, `${(100 * v / den).toFixed(1)}%`);
});
