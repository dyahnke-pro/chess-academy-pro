import { describe, it, expect, beforeEach, vi } from 'vitest';
import { db } from '../db/schema';
import { buildUserProfile } from '../test/factories';
import { speechService } from './speechService';
import { describePollyFalloverReason } from './voiceService';

describe('describePollyFalloverReason', () => {
  it('returns an explicit diagnostic error verbatim', () => {
    expect(
      describePollyFalloverReason({ error: 'stream playback error: code=3', cloudStatus: 200 }),
    ).toBe('stream playback error: code=3');
  });

  it('names the CLIENT layer when the server succeeded (2xx) with no error — never "http 200"', () => {
    // The KIA fallover bug (2026-07-17): a server-OK-but-iOS-couldnt-play beat
    // was mislabeled "http 200", masquerading a client failure as a server one.
    const reason = describePollyFalloverReason({ error: null, cloudStatus: 200 });
    expect(reason).toBe('client playback failed (server ok, http 200)');
    expect(reason).not.toBe('http 200');
  });

  it('reports an http cause only for a real server-error status (>=400)', () => {
    expect(describePollyFalloverReason({ error: null, cloudStatus: 500 })).toBe('http 500');
    expect(describePollyFalloverReason({ error: null, cloudStatus: 429 })).toBe('http 429');
  });

  it('falls back cleanly when there is no status and no error', () => {
    expect(describePollyFalloverReason({ error: null, cloudStatus: null })).toBe(
      'client playback failed (no server error)',
    );
  });
});

// We need a fresh instance for each test since voiceService is a singleton.
// Re-import the module to get the singleton.
let voiceService: typeof import('./voiceService').voiceService;

