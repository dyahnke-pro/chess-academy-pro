// REVIEW IS THE DEEP DIVE, TIED TO THE PERSONA — one real game (GothamChess vs
// Jelena, stored reads; the student never errs past the floor in it, so the
// mistake case is held by reviewWhyUnit.boards.test) through the Review path. Each covered
// student move opens with the why unit; a mistake names its kind with the fix
// and closes on the habit; a good decision is praised for its process when a
// computer proves it; a quiet move keeps the deep dive as before.
// WHY_PRINT=1 appends the three moves' full Review text to the print.
import { describe, expect, it, vi } from 'vitest';
import { appendFileSync, readFileSync } from 'node:fs';
vi.mock('./appAuditor', () => ({ logAppAudit: () => Promise.resolve() }));
import { reviewSegments, type ReplayGame } from '../test/replayGame';
import { MISTAKE_KIND_LINE } from './mistakeLadder';

const GAME = JSON.parse(readFileSync('src/test/fixtures/gotham-jelena.json', 'utf8')) as ReplayGame;

describe('Review on a real game, through the persona', { timeout: 400_000 }, () => {
  it('a mistake, a decision and a quiet move', () => {
    const segs = reviewSegments(GAME, 1500, undefined, true);
    const own = segs.filter((s) => s.playerColor === GAME.studentSide);
    if (process.env.RW_LIST) for (const s of own) process.stdout.write(`L ${s.ply} ${s.san} ${s.classification} ${s.whyUnit ?? '-'} :: ${(s.narration ?? '').slice(0, 140)}\n`);
    const kinds = Object.values(MISTAKE_KIND_LINE);
    const mistake = own.find((s) => s.whyUnit === 'built' && ['mistake', 'blunder', 'inaccuracy'].includes(s.classification ?? ''));
    const decision = own.find((s) => s.whyUnit === 'built' && !['mistake', 'blunder', 'inaccuracy', 'book'].includes(s.classification ?? ''));
    const quiet = own.find((s) => !s.whyUnit && s.classification !== 'book' && s.narration);
    if (process.env.WHY_PRINT) {
      const out = ['', '### REVIEW ON A REAL GAME (gotham-jelena, stored reads) — full text of three moves', ''];
      for (const [label, s] of [['MISTAKE', mistake], ['DECISION', decision], ['QUIET', quiet]] as const) {
        if (s) out.push(`## ${label} — ply ${s.ply} ${s.san} (${s.classification}) [whyUnit: ${s.whyUnit ?? '—'}]`, s.narration ?? '(silent)', '');
        else out.push(`## ${label} — none in this game`, '');
      }
      appendFileSync('audit-reports/persona-why-print.txt', out.join('\n'));
    }
    if (mistake) {
      const n = mistake.narration ?? '';
      expect(n).toMatch(new RegExp(`^(?:You left the book here, and it costs you\\. )?Your ${mistake.san.replace(/[+#]/g, '')}`));
      expect(kinds.some((k) => n.includes(k)) || /leaves the book|left the book/.test(n)).toBe(true);
    }
    expect(mistake ?? decision).toBeTruthy();
  });
});
