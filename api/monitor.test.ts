import { describe, it, expect, vi } from 'vitest';

vi.mock('@vercel/blob', () => ({ put: vi.fn(), list: vi.fn(async () => ({ blobs: [] })) }));

import { mp3Verdict } from './monitor';

const mpeg = (bytes: number): ArrayBuffer => {
  const b = new Uint8Array(bytes);
  b[0] = 0xff; b[1] = 0xf3; // MPEG frame sync
  return b.buffer;
};

describe('the monitor reads the voice by its audio, not a Polly-sized floor', () => {
  it("passes Google's 2,016-byte clip for '.' (83 false alerts in 30 days)", () => {
    expect(mp3Verdict(mpeg(2016), 'audio/mpeg').ok).toBe(true);
  });
  it('passes an ID3-tagged clip', () => {
    const b = new Uint8Array(3000); b.set([0x49, 0x44, 0x33]);
    expect(mp3Verdict(b.buffer, 'audio/mpeg').ok).toBe(true);
  });
  it('fails an error body, a non-audio type and a stub', () => {
    expect(mp3Verdict(new TextEncoder().encode('{"error":"tts failed"}'.padEnd(3000)).buffer as ArrayBuffer, 'audio/mpeg').ok).toBe(false);
    expect(mp3Verdict(mpeg(2016), 'application/json').ok).toBe(false);
    expect(mp3Verdict(mpeg(100), 'audio/mpeg').ok).toBe(false);
  });
});