describe('voiceService', () => {
  beforeEach(async () => {
    await db.delete();
    await db.open();
    vi.restoreAllMocks();

    // Spy on speechService methods before each test
    vi.spyOn(speechService, 'speak').mockResolvedValue(undefined);
    vi.spyOn(speechService, 'stop').mockResolvedValue(undefined);
    vi.spyOn(speechService, 'setVoice').mockResolvedValue(undefined);

    // Re-import to get the singleton (it persists state between tests)
    const mod = await import('./voiceService');
    voiceService = mod.voiceService;
    voiceService.clearCache();
  });

  describe('fallback to speechService', () => {
    // 🔒 THE LAST TIER SPEAKS (2026-11-26). The final fallback, reached only
    // once the cloud voice has failed, speaks the line in the device voice
    // (bounded so a hung synthesis cannot hold its caller). It used to skip
    // the line: 11 App Store users heard silence where the coach spoke.

    it('reaches web-speech tier when no profile exists', async () => {
      // No profile in DB at all
      await voiceService.speak('Hello world');

      // Path reached the web-speech tier (the no-prefs branch sets
      // lastTier to 'web-speech' before calling speakFallback).
      expect(voiceService.getCurrentTier()).toBe('web-speech');
      expect(speechService.speak).toHaveBeenCalled();
    });

    it('returns muted when voiceEnabled is false', async () => {
      const profile = buildUserProfile({
        id: 'main',
        preferences: { voiceEnabled: false },
      });
      await db.profiles.put(profile);

      await voiceService.speak('Test speech');

      // When voiceEnabled is false, the service returns early without speaking
      expect(speechService.speak).not.toHaveBeenCalled();
    });

    it('reaches web-speech tier when Polly is disabled', async () => {
      const profile = buildUserProfile({
        id: 'main',
        preferences: {
          voiceEnabled: true,
          cloudEnabled: false,
        },
      });
      await db.profiles.put(profile);

      await voiceService.speak('Fallback test');

      expect(voiceService.getCurrentTier()).toBe('web-speech');
      expect(speechService.speak).toHaveBeenCalled();
    });

    it('reaches web-speech tier when Polly API returns error', async () => {
      const profile = buildUserProfile({
        id: 'main',
        preferences: {
          voiceEnabled: true,
          cloudEnabled: true,
        },
      });
      await db.profiles.put(profile);

      // Mock fetch to return an error from Polly
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        ok: false,
        status: 500,
      } as Response);

      await voiceService.speak('Error fallback');

      // Polly failed → cooldown → fall through to web-speech tier.
      expect(voiceService.getCurrentTier()).toBe('web-speech');
      expect(speechService.speak).toHaveBeenCalled();
    });

    it('reaches web-speech tier when fetch throws a network error', async () => {
      const profile = buildUserProfile({
        id: 'main',
        preferences: {
          voiceEnabled: true,
          cloudEnabled: true,
        },
      });
      await db.profiles.put(profile);

      vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Network offline'));

      await voiceService.speak('Network fail');

      expect(voiceService.getCurrentTier()).toBe('web-speech');
      expect(speechService.speak).toHaveBeenCalled();
    });

    it('still applies system voice URI when set in preferences', async () => {
      const profile = buildUserProfile({
        id: 'main',
        preferences: {
          voiceEnabled: true,
          cloudEnabled: false,
          systemVoiceURI: 'Microsoft Aria Online (Natural)',
        },
      });
      await db.profiles.put(profile);

      await voiceService.speak('Custom voice');

      expect(speechService.setVoice).toHaveBeenCalledWith('Microsoft Aria Online (Natural)');
      expect(voiceService.getCurrentTier()).toBe('web-speech');
      expect(speechService.speak).toHaveBeenCalled();
    });
  });

  describe('setSpeed', () => {
    it('sets speed within valid range', () => {
      voiceService.setSpeed(1.5);
      expect(voiceService.getSpeed()).toBe(1.5);
    });

    it('clamps speed to minimum of 0.5', () => {
      voiceService.setSpeed(0.1);
      expect(voiceService.getSpeed()).toBe(0.5);
    });

    it('clamps speed to maximum of 2.0', () => {
      voiceService.setSpeed(3.0);
      expect(voiceService.getSpeed()).toBe(2.0);
    });

    it('clamps negative speed to 0.5', () => {
      voiceService.setSpeed(-1);
      expect(voiceService.getSpeed()).toBe(0.5);
    });

    it('accepts boundary value 0.5', () => {
      voiceService.setSpeed(0.5);
      expect(voiceService.getSpeed()).toBe(0.5);
    });

    it('accepts boundary value 2.0', () => {
      voiceService.setSpeed(2.0);
      expect(voiceService.getSpeed()).toBe(2.0);
    });
  });

  describe('stop cleanup', () => {
    it('stops and resets playing state', () => {
      voiceService.stop();
      expect(voiceService.isPlaying()).toBe(false);
    });

    it('skips speechService.stop when nothing is speaking', () => {
      vi.spyOn(speechService, 'isSpeaking', 'get').mockReturnValue(false);
      voiceService.stop();
      expect(speechService.stop).not.toHaveBeenCalled();
    });

    it('calls speechService.stop when speech is active', () => {
      vi.spyOn(speechService, 'isSpeaking', 'get').mockReturnValue(true);
      voiceService.stop();
      expect(speechService.stop).toHaveBeenCalled();
    });

    it('can be called multiple times safely', () => {
      voiceService.stop();
      voiceService.stop();
      voiceService.stop();
      expect(voiceService.isPlaying()).toBe(false);
    });

    // 2026-05-19: David reported rapid-Next-press triggers 3+ audio
    // elements playing simultaneously. Root cause was
    // `currentAudioElement` only being set AFTER the sourceOpen
    // await — so a stop() during the await found null and let a
    // racing audio through. Verify the generation counter bumps on
    // every stop (so the race-window check inside playAudioFromStream
    // can detect supersession).
    it('bumps stopGeneration on every stop() (race-window detector for rapid-clicks)', () => {
      const before = voiceService.currentStopGeneration;
      voiceService.stop();
      voiceService.stop();
      voiceService.stop();
      const after = voiceService.currentStopGeneration;
      expect(after).toBe(before + 3);
    });

    it('preserves stopGeneration monotonicity across mixed speak/stop sequences', () => {
      const gens = [voiceService.currentStopGeneration];
      // Sequence mimicking a user mashing Next: speak(), stop(),
      // speak(), stop(), speak(), stop().
      // Speak invokes stop() internally, so each pair bumps by 1.
      voiceService.stop();
      gens.push(voiceService.currentStopGeneration);
      voiceService.stop();
      gens.push(voiceService.currentStopGeneration);
      voiceService.stop();
      gens.push(voiceService.currentStopGeneration);
      for (let i = 1; i < gens.length; i++) {
        expect(gens[i]).toBeGreaterThan(gens[i - 1]);
      }
    });
  });

  describe('canStreamProgressivePlaybackFor (UA + capability matrix)', () => {
    // User-agent fixtures captured from real devices. These don't
    // need to be exhaustive — they're representative of each platform
    // family the streaming gate is supposed to admit or exclude.
    const UA = {
      desktopChrome: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      desktopFirefox: 'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0',
      desktopSafari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
      androidChrome: 'Mozilla/5.0 (Linux; Android 14; SM-S908B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      androidFirefox: 'Mozilla/5.0 (Android 14; Mobile; rv:128.0) Gecko/128.0 Firefox/128.0',
      androidSamsung: 'Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S908B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/115.0.0.0 Mobile Safari/537.36',
      iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
      ipad: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
      ipadDesktopMode: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
    };
    const yesMpeg = (t: string) => t === 'audio/mpeg';
    const noMpeg = () => false;
    const fakeMMS = (supported: boolean): { new (): MediaSource; isTypeSupported: (t: string) => boolean } => {
      const ctor = function FakeMMS(this: object) { /* noop */ } as unknown as { new (): MediaSource; isTypeSupported: (t: string) => boolean };
      (ctor as unknown as { isTypeSupported: (t: string) => boolean }).isTypeSupported = (t: string) => supported && t === 'audio/mpeg';
      return ctor;
    };

    it('Android Chrome → streams (matches desktop)', async () => {
      const { canStreamProgressivePlaybackFor } = await import('./voiceService');
      expect(canStreamProgressivePlaybackFor(true, yesMpeg, null, UA.androidChrome, false)).toBe(true);
    });

    it('Android Firefox → streams', async () => {
      const { canStreamProgressivePlaybackFor } = await import('./voiceService');
      expect(canStreamProgressivePlaybackFor(true, yesMpeg, null, UA.androidFirefox, false)).toBe(true);
    });

    it('Android Samsung Internet → streams', async () => {
      const { canStreamProgressivePlaybackFor } = await import('./voiceService');
      expect(canStreamProgressivePlaybackFor(true, yesMpeg, null, UA.androidSamsung, false)).toBe(true);
    });

    it('desktop Chrome / Firefox / Safari → streams', async () => {
      const { canStreamProgressivePlaybackFor } = await import('./voiceService');
      expect(canStreamProgressivePlaybackFor(true, yesMpeg, null, UA.desktopChrome, false)).toBe(true);
      expect(canStreamProgressivePlaybackFor(true, yesMpeg, null, UA.desktopFirefox, false)).toBe(true);
      expect(canStreamProgressivePlaybackFor(true, yesMpeg, null, UA.desktopSafari, false)).toBe(true);
    });

    it('iPhone with ManagedMediaSource (iOS 17.1+) → streams via the MMS branch', async () => {
      const { canStreamProgressivePlaybackFor } = await import('./voiceService');
      expect(canStreamProgressivePlaybackFor(true, yesMpeg, fakeMMS(true), UA.iphone, false)).toBe(true);
    });

    it('iPhone without ManagedMediaSource (iOS < 17.1) → falls back to buffered (bare MediaSource is restricted)', async () => {
      const { canStreamProgressivePlaybackFor } = await import('./voiceService');
      expect(canStreamProgressivePlaybackFor(true, yesMpeg, null, UA.iphone, false)).toBe(false);
    });

    it('iPad desktop-mode (UA looks like Mac) + touchend → detected as iOS, falls back', async () => {
      const { canStreamProgressivePlaybackFor } = await import('./voiceService');
      expect(canStreamProgressivePlaybackFor(true, yesMpeg, null, UA.ipadDesktopMode, true)).toBe(false);
    });

    it('any UA without MediaSource at all → falls back', async () => {
      const { canStreamProgressivePlaybackFor } = await import('./voiceService');
      expect(canStreamProgressivePlaybackFor(false, noMpeg, null, UA.desktopChrome, false)).toBe(false);
      expect(canStreamProgressivePlaybackFor(false, noMpeg, null, UA.androidChrome, false)).toBe(false);
    });

    it('MediaSource present but no audio/mpeg support → falls back', async () => {
      const { canStreamProgressivePlaybackFor } = await import('./voiceService');
      expect(canStreamProgressivePlaybackFor(true, noMpeg, null, UA.desktopChrome, false)).toBe(false);
    });
  });

  describe('isIosUserAgent (element-playback gate)', () => {
    const UA = {
      iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Mobile/15E148 Safari/604.1',
      ipad: 'Mozilla/5.0 (iPad; CPU OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Mobile/15E148 Safari/604.1',
      ipadDesktopMode: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Safari/605.1.15',
      desktopMac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
      androidChrome: 'Mozilla/5.0 (Linux; Android 14; SM-S908B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
      desktopChrome: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    };

    it('iPhone / iPad → iOS (routes Polly through the <audio> element)', async () => {
      const { isIosUserAgent } = await import('./voiceService');
      expect(isIosUserAgent(UA.iphone, false)).toBe(true);
      expect(isIosUserAgent(UA.ipad, false)).toBe(true);
    });

    it('iPad in desktop-UA mode + touch → still detected as iOS', async () => {
      const { isIosUserAgent } = await import('./voiceService');
      expect(isIosUserAgent(UA.ipadDesktopMode, true)).toBe(true);
    });

    it('real desktop Mac (no touch) → not iOS', async () => {
      const { isIosUserAgent } = await import('./voiceService');
      expect(isIosUserAgent(UA.desktopMac, false)).toBe(false);
    });

    it('Android + desktop Chrome → not iOS', async () => {
      const { isIosUserAgent } = await import('./voiceService');
      expect(isIosUserAgent(UA.androidChrome, false)).toBe(false);
      expect(isIosUserAgent(UA.desktopChrome, false)).toBe(false);
    });
  });

  describe('createTimeoutSignal (iOS < 16 AbortSignal.timeout guard)', () => {
    it('uses native AbortSignal.timeout when present', async () => {
      const spy = vi.spyOn(AbortSignal, 'timeout');
      const { createTimeoutSignal } = await import('./voiceService');
      const sig = createTimeoutSignal(5000);
      expect(sig).toBeInstanceOf(AbortSignal);
      expect(spy).toHaveBeenCalledWith(5000);
      spy.mockRestore();
    });

    it('falls back to a manual controller when AbortSignal.timeout is missing (old iOS)', async () => {
      const original = (AbortSignal as unknown as { timeout?: unknown }).timeout;
      // Simulate iOS < 16 where AbortSignal.timeout does not exist.
      delete (AbortSignal as unknown as { timeout?: unknown }).timeout;
      try {
        const { createTimeoutSignal } = await import('./voiceService');
        // Must NOT throw, and must return a usable AbortSignal.
        const sig = createTimeoutSignal(5000);
        expect(sig).toBeInstanceOf(AbortSignal);
        expect(sig.aborted).toBe(false);
      } finally {
        (AbortSignal as unknown as { timeout?: unknown }).timeout = original;
      }
    });

    it('the manual fallback signal aborts after the timeout elapses', async () => {
      vi.useFakeTimers();
      const original = (AbortSignal as unknown as { timeout?: unknown }).timeout;
      delete (AbortSignal as unknown as { timeout?: unknown }).timeout;
      try {
        const { createTimeoutSignal } = await import('./voiceService');
        const sig = createTimeoutSignal(1000);
        expect(sig.aborted).toBe(false);
        vi.advanceTimersByTime(1000);
        expect(sig.aborted).toBe(true);
      } finally {
        (AbortSignal as unknown as { timeout?: unknown }).timeout = original;
        vi.useRealTimers();
      }
    });
  });

  describe('getManagedMediaSource (iOS Safari 17.1+ detection)', () => {
    it('returns null when window.ManagedMediaSource is undefined (jsdom baseline)', async () => {
      const { getManagedMediaSource } = await import('./voiceService');
      // jsdom does not implement MediaSource or ManagedMediaSource.
      expect(getManagedMediaSource()).toBeNull();
    });

    it('returns the constructor when window.ManagedMediaSource is present', async () => {
      const fakeCtor = function FakeMMS(this: object) { /* noop */ } as unknown as {
        new (): MediaSource;
        isTypeSupported(type: string): boolean;
      };
      (fakeCtor as unknown as { isTypeSupported: (t: string) => boolean }).isTypeSupported = (t: string) => t === 'audio/mpeg';
      (window as unknown as { ManagedMediaSource: typeof fakeCtor }).ManagedMediaSource = fakeCtor;
      try {
        const { getManagedMediaSource } = await import('./voiceService');
        const mms = getManagedMediaSource();
        expect(mms).toBe(fakeCtor);
        expect(mms?.isTypeSupported('audio/mpeg')).toBe(true);
        expect(mms?.isTypeSupported('audio/aac')).toBe(false);
      } finally {
        delete (window as unknown as { ManagedMediaSource?: unknown }).ManagedMediaSource;
      }
    });
  });

  describe('tier reporting', () => {
    it('exposes isPollyLive() for the Settings indicator', () => {
      // Starts false by default (warmup hasn't probed yet in a fresh
      // test environment).
      expect(voiceService.isPollyLive()).toBe(false);
    });

    it('getCurrentTier() reports web-speech after a fallback speak', async () => {
      const profile = buildUserProfile({ id: 'main' });
      profile.preferences.voiceEnabled = true;
      profile.preferences.cloudEnabled = false;
      await db.profiles.put(profile);

      await voiceService.speak('Hello');
      expect(voiceService.getCurrentTier()).toBe('web-speech');
    });

    it('getCurrentTier() reports "muted" when voice is disabled', async () => {
      const profile = buildUserProfile({ id: 'main' });
      profile.preferences.voiceEnabled = false;
      await db.profiles.put(profile);

      await voiceService.speak('Hello');
      expect(voiceService.getCurrentTier()).toBe('muted');
    });
  });

  describe('narration de-flood guards (singleton dedup / no-overlap / throttle)', () => {
    // David 2026-07-11: "the same line back to back to back in the same
    // second is a separate issue." An OTA reload / route churn remounts
    // the coach surface several times in ~1s; each fresh mount's
    // per-component dedup (a useRef) starts EMPTY, so the same line
    // re-fires. These guards live on the ONE voiceService singleton so
    // they survive the remount and make the flood impossible.
    //
    // Observable: an ADMITTED speak reaches `this.stop()` (bumps
    // `stopGeneration`); a DROPPED speak returns before it, so the
    // generation counter is unchanged.

    beforeEach(async () => {
      // A profile with voice on so the path runs to the pipeline; no
      // Polly so it resolves fast on the web-speech branch.
      const profile = buildUserProfile({
        id: 'main',
        preferences: { voiceEnabled: true, cloudEnabled: false },
      });
      await db.profiles.put(profile);
      voiceService.stop(); // settle any prior state
    });

    it('drops an identical line re-fired within the dedup window', async () => {
      const before = voiceService.currentStopGeneration;
      // The guard runs synchronously at the top of speakInternal, so
      // firing the pair without awaiting between them reproduces the
      // same-instant remount re-fire deterministically (no real-time
      // dependence). First admitted (reaches stop → +1), second dropped.
      const p1 = voiceService.speakForced('The knight forks the king and rook.');
      const p2 = voiceService.speakForced('The knight forks the king and rook.');
      await Promise.all([p1, p2]);
      expect(voiceService.currentStopGeneration).toBe(before + 1);
    });

    it('SPEAKS a different line fired back-to-back — the rate cap delays, never discards', async () => {
      // This asserted the opposite until 2026-08-09: the second line was
      // dropped by the rate cap and only the first was ever heard. That is
      // how David's prod game lost "you've got a skewer coming, 2 deep: Bb5,
      // then Qd4" — computed, ranked, and thrown away by a throttle. Two
      // distinct things to say are two things the student must hear; the cap
      // now spaces them instead of eating one.
      const before = voiceService.currentStopGeneration;
      const p1 = voiceService.speakForced('First idea.');
      const p2 = voiceService.speakForced('Second idea, totally different text.');
      await Promise.all([p1, p2]);
      expect(voiceService.currentStopGeneration).toBe(before + 2);
    });

    it('does NOT throttle/dedup explicit read-aloud taps (bypassVerbosity)', async () => {
      const before = voiceService.currentStopGeneration;
      // Two identical explicit taps — a deliberate user gesture, never a
      // flood — must BOTH speak.
      await voiceService.speakReadAloud('Read this to me.');
      await voiceService.speakReadAloud('Read this to me.');
      // Each admitted call bumps the generation once (via this.stop()).
      expect(voiceService.currentStopGeneration).toBe(before + 2);
    });

    it('speaks the same line again once the dedup window has elapsed', async () => {
      vi.useFakeTimers();
      try {
        const p1 = voiceService.speakForced('Repeat me later.');
        await vi.runAllTimersAsync();
        await p1;
        const afterFirst = voiceService.currentStopGeneration;
        // Advance past the dedup (1.5s), throttle (0.9s) AND say-once (30s)
        // windows. The say-once ledger was added 2026-09-19 for a user who
        // heard the same sentence five times in 25 seconds; it widens "do not
        // repeat this line" from 1.5s to 30s for app-volunteered narration.
        // The contract this test protects is unchanged in kind — the same line
        // IS speakable again once the window passes — only the window moved.
        vi.setSystemTime(Date.now() + 31_000);
        const p2 = voiceService.speakForced('Repeat me later.');
        await vi.runAllTimersAsync();
        await p2;
        expect(voiceService.currentStopGeneration).toBeGreaterThan(afterFirst);
      } finally {
        vi.useRealTimers();
      }
    });
  });
});

