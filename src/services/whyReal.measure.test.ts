// THE WHY ON REAL GAMES (step 1 of the why wiring, 2026-12-18): David's own
// decision and correction moments (scripts/why-real/real-reads.mjs writes
// audit-reports/why-real.reads.json from his gitignored games), each run
// through the why unit. Reports which cause fired — and, for the board
// causes, every line with its board, for reading by hand.
// Opt-in: WHY_REAL=1 → audit-reports/why-real.json.
import { it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { decisionWhy, correctionWhy, standingDecided } from './whyUnit';
import { boardCauses } from './whyCauses';
import { namesAnswer } from './mistakeLadder';

interface Line { evaluation: number; mate: number | null; wdl?: { win: number; draw: number; loss: number } | null; moves: string[] }
interface Moment { game: string; ply: number; seat: 'w' | 'b'; elo: number; fen: string; played: string; playedUci: string; cost: number; gap: number; kind: 'decision' | 'correction'; lines: Line[]; own: Line; prior?: { fenBefore: string; san: string } | null }
const READS = process.env.WHY_REAL_READS ?? 'audit-reports/why-real.reads.json';
const san = (fen: string, u: string): string | null => { try { return new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })?.san ?? null; } catch { return null; } };

it.runIf(process.env.WHY_REAL && existsSync(READS))('the why on real moments', () => {
  const { moments: raw } = JSON.parse(readFileSync(READS, 'utf8')) as { moments: Moment[] };
  // WHY_REAL_OPEN=1: read every board without its WDL (the reads stop at six
  // pawns, so the eval alone never decides one), to see
  // what the decided gate holds back.
  const open = !!process.env.WHY_REAL_OPEN;
  const moments = open ? raw.map((m) => ({ ...m, lines: m.lines.map((l) => ({ ...l, wdl: null })) })) : raw;
  const rows: Array<Record<string, unknown>> = [];
  const fires: Record<string, number> = {};
  const anyFires: Record<string, number> = {};
  for (const m of moments) {
    const best = m.lines[0];
    // THE CONTESTED BAR: the student's rating at that game (his record is
    // read grey here — the measure is the rating's bar); OPEN reads every
    // moment as contested (the readers the bar silences still get read).
    const bar = open ? { rating: 0, conversion: 'red' as const } : { rating: Number(process.env.WHY_REAL_RATING ?? m.elo), conversion: 'grey' as const };
    const standing = { evalCpWhitePov: best.mate ? Math.sign(best.mate) * 2000 : best.evaluation, wdl: best.wdl ?? null, bar };
    let r;
    if (m.kind === 'decision') r = decisionWhy({ fenBefore: m.fen, playedSan: m.played, bar, lines: m.lines, prior: m.prior ?? null });
    else r = correctionWhy({ fenBefore: m.fen, playedSan: m.played, bestSan: san(m.fen, best.moves[0]), replyLineUci: m.own.moves.slice(1), bestLineUci: best.moves, namedSquares: [], costCp: m.cost, standing: open ? null : standing, computedCause: null, context: { reads: m.lines, prior: m.prior ?? null } });
    const key = r.unit ? (r.unit.cause.board ? `board:${r.unit.cause.board.reader}` : r.unit.cause.kind) : `missing:${r.missing}`;
    fires[key] = (fires[key] ?? 0) + 1;
    // Every reader that fires on the correction's pair (good = best, other = played), chosen or not.
    const all = m.kind === 'correction' ? boardCauses(m.fen, best.moves, [m.playedUci, ...m.own.moves.slice(1)], m.cost, { reads: m.lines, prior: m.prior ?? null }) : [];
    for (const b of all) anyFires[b.reader] = (anyFires[b.reader] ?? 0) + 1;
    const leak = m.kind === 'correction' && r.unit ? namesAnswer(r.text, san(m.fen, best.moves[0]), m.fen) : false;
    if (leak) fires['leak'] = (fires['leak'] ?? 0) + 1;
    const decided = standingDecided(standing);
    if (decided) fires['decided-position'] = (fires['decided-position'] ?? 0) + 1;
    rows.push({ decided, leak, game: m.game, ply: m.ply, kind: m.kind, fen: m.fen, played: m.played, best: san(m.fen, best.moves[0]), cost: m.cost, gap: m.gap, key, text: r.unit ? r.text : null, contrast: r.unit ? r.unit.contrast.san : null, bestLine: best.moves.slice(0, 6), ownLine: m.own.moves.slice(0, 6), alsoFired: all.map((b) => b.reader) });
  }
  console.log(`moments ${moments.length}`);
  for (const [k, v] of Object.entries(fires).sort((a, b) => b[1] - a[1])) console.log(`chosen\t${k}\t${v}`);
  for (const [k, v] of Object.entries(anyFires).sort((a, b) => b[1] - a[1])) console.log(`fired\t${k}\t${v}`);
  writeFileSync(`audit-reports/why-real${process.env.WHY_REAL_TAG ?? ''}.json`, JSON.stringify({ fires, anyFires, rows }, null, 1));
}, 600_000);
