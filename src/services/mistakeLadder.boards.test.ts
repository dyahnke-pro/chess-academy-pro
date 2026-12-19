import { expect, it, vi } from 'vitest';
import { writeFileSync } from 'node:fs';
import { namesAnswer } from './mistakeLadder';
vi.mock('./appAuditor', () => ({ logAppAudit: () => Promise.resolve() }));
import { learnMistakeTurn, type LearnMistakeInput, type TurnRead } from './learnMistakeTurn';
import { NEW_GAME_MEMORY } from './mistakeLesson';
const read = (evaluation: number, lines: string[][]): TurnRead => ({ isMate: false, mateIn: null, evaluation, topLines: lines.map((moves) => ({ evaluation, mate: null, moves })) });
const base = { theirReplySan: null, studentReplySan: null, holdOf: () => undefined, memory: NEW_GAME_MEMORY, seatLed: false, habitNeed: {}, bar: { rating: 1200, conversion: 'grey' } } as const;
const cases: Array<[string, LearnMistakeInput]> = [
  ['worked example …Re4 (video 3)', { ...base, seat: 'you', fenBefore: 'r3r1k1/p4ppp/1pp5/n2p2N1/P7/2q5/5PPP/1Q2RBK1 b - - 2 23', playedSan: 'Re4', moverColor: 'black',
    before: read(-556, [['g7g6', 'e1e8', 'a8e8'], ['c3e1']]), after: read(-136, [['g5e4', 'd5e4', 'b1e4']]), costCp: 402, bestSan: 'g6',
    priorMove: { fenBefore: 'r3r1k1/p4ppp/1pp5/n2p4/P7/2q2N2/5PPP/1Q2RBK1 w - - 1 23', san: 'Ng5' }, ply: 46 }],
  ['Scandinavian …Bg4?? (queen left on d5)', { ...base, seat: 'you', fenBefore: 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3', playedSan: 'Bg4', moverColor: 'black',
    before: read(-40, [['d5a5', 'd2d4', 'g8f6']]), after: read(900, [['c3d5', 'b8a6', 'f2f3']]), costCp: 900, bestSan: 'Qa5',
    priorMove: { fenBefore: 'rnb1kbnr/ppp1pppp/8/3q4/8/8/PPPP1PPP/RNBQKBNR w KQkq - 0 3', san: 'Nc3' }, ply: 6 }],
  ['…Qg5?? walked past: d4 instead of Nxg5', { ...base, seat: 'you', fenBefore: 'rnb1kbnr/pppp1ppp/8/4p1q1/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', playedSan: 'd4', moverColor: 'white',
    before: read(900, [['f3g5', 'f8e7', 'g5f3']]), after: read(40, [['g5g6', 'f1d3']]), costCp: 860, bestSan: 'Nxg5',
    priorMove: { fenBefore: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', san: 'Qg5' }, ply: 5 }],
  ['9.Bxf6 (chesscom-1001055178, approved reference)', { ...base, seat: 'you', fenBefore: 'r2qk2r/ppp1bpp1/2n1pn1p/3p2B1/3P4/1P3PP1/P1P2PBP/RN1Q1RK1 w kq - 0 9', playedSan: 'Bxf6', moverColor: 'white',
    before: read(30, [['g5c1', 'f6d7', 'c1b2', 'e7f6', 'f3f4', 'e8g8']]), after: read(-42, [['e7f6', 'c2c3', 'c6e7', 'd1d3', 'e8g8', 'b1d2']]), costCp: 72, bestSan: 'Bc1', priorMove: null, ply: 17 }],
];
// FOUR REAL MISTAKES: every one is corrected, and nothing said before the
// answer rung names the answer. LADDER_PRINT=1 writes the rungs for reading.
it('four real mistakes climb the ladder without handing over the answer', () => {
  const out: string[] = [];
  for (const [name, c] of cases) {
    const t = learnMistakeTurn(c);
    out.push(`## ${name} [${t.silentWhy ?? ''} ${t.ew?.cause?.kind ?? ''}]`, `kind: ${t.ladder?.kind ?? '-'} · direction: ${t.ladder?.direction ?? '-'}`, `SAID WITH THE MOVE: ${t.text ?? '(silent)'}`);
    expect(t.ladder, name).not.toBeNull();
    expect(namesAnswer(t.text ?? '', c.bestSan, c.fenBefore), name).toBe(false);
    for (const r of t.ladder?.rungs ?? []) {
      out.push(`  rung ${r.rung}: ${r.text}`);
      if (r.rung !== 5) expect(namesAnswer(r.text, c.bestSan, c.fenBefore), `${name} rung ${r.rung}`).toBe(false);
    }
    out.push('');
  }
  if (process.env.LADDER_PRINT) writeFileSync('audit-reports/persona-ladder-rungs.txt', out.join('\n'));
});

// THE SLOTS (fix A, PLAN-WHY-DECIDER.md): a correction is the persona's slots
// and nothing else — their move, what yours allowed (one cause + its line), the
// habit; the better move's job and the cue wait for the Hint. Written failing
// on the rungs printed 2026-12-17 (the coordinator's read).
const byName = (n: string): LearnMistakeInput => cases.find(([k]) => k.startsWith(n))![1];
const sentences = (t: string | null): string[] => (t ?? '').split(/(?<=[.!?])\s+/).filter((x) => x.trim());
it('Scandinavian: the correction is its slots — one cause and its line, nothing outside a slot', () => {
  const t = learnMistakeTurn(byName('Scandinavian'));
  const s = t.ladder!.slots;
  expect(s.allowed.text).toBeTruthy();
  expect(t.text).toBe([s.theirMove.text, s.allowed.text, s.habit.text].filter(Boolean).join(' '));
  expect(t.text).not.toMatch(/perpetual/);
  expect((t.text!.match(/queen on d5/g) ?? []).length).toBeLessThanOrEqual(1);
  expect(sentences(t.text).length).toBeLessThanOrEqual(4);
});
it('Qg5 walked past: a free queen missed is "didn\'t check", and the cue names a kind of move, not the answer', () => {
  const t = learnMistakeTurn(byName('…Qg5'));
  expect(t.ladder!.kind).toBe('didnt-check');
  const cue = t.ladder!.rungs.find((r) => r.rung === 3)!.text;
  expect(cue).not.toMatch(/taken|take it/i);
  expect(cue).toMatch(/capture|loose/i);
});
it('Bxf6: rung 2 gives the better move\'s job WITH its why', () => {
  const r2 = learnMistakeTurn(byName('9.Bxf6')).ladder!.rungs.find((r) => r.rung === 2)!.text;
  expect(r2).not.toMatch(/head on to b2\.$/);
  expect(r2).not.toMatch(/\d/);
});
it('Bxf6: rung 3 never speaks of a piece in the present tense that has already moved', () => {
  const r3 = learnMistakeTurn(byName('9.Bxf6')).ladder!.rungs.find((r) => r.rung === 3)?.text ?? '';
  expect(r3).not.toMatch(/Your bishop on g5 is\b/);
});
it('Scandinavian: rung 3 adds to rung 2, never repeats it', () => {
  const l = learnMistakeTurn(byName('Scandinavian')).ladder!;
  const r2 = l.rungs.find((r) => r.rung === 2)!.text; const r3 = l.rungs.find((r) => r.rung === 3)?.text ?? '';
  expect(/queen/.test(r2) && /queen/.test(r3)).toBe(false);
});
// FIX C (the why unit): every correction gives the contrast — the move played
// against the better one — with its cause, its proving line and the concept's
// fixed name, in the brief cap. The right why for each board was written by
// hand first (PLAN-WHY-DECIDER.md rule 5); the unit must match its cause.
const HAND_WHY: Record<string, { kind: string; direction: string; piece: string | null; square: string | null; concept: string }> = {
  worked: { kind: 'material', direction: 'loss', piece: 'r', square: 'e4', concept: 'board:losing-exchange' },   // the rook on e4 goes for the knight
  Scandinavian: { kind: 'material', direction: 'loss', piece: 'q', square: 'd5', concept: 'board:hanging-queen' }, // Nxd5 takes the queen for nothing
  '…Qg5': { kind: 'material', direction: 'gain', piece: 'q', square: 'g5', concept: 'board:free-queen' },       // the queen was there to take
  // The approved reference: the last dark-squared bishop held d4 (the positional
  // reader's proven cause outranks the line's softer bishop-pair difference).
  // The cause is the dark squares round d4 the bishop held: the colour complex
  // (the wiring sweep named `colour-conceded`, 2026-12-18; it fell back on the
  // line's bishop-pair difference before).
  '9.Bxf6': { kind: 'computed', direction: 'loss', piece: null, square: null, concept: 'board:colour-complex' },
};
// THE CONTRAST ADDS NEW INFORMATION (COACH-VOICE §9): the better move's own
// mechanism, or what the played move did wrong — never the cause turned round
// ("the better move kept your queen safe"). Written by hand from each board:
// Re4 — the rook goes where their knight on g5 already hits it (g6's flight
// square is not the job: the cause is the rook, not the king — comb fix 1);
// the other three have only the inverse of their cause, so they say none.
const HAND_CONTRAST: Record<string, string | null> = {
  worked: null,   // the cause names the rook, the knight and e4 — "you put your rook on a square their knight hits" said it again (comb 17)
  Scandinavian: null,
  '…Qg5': null,
  '9.Bxf6': null,
};
it('every correction gives the contrast: the move played against the better one, with why', () => {
  for (const [name, c] of cases) {
    const key = Object.keys(HAND_WHY).find((k) => name.startsWith(k))!;
    const t = learnMistakeTurn(c);
    const why = t.ladder!.why;
    expect(why.unit, name).not.toBeNull();
    const u = why.unit!;
    const want = HAND_WHY[key];
    expect({ kind: u.cause.kind, direction: u.cause.direction, piece: u.cause.piece, square: u.cause.square, concept: u.concept }, name).toEqual(want);
    // The contrast is the better move, legal on the board; the proof is a
    // legal line from the board the move was played on.
    expect(u.contrast).toEqual({ san: c.bestSan, role: 'better' });
    expect(u.proof.sans.length).toBe(u.proof.uci.length);
    expect(u.proof.fen).toBe(c.fenBefore);
    // It IS the allowed slot, said with the move, and it fits the brief cap.
    const text = (why as { text: string }).text;
    expect(t.ladder!.slots.allowed.text).toBe(text);
    expect(t.ladder!.slots.allowed.computer).toBe('whyUnit');
    const contrast = HAND_CONTRAST[key];
    if (contrast) expect(text, name).toContain(contrast);
    // Never the cause turned round.
    expect(text, name).not.toMatch(/better move (kept|won|avoided)|kept your \w+ safe|kept the material level/);
    if (!contrast) expect(sentences(text).length, name).toBeLessThanOrEqual(name.startsWith('9.Bxf6') ? 2 : 1);
    expect(text.split(/\s+/).length).toBeLessThanOrEqual(30);
    expect(sentences(text).length).toBeLessThanOrEqual(2);
    expect(text).not.toMatch(/\d{2,}|centipawn|points? of/);
    expect(namesAnswer(text, c.bestSan, c.fenBefore)).toBe(false);
  }
});

// COMB 17 (the reprint, 2026-12-17): what the ladder still said wrong.
const rung = (n: string, id: number): string => learnMistakeTurn(byName(n)).ladder!.rungs.find((r) => r.rung === id)?.text ?? '';
it('Bxf6: a guard given up with nothing lost at once is not a check skipped (17.1)', () => {
  const l = learnMistakeTurn(byName('9.Bxf6')).ladder!;
  expect(l.kind).not.toBe('didnt-check');
  expect(rung('9.Bxf6', 6)).not.toMatch(/Blunder check|run CCT/);
});
it('Bxf6: rungs 2 and 5 give the better move a job — no bare destination, no threat it met (17.3)', () => {
  expect(rung('9.Bxf6', 2)).not.toMatch(/met it/);
  expect(rung('9.Bxf6', 2)).toBe('There was a better move here: it would keep both your bishops.');
  expect(rung('9.Bxf6', 5)).toBe('Bc1 was the move — it would keep both your bishops.');
});
it('…Re4: no flight-square job when the cause is the rook (17.4)', () => {
  expect(rung('worked', 2)).not.toMatch(/luft|flight/);
  expect(rung('worked', 5)).not.toMatch(/luft|flight/);
});
it('…Re4: rung 1 says its cause once — no "you put your rook on a square their knight hits" (17.5)', () => {
  expect(rung('worked', 1)).toBe('Your move let their knight take your rook on e4: losing the exchange.');
});
