// Hand walk 2026-12-17, B2: a pool worker threw `RuntimeError: unreachable`
// and Review's grading never finished. The crash posts no `bestmove`, so every
// search on the dead worker waited out its full timeout, one after another. A
// crashed worker is dead at once: the search in flight and every search after
// it fail now, and the worker never goes back to the warm pool.
import { describe, it, expect, vi, beforeEach } from 'vitest';

let crashOnGo = false;
const spawned: FakeWorker[] = [];
class FakeWorker {
  private listeners: ((e: MessageEvent<string>) => void)[] = [];
  private errorListeners: (() => void)[] = [];
  onerror: (() => void) | null = null;
  constructor() { spawned.push(this); }
  addEventListener(t: string, fn: (e: MessageEvent<string>) => void): void {
    if (t === 'error') this.errorListeners.push(fn as unknown as () => void);
    else this.listeners.push(fn);
  }
  removeEventListener(_t: string, fn: (e: MessageEvent<string>) => void): void { this.listeners = this.listeners.filter((l) => l !== fn); }
  private emit(line: string): void { for (const l of [...this.listeners]) l({ data: line } as MessageEvent<string>); }
  crash(): void { this.onerror?.(); for (const l of [...this.errorListeners]) l(); }
  postMessage(msg: string): void {
    if (msg === 'uci') setTimeout(() => this.emit('uciok'), 0);
    if (msg === 'isready') setTimeout(() => this.emit('readyok'), 0);
    if (/^go /.test(msg)) {
      if (crashOnGo) { setTimeout(() => this.crash(), 5); return; }
      setTimeout(() => { this.emit('info depth 12 score cp 10 pv e2e4'); this.emit('bestmove e2e4'); }, 5);
    }
  }
  terminate(): void { /* no-op */ }
}

const FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

describe('a crashed pool worker fails its searches at once', () => {
  beforeEach(() => {
    crashOnGo = false;
    spawned.length = 0;
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal('navigator', { hardwareConcurrency: 4 });
    vi.resetModules();
  });

  it('the search in flight and the next one reject well inside the timeout', async () => {
    const m = await import('./gameAnalysisService');
    m.__testables.resetAnalysisPool();
    const lease = await m.acquirePvEngines(1, 20_000);
    expect(lease).not.toBeNull();
    const eng = lease!.engines[0];
    expect((await eng.analyzePosition(FEN, 12)).bestMove).toBe('e2e4');
    crashOnGo = true;
    const t0 = Date.now();
    await expect(eng.analyzePosition(FEN, 12)).rejects.toThrow(/dead/);
    // The next search does not even reach the worker.
    await expect(eng.analyzePosition(FEN, 12)).rejects.toThrow(/dead/);
    // The old code waited the full timeout (budget 20 s + 4 s) for each.
    expect(Date.now() - t0).toBeLessThan(2_000);
    lease!.release();
  }, 30_000);
});
