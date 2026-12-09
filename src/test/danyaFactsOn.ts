// THE FACTS OUR COMPUTERS SAY ON ONE BOARD, from the bench's stored engine
// reads (data/danya-build-benchmark: reads.jsonl, try-reads.jsonl): the move
// `san` read on `fen` as the benchmark reads it — the board before and after,
// the pass board, the weighed candidates and the inner boards of the top
// tries — in both registers. Used by the gold-fires gate.
import { existsSync, readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { linesOf, moverCost, type EngineRead } from './replayGame';
import { newLessonVoice, BRIEFING_LINE_PLIES } from '../services/reviewMoveBriefing';
import { type ThoughtFact } from '../services/thoughtComposer';
import { moveThoughtFacts, purposeFact, studentMoveFacts, lessonBoardFacts } from '../services/moveThoughtFacts';
import { writerFor } from '../services/writerRegister';
import { NO_PREV_CAPTURE } from '../services/captureRun';
import { plyOfFen } from '../utils/plyOfFen';
import type { IntentReads } from '../services/moveIntent';
import { weighCandidateUcis, innerBoards } from '../services/weighedMoves';
import { foldScore } from '../services/humanReply';
import type { GameClock } from '../services/timeTroubleDetector';

const DIR = process.env.DANYA_FACTS_DIR ?? 'data/danya-build-benchmark';
const key = (fen: string): string => fen.split(' ').slice(0, 4).join(' ');
const passKey = (fen: string): string => { const p = fen.split(' '); return [p[0], p[1] === 'w' ? 'b' : 'w', p[2], '-'].join(' '); };
type Raw = { uci: string[]; cp: number | null; mate: number | null };
const toRead = (x: Raw): EngineRead => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci });

let READS: Map<string, EngineRead[]> | null = null;
let TRIES: Map<string, { wide: EngineRead[]; fan: EngineRead[] }> | null = null;
function load(): void {
  if (READS) return;
  READS = new Map();
  TRIES = new Map();
  for (const l of readFileSync(`${DIR}/reads.jsonl`, 'utf8').split('\n')) {
    if (!l) continue;
    try { const r = JSON.parse(l) as { fen: string; lines: Raw[] }; READS.set(key(r.fen), r.lines.filter((x) => x.uci.length).map(toRead)); } catch { /* */ }
  }
  if (existsSync(`${DIR}/try-reads.jsonl`)) {
    for (const l of readFileSync(`${DIR}/try-reads.jsonl`, 'utf8').split('\n')) {
      if (!l) continue;
      try { const r = JSON.parse(l) as { fen: string; wide: Raw[]; fan: Raw[] }; TRIES.set(key(r.fen), { wide: r.wide.filter((x) => x.uci.length).map(toRead), fan: r.fan.filter((x) => x.uci.length).map(toRead) }); } catch { /* */ }
    }
  }
}

// THE GAME'S CLOCKS (`clocks.json` in the bench dir, per video: the game
// record's per-ply clocks): the board before a move, keyed, to its game and
// the move's ply index — so the clock reads (`timeTroubleDetector.clockReads`
// through `habitMoments`) fire on the bench as they do on a real game.
type ClockGame = { timeControl: string | null; whiteElo: number | null; blackElo: number | null; moves: Array<{ ply: number; fen: string; san: string | null; clock: number | null }> };
let CLOCKS: Map<string, GameClock> | null = null;
function clockOf(fen: string, san: string): GameClock | null {
  if (!CLOCKS) {
    CLOCKS = new Map();
    const f = `${DIR}/clocks.json`;
    if (existsSync(f)) {
      try {
        const byVideo = JSON.parse(readFileSync(f, 'utf8')) as Record<string, ClockGame[]>;
        for (const games of Object.values(byVideo)) {
          for (const g of games) {
            const ms = g.moves.slice(1).map((m) => (m.clock == null ? null : Math.round(m.clock * 1000))) as unknown as number[];
            for (let k = 0; k + 1 < g.moves.length; k += 1) {
              const next = g.moves[k + 1];
              if (!next.san) continue;
              CLOCKS.set(`${key(g.moves[k].fen)}|${next.san}`, { clockRemainingMs: ms, timeControl: g.timeControl, whiteElo: g.whiteElo, blackElo: g.blackElo, ply: k });
            }
          }
        }
      } catch { /* no clocks */ }
    }
  }
  return CLOCKS.get(`${key(fen)}|${san}`) ?? null;
}

function candidates(fen: string, san: string | null): IntentReads['weigh'] {
  const t = TRIES!.get(key(fen));
  if (!t) return undefined;
  const wide = linesOf(t.wide).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate }));
  const picks = new Set(weighCandidateUcis(fen, san, wide, foldScore));
  const fan = linesOf(t.fan).filter((l) => picks.has(l.moves[0]));
  return fan.length >= 2 ? fan.map((l) => ({ evaluation: l.evaluation, mate: l.mate, moves: l.moves, earlier: null })) : undefined;
}

export function factsOn(fen: string, san: string, student: 'w' | 'b'): ThoughtFact[] {
  load();
  let fenAfter: string;
  try { const c = new Chess(fen); c.move(san); fenAfter = c.fen(); } catch { return []; }
  const mover = fen.split(' ')[1] as 'w' | 'b';
  const before = READS!.get(key(fen)) ?? [];
  const after = READS!.get(key(fenAfter)) ?? [];
  const weigh = candidates(fen, san);
  const inner = weigh ? innerBoards(fen, san, weigh).flatMap((b) => { const w = candidates(b.fen, null); return w ? [{ path: b.path, reads: w }] : []; }) : [];
  const reads: IntentReads | null = before.length || after.length ? {
    before: linesOf(before), after: linesOf(after),
    passBefore: linesOf(READS!.get(passKey(fen)) ?? []), passAfter: linesOf(READS!.get(passKey(fenAfter)) ?? []),
    ...(weigh ? { weigh } : {}), ...(inner.length ? { inner } : {}),
  } : null;
  const costCp = before.length && after.length ? moverCost(mover, before[0], after[0]) : null;
  const line = (after[0]?.pv ?? []).length ? ((): string[] => { const c = new Chess(fenAfter); const o: string[] = []; for (const u of after[0].pv) { try { o.push(c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); } catch { break; } } return o; })().slice(0, BRIEFING_LINE_PLIES) : null;
  const out: ThoughtFact[] = [];
  for (const reg of ['live', 'review'] as const) {
    const w = writerFor(reg === 'live' ? 'lesson' : 'review');
    const shown = { register: reg, namesPlayedMove: true, poolDepth: true, theory: true, story: true, namesOpening: true,
      fenBefore: fen, san, clock: clockOf(fen, san), prev: NO_PREV_CAPTURE, moverIsStudent: mover === student, line, history: [], theirLast: null, reads, costCp } as const;
    const input = { ...shown, tense: (reg === 'live' ? 'now' : w.tense), plainThreatsSeen: false, moveReads: w.moveReads, soundPlies: null, unpricedCredit: w.unpricedCredit } as const;
    const voice = newLessonVoice();
    voice.story.reach(plyOfFen(fen));
    try {
      out.push(...moveThoughtFacts({ ...input, phrases: voice.phrases } as Parameters<typeof moveThoughtFacts>[0]));
      const p = purposeFact(input as Parameters<typeof purposeFact>[0], voice);
      if (p) out.push(p);
      out.push(...studentMoveFacts(input as Parameters<typeof studentMoveFacts>[0]), ...lessonBoardFacts(input as Parameters<typeof lessonBoardFacts>[0]));
    } catch { /* a computer that throws fires nothing */ }
  }
  return out;
}
