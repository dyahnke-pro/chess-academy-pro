import { describe, expect, it, vi, beforeEach } from 'vitest';

const speakComputed = vi.fn().mockResolvedValue(undefined);
vi.mock('./speakComputed', () => ({ speakComputed: (...a: unknown[]) => speakComputed(...a) }));
vi.mock('./appAuditor', () => ({ logAppAudit: vi.fn() }));

import { learnVoiceAllows, registerLearnVoiceOwner, speakLearn } from './learnVoice';
import type { VoiceOwner } from './learnTurnDoor';

// THE TURN DOOR SPEAKS AGAIN (David 2026-12-06: "Let's hear what it has to
// say. No fire hose tho"), beside the mistake lesson. Free-play lines stay
// held; what the user asked for, a lesson, and the owner's own lines always
// speak. Only a mission silences the door and the mistake lesson.

describe('the Learn voice door', () => {
  beforeEach(() => speakComputed.mockClear());

  it('open (nothing owning the game): free-play lines are held, the rest speak', async () => {
    for (const channel of ['owner', 'asked', 'lesson', 'mistake', 'door', 'free-play'] as const) {
      await speakLearn(channel, { channel, forced: true, intent: 'learn' });
    }
    expect(speakComputed.mock.calls.map((c) => c[0])).toEqual(['owner', 'asked', 'lesson', 'mistake', 'door']);
  });

  it.each(['open', 'focus:tactics'] as const)('%s: the mistake lesson and the turn door speak', (owner) => {
    const off = registerLearnVoiceOwner((): VoiceOwner => owner);
    expect(learnVoiceAllows('mistake')).toBe(true);
    expect(learnVoiceAllows('door')).toBe(true);
    expect(learnVoiceAllows('free-play')).toBe(false);
    off();
  });

  it('a mission owns the game: the turn door is held', () => {
    const off = registerLearnVoiceOwner((): VoiceOwner => 'mission');
    expect(learnVoiceAllows('door')).toBe(false);
    off();
  });

  it('a mission owns the game: the mistake lesson is held, its own lines speak', async () => {
    const off = registerLearnVoiceOwner((): VoiceOwner => 'mission');
    await speakLearn('the lesson', { channel: 'mistake', forced: true, intent: 'learn-live' });
    expect(speakComputed).not.toHaveBeenCalled();
    await speakLearn('the mission line', { channel: 'owner', forced: true, intent: 'learn' });
    expect(speakComputed.mock.calls.map((c) => c[0])).toEqual(['the mission line']);
    off();
  });
});