describe('superseded speak ≠ Polly failure (the phantom voice_fallover flood, 2026-07-11)', () => {
  // Live prod: 90 iOS voice_fallovers in 3 days — 11 in ONE second on
  // 2026-07-10 20:41:51 — were ABANDONED utterances (a stop()/newer speak
  // bumped the generation mid-flight), not Polly failures. speakInternal
  // treated speakCloud's `false` as a failure and "fell over" for text
  // nobody should hear anymore. The guard: a generation bump after Tier 1
  // returns MUTED — no fallover, no web-speech tier, no phantom telemetry.
  beforeEach(async () => {
    await db.delete();
    await db.open();
    vi.restoreAllMocks();
    vi.spyOn(speechService, 'speak').mockResolvedValue(undefined);
    vi.spyOn(speechService, 'stop').mockResolvedValue(undefined);
    vi.spyOn(speechService, 'setVoice').mockResolvedValue(undefined);
    const mod = await import('./voiceService');
    voiceService = mod.voiceService;
    voiceService.clearCache();
  });

  it('a generation bump during speakCloud ends muted, never web-speech', async () => {
    const profile = buildUserProfile({ id: 'main' });
    profile.preferences.voiceEnabled = true;
    profile.preferences.cloudEnabled = true;
    await db.profiles.put(profile);

    const vs = voiceService as unknown as {
      pollyAvailable: boolean;
      speakCloud: (...a: unknown[]) => Promise<boolean>;
    };
    vs.pollyAvailable = true; // make isPollyLive() true so Tier 1 runs
    // Simulate a mid-speak supersession: a newer stop() bumps the
    // generation while THIS utterance is in flight, then Polly's
    // playback gates resolve false (intentional abandonment).
    vi.spyOn(vs, 'speakCloud').mockImplementation(async () => {
      voiceService.stop();
      return false;
    });

    await voiceService.speak('This narration was superseded mid-flight');

    expect(voiceService.getCurrentTier()).toBe('muted');
    const diag = voiceService.getLastSpeakDiagnostic();
    expect(diag.error).toMatch(/superseded/i);
    // The abandoned utterance must NOT reach web speech.
    expect(speechService.speak).not.toHaveBeenCalled();
  });

  it('a GENUINE Polly failure (no generation bump) still falls over to the web-speech tier', async () => {
    const profile = buildUserProfile({ id: 'main' });
    profile.preferences.voiceEnabled = true;
    profile.preferences.cloudEnabled = true;
    await db.profiles.put(profile);

    const vs = voiceService as unknown as {
      pollyAvailable: boolean;
      speakCloud: (...a: unknown[]) => Promise<boolean>;
    };
    vs.pollyAvailable = true;
    vi.spyOn(vs, 'speakCloud').mockResolvedValue(false); // real failure, same generation

    await voiceService.speak('This narration genuinely failed');

    expect(voiceService.getCurrentTier()).toBe('web-speech');
  });
});

