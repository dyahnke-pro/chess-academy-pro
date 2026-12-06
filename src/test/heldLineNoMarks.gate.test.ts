// A LINE THE VOICE HOLDS DRAWS NOTHING (David 2026-12-06: "a lot of silence
// with squares being highlighted … no arrows being drawn when moves were
// mentioned"). Learn's turn lines (`speakTrackA`) go through the held `door`
// channel; before this, a held line was logged "spoke" and its highlights went
// up on the on-air deadline with no audio.
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('held Learn lines', () => {
  it('speakTrackA checks the door before it logs, chains or marks anything', () => {
    const src = readFileSync('src/components/Coach/CoachTeachPage.tsx', 'utf8');
    const start = src.indexOf('const speakTrackA = (');
    expect(start).toBeGreaterThan(0);
    const body = src.slice(start, src.indexOf('\n            };', start));
    const gate = body.indexOf("if (!learnVoiceAllows('door'))");
    expect(gate, 'the door is checked').toBeGreaterThan(0);
    for (const later of ['chainLine(', 'revealMarks(', 'pendingAnswerRef.current']) {
      const at = body.indexOf(later);
      if (at >= 0) expect(at, `${later} comes after the door check`).toBeGreaterThan(gate);
    }
  });
});
