// A REAL ThoughtFact to vary in a test, built by the real producer.
//
// Hand-rolling one from literals does not compile and should not: `kind`,
// `group`, `computer` and `source` are each a closed union of what actually
// exists (a `Record<Union, …>` so a new member fails to compile until it is
// answered for), and a test that invents `computer: 'findLoosePieces'` is
// asserting on a computer the app does not have. So take a fact the producer
// really built on a real board and override only the fields under test.
import { Chess } from 'chess.js';
import { moveThoughtFacts } from '../services/moveThoughtFacts';
import { writerFor } from '../services/writerRegister';
import { captureContextsAlong } from '../services/pvPlayback';
import type { ThoughtFact } from '../services/thoughtComposer';
import type { AnalysisLine } from '../types';

const L = (moves: string[], evaluation: number): AnalysisLine =>
  ({ rank: 1, evaluation, moves, mate: null, depth: 14 } as unknown as AnalysisLine);

const SANS = ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3'];
const READS = {
  before: [L(['b1c3', 'd5a5', 'd2d4'], 45), L(['g1f3', 'c8g4', 'f1e2'], 30), L(['d2d4', 'e7e5', 'g1f3'], 20)],
  after: [L(['d5a5', 'd2d4', 'g8f6'], 45)], passBefore: [], passAfter: [],
};

/** Every fact the lesson writer computes for Nc3 against …Qxd5. */
export function realThoughtFacts(): ThoughtFact[] {
  const c = new Chess();
  const fens: string[] = [];
  for (const s of SANS) { fens.push(c.fen()); c.move(s); }
  return moveThoughtFacts({
    studentRating: 400, moveReads: writerFor('lesson').moveReads, plainThreatsSeen: false, phrases: null,
    story: false, namesOpening: false, poolDepth: false, theory: true, tense: 'now', namesPlayedMove: true,
    fenBefore: fens[4], san: 'Nc3', prev: captureContextsAlong(fens[0], SANS)[4], moverIsStudent: true,
    line: ['Qa5', 'd4', 'Nf6'], history: SANS.slice(0, 4),
    theirLast: { fenBefore: fens[3], san: 'Qxd5' }, reads: READS, costCp: 0,
  });
}

/** One real fact, with the fields under test overridden. `id` and `claims`
 *  follow the text so two varied copies are two facts, not one. */
export function aThoughtFact(over: Partial<ThoughtFact> & Pick<ThoughtFact, 'text'>): ThoughtFact {
  const built = realThoughtFacts();
  if (built.length === 0) throw new Error('the producer built no facts — the fixture is broken, not the test');
  return { ...built[0], id: `fx:${over.text}`, claims: [`fx:${over.text}`], ...over };
}