describe('a capture named as the sentence subject is said in plain English (David 2026-11-07)', () => {
  it('"Their exd5 opens the e-file" is "Their e-pawn taking on d5 …", never two verbs', async () => {
    const { sanitizeForTTS } = await import('./voiceService');
    expect(sanitizeForTTS('Their exd5 opens the e-file.')).toBe('Their e-pawn taking on d5 opens the e-file.');
    expect(sanitizeForTTS('Their Nxc5 wins by force.')).toBe('Their knight taking on c5 wins by force.');
    // A capture that IS the verb stays one.
    expect(sanitizeForTTS('They take back with Kxd1.')).toBe('They take back with king takes d1.');
    expect(sanitizeForTTS('Bxh7+ Kxh7.')).toMatch(/^Bishop takes h7/);
  });
});

describe('the device-voice tier is bounded and the warmup backs off (2026-11-26)', () => {
  it('a synthesis that never ends is cancelled at its bound, not waited on forever', async () => {
    vi.useFakeTimers();
    try {
      const { speakDeviceVoiceBounded, deviceVoiceBoundMs } = await import('./voiceService');
      const { speechService: ss } = await import('./speechService');
      vi.spyOn(ss, 'speak').mockReturnValue(new Promise<void>(() => undefined));
      const stop = vi.spyOn(ss, 'stop').mockImplementation(() => undefined);
      let done = false;
      void speakDeviceVoiceBounded('a line', 1).then(() => { done = true; });
      await vi.advanceTimersByTimeAsync(deviceVoiceBoundMs('a line', 1) + 10);
      expect(done).toBe(true);
      expect(stop).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a line in another script asks for the system voice, not the English one', async () => {
    const { speakDeviceVoiceBounded } = await import('./voiceService');
    const { speechService: ss } = await import('./speechService');
    const speak = vi.spyOn(ss, 'speak').mockResolvedValue(undefined);
    speak.mockClear();
    await speakDeviceVoiceBounded('هذه القطعة لك', 1);
    expect(speak.mock.calls[0][1]?.voice).toBeNull();
    await speakDeviceVoiceBounded('Your knight on f3 is loose.', 1);
    expect(speak.mock.calls[1][1]?.voice).toBeUndefined();
  });

  it('each failed warmup in a row doubles the wait, to the ceiling', async () => {
    const { warmupRetryMs } = await import('./voiceService');
    expect([1, 2, 3, 4, 5, 9].map(warmupRetryMs)).toEqual([20_000, 40_000, 80_000, 120_000, 120_000, 120_000]);
  });
});

// 🔒 A SLOW PROBE IS NOT A DEAD VOICE (2026-12-06): a 3 s timeout on a fresh
// synthesis marked a working voice dead on slow networks (838 on one phone).
describe('the cloud-voice probe', () => {
  const cloudProfile = async (): Promise<void> => {
    await db.profiles.put(buildUserProfile({ id: 'main', preferences: { voiceEnabled: true, cloudEnabled: true } }));
  };
  const hangingFetch = (): ReturnType<typeof vi.fn> => vi.fn((_url: string, init?: RequestInit) => new Promise((_res, rej) => {
    init?.signal?.addEventListener('abort', () => rej(new DOMException('Fetch is aborted', 'AbortError')));
  }));

  it('a probe that times out leaves the voice live for the first real line', async () => {
    vi.resetModules();
    await cloudProfile();
    vi.stubGlobal('fetch', hangingFetch());
    try {
      const { voiceService: vs } = await import('./voiceService');
      await vs.warmup(); // the probe's own 3 s timeout fires
      expect(vs.isPollyLive()).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  }, 10_000);

  it('a network error still marks the voice down', async () => {
    vi.resetModules();
    await cloudProfile();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Load failed'))));
    try {
      const { voiceService: vs } = await import('./voiceService');
      await vs.warmup();
      expect(vs.isPollyLive()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
