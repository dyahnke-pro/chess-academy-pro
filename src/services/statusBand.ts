// statusBand — the general's opening read: the game's standing crossed a band
// since the last read (better, level, worse, winning, lost). Said through the
// one registry (`boardComputers` → `statusBand`); the live read asks it there.
import { Chess, type Color, type Square } from 'chess.js';
import { evalBand } from './evalBand';
import { andList } from '../utils/andList';

/** STATUS bands from the student's POV (cp). The general's opening read. */
export type StatusBand = 'lost' | 'worse' | 'level' | 'better' | 'winning';
const STATUS_RANK: Record<StatusBand, number> = { lost: 0, worse: 1, level: 2, better: 3, winning: 4 };
export function statusBand(studentCp: number): StatusBand {
  // The one ladder (evalBand, census 2026-10-10) — this kept 90/300.
  const band = evalBand(studentCp);
  if (band === 'level') return 'level';
  if (band === 'decisive') return studentCp > 0 ? 'winning' : 'lost';
  return studentCp > 0 ? 'better' : 'worse';
}

/**
 * The STATUS band-change line (student-POV, DNA-terse, directional), or '' when
 * the assessment did not cross a band. Speaks only on a real change — the
 * "say-once standing fact" done right, so it's the general's opening read, never
 * a per-ply "you're better" drumbeat.
 */
/** The swing (cp) a band change must also clear to be said. */
export const STATUS_MIN_SWING = 50;

export function statusBandChange(studentCp: number, prevStudentCp: number): string {
  const cur = statusBand(studentCp);
  const prev = statusBand(prevStudentCp);
  if (cur === prev) return '';
  // A SWING TOO SMALL TO BE NEWS: +3.00 to +2.73 crosses the winning line and
  // changes nothing on the board (his Alapin, 19.Nd2 — the walk said "the
  // edge is gone, it's level again" at +2.7).
  if (Math.abs(studentCp - prevStudentCp) < STATUS_MIN_SWING) return '';
  const improved = STATUS_RANK[cur] > STATUS_RANK[prev];
  if (improved) {
    if (cur === 'winning') return `You're winning this now — technique from here.`;
    if (cur === 'better') return `You've taken the better side of this.`;
    return `You've clawed it back to level.`;
  }
  if (cur === 'lost') return `This has slipped away — make it as hard as you can.`;
  if (cur === 'worse') return `You've drifted to the worse side here.`;
  // Down from winning but still better: the edge is not gone.
  if (cur === 'better') return `You're still better, but the win isn't clear any more.`;
  return `The edge is gone — it's level again.`;
}

/** WINNING, BUT NOT OVER (6si_sctYAS0 #68, his "it is not over: the queenside
 *  pieces have not even started"): on the crossing into winning, the
 *  student's pieces still on their starting squares (two or more) are why the
 *  win still takes technique. Null when fewer than two are home. */
export function winningNotOver(fen: string, student: Color): string | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  const r = student === 'w' ? '1' : '8';
  const rights = fen.split(' ')[2] ?? '-';
  const home: Array<[string, string, string]> = [[`b${r}`, 'n', 'knight'], [`g${r}`, 'n', 'knight'], [`c${r}`, 'b', 'bishop'], [`f${r}`, 'b', 'bishop'], [`d${r}`, 'q', 'queen']];
  const out: string[] = [];
  for (const [sq, t, name] of home) { const p = c.get(sq as Square); if (p && p.type === t && p.color === student) out.push(`${name} on ${sq}`); }
  for (const [sq, right] of [[`a${r}`, student === 'w' ? 'Q' : 'q'], [`h${r}`, student === 'w' ? 'K' : 'k']]) {
    const p = c.get(sq as Square);
    if (p && p.type === 'r' && p.color === student && !rights.includes(right)) out.push(`rook on ${sq}`);
  }
  if (out.length < 2) return null;
  return `It is not over yet: your ${andList(out)} have not left their starting squares, so the win still takes technique.`;
}
