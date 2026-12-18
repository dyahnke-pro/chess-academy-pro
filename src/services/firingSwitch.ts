/**
 * THE RAW-FIRING SWITCH (David 2026-12-08: remove the firing rules so we see
 * what fires naturally, then design the rules from that data). When on, every
 * "say it only when new / when it changed / only if the band moved" condition
 * inside the computers is bypassed; correctness checks (legality, board
 * truth, the move existing) are untouched. Default OFF: the app is unchanged.
 *
 * Read once: `DANYA_RAW_FIRING=1` in the environment (node, vitest), or
 * `setRawFiringForTests(true)` from a bench script.
 */
let raw: boolean | null = null;

function readEnv(): boolean {
  try {
    const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
    const v = env?.DANYA_RAW_FIRING;
    return v === '1' || v === 'true';
  } catch { return false; }
}

/** True when the WHEN rules are bypassed. */
export function rawFiring(): boolean {
  if (raw === null) raw = readEnv();
  return raw;
}

/** Turn the switch on or off from code (a bench run); `null` re-reads the env. */
export function setRawFiringForTests(on: boolean | null): void {
  raw = on;
}
