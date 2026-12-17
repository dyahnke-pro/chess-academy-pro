// ONE COACH ON THE OPENINGS PLAY RUNG (PLAN-WHY-DECIDER.md fix P): the slip
// reveal (`buildSlipReveal`, OpeningPlayMode and the practice board) opens
// with the why unit — the better move named, the move being past — then the
// mistake kind and its habit. WHY_PRINT=1 appends it to the print.
import { describe, expect, it, vi } from 'vitest';
import { appendFileSync } from 'node:fs';
vi.mock('./appAuditor', () => ({ logAppAudit: () => Promise.resolve() }));
import { buildSlipReveal } from './discussionPractice';
import { MISTAKE_KIND_LINE } from './mistakeLadder';

describe('the Play rung slip reveal', () => {
  it('…Bg4 with the queen hanging: the unit, the kind, the habit', () => {
    const t = buildSlipReveal({ cpLoss: 900, fenBefore: 'rnb1kbnr/ppp1pppp/8/3q4/8/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 3', fenAfter: 'rn2kbnr/ppp1pppp/8/3q4/6b1/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 4', playedSan: 'Bg4', moverColor: 'b', bestSan: 'Qa5', bestPvSan: ['Qa5', 'd4', 'Nf6'], replyPvUci: ['c3d5', 'b8a6', 'f2f3'] });
    if (process.env.WHY_PRINT) appendFileSync('audit-reports/persona-why-print.txt', `## OPENINGS Play rung slip reveal — …Bg4\nAFTER:  ${t}\n\n`);
    expect(t).toMatch(/^Your Bg4 was a blunder\. It let their knight take your queen on d5\. Qa5 was the better move\./);
    expect(Object.values(MISTAKE_KIND_LINE).some((k) => t.includes(k))).toBe(true);
  });
});
