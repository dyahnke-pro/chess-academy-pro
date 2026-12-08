// NO MATE YET (his "no immediate mate exists for White"): the side NOT to
// move has three or more pieces near the other king, its queen among them, and two or more checks it
// could give, and none of them is mate — the attack looks dangerous but has
// no mate in one. Read as if the attacker were to move (chess.js). Data only;
// `teachingSentence` words it.
import { Chess, type Color } from 'chess.js';
import { asIfToMove } from './positionReadingService';

export interface NoMateYet { attacker: Color; king: string; checks: string[] }

export function noMateYet(fen: string): NoMateYet | null {
  let c: Chess;
  try { c = new Chess(fen); } catch { return null; }
  if (c.isGameOver()) return null;
  const defender = c.turn();
  const attacker: Color = defender === 'w' ? 'b' : 'w';
  const asIf = asIfToMove(fen, attacker);
  if (!asIf) return null;
  const a = new Chess(asIf);
  const king = a.board().flat().find((x) => x?.type === 'k' && x.color === defender)?.square;
  if (!king) return null;
  const kf = king.charCodeAt(0); const kr = Number(king[1]);
  const nearPieces = a.board().flat().filter((x) => x && x.color === attacker && x.type !== 'p' && x.type !== 'k'
    && Math.max(Math.abs(x.square.charCodeAt(0) - kf), Math.abs(Number(x.square[1]) - kr)) <= 3);
  // An attack, not a stray check: three pieces near the king, the queen one.
  if (nearPieces.length < 3 || !nearPieces.some((x) => x?.type === 'q')) return null;
  const checks: string[] = [];
  for (const m of a.moves({ verbose: true })) {
    if (!m.san.includes('+') && !m.san.includes('#')) continue;
    if (m.san.includes('#')) return null;
    checks.push(m.san);
  }
  if (checks.length < 2) return null;
  return { attacker, king, checks };
}
