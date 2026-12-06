import { describe, it, expect } from 'vitest';
import { resolveVoiceSpeed, DEFAULT_VOICE_SPEED } from './voiceSpeed';

describe('resolveVoiceSpeed', () => {
  it('a fresh profile speaks at the new default', () => {
    expect(resolveVoiceSpeed(undefined, undefined)).toBe(DEFAULT_VOICE_SPEED);
  });
  it('an untouched old default (1.0) moves to the new default', () => {
    expect(resolveVoiceSpeed(1.0, undefined)).toBe(DEFAULT_VOICE_SPEED);
  });
  it('a chosen 1.0 is kept', () => {
    expect(resolveVoiceSpeed(1.0, true)).toBe(1.0);
  });
  it('any other stored speed is the student’s own', () => {
    expect(resolveVoiceSpeed(1.25, undefined)).toBe(1.25);
    expect(resolveVoiceSpeed(0.75, undefined)).toBe(0.75);
  });
  it('clamps to the slider range', () => {
    expect(resolveVoiceSpeed(3, true)).toBe(1.5);
  });
});
