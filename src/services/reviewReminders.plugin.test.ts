// A phone whose installed app was built before the notifications plugin gets
// the reminder code by over-the-air update; it must never call the plugin
// (PostHog 2026-12-06: '"LocalNotifications" plugin is not implemented on ios').
import { describe, it, expect, vi, beforeEach } from 'vitest';

const pluginAvailable = { value: false };
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, isPluginAvailable: () => pluginAvailable.value },
}));
const calls: string[] = [];
const reject = (name: string) => () => { calls.push(name); return Promise.reject(new Error('"LocalNotifications" plugin is not implemented on ios')); };
vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    addListener: reject('addListener'), cancel: reject('cancel'), checkPermissions: reject('checkPermissions'),
    requestPermissions: reject('requestPermissions'), schedule: reject('schedule'),
  },
}));
vi.mock('@capacitor/app', () => ({ App: { addListener: () => Promise.resolve({ remove: () => undefined }) } }));

describe('reminders on an app built without the notifications plugin', () => {
  beforeEach(() => { calls.length = 0; });
  it('never touches the plugin and never offers reminders', async () => {
    const r = await import('./reviewReminders');
    expect(r.remindersAvailable()).toBe(false);
    r.startReviewReminders();
    await r.syncReviewReminder();
    expect(await r.shouldOfferReminders()).toBe(false);
    await new Promise((res) => setTimeout(res, 0));
    expect(calls).toEqual([]);
  });
  it('is available once the plugin is there (negative control)', async () => {
    pluginAvailable.value = true;
    const r = await import('./reviewReminders');
    expect(r.remindersAvailable()).toBe(true);
    pluginAvailable.value = false;
  });
});
