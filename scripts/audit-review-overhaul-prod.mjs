/**
 * audit-review-overhaul-prod — THE post-game-review OVERHAUL audit (David
 * 2026-09-05, plan: docs/plans/2026-09-05-postgame-review-overhaul.md), held to
 * the locked REAL-GAME EXPERIENCE AUDIT STANDARD: seed a REAL, UNPROCESSED game,
 * run the genuine pipeline, drive the surface like a human, assert experience
 * contracts. Three instruments: Playwright drives · the app's own audit events
 * are captured off the wire (coach-narration-spoken carries the FULL spoken
 * text — the audit runs MUTED, no TTS spend) · the prod audit-stream is pulled
 * before/after.
 *
 * The fixture is David's own game (KaiserlicheHoheit–Knight_Mare_01, chess.com
 * daily 1023640032, Alapin, student = Black, 0-1). His read of 6...Nb6: "gave
 * space away, moved the same piece twice, and allowed the opponent to gain
 * tempo." The attributor must SAY that, first, on ply 12.
 *
 * Contracts (hard PASS/FAIL):
 *   CARD   the review-list card says WIN (green), never a raw 0-1
 *   OPEN   first open analyses + the walk becomes startable (timed)
 *   FUND   ply-12 narration LEADS with the fundamentals (same piece / tempo / space)
 *   AUTO   the walk advances by itself after Start (no Forward click)
 *   THESIS the selector's thesis STATED once at the end of the walk — no turning-point question (N1)
 *   NEED   opening teaching covered AGAINST the student's computed need, never a sentence count (N2 — R2 retired)
 *   FREE   a piece moved on the board = exploring: banner up, walk PAUSED
 *   EXPL   the explored move is NARRATED and the engine REPLIES
 *   EXIT   Back exits exploration; Play restarts auto-advance
 *   SHOW   "Show me better move" narrates the better line and leaves the walk paused
 *   RECAP  the closing aggregates the fundamentals across the flagged moves
 *   REOPEN a second open is instant — no analysis re-run, no spinner
 *   ERR    zero page/console errors
 *
 * Run (prod): AUDIT_SANDBOX=1 AUDIT_PROXY=$HTTPS_PROXY \
 *   AUDIT_SMOKE_URL=https://chess-academy-pro.vercel.app node scripts/audit-review-overhaul-prod.mjs
 */
import { linesWithStats } from './audit-lib/spoken-stats.mjs';
import { linesWithBuriedMate } from './audit-lib/mate-leads.mjs';
import { lastGame, rememberGame, seedReads, saveReads } from './audit-lib/review-reuse.mjs';
import { whyTally, formulaRepeats, turnLength, REVIEW_TURN_WORDS_MAX, planTally } from './audit-lib/why-count.mjs';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { sampleRenderers, playwrightRenderers } from './audit-lib/os-sample.mjs';
import { raced as racedRead, wedgeWatch, until as sharedUntil } from './audit-lib/wedge-watch.mjs';
import { Chess } from 'chess.js';
import { resolveChromiumExecutable, sandboxLaunchArgs, sandboxContextOptions } from './audit-lib/chromium.mjs';
import { seatReattributes } from './audit-lib/seat-reattribution.mjs';
import { judgeCriticalVoice } from './audit-lib/critical-moment-voice.mjs';
import { muteTtsForAudit } from './audit-lib/mute-tts.mjs';
import { loadFixtureIntoIDB } from './audit-lib/fixture-loader.mjs';
import { blockTtsNetwork } from './audit-lib/block-tts-network.mjs';
import { autoDismissCalibration } from './audit-lib/auto-dismiss.mjs';
import { seedWeaknessProfile } from './audit-lib/seed-weakness-profile.mjs';
import { exploreOnFreeBoard, readWalkPly } from './audit-lib/review-explore.mjs';
import { attachVoiceListener, LISTENER_LAUNCH_ARGS } from './audit-lib/review-voice-listener.mjs';
import { LOCAL_LISTENER_SECRET } from './audit-lib/audit-listener.mjs';
import { wedgeTracer } from './audit-lib/wedge-tracer.mjs';
import { SEEDS, pickRealGame, fetchGameById } from './audit-lib/source-real-game.mjs';

const BASE = process.env.AUDIT_SMOKE_URL || 'https://chess-academy-pro.vercel.app';

/**
 * 🔄 A NEW GAME EVERY RUN (David 2026-09-17: "I want new games audited each
 * time. No good to have the same one over and over. It doesn't tell us anything
 * new.").
 *
 * This audit used to replay ONE hardcoded PGN — David's Alapin — so every run
 * re-read a board we had already read. That is a regression test wearing an
 * audit's clothes. The fleet wrapper (`audit-review-fleet-newgames.mjs`) has
 * always sourced fresh real games, but it spawned `audit-review-real-game.mjs`,
 * which has been STALE since the 2026-09-05 overhaul — so the rotation never
 * actually reached a working audit and every review run was the same game.
 *
 * ROTATE FOR DISCOVERY, PIN FOR DIAGNOSIS. If the board changes every run then
 * a red row is ambiguous — regression, or just a different position? So the run
 * PRINTS the exact command that reproduces it:
 *   default            → a fresh real master game (G3-sourced, chess.js-verified)
 *   AUDIT_GAME_ID=<id> → re-run that exact game
 *   AUDIT_GAME=fixture → David's Alapin, the known baseline
 */
const FIXTURE = {
  id: 'fixture-alapin',
  white: 'KaiserlicheHoheit',
  black: 'Knight_Mare_01',
  result: '0-1',
  studentSide: 'black',
  seedName: 'Alapin fixture (David\'s own game)',
  movetext: '1. e4 c5 2. c3 Nf6 3. e5 Nd5 4. d4 cxd4 5. cxd4 Nc6 6. Nc3 Nb6 7. Nf3 d6 8. exd6 Qxd6 9. Be2 Bg4 10. Nb5 Qd7 11. Bf4 Nd5 12. Ne5 Bxe2 13. Qxe2 Nxf4 14. Nxd7 Nxe2 15. Nc7+ Kxd7 16. Nxa8 Nexd4 17. Rd1 e5 18. a3 Bc5 19. b4 Nxb4 20. axb4 Bxb4+ 21. Kf1 Rxa8 22. Rb1 a5 23. h4 Rc8 0-1',
};

async function resolveGame() {
  const mode = process.env.AUDIT_GAME || '';
  if (mode === 'fixture') return { ...FIXTURE, how: 'AUDIT_GAME=fixture' };
  // A caller that already sourced a game (the fleet wrapper) hands it straight
  // in — no point querying the explorer twice for a game it already verified.
  if (process.env.AUDIT_PGN) {
    const result = process.env.AUDIT_RESULT || '*';
    const side = process.env.AUDIT_STUDENT === 'black' ? 'black' : 'white';
    return {
      id: process.env.AUDIT_GID || 'supplied',
      white: process.env.AUDIT_WHITE || 'White',
      black: process.env.AUDIT_BLACK || 'Black',
      result,
      studentSide: side,
      seedName: process.env.AUDIT_SEED_NAME || 'supplied by caller',
      movetext: process.env.AUDIT_PGN,
      // "AUDIT_PGN=<supplied>" would reproduce NOTHING — a reproduce line that
      // cannot be pasted is the same disease as an audit that reports green
      // having verified nothing. The caller passes the source id so a red row
      // from a rotated fleet run can be re-run on the exact same board.
      how: process.env.AUDIT_SOURCE_ID
        ? `AUDIT_GAME_ID=${process.env.AUDIT_SOURCE_ID} AUDIT_STUDENT=${side}`
        : `AUDIT_STUDENT=${side} AUDIT_PGN='${process.env.AUDIT_PGN}'`,
    };
  }
  // REUSE THE LAST GAME (David 2026-10-15: "Reuse previous games to expedite
  // audits") — its saved engine reads are seeded below, so the first open skips
  // the engine. AUDIT_GAME=new rotates a fresh real game as before.
  if (!process.env.AUDIT_GAME_ID && mode !== 'new') {
    const last = lastGame();
    if (last?.movetext) return { ...last, how: `${last.how ?? ''} (reused — AUDIT_GAME=new rotates)`.trim() };
  }
  const byId = process.env.AUDIT_GAME_ID;
  if (byId) {
    // A PINNED run must run THAT game or say so. On 2026-09-19 a transient
    // fetch throw was swallowed here and the run fell back to a fresh pick —
    // then printed a "reproduce" line for a game it never played, and the
    // reproducibility pair it was part of compared two different games. Retry
    // the fetch (the export proxy had just served the same id seconds earlier),
    // name the reason, and FAIL LOUDLY rather than rotate under a pin.
    let lastErr = null;
    for (const waitMs of [0, 2000, 5000]) {
      if (waitMs) await new Promise((r) => setTimeout(r, waitMs));
      try {
        const g = await fetchGameById(BASE, byId);
        if (g) return { ...g, studentSide: process.env.AUDIT_STUDENT || 'white', how: `AUDIT_GAME_ID=${byId}` };
        lastErr = 'verifyLegal rejected the movetext';
      } catch (e) { lastErr = String(e).slice(0, 160); }
      log(`[game] AUDIT_GAME_ID=${byId} fetch failed (${lastErr}) — retrying`);
    }
    console.log(`\n===== VERDICT: ❌ FAILS STANDARD (pinned game ${byId} could not be fetched: ${lastErr}) =====`);
    process.exit(2);
  }
  const idx = process.env.AUDIT_SEED_INDEX ? Number(process.env.AUDIT_SEED_INDEX) : Date.now();
  // Walk the seed list from the rotation point so one empty explorer answer
  // does not abort the run — "the explorer had nothing" is not a product bug.
  for (let i = 0; i < SEEDS.length; i += 1) {
    const seedIdx = (Math.abs(Math.floor(idx)) + i) % SEEDS.length;
    const g = await pickRealGame(BASE, SEEDS[seedIdx]).catch(() => null);
    if (g) return { ...g, how: `AUDIT_GAME_ID=${g.id} AUDIT_STUDENT=${g.studentSide}` };
  }
  log('[game] no real game could be sourced (explorer unreachable?) — using the fixture so the run still reports');
  return { ...FIXTURE, how: 'AUDIT_GAME=fixture' };
}

const GID = process.env.AUDIT_GID || `audit-review-overhaul-${Date.now()}`;
let GAME = FIXTURE;          // replaced in main() before any use
let PGN = FIXTURE.movetext;
let SANS = [];
let FUND_PLY = 12;
let engineAfterDive = null; // every flagged ply after the deep dive (costCp, lines)           // chosen from the engine's own flags, per game
let EXPLORE_PLY = 11;        // a student-to-move ply, derived below

// Every line stamped: on 2026-09-20 two 'wedges' turned out to sit at 29:53 of
// a 30-min chain bound, and without timestamps nobody could tell a slow run
// from a blocked one (PLAN #21 n=5/n=6).
const log = (s) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${s}`);
// 🔒 `count()` TAKES NO TIMEOUT, so it waits FOREVER on a renderer that has
// stopped answering — and `resolveCards` calls this first thing in the
// reopened-walk loop, ahead of the blow-up check. That is exactly how the
// wedge guard sat for 27 minutes on 2026-09-20 instead of reporting
// CONTAMINATED: the detector's own detection path needed the wedged thread to
// answer. Every read that can meet a wedged page is now bounded.
const raced = racedRead;                       // scripts/audit-lib/wedge-watch.mjs
const has = async (p, sel) => raced(p.locator(sel).count().then((n) => n > 0), false);
// Every read is short-fused: on a starved box a default 30s innerText wait
// inside an 80-iteration nav loop turned a slow page into a 3-hour "hang".
const txt = async (p, sel) => { try { const l = p.locator(sel).first(); return (await l.count()) ? (await l.innerText({ timeout: 3000 })).replace(/\s+/g, ' ').trim() : ''; } catch { return ''; } };
// 🔒 NOT the hand-rolled `while (Date.now() - t0 < ms)` poll this file used to
// carry. That shape evaluates its deadline only BETWEEN iterations, so a
// predicate that never settles on a wedged page means the loop never returns to
// its own condition — it READS as a bounded wait and is unbounded in exactly
// the failure it exists to bound. 18 call sites below depended on it. The
// shared version races each predicate against the REMAINING budget.
const until = sharedUntil;

async function pullAuditStream(sinceMs) {
  const secret = process.env.AUDIT_STREAM_SECRET || '';
  if (!secret) return { ok: false, reason: 'no AUDIT_STREAM_SECRET in env' };
  try {
    const res = await fetch(`${BASE}/api/audit-stream?since=${sinceMs}`, { headers: { 'x-audit-secret': secret } });
    if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
    const j = await res.json();
    return { ok: true, count: j.count ?? (j.entries?.length ?? 0), storage: j.storage };
  } catch (e) { return { ok: false, reason: String(e).slice(0, 80) }; }
}

const run = async () => {
  const exe = await resolveChromiumExecutable();
  const browser = await chromium.launch({ headless: true, executablePath: exe, args: [...sandboxLaunchArgs(), ...LISTENER_LAUNCH_ARGS] });
  const ctx = await browser.newContext({ ...sandboxContextOptions(), viewport: { width: 414, height: 896 } });
  await ctx.addInitScript(muteTtsForAudit);      // instrument = the app's own spoken events; never a synthesis bill
  // AUDIT_DETERMINISTIC=1 → the app runs review analysis depth-only (PLAN #70):
  // the annotations become a pure function of the game, so two runs on one
  // game can be compared row for row. Off by default — the default run
  // measures the product as users get it, budgets and all.
  if (process.env.AUDIT_DETERMINISTIC === '1') {
    await ctx.addInitScript(() => { try { window.localStorage.setItem('auditDeterministicAnalysis', '1'); } catch { /* ignore */ } });
    log('[determinism] review analysis depth-only for this run (AUDIT_DETERMINISTIC=1)');
  }
  await ctx.addInitScript(autoDismissCalibration);
  // Instrument 2 — the narration listener sidecar. The page streams EVERY
  // logAppAudit event to it; `coach-narration-spoken` carries the full spoken
  // text (narrationText), which is what the contracts below read.
  const listener = await attachVoiceListener(ctx);
  // WEDGE HUNT ONLY (#21). Beacons the enter/exit of every expensive,
  // non-interruptible call over a size floor, with its JS call site. It is the
  // only channel that survives the wedge: `sendBeacon` hands the payload to
  // the BROWSER process before the call begins, so the last `enter` with no
  // `exit` names the call that never returned. Off by default — it patches
  // String/RegExp/JSON prototypes and must never colour a normal tape.
  if (process.env.AUDIT_WEDGE_HUNT === '1') {
    // The secret rides in the URL: sendBeacon cannot set the header.
    await ctx.addInitScript(wedgeTracer, `${listener.url}?secret=${LOCAL_LISTENER_SECRET}`);
    log('  [wedge] tracer armed (AUDIT_WEDGE_HUNT=1)');
  }
  const page = await ctx.newPage();
  // Belt AND braces (David 2026-09-07: "all audits are silent"): the mute
  // above stops synthesis in the app; this fulfils any /api/tts request
  // locally so not one byte can reach the provider even if a path slips.
  await blockTtsNetwork(page);
  // MUTE evidence: every synthesis request the page would have sent (blocked
  // above) and every spoken line's voice tag — the audit must prove it ran silent.
  let ttsRequests = 0;
  page.on('request', (r) => { if (/\/api\/tts/.test(r.url())) ttsRequests += 1; });

  const errs = [];
  page.on('pageerror', (e) => { if (/startsWith is not a function/.test(e.message)) return; errs.push('PAGEERROR: ' + e.message.slice(0, 160)); });
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const t = m.text();
    if (/favicon|manifest|net::ERR|Download the React|Failed to load resource.*(429|502|503)|\[Stockfish\] worker\.onerror/i.test(t)) return;
    // The Emscripten glue eats the first `uci` on a slow first load and prints
    // these two lines; the engine re-sends `uci` until `uciok`
    // (stockfishEngine.ts, "received unknown command undefined"), and every
    // engine row of this audit still has to pass. The same understood noise
    // the full-games audit names.
    if (/received unknown command undefined|^uci$/.test(t)) return;
    // A failed resource load names its URL in the console message's location,
    // not its text — record it, or a 500 from an unrelated endpoint reads as
    // this surface's defect (three bare "status of 500" lines, 2026-09-07).
    const loc = m.location?.() ?? m.location;
    const url = loc && typeof loc === 'object' && loc.url ? ` @ ${String(loc.url).replace(/^https?:\/\/[^/]+/, '')}` : '';
    errs.push('CONSOLE: ' + t.slice(0, 160) + url);
  });

  const spoken = () => listener.getCapturedEvents()
    // ONE utterance, TWO app events of this kind: the Learn page's lane record
    // (`CoachTeachPage.trackA`, "track A spoke: …") AND voiceService's own event
    // when the line is actually voiced. Keeping both printed every spoken line
    // twice, which read as a §C "said it twice" defect until the raw tape was
    // read (2026-09-19). The utterance is what voiceService spoke — the muted
    // path emits the same event with the same text, so this stays honest under
    // muteTtsForAudit.
    .filter((e) => e.kind === 'coach-narration-spoken' && e.narrationText && String(e.source ?? '').startsWith('voiceService.'))
    .map((e) => ({ t: Number(e.timestamp ?? 0), text: String(e.narrationText), source: String(e.source ?? '') }));
  const events = () => listener.getCapturedEvents().filter((e) => e.kind !== 'coach-narration-spoken');

  const dismiss = async () => {
    for (let i = 0; i < 6; i++) {
      for (const [s, c] of [
        ['[data-testid="ai-consent-allow"]', '[data-testid="ai-consent-allow"]'],
        ['[data-testid="page-help-modal"]', '[data-testid="page-help-modal"] button'],
      ]) { if (await has(page, s)) { try { await page.locator(c).first().click({ timeout: 2500 }); } catch { /* */ } } }
      await page.waitForTimeout(400);
    }
  };

  const results = [];
  // Worker-target census at every phase boundary: 128 DedicatedWorker threads
  // were found in the wedged renderer (2026-09-06) — the count tells WHEN they
  // pile up, which names the spawner.
  // A review that leaves its own route is a finding: log every top-frame
  // navigation with the time, so a dead readout is tied to the URL change.
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) log(`  [nav] ${f.url()}`); });
  page.on('dialog', (d) => { log(`  [dialog] ${d.type()}: ${d.message().slice(0, 120)} — dismissed`); d.dismiss().catch(() => undefined); });
  const cdp0 = await ctx.newCDPSession(page).catch(() => null);
  const workerCount = async () => {
    if (!cdp0) return '?';
    const r = await Promise.race([cdp0.send('Target.getTargets'), new Promise((res) => setTimeout(() => res(null), 4000))]).catch(() => null);
    if (!r) return '?';
    const ws = r.targetInfos.filter((t) => t.type === 'worker');
    const by = {}; for (const w of ws) { const k = (w.url || '?').split('/').pop().split('?')[0]; by[k] = (by[k] ?? 0) + 1; }
    return `${ws.length} ${JSON.stringify(by)}`;
  };
  const add = async (id, pass, detail) => { const w = await workerCount(); results.push({ id, pass, detail: `${detail} [workers=${w}]` }); log(`  ${pass ? '✅' : '❌'} ${id}: ${detail} [workers=${w}]`); };

  // ── RESOLVE THE GAME, then derive the plies FROM IT ─────────────────────
  GAME = await resolveGame();
  PGN = GAME.movetext;
  SANS = (() => { const c = new Chess(); c.loadPgn(PGN); return c.history(); })();
  // The student's own plies, 1-indexed: White = odd, Black = even.
  const studentPlies = SANS.map((_, i) => i + 1)
    .filter(isStudentPly);
  // Land in the MIDDLEGAME, not on move 2 — a book move has nothing to teach
  // and the fundamentals lead would be legitimately empty there. The engine's
  // own flags refine this later (see FUND_PLY reassignment after the walk).
  FUND_PLY = studentPlies[Math.min(5, studentPlies.length - 1)] ?? 12;
  EXPLORE_PLY = FUND_PLY - 1 > 0 ? FUND_PLY - 1 : 1;
  log(`[game] ${GAME.seedName ?? 'pinned'} — ${GAME.white} vs ${GAME.black} ${GAME.result}, student=${GAME.studentSide}, ${SANS.length} plies (id=${GAME.id})`);
  log(`[game] REPRODUCE THIS EXACT RUN:  ${GAME.how} node scripts/audit-review-overhaul-prod.mjs`);
  log(`[game] fund ply=${FUND_PLY} explore ply=${EXPLORE_PLY}`);

  const streamBefore = await pullAuditStream(Date.now() - 60000);
  for (let i = 0; i < 4; i++) { try { await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 60000 }); break; } catch { await page.waitForTimeout(1500); } }
  await dismiss();
  await page.waitForTimeout(2500);

  // David's record is the DEFAULT (2026-10-19: "use the data when testing"):
  // the review narrates against his record, with the audited game added on
  // top. AUDIT_FIXTURE=none runs the named fresh-device probe instead.
  if (process.env.AUDIT_FIXTURE !== 'none') {
    await page.waitForTimeout(6000);
    const fx = await loadFixtureIntoIDB(page, process.env.AUDIT_FIXTURE);
    log(`[fixture] ${fx.loaded ? `${fx.wrote} rows / ${fx.stores} stores` : `skipped (${fx.reason})`}`);
  }

  // SEED — the RESOLVED game (a fresh real one unless pinned), UNANALYZED. The
  // student is identified by handle, so the seat follows whichever side the
  // sourced game put them on.
  const seed = await page.evaluate(async ({ gid, pgn, g }) => {
    const open = () => new Promise((res, rej) => { const r = indexedDB.open('ChessAcademyDB'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const db = await open();
    const put = (store, val) => new Promise((res, rej) => { const t = db.transaction(store, 'readwrite'); t.objectStore(store).put(val); t.oncomplete = () => res(true); t.onerror = () => rej(t.error); });
    const getAll = (store) => new Promise((res, rej) => { const t = db.transaction(store, 'readonly'); const rq = t.objectStore(store).getAll(); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
    // THE HARNESS MUST TELL THE APP WHICH SEAT IT IS AUDITING. This seeded a
    // real master game and computed its own expectations from `studentSide`
    // (see the owned-ply filter below) while never writing that field into the
    // record — so the app had no way to know, fell back to 'white', and the
    // SEAT row failed the product for a fact the harness had withheld. It is
    // still a real product fix (a guessed seat must never reach narration),
    // but an instrument that hides an input is not measuring the product.
    await put('games', { id: gid, studentSide: g.studentSide, pgn, white: g.white, black: g.black, result: g.result, date: '2026.09.03', event: "Let's Play!", eco: g.eco ?? 'B22', whiteElo: 1392, blackElo: 1378, source: 'chesscom', termination: 'resignation', annotations: null, coachAnalysis: null, isMasterGame: false, openingId: null, fullyAnalyzed: false });
    const profs = await getAll('profiles');
    for (const p of profs) { p.preferences = p.preferences || {}; p.preferences.chessComUsername = g.studentSide === 'white' ? g.white : g.black; p.preferences.coachNarration = 'full';
      // STOP THE AUTO-IMPORT THE LINE ABOVE WOULD TRIGGER (2026-09-18). The
      // username we seed is a PGN DISPLAY NAME ("Carlsen, M."), so
      // `autoImportScheduler` fired a real chess.com request for it and the API
      // answered 410 — a console error this audit then reported as a product
      // defect. Marking the import just-run uses the scheduler's OWN `isDue`
      // gate, so nothing is stubbed and the cause is removed rather than the
      // symptom filtered. Note a VALID username here would be worse, not
      // better: the audit would import a stranger's games into the profile.
      p.preferences.lastChessComAutoImportAt = Date.now();
      p.preferences.lastLichessAutoImportAt = Date.now(); await put('profiles', p); }
    return { profiles: profs.length };
  }, { gid: GID, pgn: PGN, g: GAME }).catch((e) => ({ error: String(e) }));
  log(`[seed] ${JSON.stringify(seed)}`);
  // The saved engine reads for this game, when a previous run left them.
  const reused = await seedReads(page, GAME.movetext);
  log(`[reuse] ${JSON.stringify(reused)}`);

  // OPT-IN: seed a real weakness spine. A cold prod device has NO accumulated
  // holes, so `habitNeedFrom` gets an empty array and the method bars stay at
  // their cold-start defaults — which is correct behaviour, and also means the
  // run cannot tell us whether the habit layer speaks for a student who HAS
  // those holes. AUDIT_SEED_WEAKNESS=1 answers that question; the default run
  // still measures what a genuine fresh install hears.
  if (process.env.AUDIT_SEED_WEAKNESS === '1') {
    const w = await seedWeaknessProfile(page).catch((e) => ({ error: String(e) }));
    log(`[seed-weakness] ${JSON.stringify(w)}`);
    await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => undefined);
    await dismiss();
    await page.waitForTimeout(2000);
  }

  // ── CARD (F) — the list card says WIN, never 0-1 ────────────────────────
  await page.goto(`${BASE}/coach/review`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await dismiss();
  const cardSel = `[data-testid="review-game-card-${GID}"]`;
  const cardUp = await until(() => has(page, cardSel), 20000);
  const badge = cardUp ? await txt(page, `${cardSel} [data-testid="review-game-outcome"]`) : '';
  const outcome = cardUp ? await page.locator(`${cardSel} [data-testid="review-game-outcome"]`).first().getAttribute('data-outcome').catch(() => '') : '';
  const cardText = cardUp ? await txt(page, cardSel) : '';
  // The card names the OPPONENT, whoever the sourced game gave us — never a
  // hardcoded handle, or the row only ever passes on one game.
/**
 * 🚨 WHOSE PLY IS THIS — READ FROM THE GAME, NEVER ASSUMED.
 *
 * Three places computed this and only ONE of them was right. The other two
 * hardcoded "the student is Black (even plies)", which was true back when this
 * audit ran a single fixture. It now rotates a fresh master game every run, so
 * the first student=WHITE game inverted every seat expectation and failed the
 * PRODUCT for being correct: SEAT reported "Your opponent developed into the
 * game" as a mis-seated student ply when it was the opponent's ply and the
 * coach was right; FUNDLEAD and SHOW then graded opponent plies as flagged
 * student plies.
 *
 * Third instance of "a constant about a different game" in this file — after
 * RECAP's hardcoded flagged-count and the fixed walk budget. One definition.
 */
// A FUNCTION DECLARATION, not a const arrow: it is used above its definition
// (the owned-ply filter) and an arrow in the temporal dead zone would throw.
function isStudentPly(n) { return (n % 2 === 1) === (GAME.studentSide === 'white'); }

  const OPP = GAME.studentSide === 'white' ? GAME.black : GAME.white;
  const wantBadge = GAME.result === '1/2-1/2' ? 'DRAW'
    : (GAME.result === '1-0') === (GAME.studentSide === 'white') ? 'WIN' : 'LOSS';
  await add(`CARD badge-${wantBadge.toLowerCase()}-not-raw-result`, cardUp && badge === wantBadge && !/\b(0-1|1-0)\b/.test(cardText) && cardText.includes(OPP),
    cardUp ? `badge="${badge}" outcome=${outcome} text="${cardText.slice(0, 70)}"` : 'card never rendered');

  // No card = nothing to open. Fail NOW rather than wait out the 300s analysis
  // window on a surface that never rendered (the vacuity negative control must
  // see a verdict, not a hang).
  if (!cardUp) {
    await add('OPEN first-open-analyses', false, 'the seeded game never appeared in the review list — nothing to open');
    log('\n===== VERDICT: ❌ FAILS STANDARD (surface unreachable) =====');
    await listener.stop(); await browser.close(); process.exit(1);
  }

  // ── OPEN (A) — first open runs the genuine pipeline; time it ────────────
  // OPEN_PROFILE=1: the page's main thread from the card tap until the walk
  // can start — what the open waits on besides the engine.
  const openProfiler = process.env.OPEN_PROFILE === '1' ? await page.context().newCDPSession(page) : null;
  if (openProfiler) {
    await openProfiler.send('Profiler.enable');
    await openProfiler.send('Profiler.setSamplingInterval', { interval: 1000 });
    await openProfiler.send('Profiler.start');
  }
  const t0 = Date.now();
  await page.locator(cardSel).first().click({ timeout: 5000 }).catch(() => undefined);
  await page.waitForURL(/\/coach\/review\//, { timeout: 15000 }).catch(() => undefined);
  await dismiss();
  const startable = async () => { const b = page.locator('[data-testid="start-walk-btn"]').first(); return (await b.count()) > 0 && (await b.getAttribute('disabled', { timeout: 3000 }).catch(() => 'x')) === null; };
  const ready = await until(startable, 300000, 1500);
  const openMs = Date.now() - t0;
  await add('OPEN first-open-analyses', ready, ready ? `walk startable in ${(openMs / 1000).toFixed(1)}s` : 'analysis never settled (300s)');
  if (openProfiler) {
    const { profile } = await openProfiler.send('Profiler.stop');
    const out = `audit-reports/review-open-profile-${new Date().toISOString().replace(/[:.]/g, '-')}.cpuprofile`;
    writeFileSync(out, JSON.stringify(profile));
    log(`  [profile] open phase saved ${out} — read it with scripts/audit-lib/cpu-profile-map.mjs`);
  }
  // ENGINE TRUTH for the fixture move — what the app's own engine wrote for
  // 6...Nb6 (and its neighbours). This is the line to read when FUND fails:
  // the fundamentals attach only to a ply the engine graded worse than good.
  const annots = await page.evaluate(async (gid) => {
    const open = () => new Promise((res, rej) => { const r = indexedDB.open('ChessAcademyDB'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const db = await open();
    const g = await new Promise((res, rej) => { const t = db.transaction('games', 'readonly'); const rq = t.objectStore('games').get(gid); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
    const rows = (g?.annotations ?? []).filter((a) => a.moveNumber >= 5 && a.moveNumber <= 7).map((a) => `${a.moveNumber}${a.color === 'black' ? '...' : '.'}${a.san} ${a.classification} eval=${a.evaluation} bestEval=${a.bestMoveEval} best=${a.bestMove}`);
    // UNMEASURED PLIES — how many positions the engine never scored. A null
    // eval is not cosmetic: `measuredCpLoss` returns null for it, and
    // `autoAnalyzeGame` then substitutes a bucket midpoint (175/350), so an
    // engine failure becomes an INVENTED centipawn cost in the student model
    // (PLAN §B, 2026-09-20). Pool workers really do trap on this build
    // (`RuntimeError: unreachable`, 7 in one walk), so this counts the supply.
    const anns = g?.annotations ?? [];
    const nullEval = anns.filter((a) => a.evaluation === null || a.evaluation === undefined).length;
    const nullBest = anns.filter((a) => a.bestMoveEval === null || a.bestMoveEval === undefined).length;
    // PV PRESENCE on flagged plies. Four fundamentals read the engine lines
    // (calculation-depth, overvalued-attack, poisoned-pawn, botched-conversion)
    // and are structurally unable to fire without them — the focused-noyce
    // session found the recording path never passed them at all. Counting it
    // here stops the next session concluding "the detector has no coverage"
    // when the truth is "its input never arrived".
    const flagged = anns.filter((a) => /inaccuracy|mistake|blunder/i.test(String(a.classification ?? '')));
    const flaggedWithPv = flagged.filter((a) => (a.pv?.afterPlayed?.length ?? 0) > 0 || (a.pv?.afterBest?.length ?? 0) > 0).length;
    // THE LINES THE NARRATION READ, per flagged ply — a line claim ("it would
    // win the queen and a piece for a rook") can only be checked against the
    // line the app read it off, and depth-12 lines differ from any re-search.
    const lines = flagged.map((a) => ({ ply: anns.indexOf(a) + 1, san: a.san, best: a.bestMove, afterBest: a.pv?.afterBest ?? [], afterPlayed: a.pv?.afterPlayed ?? [], costCp: a.costCp ?? null, eval: a.evaluation, bestEval: a.bestMoveEval }));
    return { depth: g?.analysisDepth, fully: g?.fullyAnalyzed, rows, total: anns.length, nullEval, nullBest, flagged: flagged.length, flaggedWithPv, lines, classes: anns.map((a) => a.classification ?? null) };
  }, GID).catch((e) => ({ error: String(e) }));
  log(`  [engine] depth=${annots.depth} fullyAnalyzed=${annots.fully}`);
  (annots.rows ?? []).forEach((r) => log(`  [engine] ${r}`));
  log(`  [engine] UNMEASURED: ${annots.nullEval}/${annots.total} plies have a null eval, ${annots.nullBest}/${annots.total} a null bestMoveEval — each one becomes an invented 175/350 cpLoss downstream`);
  await add('MEASURED every ply carries a real eval', (annots.nullEval ?? 0) === 0, `${annots.nullEval ?? '?'}/${annots.total ?? '?'} null evals, ${annots.nullBest ?? '?'} null bestMoveEval (a null becomes a fabricated cpLoss in the student model)`);
  log(`  [engine] PV ON FLAGGED PLIES: ${annots.flaggedWithPv}/${annots.flagged} carry engine lines — the four PV-gated fundamentals cannot fire on the rest`);
  if (!ready) { await listener.stop(); await browser.close(); process.exit(1); }

  // ── AUTO (C) — Start, then the walk advances on its own ─────────────────
  const spokenAt = () => spoken().length;
  // AUTO_PROFILE=1: a CPU profile of the page's main thread from the Start tap
  // until the walk has advanced (or 90 s), summarised by self time — what the
  // student's screen is busy doing while the walk waits.
  const profiler = process.env.AUTO_PROFILE === '1' ? await page.context().newCDPSession(page) : null;
  if (profiler) {
    await profiler.send('Profiler.enable');
    await profiler.send('Profiler.setSamplingInterval', { interval: 500 });
    await profiler.send('Profiler.start');
  }
  await page.locator('[data-testid="start-walk-btn"]').first().click({ timeout: 5000 }).catch(() => undefined);
  await page.locator('[data-testid="coach-game-review-walk"]').first().waitFor({ timeout: 20000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  const p0 = (await readWalkPly(page))?.n ?? 0;
  // AUTO_TRACE=1: what the walk is waiting on, every 2 s — the walk's ply, the
  // lines spoken, and the engine's open searches (asked/running, priority,
  // depth, how long) off the app's own ledger. AUTO_ONLY=1 stops after AUTO.
  let tracedSpoken = 0;
  const traceTimer = process.env.AUTO_TRACE === '1' ? setInterval(async () => {
    try {
      const t = await page.evaluate(() => {
        const L = window.__engineLedger ? window.__engineLedger() : [];
        const now = Date.now();
        const open = L.filter((e) => e.doneAt === null).map((e) => `${e.kind}/${e.priority} d${e.depth ?? '-'} ${e.startedAt ? `run ${Math.round((now - e.startedAt) / 1000)}s` : `wait ${Math.round((now - e.askedAt) / 1000)}s`}`);
        const done = L.filter((e) => e.doneAt && now - e.doneAt < 2100).map((e) => `${e.kind}/${e.priority} d${e.depthReached ?? '-'} ${e.outcome}`);
        return { open, done };
      });
      log(`  [auto-trace] ply=${(await readWalkPly(page))?.n} spoken=${spoken().length} open=${t.open.length} [${t.open.slice(0, 5).join(' | ')}] done2s=${t.done.length} [${t.done.slice(0, 4).join(' | ')}]`);
      // The line the walk is speaking (muted lines play their real length, up
      // to 12 s), so a wait on the voice is told apart from a held screen.
      const said = spoken();
      if (said.length > tracedSpoken) {
        for (const x of said.slice(tracedSpoken)) log(`  [auto-trace] spoke ${x.text.split(/\s+/).length}w: ${x.text.slice(0, 90)}`);
        tracedSpoken = said.length;
      }
    } catch { /* tracing is best-effort */ }
  }, 2000) : null;
  const advanced = await until(async () => ((await readWalkPly(page))?.n ?? 0) >= p0 + 2, 90000, 800);
  if (traceTimer) clearInterval(traceTimer);
  if (profiler) {
    const { profile } = await profiler.send('Profiler.stop');
    const byId = new Map(profile.nodes.map((n) => [n.id, n]));
    const parent = new Map();
    for (const n of profile.nodes) for (const c of n.children ?? []) parent.set(c, n.id);
    const self = new Map();
    profile.samples.forEach((id, i) => self.set(id, (self.get(id) ?? 0) + (profile.timeDeltas[i] ?? 0)));
    const key = (n) => `${n.callFrame.functionName || '(anon)'} ${(n.callFrame.url || '').replace(/^.*\/(src|node_modules)\//, '$1/').replace(/\?.*$/, '')}:${n.callFrame.lineNumber + 1}`;
    const agg = new Map();
    const stack = new Map();
    for (const [id, us] of self) {
      const n = byId.get(id);
      if (!n) continue;
      const k = key(n);
      agg.set(k, (agg.get(k) ?? 0) + us);
      if (!stack.has(k)) {
        const chain = [];
        let p = parent.get(id);
        while (p !== undefined && chain.length < 8) { const pn = byId.get(p); if (pn && pn.callFrame.functionName) chain.push(key(pn)); p = parent.get(p); }
        stack.set(k, chain);
      }
    }
    const total = [...self.values()].reduce((a, b) => a + b, 0);
    const idle = [...self.entries()].filter(([id]) => /^\((idle|program)\)$/.test(byId.get(id)?.callFrame.functionName ?? '')).reduce((a, [, us]) => a + us, 0);
    log(`  [profile] ${(total / 1e6).toFixed(1)} s sampled, ${((total - idle) / 1e6).toFixed(1)} s busy`);
    [...agg.entries()].sort((a, b) => b[1] - a[1]).slice(0, 30).forEach(([k, us]) => log(`  [profile] ${(us / 1e3).toFixed(0).padStart(6)} ms  ${k}  <= ${(stack.get(k) ?? []).slice(0, 5).join(' <= ')}`));
    const out = `audit-reports/review-start-profile-${new Date().toISOString().replace(/[:.]/g, '-')}.cpuprofile`;
    writeFileSync(out, JSON.stringify(profile));
    log(`  [profile] saved ${out}`);
  }
  const playState = await page.locator('[data-testid="review-play-pause-btn"]').first().getAttribute('data-state').catch(() => null);
  // A question stop pauses the walk by design (2026-12-05): paused there is not a stall.
  // The game's plan asks questions: the walk pauses at the first one (the
  // plan row names how many), so "paused" there is the stop, not a stall.
  const questionOpen = (await until(async () => has(page, '[data-testid="review-turning-question"]'), 3000, 250))
    || listener.getCapturedEvents().some((e) => e.kind === 'review-turning-plan' && /asked=[1-9]/.test(String(e.summary ?? '')));
  await add('AUTO advances-by-itself', advanced && (playState === 'playing' || questionOpen), `from ply ${p0} → ${(await readWalkPly(page))?.n} with no Forward click; play/pause state=${playState}`);
  if (process.env.AUTO_ONLY === '1') { await listener.stop(); await browser.close(); process.exit(advanced ? 0 : 1); }

  // ── FUND (E) — land on ply 12 and read the narration ────────────────────
  // Pause first (any intervention pauses), then jump by clicking Back/Forward
  // like a human would. Cards that mount are resolved by clicking.
  await page.locator('[data-testid="review-play-pause-btn"]').first().click({ timeout: 3000 }).catch(() => undefined);
  // THE TURNING-POINT CARD IS GONE (David 2026-10-01: "I don't want that card.
  // It's stupid"). The review now STATES the turning point once at the end of
  // the walk; there is nothing for the driver to answer.
  // THE TURNING-POINT QUESTION (David 2026-10-06): no card, no buttons — the
  // answer is a move on the board, one try. The driver answers the way a
  // student who does not know answers: forward ("I don't know"), then it waits
  // for the reveal (the move, its why, and the cause) and records both.
  const turningQs = [];
  const turningReveals = [];
  const turningLeaks = [];
  const turningTries = [];
  const resolveCards = async () => {
    if (await has(page, '[data-testid="review-turning-question"]')) {
      const q = await txt(page, '[data-testid="review-turning-question"]');
      turningQs.push(q);
      // What the coach said just before asking — checked against the answer
      // once the reveal names it (never hand over the move before the ask).
      const beforeAsk = spoken().slice(-4).map((x) => x.text);
      log(`  [turning] ask: ${q}`);
      // A TRY FIRST (David 2026-12-05: "the answer is in the form of the move"):
      // a legal move played on the board, the way a student answers. A wrong
      // try must be refuted (their reply played out, why it fails, "Try
      // again") before the second try; then forward = "I don't know".
      const fenAsked = await page.locator('[data-testid="review-turning-question"]').first().getAttribute('data-fen').catch(() => null);
      // The student's own game move first — the try a coach most wants to
      // refute — found by replaying the game to the question's board.
      let tryMove = null;
      try {
        const g = new Chess();
        g.loadPgn(PGN);
        const hist = g.history({ verbose: true });
        const key = (f) => (f ?? '').split(' ').slice(0, 4).join(' ');
        tryMove = hist.find((m) => key(m.before) === key(fenAsked)) ?? null;
      } catch { tryMove = null; }
      if (!tryMove) {
        try { const mv = new Chess(fenAsked ?? '').moves({ verbose: true }).filter((m) => !m.promotion); tryMove = mv.find((m) => m.piece !== 'k') ?? mv[0] ?? null; } catch { tryMove = null; }
      }
      if (tryMove) {
        const cell = (sq) => page.locator(`[data-testid="review-walk-board"] [data-square="${sq}"]`).first();
        const heardBefore = spoken().length;
        await cell(tryMove.from).click({ force: true }).catch(() => undefined);
        await page.waitForTimeout(200);
        await cell(tryMove.to).click({ force: true }).catch(() => undefined);
        const answered = await until(async () => spoken().slice(heardBefore).some((x) => /Try again|Look again|That's it|The move was/.test(x.text)) || has(page, '[data-testid="review-turning-reveal"]'), 12000, 300);
        const said = spoken().slice(heardBefore).map((x) => x.text).join(' | ') || (await has(page, '[data-testid="review-turning-reveal"]') ? `(revealed) ${await txt(page, '[data-testid="review-turning-reveal"]')}` : '');
        turningTries.push({ q, tried: tryMove.san, answered, said });
        log(`  [turning] try ${tryMove.san}: ${answered ? said.slice(0, 300) : '(no answer within 12s)'}`);
        // The refutation's line plays on the board (about a second a move):
        // let it finish before answering "I don't know".
        await page.waitForTimeout(7000);
      }
      if (await has(page, '[data-testid="review-turning-question"]')) await page.locator('[data-testid="review-forward-btn"]').first().click({ timeout: 2000, force: true }).catch(() => undefined);
      const shown = await until(async () => has(page, '[data-testid="review-turning-reveal"]'), 8000, 300);
      const r = shown ? await txt(page, '[data-testid="review-turning-reveal"]') : '';
      turningReveals.push(r);
      log(`  [turning] reveal: ${r || '(none within 8s)'}`);
      const ans = /^(?:The move was|That's it:) (\S+?)(?: —|\.|$)/.exec(r)?.[1] ?? null;
      if (ans) {
        const sq = (/([a-h][1-8])/.exec(ans.replace(/=.*$/, '').slice(-3)) ?? [])[1];
        const PIECE = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
        const pn = PIECE[ans[0]];
        const said = beforeAsk.find((t) => t.includes(ans) || (pn && sq && new RegExp(`${pn} (takes|to) ${sq}`, 'i').test(t)));
        turningLeaks.push(said ? { ans, said } : null);
      }
      // Let the (muted, text-proportional) reveal finish before walking on.
      await page.waitForTimeout(Math.min(12000, 400 + r.split(/\s+/).length * 150));
    }
    for (const [c, sel] of [
      ['discussion-reason-picker', '[data-testid="discussion-reason-option"]'],
      // 🔴 FIVE BLOCKING OVERLAYS THIS TABLE DID NOT KNOW ABOUT (added
      // 2026-09-21). The component keeps its OWN list of overlays that block
      // the walk — the scroll-into-view effect — and diffing it against this
      // table found five with no handler here. Every one of them is a silent
      // walk-park waiting for the right game, which is exactly what this
      // file's own comment says three entries down: "A card this loop does not
      // know how to resolve is a card that freezes the walk."
      //
      // `review-principle-quiz` is the one that was already biting: it opens
      // after any why-picker faucet, and the product's `handleWalkForward`
      // returned silently while it was up (fixed the same day — the forward
      // now reports a `quiz-open` stop and auto-play pauses visibly).
      //
      // Two hand-maintained lists in two files that must agree is a
      // convention, and conventions rot — that list has ALREADY lost this
      // argument once, with the turning-point testid misspelled from the day
      // it was written. The durable fix is the outcome type in
      // useReviewPlayback, which degrades ANY unhandled overlay (known or not)
      // to a visible pause instead of a dead walk. These entries make the
      // audit resolve the five we know about; the type is what covers the
      // sixth nobody has written yet.
      ['discussion-practice-panel', '[data-testid="discussion-skip"]'],
      ['review-principle-quiz', '[data-testid="principle-quiz-skip"]'],
      ['review-find-shot-reveal', '[data-testid="review-find-shot-continue"]'],
      ['review-find-shot-card', '[data-testid="review-find-shot-skip"]'],
      // THE CRITICAL-MOMENT CARD — its chips are named after the SAN they
      // offer (`review-critical-pick-Nf3`), because the choices are the
      // engine's own lines from that position, not a fixed choice set. A
      // literal testid cannot match one, so this is the one prefix selector in
      // the table. A card this loop does not know how to resolve is a card
      // that freezes the walk, which is why it is added with the feature and
      // not after it (CLAUDE.md: audits are living — update before you run).
      ['review-critical-card', '[data-testid^="review-critical-pick-"]'],
      ['review-critical-reveal', '[data-testid="review-critical-done"]'],
      ['review-rewind-card', '[data-testid="review-rewind-decline"]'],
      // review-turning-point-card is NOT in this table — see the block below.
      // Confirm only EXISTS once a candidate chip has been tapped, so a
      // click-if-present on Confirm silently no-ops against a fresh card, the
      // card is never answered, no reveal fires, and the THESIS check then
      // hard-fails on a product that was working (found 2026-09-16). This is
      // the "a silent no-op is a failed test, not a pass" class.

      // The reveal is SPOKEN after the pick — a human reads/hears it before
      // tapping Done. Dismissing it 400ms after confirm cancelled the speech
      // and the THESIS line never reached the listener (2026-09-15). Handled
      // below with a wait, not in this table.
      // ['review-turning-point-reveal', '[data-testid="review-turning-point-done"]'],
      ['review-blunder-capture', '[data-testid="review-capture-skip"]'],
    ]) {
      if (await has(page, `[data-testid="${c}"]`) && await has(page, sel)) {
        // Every card the audit answers is LOGGED — a run that left the review
        // must be able to say which tap (if any) took it there (2026-10-02).
        const at = (await readWalkPly(page).catch(() => null))?.n ?? '?';
        log(`  [card] ply ${at}: ${c} → ${sel}`);
        // A DOM click on the BUTTON ITSELF, never a coordinate tap: the walk
        // scrolls a blocking card into view as it mounts, so a forced tap at the
        // located point landed on the header's Back arrow and left the review
        // (2026-10-02, game 1 ply 23 — read as a "wedge" for three runs).
        // A person reads the card first: let the card's own scroll-into-view
        // settle, so "covered" means a human tap would land on something else.
        await page.waitForTimeout(1200);
        const hit = await page.locator(sel).first().evaluate((el) => {
          const r = el.getBoundingClientRect();
          const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
          const same = !!at && (at === el || el.contains(at));
          el.click();
          return same ? null : (at?.closest('[aria-label],[data-testid]')?.getAttribute('aria-label') ?? at?.closest('[data-testid]')?.getAttribute('data-testid') ?? at?.tagName ?? 'nothing');
        }, undefined, { timeout: 1500 }).catch(() => undefined);
        if (hit) log(`  [card] COVERED after the scroll settled: a tap on ${sel} lands on "${hit}"`);
        await page.waitForTimeout(400);
      }
    }
    // THE TURNING-POINT CARD — answer it the way a human does: tap a candidate
    // to step the board to that moment, THEN commit. Two taps, in order.
  };
  // EVERY PLY THE WALK SHOWS IS OBSERVED, WHEREVER THE AUDIT IS IN IT
  // (2026-10-15). These maps used to be filled only by the recap loop, which
  // starts AFTER the FUND probe has already stepped to ply ~12 — so a flagged
  // ply at or before the probe was walked, narrated with its fundamental, and
  // recapped, while FUNDLEAD and RECAP reported "the walk surfaced NONE". The
  // red flickered run to run with whether the engine flagged an early ply.
  // One snapshot, fed by `goTo`, the FUND probe and the recap loop alike.
  const flaggedLeads = new Map(); // ply → { badge, lead }
  const plyNarr = new Map();      // ply → { badge, narr } — every ply the walk showed
  const observeWalk = async ({ narr = true } = {}) => {
    const snap = await page.evaluate(() => {
      const t = (sel) => { const el = document.querySelector(sel); return el ? (el.innerText || '').replace(/\s+/g, ' ').trim() : ''; };
      const walk = t('[data-testid="coach-game-review-walk"]');
      const m = walk.match(/Ply\s+(\d+)\s*\/\s*(\d+)/i);
      return { read: m ? { n: Number(m[1]), total: Number(m[2]) } : null, badge: t('[data-testid="review-classification-badge"]'), banner: t('[data-testid="review-narration-banner"]') };
    }).catch(() => ({ read: null, badge: '', banner: '' }));
    const read = snap.read;
    const n = read?.n ?? 0;
    const b = snap.badge;
    if (narr && n > 0 && !plyNarr.has(n)) {
      const nt = snap.banner;
      // THE BANNER IS NOT THE VOICE. On a quiet ply the coach says nothing and
      // the banner shows the MOVE instead — a deliberate placeholder that
      // replaced "(passes silently)" printing itself all game (David
      // 2026-07-19). Scraping it verbatim recorded "a3" as narration, and the
      // report then told David the coach had read a bare SAN aloud when it had
      // been correctly silent (2026-09-16). A banner whose whole text is just
      // the move IS silence — record it as such.
      const sanOnly = nt && /^[NBRQK]?[a-h]?[1-8]?x?[a-h][1-8](=[NBRQ])?[+#]?$|^O-O(-O)?[+#]?$/.test(nt.trim());
      if (nt && !sanOnly) plyNarr.set(n, { badge: b, narr: nt });
    }
    // A quick `goTo` step can read the badge before the banner lands, so an
    // empty lead is refilled by the next look at the same ply.
    if (isStudentPly(n) && n > 0 && /INACCUR|MISTAKE|BLUNDER/i.test(b) && !flaggedLeads.get(n)?.lead) {
      const nt = plyNarr.get(n)?.narr ?? '';
      flaggedLeads.set(n, { badge: b, lead: nt.split(/(?<=[.!?])\s+/)[0] || '' });
    }
    return snap;
  };
  const goTo = async (target) => {
    for (let i = 0; i < 80; i++) {
      await resolveCards();
      // Badge only: a 700ms step reads the banner before it lands (the
      // previous ply's text, filed under this one).
      const n = (await observeWalk({ narr: false })).read?.n ?? 0;
      if (n === target) return true;
      const sel = n < target ? '[data-testid="review-forward-btn"]' : '[data-testid="review-back-btn"]';
      await page.locator(sel).first().click({ timeout: 2000, force: true }).catch(() => undefined);
      await page.waitForTimeout(700);
    }
    return ((await readWalkPly(page))?.n ?? 0) === target;
  };
  // Cards mount a beat AFTER a ply lands (theory asks); a human reads
  // them and taps. Settle, then resolve whatever appeared, twice.
  const settle = async () => { for (let i = 0; i < 3; i++) { await page.waitForTimeout(900); await resolveCards(); } };
  const onFund = await goTo(FUND_PLY);
  await settle();
  await observeWalk();
  const fundNarr = await txt(page, '[data-testid="review-narration-banner"]');
  const fundBadge = await txt(page, '[data-testid="review-classification-badge"]');
  // The DNA-register verdict stems (principleVoice.ts) + the cost sentence.
  // The DNA-register verdict stems from principleVoice.ts — the fundamentals
  // line, not the generic threat read ("your knight is sitting loose" is the
  // threat detector, and must NOT satisfy this).
  // 🚨 THE SECTION-14 STEMS ARE IN HERE TOO (2026-09-21). This regex listed
  // only the ORIGINAL fundamentals' phrasings, so a ply that led with a
  // section-14 verdict — calculation-depth, left-book-early, no-plan — scored
  // as "no fundamental". Measured: on the 2026-09-21 run ply 48 led with "The
  // move looks fine for two moves — then bxc6 lands." (calculation-depth,
  // exactly what the expected-points gate had just unblocked) and this row
  // still reported 0/4. An instrument that cannot see the fix it is grading
  // reports the fix as ineffective — which is the night's pattern pointed
  // straight at our own scoreboard.
  //
  // Stems copied from `principleVoice`'s renderers for those three ids. Two
  // hand-maintained lists that must agree is the drift this repo keeps paying
  // for, so when a NEW fundamental gets a voice, its stem belongs here in the
  // same commit — or this row silently under-counts it forever.
  const FUND_RE = /threat came first|walks into a (?:tactic|mate)|hands them a tactic|opens the door to mate|forces something, but not a win|was the one that (?:mates|wins)|only looked pinned|pin on your [a-z]+ did not hold|lean on the pin|wrong order|order mattered|same (knight|bishop|rook|queen|piece) (for the|again|moves)|its (second|third|fourth|fifth) (move|trip)|on its (second|third|fourth|fifth) move|hand(?:s|ed) (?:them|over) a tempo|tempo lost|the cost is time|another tempo handed|gave up [a-h][1-8]|concedes the [a-h][1-8] square|space handed over|space given up|development first|pieces before pawns|develops nothing while|queen came out too early|early queen sortie|queen before the pieces|castling was there|castle first|uncastled one move too long|pawn grab with the pieces|^greedy:|edge pawn this early|edge pawns wait|both bishops are committed|knights before bishops|bishops declared their squares|buries your own bishop|a centre break|open the centre only when|knight on the rim is dim|knights belong in the centre|loose pieces drop off|answer theirs|their threat first|answer the threat before|checks, captures, threats|a forcing win was on the board|always run the forcing moves|loosens the shelter|pawns in front of the king move only|creates a weakness|pawns don't move backwards|a structural cost|advanced past its support|too far, too soon|trades your active|trade your worst piece|an exchange that improves them|ahead in material — trade|every piece off the board|ahead means simplify|behind in material|when you're down, keep the pieces|behind means complicate|improve your worst piece|your worst piece, the|looks fine for two moves|nothing hangs right away|shallow read:|holds against the first replies|that leaves the book|theory ends with|out of book early|what was .{1,12} for\?|a move without a purpose|name the target before you move|the open [a-h]-file was yours|an open file is a highway|rooks belong on open files|trade the bad bishop|a bishop hemmed in by its own pawns|your worst piece is the bishop|that break is mistimed|before the pieces were ready|a pawn break needs its pieces behind it|in the endgame the king is a piece|activate the king|queens off, king on|rooks belong behind passed pawns|in front of the passer the rook blocks|the wrong way round|passed pawns must be pushed|a passer is a rocket|push the passer|take the opposition|turn on the opposition|whoever has to move gives ground|an active rook is worth a pawn|rooks belong on the seventh|the seventh rank is the rook[’']s home|the attack was overvalued|that sacrifice doesn[’']t land|before the attack was real|that pawn was poisoned|that pawn was defended:|count the guards before you grab|was covered — your|a pawn grab with the|don[’']t reach for that pawn|recapture direction|normally you capture toward the centre|the other capture was the one|you had it won and rushed|convert with patience|a won position needs care|poisoned: taking it costs time|spends a tempo on the rim|is shut in behind|loses its diagonal to|break comes too soon|is on the edge of the board|wins it outright|is free material|undefended — [^ ]+ is free|was hanging before you moved|is airier for it|is overextended|is your least active piece|find the piece doing nothing and fix it|the [a-z]+[’']s way home|takes the [a-z]+[’']s retreat|road back to [a-h][1-8]|a retreat blocked again|pressure on the pinned piece|was pinned and stuck|a pinned piece can[’']t run|a pinned piece is a target|pinned piece left alone|your pinned [a-z]+ on [a-h][1-8]|removing the guard|had one guard|alone[;.] [a-z0-9+#=-]+ (takes|chases|removes) it|one guard is not enough|one guard again|with one guard again|they missed it this time/i;
  // DERIVED, NOT COPIED (2026-10-21): the fundamentals' own lead templates,
  // read off the voice file, so a reworded or new stem can never go
  // unrecognised. The hand list above had fallen 66 stems behind it ("That
  // leaves your knight on b6 short of guards" read as "unexplained").
  const VOICE_LEADS = (() => {
    try {
      const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\b(?:the|your|their)\b/gi, '(?:the|your|their)');
      // Placeholders become a marker BEFORE the sentence split: "${kick ?? 'a
      // capture'}" holds a "?? " that reads as a sentence end.
      const MARK = '\u0001';
      return [...readFileSync('src/services/principleVoice.ts', 'utf8').matchAll(/`([^`]{20,})`/g)]
        .map((m) => m[1].replace(/\$\{[^}]*\}/g, MARK).split(/(?<=[.!?])\s+/)[0])
        .filter((t) => t.startsWith(MARK) || /^[A-Z]/.test(t))
        // A template that is all placeholders (`${lead}${runner}${close}`)
        // would match every line — the check would pass on anything.
        .filter((t) => t.split(MARK).join('').trim().length >= 12)
        .map((t) => new RegExp(`^${t.split(MARK).map(esc).join('.+?')}`, 'i'));
    } catch { return []; }
  })();
  const isFundLead = (lead) => FUND_RE.test(lead) || VOICE_LEADS.some((re) => re.test(lead));
  const lead = fundNarr.split(/(?<=[.!?])\s+/)[0] || '';
  const flagged = /INACCUR|MISTAKE|BLUNDER/i.test(fundBadge);
  // The fixture ply: WHEN the engine flags it, the narration must LEAD with the
  // fundamentals. Whether it flags it is engine truth, printed above ([engine]).
  // INFORMATIONAL, not a gate: whether 6...Nb6 is flagged is the engine's call
  // inside REVIEW_POSITION_BUDGET_MS on THIS hardware (native Stockfish: 52cp at
  // d14 = "good" under the 5% band, 128cp at d16). The product contract — a
  // flagged ply LEADS with its fundamental — is FUNDLEAD below.
  log(`  ${flagged ? '✅' : '⚠️ '} FUND probe-ply-graded (info): ply ${FUND_PLY} (${SANS[FUND_PLY - 1] ?? '?'}) badge=${fundBadge || 'none'} — engine truth at the app's budget, see [engine] rows`);
  await add('FUND probe-ply-leads-with-fundamentals', onFund && (!flagged || isFundLead(lead)), onFund ? `lead="${lead.slice(0, 120)}"` : 'unreached');
  await add('FUND no-we-our', !/\b(we|our|us)\b/i.test(fundNarr), /\b(we|our|us)\b/i.test(fundNarr) ? `perspective leak: "${fundNarr.slice(0, 80)}"` : 'you/your + they/their only');

  // ── FREE + EXPL (D) — the student tries THEIR OWN alternative on the free board
  await goTo(EXPLORE_PLY);
  await settle();
  const spokenBeforeExplore = spokenAt();
  const ex = await exploreOnFreeBoard(page, { replyWaitMs: 45000 });
  const pausedState = await page.locator('[data-testid="review-play-pause-btn"]').first().getAttribute('data-state').catch(() => null);
  const pausedLabel = await has(page, '[data-testid="review-paused-label"]');
  const plyRead = (await readWalkPly(page))?.n ?? null;
  const plyHeld = plyRead === EXPLORE_PLY;
  await add('FREE piece-move-is-exploring', ex.ok && pausedState === 'paused' && plyHeld, ex.ok ? `played ${ex.san}; banner=${ex.banner}; paused=${pausedState}; pausedLabel=${pausedLabel}; ply held=${plyHeld} (read ${plyRead ?? 'UNREADABLE'}, want ${EXPLORE_PLY})` : ex.reason);
  const exploreSpoke = await until(() => spoken().length > spokenBeforeExplore, 45000, 500);
  const exploreLine = exploreSpoke ? spoken().slice(spokenBeforeExplore).map((s) => s.text).join(' | ') : '';
  const exploredEvent = events().some((e) => e.kind === 'review-walk-explored');
  // WHERE A SLOW REPLY SPENT ITS TIME: the click (the board's own
  // review-walk-explored row) → the graded read (narrateExploredMove's row).
  const explRows = events().filter((e) => e.kind === 'review-walk-explored');
  const tClick = explRows.find((e) => e.source === 'CoachGameReview.walkExplore')?.timestamp;
  const tRead = explRows.find((e) => e.source === 'CoachGameReview.narrateExploredMove')?.timestamp;
  const readMs = tClick && tRead ? tRead - tClick : null;
  await add('EXPL explored-move-narrated+engine-reply', ex.ok && exploreSpoke && ex.reply && exploredEvent, `spoke="${exploreLine.slice(0, 140)}" engineReply=${ex.reply} auditEvent=${exploredEvent} readMs=${readMs}`);

  // ── EXIT (G.3) — Back exits exploration; Play restarts ──────────────────
  await page.locator('[data-testid="review-back-btn"]').first().click({ timeout: 2000, force: true }).catch(() => undefined);
  await page.waitForTimeout(800);
  const bannerGone = !(await has(page, '[data-testid="review-exploring-banner"]'));
  await page.locator('[data-testid="review-play-pause-btn"]').first().click({ timeout: 2000 }).catch(() => undefined);
  // An unreadable counter is not "ply 0": from 0, any read ≥ 2 passes.
  const pBefore = (await readWalkPly(page))?.n ?? null;
  const restarted = pBefore !== null && await until(async () => ((await readWalkPly(page))?.n ?? -1) >= pBefore + 2, 60000, 800);
  await add('EXIT back-exits-play-restarts', bannerGone && restarted, `banner gone=${bannerGone}; Play resumed advance=${restarted} (from ply ${pBefore ?? 'UNREADABLE'})`);

  // A flagged ply the quick steps passed before its banner landed: go back,
  // let it settle, and read its lead before the walk resumes.
  for (const [p, v] of [...flaggedLeads.entries()]) {
    if (v.lead) continue;
    if (await goTo(p)) { await settle(); await observeWalk(); }
  }
  // ── RECAP (G.4) — play to the end; the closing aggregates ───────────────
  await page.locator('[data-testid="walk-resume-game-btn"]').first().click({ timeout: 1500, force: true }).catch(() => undefined);
  await page.locator('[data-testid="review-play-pause-btn"]').first().click({ timeout: 2000 }).catch(() => undefined);
  const total = (await readWalkPly(page))?.total ?? SANS.length;
  let reachedEnd = false;
  // THE WEDGE CAN HIT THE FIRST WALK, NOT ONLY THE REOPEN (measured
  // 2026-09-20). On a clean pinned run the readout died at ply 68 of 69 and
  // stayed dead for 250 polls, while each poll stretched from 1s to ~4s — the
  // page degrading, not the walk being slow. RECAP, THESIS and FUNDLEAD then
  // went red for a reason that had nothing to do with the product. A readout
  // that stops answering for this long is the instrument failing, and the run
  // must say so rather than file those rows.
  // Shared detector — the same one any browser-driving audit can import.
  const watch = wedgeWatch({ unreadableLimit: 30, label: 'walk' });
  let wedgedReason = null;
  // STEP BUDGET. 400 polls at 1500ms reached ply 45 of 46 and ran out — the
  // walk auto-advances on the (muted) voice promise, whose delay is proportional
  // to the beat's LENGTH, so richer narration makes the walk legitimately
  // slower. Three rows then failed for a reason that had nothing to do with
  // them: the recap, the turning-point card and Show-me all need the walk to
  // REACH the end. Poll more often rather than waiting longer.
  // 🔴 A FIXED BUDGET WAS THE BUG. 600 was tuned when this audit ran ONE
  // hardcoded fixture; it now rotates a fresh master game every run, and an
  // 89-ply game reached ply 80 at poll 575 and stopped NINE PLIES SHORT. Two
  // rows then failed for a reason that had nothing to do with the product —
  // RECAP ("end reached=false") and THESIS (the turning-point card only appears
  // after the walk ends) — which is the same "a constant about a different
  // game" defect already fixed once in this file's RECAP assertion.
  //
  // Scaled by the game's OWN length instead. ~12 polls/ply covers the observed
  // ~6-9s per ply with headroom for a richer beat; the floor keeps short games
  // at the previous budget and the ceiling keeps the outer timeout meaningful
  // (the comment this replaces records a 900-poll run being killed at 3300s —
  // the lesson was "bound it", not "freeze it").
  const POLL_BUDGET = Math.min(1800, Math.max(600, total * 12));
  // 🔴 `?? 0` COLLAPSED TWO DIFFERENT STATES INTO ONE NUMBER, and it cost a
  // whole session. `readWalkPly` returns NULL when the "Ply N / M" readout
  // cannot be read (element gone, innerText timed out) — the caller turned that
  // into 0, so "the walk is at ply 0" and "I cannot see the walk" printed
  // IDENTICALLY as `[walk] ply 0/93`. A run was read as frozen and killed on
  // that line, then re-diagnosed wrongly a second time from the same line.
  //
  // This is the audit committing the exact sin it exists to catch in the
  // product (CLAUDE.md: an instrument that reports nothing is indistinguishable
  // from one that found nothing). Null is now carried as null and SAID.
  let unreadable = 0;
  let lastReadPly = 0;
  for (let i = 0; i < POLL_BUDGET; i++) {
    await resolveCards();
    // ONE atomic DOM snapshot per poll. The readout, the badge and the banner
    // used to be three separate round trips, and the (muted, voice-gated) walk
    // advanced between them — so a sentence was filed under the PREVIOUS ply
    // and `ACC board-accuracy` reported "pawn on g6 but board has empty" for
    // the …g6 sentence filed under White's Be3 (pinned pair, 2026-09-20).
    // A false red in the one row that judges board truth is the instrument
    // lying about the product; read the three together or not at all.
    const snap = await observeWalk();
    const read = snap.read;
    const n = read?.n ?? 0;
    if (read) { unreadable = 0; lastReadPly = read.n; } else unreadable += 1;
    if (n >= total) { reachedEnd = true; break; }
    wedgedReason = watch.observe(!!read, `ply ${lastReadPly}/${total}`);
    if (wedgedReason) {
      log(`  [walk] WEDGED: ${wedgedReason}`);
      // NAME THE FROZEN FUNCTION, not just the ply (2026-10-02: a ply-22 wedge
      // was bisected by commit with nothing saying where the thread was spinning).
      // A hung evaluate = main thread blocked; a landed pause gives the stack.
      if (cdp0) {
        const probe = await Promise.race([
          cdp0.send('Runtime.evaluate', { expression: '1+1', returnByValue: true }).then(() => 'answered', (e) => `error ${String(e.message ?? e).slice(0, 80)}`),
          new Promise((r) => setTimeout(() => r('HUNG >3s'), 3000)),
        ]);
        log(`  [wedge] cdp Runtime.evaluate: ${probe}`);
        // An idle thread with no readout is a DOM state, not a hang: say which.
        const dom = await Promise.race([page.evaluate(() => ({
          walk: !!document.querySelector('[data-testid="coach-game-review-walk"]'),
          ids: [...new Set([...document.querySelectorAll('[data-testid]')].map((e) => e.getAttribute('data-testid')))].slice(0, 80),
          text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 600),
        })), new Promise((r) => setTimeout(() => r(null), 4000))]).catch((e) => ({ error: String(e).slice(0, 200) }));
        log(`  [wedge] dom: ${JSON.stringify(dom)}`);
        await page.screenshot({ path: `audit-reports/wedge-${GID}.png` }).catch(() => undefined);
        const paused = new Promise((r) => { cdp0.on('Debugger.paused', (e) => r(e)); });
        await cdp0.send('Debugger.enable').catch(() => undefined);
        void cdp0.send('Debugger.pause').catch(() => undefined);
        const got = await Promise.race([paused, new Promise((r) => setTimeout(() => r(null), 10000))]);
        if (!got) log('  [wedge] Debugger.pause NEVER LANDED in 10s (no interrupt check: regex or C++ builtin)');
        else {
          log(`  [wedge] Debugger.pause LANDED — top frames:`);
          for (const f of (got.callFrames || []).slice(0, 16)) log(`     ${f.functionName || '(anon)'} @ ${String(f.url || '').split('/').pop()}:${f.location?.lineNumber}`);
          await cdp0.send('Debugger.resume').catch(() => undefined);
        }
      }
      break;
    }
    // PROGRESS, so a 10-minute walk is not 10 minutes of silence (CLAUDE.md
    // "never run blind, never wait silent"). Without this the recap phase is
    // indistinguishable from a hang, which is the exact failure this audit
    // exists to catch in the PRODUCT — an instrument that reports nothing is
    // indistinguishable from a green one.
    if (i > 0 && i % 25 === 0) {
      log(read
        ? `  [walk] ply ${n}/${total} after ${i}s (poll ${i}/${POLL_BUDGET})`
        : `  [walk] READOUT UNREADABLE for ${unreadable} poll(s) after ${i}s `
          + `(poll ${i}/${POLL_BUDGET}) — the walk element is not reporting a ply; `
          + `this is NOT "the walk is at ply 0"`);
    }
    const st = await page.locator('[data-testid="review-play-pause-btn"]').first().getAttribute('data-state', { timeout: 3000 }).catch(() => null);
    if (st === 'paused') { await page.locator('[data-testid="review-play-pause-btn"]').first().click({ timeout: 2000 }).catch(() => undefined); }
    await page.waitForTimeout(1000);
  }
  // THE TURNING POINT IS STATED, NOT ASKED (2026-10-01). It is raised when the
  // walk reaches the last ply; wait for the stated line before the recap.
  const turnStated = await until(() => has(page, '[data-testid="review-turning-point-summary"]'), 45000, 500);
  log(`  [turning] stated line on screen after walk end: ${turnStated}`);
  // …and it is SPOKEN after it renders: the voice event lands a beat later, so
  // the THESIS row must not count before it arrives (2026-10-01 walk: the row
  // read 0 while the report's own spoken list held the line).
  if (turnStated) {
    const heard = await until(() => spoken().some((x) => /The game turned at |The turning point was /.test(x.text)), 20000, 500);
    log(`  [turning] stated line heard: ${heard}`);
  }

  // STEP PAST THE LAST PLY — the closing lives at lastPly + 1, so something has
  // to take that step: auto-advance if it resumes, else the forward control.
  // 🔒 MATCH THE CONTRACT, NOT ONE PHRASING (fixed 2026-09-17, after this row
  // false-failed a recap that had spoken FIVE times).
  //
  // The old regex was `/of your \w+ flagged move|carry into the next game|The
  // pattern: you \w/`, and every branch of it encoded a phrasing that no longer
  // ships. `renderFundamentalsRecap` was corrected the same day to stop saying
  // "one of your one flagged move" — the x-of-y shape only reads as English
  // while y is genuinely bigger than x — so with a single flagged ply it now
  // says "The pattern: YOUR ONE flagged move …". That matches none of the
  // three: there is no "of your", the "carry into the next game" close needs
  // two flagged moves, and "The pattern: you \w" wants a space where the text
  // has the "r" of "your".
  //
  // CLAUDE.md is explicit that this is the author's job — "AUDITS ARE LIVING —
  // UPDATE THE AUDIT BEFORE YOU RUN IT" — and it was not done. The lasting fix
  // is to stop pinning the SUBJECT at all: the stable contract is the "The
  // pattern:" lead plus the flagged-move vocabulary, so every subject shape the
  // renderer can produce (one / both / all three / two-of-five / the
  // subject-less fallback) matches without the audit knowing which.
  // 🚨 ASK THE ENGINE, NEVER THE WALK. Two rows below (FUNDLEAD, RECAP) used to
  // conclude "the engine flagged NO student ply" from `flaggedLeads` — which is
  // populated BY THE WALK, so a walk that stopped seeing flagged plies reported
  // itself healthy, and RECAP hardcoded "the seeded game has two" from the days
  // this audit ran ONE fixture. It now rotates a fresh master game every run
  // (2026-09-17), so a GM draw with genuinely zero flagged plies red-failed a
  // working product against a constant describing a different game.
  // The annotation record in Dexie is what the engine actually decided; read it
  // and let both rows corroborate against it. Zero-in-db + zero-in-walk is a
  // real property of the game; N-in-db + zero-in-walk is the walk defect the
  // red was built for.
  const dbFlagged = await page.evaluate(async ([gid, side]) => {
    const open = () => new Promise((res, rej) => { const r = indexedDB.open('ChessAcademyDB'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const db = await open();
    const g = await new Promise((res, rej) => { const t = db.transaction('games', 'readonly'); const rq = t.objectStore('games').get(gid); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
    const rows = (g?.annotations ?? []).filter((a) => a.color === side && /inaccuracy|mistake|blunder/i.test(String(a.classification ?? '')));
    return { n: rows.length, at: rows.slice(0, 6).map((a) => `${a.moveNumber}${side === 'white' ? '.' : '...'}${a.move ?? '?'} ${a.classification}`) };
  }, [GID, GAME.studentSide]).catch((e) => ({ n: -1, at: [], error: String(e) }));
  log(`  [engine record] ${dbFlagged.n} flagged student ply(s)${dbFlagged.at.length ? ' — ' + dbFlagged.at.join(', ') : ''}`);

  // The only card that could park the walk short of the end is gone, so no
  // row is excused as a driver stop any more.
  const RECAP_RE = /The pattern:[^.]*flagged move|The pattern: you \w|carry into the next game/i;
  // Step past the last ply to the closing, answering any card the steps raise.
  for (let i = 0; i < 20; i += 1) {
    if (spoken().some((x) => RECAP_RE.test(x.text))) break;
    await resolveCards();
    const st = await page.locator('[data-testid="review-play-pause-btn"]').first()
      .getAttribute('data-state', { timeout: 2000 }).catch(() => null);
    if (st === 'paused') {
      await page.locator('[data-testid="review-play-pause-btn"]').first().click({ timeout: 2000 }).catch(() => undefined);
    }
    // `review-forward-btn` is the real testid — verified in CoachGameReview.tsx
    // rather than guessed, after three selector-shaped misses in one audit run
    // tonight taught that lesson the expensive way.
    await page.locator('[data-testid="review-forward-btn"]').first()
      .click({ timeout: 1500 }).catch(() => undefined);
    await page.waitForTimeout(1000);
  }
  // The app's own reason a flagged ply carried no fundamental (null = none).
  // Every ply a decline event arrived for — printed beside a FUNDLEAD red, so
  // "unexplained" says whether the event never fired or fired for other plies.
  // ONE emitter (2026-10-21): the walk states the decline when it reaches the
  // ply, built fresh or served from the cache. The build used to log it too,
  // which wrote every decline twice.
  const DECLINE_SOURCES = new Set(['useReviewPlayback.fundamentalDeclined']);
  const declinedPlies = () => [...new Set(events()
    .filter((e) => DECLINE_SOURCES.has(String(e.source ?? '')))
    .map((e) => { try { return Number(JSON.parse(String(e.details ?? '{}')).ply); } catch { return NaN; } })
    .filter((n) => Number.isFinite(n)))].sort((a, b) => a - b);
  const declinedWhy = (ply) => {
    for (const e of events()) {
      if (!DECLINE_SOURCES.has(String(e.source ?? ''))) continue;
      let d = {};
      try { d = JSON.parse(String(e.details ?? '{}')); } catch { d = {}; }
      if (Number(d.ply) === ply && Array.isArray(d.why) && d.why.length > 0) return d.why[0];
    }
    return null;
  };
  await resolveCards();
  await until(() => spoken().some((s) => RECAP_RE.test(s.text)), 60000, 1000);
  const recap = spoken().find((s) => RECAP_RE.test(s.text));
  // The aggregate reads "three of your five flagged moves…" — with NO flagged
  // student ply there is nothing to aggregate and silence is correct.
  // `flaggedLeads` is populated by the walk above.
  if (flaggedLeads.size === 0) {
    // 🚨 STILL NOT A SELF-DECLARED n/a. This branch once reported `true` with
    // "n/a — nothing to aggregate", which is the row DECLINING TO TEST ITSELF.
    // The replacement then over-corrected into a hard red citing a CONSTANT
    // ("the seeded Alapin carries two flagged moves") that stopped being true
    // the day this audit started rotating a fresh game each run — it red-failed
    // a healthy product on a GM draw with genuinely zero flagged plies.
    // Neither the walk nor a constant may answer this: `dbFlagged` asks the
    // ENGINE RECORD, so zero is provably the game's property, and a non-zero
    // record with an empty walk is still the red this was built for.
    await add('RECAP fundamentals-aggregate', dbFlagged.n === 0 && reachedEnd,
      dbFlagged.n === 0
        ? `nothing to aggregate — the ENGINE RECORD confirms 0 flagged student plies, so silence is the correct recap (end reached=${reachedEnd})`
        : `the engine record carries ${dbFlagged.n} flagged student ply(s) (${dbFlagged.at.join(', ')}) and the walk recorded NONE — the walk stopped seeing them (end reached=${reachedEnd})`);
  } else {
    // An aggregate needs a fundamental to aggregate. When NO flagged ply led
    // with one and the app NAMED why for every one (the attributor's own
    // gates — reviewFundamentalDeclined), silence is the computed recap, not a
    // dropped one (clean-pass review walk 2026-10-04, G2: three inaccuracies,
    // each declined with a named calculation-depth reason).
    const allDeclinedNamed = [...flaggedLeads.entries()].every(([p, v]) => !isFundLead(v.lead) && declinedWhy(Number(p)));
    await add('RECAP fundamentals-aggregate', reachedEnd && (!!recap || allDeclinedNamed), recap ? `"${recap.text.slice(0, 140)}"`
      : allDeclinedNamed
        ? `no flagged ply carried a fundamental and each decline is named by the app — nothing to aggregate (end reached=${reachedEnd})`
        : `end reached=${reachedEnd}; ${flaggedLeads.size} flagged ply(s) but no aggregate line spoken`);
  }

  // THESIS (unified-coach N1): THE ONE SELECTOR's game-level thesis is STATED
  // once at the end of the walk, retrospective register. The "where do you
  // think this game turned?" card is gone (2026-10-01), so NO question may be
  // asked, and the line is said exactly once.
  {
    const lines = spoken().map((x) => x.text);
    const askCount = lines.filter((t) => /where do you think this game turned/i.test(t)).length;
    await add('THESIS no-turning-question', askCount === 0, `turning-point questions asked=${askCount} (must be 0)`);
    const thesisCount = lines.filter((t) => /The game turned at /.test(t)).length;
    const legacyCount = lines.filter((t) => /The turning point was /.test(t)).length;
    // THE APP TELLS US THE KIND — `the story's turn: thesis=<kind>@<ply>`
    // (WO-STORY-MATRIX-01 P1-8c: the build reads the turn once and keeps it in
    // the game's story; before it, `selector read the game: thesis=<kind>@<ply>
    // turn=<ply>`, still read so the audit runs against either build). The
    // thesis is spoken only when it is 'turned' at that same ply; otherwise the
    // plain computed line for the biggest swing is.
    const selLine = events()
      .map((e) => String(e.summary ?? ''))
      .filter((t) => /the story's turn|selector read the game/.test(t))
      .pop() ?? '';
    const kindM = /thesis=([a-z]+)@([0-9-]+)/.exec(selLine);
    const turnM = /turn=([0-9-]+)/.exec(selLine);
    if (!selLine) {
      await add('THESIS stated-once', thesisCount === 0 && legacyCount === 0,
        `no turning point this game (fewer than 2 costed moments, or the walk never reached the end=${reachedEnd}) — nothing stated (thesis=${thesisCount} legacy=${legacyCount})`);
    } else if (kindM && kindM[1] === 'turned' && (!turnM || kindM[2] === turnM[1])) {
      await add('THESIS stated-once', thesisCount === 1 && legacyCount === 0, `thesis lines=${thesisCount} legacy=${legacyCount}`);
    } else {
      await add('THESIS stated-once', thesisCount === 0 && legacyCount === 1,
        `selector thesis ${kindM ? `${kindM[1]}@${kindM[2]}` : 'none'} vs turn ${turnM?.[1] ?? '?'} — the plain line speaks instead (thesis=${thesisCount} legacy=${legacyCount})`);
    }
  }
  // REVIEW RULES GRID (chesscom-1040709576 audit, 2026-10-13). Each row is a
  // rule the phone tape broke, read off what the student HEARD:
  //  - a verdict is a sentence that owns its move ("Your d6 was a mistake"),
  //    never a speaker label ("You: that was a mistake");
  //  - a Great/Brilliant verdict says why;
  //  - a game that ends in mate names the mate on the mating move;
  //  - "Watch what they're building" never follows a forced mate of the
  //    student's own (the app says so in the eval it stored).
  {
    const lines = spoken().map((x) => x.text);
    const labelled = lines.filter((t) => /(^|[.!?]\s+)(You|Your opponent): /.test(t));
    await add('GRID verdict-owns-its-move', labelled.length === 0,
      labelled.length ? `speaker label heard: "${labelled[0].slice(0, 100)}"` : `${lines.length} lines, no speaker label`);
    const barePraise = lines.filter((t) => /was a (great|brilliant) move\.(\s|$)/.test(t));
    await add('GRID praise-has-why', barePraise.length === 0,
      barePraise.length ? `praise with no reason: "${barePraise[0].slice(0, 100)}"` : 'every Great/Brilliant carried its reason (or none was given)');
    const lastTok = PGN.trim().split(/\s+/).filter((t) => !/^\d+\.+$/.test(t) && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t)).pop() ?? '';
    const endsInMate = lastTok.endsWith('#');
    const mateHeard = lines.some((t) => /checkmate/i.test(t));
    // Every position the review graded was read at review depth (the phone's
    // draft-read grades are the defect this replaced). The app reports it.
    const depthRow = events().map((e) => String(e.summary ?? '')).filter((t) => /positions read, \d+ below depth/.test(t)).pop() ?? '';
    const dm = /(\d+) positions read, (\d+) below depth (\d+)/.exec(depthRow);
    await add('GRID reads-at-review-depth', !!dm && Number(dm[2]) <= Math.ceil(Number(dm[1]) * 0.1),
      dm ? depthRow : 'no review-reads-depth row — the read-ahead never finished');
    await add('GRID mate-named', !endsInMate || !reachedEnd || mateHeard,
      !endsInMate ? 'game did not end in mate' : !reachedEnd ? 'walk did not reach the end' : `checkmate named=${mateHeard}`);
  }
  // NEED COVERAGE (unified-coach N2, 2026-09-15 — the retired R2's replacement):
  // read the app's own `review-need-coverage` rows off the wire. Every opening
  // ply whose computed need cleared the bar was narrated; no quiet per-move beat
  // fired where need said silent. A fresh prod profile is COLD, so the rating
  // prior owes the opening — the July silence cannot hide behind "need said no".
  // THE ONE DOOR, REVIEW SIDE (2026-09-30): every uncapped ply's lines passed
  // the package Learn speaks through. The row says how many parts went in and
  // what the door dropped, by reason. A door that dropped nothing on a real
  // game is fine; one that dropped a large share is eating teaching.
  {
    const ev = listener.getCapturedEvents().filter((e) => e.kind === 'review-voice-package').pop();
    let t = null;
    try { t = ev ? JSON.parse(ev.details ?? '{}') : null; } catch { t = null; }
    if (!t) {
      await add('REVIEW DOOR package ran', false, 'no review-voice-package row — the review did not pass the door');
    } else {
      const share = t.parts ? t.dropped / t.parts : 0;
      await add('REVIEW DOOR package ran', t.plies > 0 && t.parts > 0 && share <= 0.3, `${t.plies} plies, ${t.parts} parts, ${t.dropped} dropped (${Math.round(share * 100)}%) — ${JSON.stringify(t.reasons)}`);
    }
  }
  {
    const ev = listener.getCapturedEvents().filter((e) => e.kind === 'review-need-coverage').pop();
    let cov = null;
    try { cov = ev ? JSON.parse(ev.details ?? '{}') : null; } catch { cov = null; }
    const rows = cov?.rows ?? null;
    if (!rows) {
      await add('NEED coverage-rows-captured', false, 'no review-need-coverage event — the N2 wire did not fire');
    } else {
      // THE WHY STANDARD OWES EVERY STUDENT MOVE ITS OWN REASON (CLAUDE.md
      // §THE WHY STANDARD, measure 2). The rows are the student's own plies, so
      // every one is owed — need decides the EXTRA beats, never whether the
      // student's own move is explained. The old rows owed only opening plies
      // whose need cleared the bar: on a warm record that read 0/0 (vacuous),
      // and the student's own reasons read as "spoke where need said silent".
      // …IN REVIEW, OUT OF BOOK (lead 2026-10-20): the need standard
      // (2026-09-15, review "says too much in opening book moves") makes a book
      // ply the need gate holds on a warm record the CORRECT silence. Owed:
      // every student move out of book, and any book ply where need spoke.
      const isBook = (ply) => annots?.classes?.[ply - 1] === 'book';
      const owed = rows.filter((r) => !isBook(r.ply) || r.speak);
      const covered = owed.filter((r) => (r.heard ?? (r.source !== null)));
      await add('NEED coverage-rows-captured', rows.length > 0, `${rows.length} student plies scored; games=${cov.gamesPlayed} cold=${cov.gamesPlayed < 5}`);
      // `sayOnce` (2026-10-01): a quiet ply whose only lesson is a principle
      // already taught this game is silent by the say-once rule — covered, and
      // COUNTED separately so it can never hide a real gap.
      const bySayOnce = covered.filter((r) => r.sayOnce);
      // `quiet` (WO-DECIDER-02): a take-back, an even trade or a bare check
      // only restates the board, so it is silent by the quiet-move rule —
      // covered, and counted apart like say-once.
      const byQuiet = covered.filter((r) => r.quiet);
      await add('WHY student-moves-reasoned', owed.length > 0 && covered.length >= Math.ceil(owed.length * 0.7), `${covered.length}/${owed.length} student moves out of book (or owed by need) carry their own reason (${covered.length - bySayOnce.length - byQuiet.length} narrated, ${bySayOnce.length} by say-once: ${bySayOnce.map((r) => `${r.ply}=${r.sayOnce}`).join(',') || 'none'}, ${byQuiet.length} quiet restatements: ${byQuiet.map((r) => r.ply).join(',') || 'none'})${covered.length < owed.length ? ` — silent: ${owed.filter((r) => !covered.includes(r)).map((r) => r.ply).join(',')}` : ''}`);
      // THE QUIET-MOVE RULE HOLDS ON THE TAPE (WO-DECIDER-02): every ply the
      // app says it kept silent as a restatement was silent in the walk, and
      // the rule never silences more than a quarter of the student's moves out
      // of book (a wider share means it is eating reasons, not restatements).
      if (Array.isArray(cov.quietSilenced)) {
        // The closing recap is shown on the FINAL move when the walk has no
        // ply after it (review 2026-10-28, ply 93: "The pattern: …") — that
        // text is the game's, not the move's.
        const closingOnLast = !plyNarr.has(SANS.length + 1);
        const spokeAnyway = cov.quietSilenced.filter((n) => !(closingOnLast && n === SANS.length) && (plyNarr.get(n)?.narr ?? '').trim());
        const share = owed.length ? byQuiet.length / owed.length : 0;
        await add('QUIET restatements-silent', spokeAnyway.length === 0 && share <= 0.25, `${cov.quietSilenced.length} plies silent as restatements (${cov.quietSilenced.join(',') || 'none'}); ${byQuiet.length}/${owed.length} student moves out of book (${Math.round(share * 100)}%)${spokeAnyway.length ? ` — spoke anyway: ${spokeAnyway.join(',')}` : ''}`);
      } else {
        await add('QUIET restatements-silent', false, 'the coverage row carries no quietSilenced list — bundle predates WO-DECIDER-02');
      }
      // EVERY COSTLY MOVE GETS ITS REASON (WO-DECIDER-02): each of the
      // student's mistakes and blunders says what it allowed, what the better
      // move did, or the concession — `none` is a costly move told only its
      // grade.
      if (Array.isArray(cov.costReasons)) {
        const none = cov.costReasons.filter((r) => r.reason === 'none');
        const tally = cov.costReasons.reduce((t, r) => ({ ...t, [r.reason]: (t[r.reason] ?? 0) + 1 }), {});
        await add('REASON costly-moves-reasoned', none.length === 0, `${cov.costReasons.length} costly student moves — ${JSON.stringify(tally)}${none.length ? ` — no reason: ${none.map((r) => r.ply).join(',')}` : ''}`);
      } else {
        await add('REASON costly-moves-reasoned', false, 'the coverage row carries no costReasons — bundle predates WO-DECIDER-02');
      }
      // ONE REASON, BOTH SEATS, THE SAME DEPTH (WO-DECIDER-02, David
      // 2026-10-28: "both sides need to look equally as deep"). Every costly
      // move — yours and theirs — carries one reason row from the one walker;
      // a NAMED line must be one the naming rule allowed (near, agreed, or
      // forcing and agreed), and the two seats are named at the same rate
      // (their punishment withheld for your own next move counts as named).
      if (Array.isArray(cov.reasonRows)) {
        const rows = cov.reasonRows;
        const bad = rows.filter((r) => r.spoken && !['near', 'agreed', 'forcing-agreed', 'board-proven', 'forced-mate'].includes(r.why));
        const share = (seat) => {
          const mat = rows.filter((r) => r.seat === seat && r.kind !== 'none');
          const told = mat.filter((r) => r.named);
          return { n: mat.length, told: told.length, pct: mat.length ? told.length / mat.length : null };
        };
        const you = share('you'); const them = share('them');
        const comparable = you.n >= 3 && them.n >= 3;
        const even = !comparable || Math.abs((you.pct ?? 0) - (them.pct ?? 0)) <= 0.25;
        await add('REASON both-seats-same-depth', bad.length === 0 && even, `${rows.length} costly moves — yours ${you.told}/${you.n} named, theirs ${them.told}/${them.n}${comparable ? '' : ' (too few to compare)'}${bad.length ? ` — named against the rule: ${bad.map((r) => `${r.ply}:${r.why}`).join(',')}` : ''}`);
      } else {
        await add('REASON both-seats-same-depth', false, 'the coverage row carries no reasonRows — bundle predates the one cost reason');
      }
      // THE TEACH METER (WO-TEACH-02): of the student's spoken plies, how many
      // carried a TEACHING fact rather than only a description. The target is
      // Naroditsky, where every line teaches; the bar is 70%.
      if (Array.isArray(cov.taught) && Array.isArray(cov.described)) {
        const spokenN = cov.taught.length + cov.described.length;
        const share = spokenN ? cov.taught.length / spokenN : 0;
        await add('TEACH student-plies-teach', spokenN > 0 && share >= 0.7, `${cov.taught.length}/${spokenN} spoken student plies teach (${Math.round(share * 100)}%) — describing only: ${cov.described.slice(0, 20).join(',')}`);
      } else {
        await add('TEACH meter-captured', false, 'the coverage row carries no taught/described split — bundle predates WO-TEACH-02');
      }
      // 'NEED silent-where-not-needed' is retired: every row is a student move,
      // and the WHY standard owes each one a reason, so a spoken own-move is
      // never a leak. Noise is measured where it lives: the why share and the
      // formula count over every spoken line.
    }
  }
  // LEDGER (unified-coach N7, 2026-09-16): a projected line that trades on BOTH
  // sides must attribute every capture and state the NET. The defect this
  // replaces was a line reading "Kxd7, winning the knight … then Nxa8, winning
  // the rook" under "here's how you take advantage" — the rook being the
  // student's, taken from them. Read the SPOKEN text, not a pass count.
  {
    const spokenAll = spoken().map((x) => x.text);
    // Any line that names two or more captures is an alternating line.
    const lines = spokenAll.filter((t) => /take advantage|gets punished|the engine confirms/i.test(t));
    const unseated = lines.filter((t) => /\bwinning the (pawn|knight|bishop|rook|queen)\b/.test(t));
    const attributed = lines.filter((t) => /\byou win the \w+|\bthey take the \w+/.test(t));
    await add('LEDGER captures-attributed',
      lines.length === 0 || unseated.length === 0,
      lines.length === 0
        ? 'no projected line spoken this game (no flagged mistake reached the projection budget)'
        : `${attributed.length}/${lines.length} projected lines attributed; ${unseated.length} still subjectless`);
    const netLines = spokenAll.filter((t) => /\byou (?:win|give up) [^.—]*? for |that trade is even/.test(t));
    await add('LEDGER net-stated-when-both-sides-trade',
      lines.length === 0 || netLines.length > 0 || !lines.some((t) => /you win the \w+/.test(t) && /they take the \w+/.test(t)),
      netLines.length ? `net stated: "${netLines[0].slice(0, 120)}"` : 'no two-sided projected line this game');
    // The ledger must never read as a point total (piece names only).
    // A SQUARE NAME CARRIES A DIGIT ("outpost on d4", "pawn on a7"), so a bare
    // \d scan flags the ledger for naming squares — which is exactly what it
    // should do. Test the ledger CLAUSE only (up to the "but"/period that ends
    // it), and only for a digit that is not part of a square.
    const ledgerClause = (t) => (/(?:\byou (?:win|give up)|that trade is even,) ([^.]*?)(?:,? but |\.|$)/.exec(t)?.[1] ?? '');
    const pointish = netLines.filter((t) => /(?<![a-h])\d/.test(ledgerClause(t)));
    await add('LEDGER named-in-pieces-not-points',
      pointish.length === 0,
      netLines.length
        ? (pointish.length ? `point total in: "${ledgerClause(pointish[0])}"` : `piece names only — e.g. "${ledgerClause(netLines[0]).trim()}"`)
        : 'n/a — no net stated this game');
  }
  // ACC — board accuracy of every "<piece> on <square>" claim, on the board AFTER
  // that ply (present-tense text only; a projected line is about a future board).
  const PIECE = { knight: 'n', bishop: 'b', rook: 'r', queen: 'q', pawn: 'p', king: 'k' };
  // 🚨 MATCH THE LEAD-IN GENERICALLY, NOT BY LISTING HALF A UNION (2026-09-18).
  // This used to spell out "their idea runs" and miss "their threat runs" —
  // and `coachFeatureService` composes that phrase from a TWO-VALUED union
  // (`isForcingProjection(line) ? 'threat' : 'idea'`), so the audit covered
  // exactly half of it. The cost was a FALSE RED that read like the worst class
  // of product bug: "ply 27: 'pawn on d7' but board has n". The coach was
  // right — it said "knight on d7" about the live board every time, and
  // "a passed pawn on d7" only inside a projected line about a FUTURE board.
  // A red that is wrong in the most alarming way trains the next session to
  // distrust the whole report, so the pattern now admits any "<their|your|the>
  // <noun> runs" and a new union member cannot slip past it.
  const PROJ = /(?:it runs|it goes|it continues|(?:their|your|the)\s+\w+\s+runs|played out from here|Here's how)/i;
  const accFails = [];
  const seatFails = [];
  const tradeFails = [];
  const PIECE_VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const rc = new Chess();
  const victimVal = [];
  for (const san of SANS) { const mv = rc.move(san); victimVal.push(mv?.captured ? PIECE_VAL[mv.captured] : null); }
  for (const [n, { narr }] of plyNarr) {
    if (n > SANS.length) continue; // the closing (lastPly + 1) has no board of its own
    const pos = new Chess(); for (let k = 0; k < n; k++) pos.move(SANS[k]);
    let scan = narr.replace(/\([^)]*\)/g, ' ');
    const cut = scan.search(PROJ); if (cut >= 0) scan = scan.slice(0, cut);
    const re = /\b(knight|bishop|rook|queen|pawn|king)\s+on\s+([a-h][1-8])\b/gi; let m;
    // PAST TENSE reads the board BEFORE the move ("the pawn on c2 was covered —
    // your bishop goes…" is about the pawn the move just took; 2026-10-01 walk,
    // ply 38 false red).
    const posBefore = new Chess(); for (let k = 0; k < n - 1; k++) posBefore.move(SANS[k]);
    while ((m = re.exec(scan)) !== null) {
      const past = /^\s+(?:was|had been)\b/.test(scan.slice(m.index + m[0].length));
      // THE BETTER MOVE IS ABOUT THE BOARD BEFORE THIS ONE (2026-10-02 false
      // red: "the stronger move was gxf6 — it would take their knight on f6"
      // read against the board after …Bxf6). A clause in the sentence of the
      // alternative move is read where that move would have been played.
      const sentence = scan.slice(scan.lastIndexOf('.', m.index) + 1, m.index);
      // "Why X was better — it leaves you a passed pawn on c7 that cxb6 does
      // not" is the alternative's board too (clean-pass walk 2026-10-04, G3
      // ply 38 false red: c7 is empty only after the move PLAYED).
      // "would" is the alternative's board only when this sentence or the one
      // before names the alternative ("The stronger move was gxf6. It would
      // take…"). A hypothetical on the board AFTER the move is not (review
      // 2026-10-21, ply 54 false red: "from there it would hit their queen on
      // g6" — the queen stood on g6 after …Qg6+, the checker read the board
      // before it).
      const NAMES_ALT = /\b(?:stronger move was|was the move|was better|would have)\b/i;
      const prevStart = scan.lastIndexOf('.', Math.max(0, scan.lastIndexOf('.', m.index) - 1));
      const alternative = NAMES_ALT.test(sentence)
        || (/\bwould\b/i.test(sentence) && NAMES_ALT.test(scan.slice(prevStart + 1, m.index)));
      // A PASSER TO BE CREATED stands on the board at the END of its line,
      // neither this one nor the one before ("the idea is to create a passed pawn on d6" — clean-pass
      // walk 2026-10-04, G2 ply 53 false red). The plan computer proves the
      // square on its own line; this checker has no board to read it on.
      if (/\bcreate a passed\s*$/i.test(sentence)) continue;
      // A RECAPTURE'S CONSEQUENCE IS THE BOARD AFTER THE RECAPTURE (Najdorf
      // Zagreb, jMVMo1Ua ply 53 false red: "After Bxc5, taking back leaves
      // their pawn on c5 isolated" — true once …dxc5 is played, and the game
      // played it). Read it on the board one ply on.
      const recapture = /\btaking back leaves\b/i.test(sentence);
      const posNext = new Chess(); for (let k = 0; k < Math.min(n + 1, SANS.length); k++) posNext.move(SANS[k]);
      // THE PIECE THIS MOVE TOOK stood on its square on the board BEFORE the
      // move (review 2026-10-28, ply 75 false red: "Wins their knight on d5"
      // of …Rxd5 read against the rook now on d5).
      const played = (() => { try { return new Chess(posBefore.fen()).move(SANS[n - 1]); } catch { return null; } })();
      const tookIt = !!played?.captured && played.to === m[2].toLowerCase() && played.captured === PIECE[m[1].toLowerCase()];
      // …and when the game did NOT take back (Giri–Carlsen 32.Nxd5 …Qd2,
      // review 2026-11-14 false red: "taking back leaves your pawn on d5
      // isolated"), the claim is about the recapture's own board: every legal
      // capture onto the square this move landed on is read.
      const recaptureBoards = recapture && played
        ? new Chess(pos.fen()).moves({ verbose: true }).filter((x) => x.to === played.to && x.captured)
          .map((x) => { const b = new Chess(pos.fen()); b.move(x.san); return b; })
        : [];
      const boards = recapture ? [posNext, ...recaptureBoards] : [past || alternative || tookIt ? posBefore : pos];
      const cells = boards.map((b) => b.get(m[2].toLowerCase()));
      const cell = cells.find((c) => c && c.type === PIECE[m[1].toLowerCase()]) ?? cells[0];
      if (!cell || cell.type !== PIECE[m[1].toLowerCase()]) accFails.push(`ply ${n}: "${m[1]} on ${m[2]}" but board has ${cell ? cell.type : 'empty'}`);
    }
    // SEAT — whose ply this is comes from the GAME (see `isStudentPly`), not
    // from an assumption about the side. An opponent ply must not open
    // "You <verb>"; a student ply must not open "Your opponent" / "They".
    const head = narr.replace(/^["'“‘\s]+/, '').slice(0, 40);
    const studentPly = isStudentPly(n);
    // 🔴 THE ALLOW-LIST IS A LIST OF VERBS, SO A QUANTIFIER BEFORE THE VERB
    // BROKE IT (false red, 2026-09-21). On an opponent ply the coach said:
    //
    //   "You both wanted the open e-file, but only their rook could take it
    //    — it was theirs first."
    //
    // That is CORRECT prose — a plan-race clause that addresses the student,
    // describes both sides, and attributes the file to the OPPONENT ("their",
    // "theirs"). It reattributes nothing. But the guard reads the token right
    // after "You", found "both" rather than a listed verb, and failed a coach
    // that was right. `want` IS in the list; it just was not adjacent.
    //
    // So skip at most ONE intervening quantifier/adverb and then apply the
    // same verb list. Deliberately ONE and deliberately short: the row exists
    // to catch "You <verb>ed" attributing the OPPONENT'S MOVE to the student,
    // and widening it into a general parser would trade a false red for a
    // false green, which is the worse direction for a seat check.
    //
    // Note how this passed for months: it only fires on prose that opens with
    // "You" on an opponent ply, which is rare, and this rotation was the first
    // game to produce that shape. A guard nobody has watched fail is
    // indistinguishable from one that cannot.
    // A LITERAL, not `new RegExp` on an interpolated string. The first cut
    // built it from a template and the escaping came out as `\\s` (a literal
    // backslash) inside the JS string, so the hedge never matched and the fix
    // silently did nothing — a repair that reports itself applied and is not.
    // One layer of escaping, visible on the page, is worth more than a clever
    // composition nobody can read.
    //
    // Two things it now tolerates, both measured on real prose rather than
    // imagined: a QUANTIFIER before the verb ("You BOTH wanted…") and the
    // verb's INFLECTION ("want" was listed, the coach said "wanted", and
    // `want\b` does not match it).
    //
    // 🚨 THIS IS A HEURISTIC AND ITS LIST WILL NEED EXTENDING AGAIN. It errs
    // toward FIRING, because a false red here costs one investigation (this
    // one) while a false green on a SEAT check lets the locked seat rule rot
    // silently. If it starts crying wolf, extend the list — do not relax the
    // shape.
    // 🔴 AND AN OPTIONAL GROUP BACKTRACKS TO EMPTY, which is how the second
    // cut ALSO failed. `^you\s+(?:both|…)?\s*(?!ALLOWED)` looks like it skips
    // the quantifier, and it does — but when the lookahead then rejects at
    // "wanted", the engine backtracks the optional group to empty, re-tests
    // the lookahead at "both", finds it unlisted, and fires anyway. The fix
    // that reads correctly is the one that cannot backtrack: STRIP the hedge
    // first, then test. Three cuts at this line, two of them silently inert,
    // is the argument for a shape you can read over one you have to simulate.
    // ONE DEFINITION, and it is unit-tested (`src/test/seatReattribution.test.ts`).
    // This predicate took three cuts, two of them SILENTLY INERT, while living
    // here where only a full prod browser run could exercise it. It is now a
    // pure function the suite holds to its 12 cases in both directions.
    const seat = seatReattributes(head, studentPly);
    if (seat.fails) seatFails.push(`ply ${n} (${studentPly ? 'you' : 'opponent'}): "${head}"`);
    // NOTRADEWIN — a capture immediately recaptured on the same square at equal
    // value is an even trade: it must not read as profit / material won.
    const i = n - 1;
    if (i + 1 < SANS.length && SANS[i].includes('x') && SANS[i + 1].includes('x')) {
      const to = (x) => x.replace(/[+#]/g, '').slice(-2);
      if (to(SANS[i]) === to(SANS[i + 1]) && victimVal[i] !== null && victimVal[i] === victimVal[i + 1]
        && /clean profit|material in the bag|wins? material|(?:won|wins?) (?:their|your|the) (?:pawn|knight|bishop|rook|queen)|nets? (a|the|\d)|without giving up anything|free pawn|a real price/i.test(scan)) {
        tradeFails.push(`ply ${n} ${SANS[i]}: "${narr.slice(0, 70)}"`);
      }
    }
  }
  await add('ACC board-accuracy', accFails.length === 0, accFails.length ? accFails.slice(0, 3).join(' | ') : `no false piece-on-square claims across ${plyNarr.size} narrated plies`);
  await add('SEAT mover-never-reattributed', seatFails.length === 0, seatFails.length ? seatFails.slice(0, 3).join(' | ') : `every narrated ply keeps its seat (${plyNarr.size} plies)`);
  // EVERY NARRATED PLY SAYS WHOSE IT IS (David 2026-10-02: "review lines with
  // no 'you' or 'they'"). A ply narration with neither leaves the student to
  // guess whose move, plan or piece it describes.
  const seatless = [...plyNarr.entries()].filter(([, v]) => !/\b(you|your|yours|they|their|them|theirs)\b/i.test(v.narr));
  await add('SEAT every-ply-names-a-seat', seatless.length === 0, seatless.length ? seatless.slice(0, 3).map(([n, v]) => `ply ${n}: "${v.narr.slice(0, 90)}"`).join(' | ') : `all ${plyNarr.size} narrated plies say you or they`);
  await add('NOTRADEWIN even-trade-not-profit', tradeFails.length === 0, tradeFails.length ? tradeFails.slice(0, 3).join(' | ') : 'no even trade narrated as material won');


  // FUNDLEAD — across the walk, every flagged STUDENT ply the auto-advance
  // passed leads with a fundamentals verdict when one attached; at least one
  // must have (a game with a flagged move and no fundamental anywhere means
  // the attributor is not wired into the live narration).
  // A PLY THE REVIEW ASKED ABOUT is taught by its question and reveal
  // (2026-12-05): its narration gives way to the reveal, so it is read there —
  // every asked ply must have drawn a reveal, never an empty stop.
  const askedPlies = new Set((/considered=\d+ (.*)$/.exec(String(listener.getCapturedEvents().filter((e) => e.kind === 'review-turning-plan').pop()?.summary ?? ''))?.[1] ?? '')
    .split(' ').filter((t) => /^\d+:ask/.test(t)).map((t) => Number(t.split(':')[0])));
  const leads = [...flaggedLeads.entries()].filter(([p]) => !askedPlies.has(Number(p)));
  if (askedPlies.size) await add('TURNING asked-plies-revealed', turningReveals.some((r) => r.length > 0) || turningTries.some((t) => /^\(revealed\)/.test(t.said)), `${askedPlies.size} asked ply(s) [${[...askedPlies].join(', ')}]; reveals: ${turningReveals.filter(Boolean).length}`);
  const withFund = leads.filter(([, v]) => isFundLead(v.lead));
  // A game where the student was flagged NOWHERE cannot test this. Reporting
  // 0/0 as a hard FAIL is a vacuous red, and a red that is always wrong trains
  // the next session to ignore the whole report (David's standing rule: a
  // silent no-op is a failed test — the converse is that an untestable
  // precondition is NOT TESTED, never a defect).
  if (leads.length === 0) {
    await add('FUNDLEAD flagged-student-plies-lead-with-fundamentals', dbFlagged.n === 0 || (askedPlies.size > 0 && flaggedLeads.size <= askedPlies.size),
      dbFlagged.n === 0 || (askedPlies.size > 0 && flaggedLeads.size <= askedPlies.size)
        ? askedPlies.size ? `every flagged ply was asked (${[...askedPlies].join(', ')}) — taught by its question and reveal` : 'n/a — the ENGINE RECORD confirms 0 flagged student plies in this game, so there is nothing to lead with (not a product result)'
        : dbFlagged.n === 0
        ? 'n/a — the ENGINE RECORD confirms 0 flagged student plies in this game, so there is nothing to lead with (not a product result)'
        : `the engine record carries ${dbFlagged.n} flagged student ply(s) (${dbFlagged.at.join(', ')}) and the walk surfaced NONE — the walk stopped seeing them`);
  } else {
    // Every flagged ply either LEADS with a fundamental or the app NAMED why
    // none attached — "at least one" punished a game whose flagged moves were
    // all honest declines (clean-pass review walk 2026-10-04, G2).
    const unexplained = leads.filter(([p, v]) => !isFundLead(v.lead) && !declinedWhy(Number(p)));
    await add('FUNDLEAD flagged-student-plies-lead-with-fundamentals', unexplained.length === 0,
      `${withFund.length}/${leads.length} flagged student plies lead with a fundamental, ${leads.length - withFund.length - unexplained.length} declined with a named cause, ${unexplained.length} unexplained — ${leads.map(([p, v]) => `ply ${p} ${v.badge}: "${v.lead.slice(0, 60)}"`).join(' | ')} — declines received for plies [${declinedPlies().join(', ')}]`);
  }

  // ── FUNDWHY — THE ASSERT HALF OF THE DIAGNOSIS (2026-09-21) ─────────────
  //
  // 🔒 An emission nobody asserts on is decoration (CLAUDE.md, the algo-audit
  // rule: EMIT and ASSERT, both halves or it is not shipped). `attrWhy` +
  // `coachFeatureService.reviewFundamentalDeclined` landed as emit-only, and
  // the 2026-09-21 run proved exactly what that costs: FUNDLEAD reproduced
  // perfectly, 0/4 flagged plies leading with a fundamental, and the run could
  // not say WHY — the reason was computed on prod, posted to this very
  // listener, and thrown away because no row read it. A whole audit cycle for
  // a symptom we already had.
  //
  // This reads the rows back. It is deliberately NOT a pass/fail on the
  // product: whether a ply gets a fundamental is FUNDLEAD's job. This asserts
  // the INSTRUMENT — that when a flagged ply leads without one, the app said
  // why. A blind diagnosis is the failure being reported here.
  {
    const declined = events()
      .filter((e) => DECLINE_SOURCES.has(String(e.source ?? '')))
      .map((e) => {
        let d = {};
        try { d = JSON.parse(String(e.details ?? '{}')); } catch { d = {}; }
        return { ply: d.ply, san: d.san, classification: d.classification, bestSan: d.bestSan, why: Array.isArray(d.why) ? d.why : [] };
      });
    const missing = leads.filter(([, v]) => !isFundLead(v.lead)).map(([p]) => Number(p));
    const named = declined.filter((d) => missing.includes(Number(d.ply)));
    // Only meaningful when a flagged ply actually went without a fundamental.
    // No misses = nothing to diagnose, and a row reporting green for an event
    // that could not happen is the self-declared n/a this file has deleted
    // twice (see the turning-card row).
    if (missing.length === 0) {
      await add('FUNDWHY declined-rows-name-the-cause', true,
        'n/a — every flagged student ply led with a fundamental, so there was nothing to decline (not a product result)');
    } else {
      const reasons = named.map((d) => `ply ${d.ply} ${d.classification} ${d.san} (best=${d.bestSan ?? 'null'}): ${d.why[0] ?? '(empty why)'}`);
      await add('FUNDWHY declined-rows-name-the-cause', named.length > 0 && named.every((d) => d.why.length > 0),
        named.length === 0
          ? `BLIND — ${missing.length} flagged ply(s) (${missing.join(', ')}) led without a fundamental and the app emitted NO fundamentalDeclined row for any of them. Either the emission is not reaching the listener, or the attributor bailed on a path that does not emit. The cause is still unnamed.`
          : `${named.length}/${missing.length} named — ${reasons.join(' | ')}`);
      // Print every reason, including plies outside `missing`, so a run that
      // diagnoses more than it fails still hands over the whole picture.
      for (const d of declined) {
        log(`  [fundwhy] ply ${d.ply} ${d.classification} ${d.san} best=${d.bestSan ?? 'null'} :: ${d.why.join(' | ')}`);
      }
    }
  }

  // ── SHOW (B) — button-only, narrated, leaves the walk paused ────────────
  // Show-me mounts only on a FLAGGED ply with a better move — use the first
  // flagged student ply the walk found (the fixture ply when the engine
  // flagged it).
  const showPly = [...flaggedLeads.keys()][0] ?? FUND_PLY;
  // Pause only if it is PLAYING — a blind click on a paused walk STARTS it, and
  // auto-play then fights goTo's back taps (game 1, 2026-10-01: asked for ply
  // 13, the readout sat on 16).
  if (await page.locator('[data-testid="review-play-pause-btn"][data-state="playing"]').count()) {
    await page.locator('[data-testid="review-play-pause-btn"]').first().click({ timeout: 2000 }).catch(() => undefined);
  }
  const showArrived = await goTo(showPly);
  await settle();
  // The board bar always renders its six buttons (one bar everywhere); Show-me
  // is DISABLED on a ply with nothing to show, and a disabled button is not a
  // button the student can press (prod 2026-10-11: a disabled tap counted as
  // "the one tap" and the zero starts it produced read as a product failure).
  const showBtn = await has(page, '[data-testid="walk-show-me-btn"]:not([disabled])');
  // WHEN THE BUTTON IS MISSING, SAY WHAT WAS ON SCREEN INSTEAD (2026-09-26:
  // two runs red with "no Show-me button" and no way to tell a product gap
  // from a walk that never reached the ply or a card sitting on top of it).
  const showWhy = showBtn ? '' : ` — arrived=${showArrived} readout=${(await readWalkPly(page))?.n ?? 'none'} badge="${await txt(page, '[data-testid="review-classification-badge"]')}" exploring=${await has(page, '[data-testid="walk-resume-game-btn"]')} shotCard=${await has(page, '[data-testid="review-find-shot-card"]')}`;
  const spokenBeforeShow = spokenAt();
  let showLines = 0; let showPaused = null;
  if (showBtn) {
    await page.locator('[data-testid="walk-show-me-btn"]').first().click({ timeout: 2000, force: true }).catch(() => undefined);
    await until(() => spoken().length >= spokenBeforeShow + 2 && events().some((e) => e.kind === 'review-show-me-finished'), 90000, 800);
    showLines = spoken().length - spokenBeforeShow;
    showPaused = await page.locator('[data-testid="review-play-pause-btn"]').first().getAttribute('data-state').catch(() => null);
  }
  // Show-me mounts ONLY on a flagged ply with a better move. When the engine
  // flagged nothing, `showPly` fell back to the fixture ply — which is graded
  // GOOD — so the absent button is CORRECT, not a defect. Report it as such.
  if (flaggedLeads.size === 0) {
    await add('SHOW better-move-narrated-then-paused', true,
      `n/a — no flagged student ply in this game, so no Show-me is owed (probe ply ${FUND_PLY} graded good)`);
  } else if (dbFlagged.n === 0 && !showBtn) {
    // ASK THE ENGINE, NEVER THE WALK (same rule as RECAP). The walk ran on the
    // quick pass; the deep dive can clear a ply it flagged (game 1, 2026-10-01:
    // ply 95 queened where a rook mated — quick pass said inaccuracy, the deep
    // record says nothing). No flag in the record = no Show-me, correctly.
    await add('SHOW better-move-narrated-then-paused', true,
      `n/a — the walk flagged ply ${showPly} on the quick pass but the ENGINE RECORD now flags 0 student plies, so no Show-me is owed`);
  } else {
    await add('SHOW better-move-narrated-then-paused', showBtn && showLines >= 2 && showPaused === 'paused', showBtn ? `ply ${showPly}: ${showLines} lines spoken; state after=${showPaused}` : `no Show-me button on FLAGGED ply ${showPly}${showWhy}`);
  }
  const showStarts = events().filter((e) => e.kind === 'review-show-me-started').length;
  await add('SHOW never-auto-played', showStarts === (showBtn ? 1 : 0), `${showStarts} show-me start(s) — must equal the one tap`);

  // THE TURNING-POINT ROWS read only the first walk, so they land BEFORE the
  // reopen — a reopen wedge (#21) must not swallow them (prod 2026-10-06).
  const leaks = turningLeaks.filter(Boolean);
  await add('TURNING the-answer-is-never-said-before-the-ask', leaks.length === 0, `${turningLeaks.length} checked${leaks.length ? ` — ${leaks[0].ans} was said before asking: "${leaks[0].said.slice(0, 120)}"` : ''}`);
  // REVIEW ASKS AT ITS TURNING POINTS, ANSWERED ON THE BOARD (David
  // 2026-12-05). Every try the driver played was answered — refuted ("Try
  // again") or found — and the chip card never opens.
  const unanswered = turningTries.filter((t) => !t.answered);
  await add('TURNING every-try-answered', unanswered.length === 0, `${turningTries.length} tries on ${turningQs.length} question(s)${unanswered.length ? ` — ${unanswered[0].tried} drew nothing` : turningTries[0] ? `; e.g. ${turningTries[0].tried}: "${turningTries[0].said.slice(0, 160)}"` : ''}`);
  await add('CRIT no-question-card', !(await has(page, '[data-testid="review-critical-card"]')), 'the critical-moment card must not open');
  const whyless = turningReveals.filter((r) => r && !/^(The move was|That's it:?) \S+ — it |didn.t work|kept|held/.test(r));
  await add('TURNING every-reveal-names-the-move-and-why', whyless.length === 0, `${turningReveals.length} reveals${whyless.length ? ` — ${whyless.length} without a why, e.g. "${whyless[0]}"` : turningReveals[0] ? `; e.g. "${turningReveals[0]}"` : ''}`);
  // REASON, NOT STATS (David 2026-10-06) — no line of the first walk carries a number.
  {
    const statLines = linesWithStats(spoken().map((x) => x.text));
    await add('VOICE no-statistic-spoken', statLines.length === 0, `${statLines.length} line(s)${statLines.length ? ` — ${statLines[0].slice(0, 120)}` : ''}`);
    // WHY STATEMENTS ARE PREVALENT AND NUMEROUS (David 2026-10-13).
    const why = whyTally(spoken().map((x) => x.text), SANS.map((_, i) => i + 1).filter(isStudentPly).length);
    await add('VOICE why-statements-clear-the-floor-and-numerous', why.prevalent && why.numerous,
      `${why.withWhy}/${why.lines} teaching lines carry a why (${Math.round(why.share * 100)}%), ${why.whySentences} why sentences = ${why.perMove.toFixed(1)} per student move${why.whyless.length ? ` — whyless e.g. "${why.whyless.slice(0, 3).join('" | "').slice(0, 260)}"` : ''}`);
    // PLAN TEACHING (David 2026-10-15) — the same measure Learn holds.
    const plan = planTally(spoken().map((x) => x.text));
    await add('VOICE every-plan-says-why-and-the-method-is-asked', plan.everyPlanHasWhy && plan.methodAsked,
      `${plan.stated} plan statement(s), ${plan.why} why(s), method asked ${plan.method}×, ${plan.steps} step(s) credited`);
    // REASON VARIETY and TURN LENGTH (David 2026-10-14), the same two
    // measures Learn holds.
    const formulas = formulaRepeats(spoken().map((x) => x.text));
    await add('VOICE no-reason-formula-said-more-than-twice', formulas.length === 0, `${formulas.length} formula(s)${formulas.length ? ` — ${formulas.map((f) => `${f.count}× "${f.formula.slice(0, 90)}"`).join(' | ').slice(0, 300)}` : ''}`);
    const len = turnLength(spoken().map((x) => x.text));
    await add(`VOICE average-turn-at-most-${REVIEW_TURN_WORDS_MAX}-words`, len.avg <= REVIEW_TURN_WORDS_MAX, `avg ${len.avg.toFixed(1)}w over ${len.turns} turns, longest ${len.longest}w (info)`);
    const buried = linesWithBuriedMate(spoken().map((x) => x.text));
    await add('VOICE forced-mate-leads-its-line', buried.length === 0, `${buried.length} line(s)${buried.length ? ` — ${buried[0].slice(0, 160)}` : ''}`);
  }
  // AUDIT_TAPE_OUT=<file>: save the first walk's narration before the reopen
  // (which can wedge on #21) — for reading the tape, not a contract.
  if (process.env.AUDIT_TAPE_OUT) {
    writeFileSync(process.env.AUDIT_TAPE_OUT, spoken().map((x) => x.text).join('\n'));
    log(`  [tape] first walk saved to ${process.env.AUDIT_TAPE_OUT}`);
  }
  // ── REOPEN (A) — instant, no re-analysis ────────────────────────────────
  // Let the background dive finish BEFORE leaving (a human reads the recap
  // while the pill spins); reopening mid-dive would only measure the dive.
  const diveDone = await until(async () => !(await has(page, '[data-testid="review-deepening-pill"]')), 300000, 2000);
  log(`  [dive] background deep dive finished before reopen: ${diveDone}`);
  await page.goto(`${BASE}/coach/review`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await dismiss();
  await until(() => has(page, cardSel), 20000);
  const t1 = Date.now();
  await page.locator(cardSel).first().click({ timeout: 5000 }).catch(() => undefined);
  // 🔴 RESCOPED 2026-09-17 — this row was measuring the wrong thing and calling
  // it the wrong name. It asserted the overhaul's "reopening an already-analyzed
  // review is INSTANT, no re-run" contract, but it reopens only after waiting
  // out the background deep dive — and the dive REWRITES the annotations, so the
  // narration cache key legitimately changes and the walk is rebuilt. It was
  // measuring the one path where a re-run is correct, then failing the product
  // for doing it (26.8s against a 25s budget, for two days).
  //
  // The contract itself is PROVEN GOOD, separately, by
  // `audit-review-reopen-probe.mjs`: reopen with the annotations unchanged is a
  // cache HIT at 1.7s, the app's own `review-walk-skipped` event confirming it
  // rather than a stopwatch guessing. First open on the same game: 91.3s.
  //
  // So what this row measures is REGENERATION after a dive. Bounded, honestly
  // labelled, and still able to catch the regression that matters — a second
  // full ANALYSIS would raise the spinner or the pill, and neither is allowed.
  const quick = await until(startable, 75000, 250);
  const reopenMs = Date.now() - t1;
  const spinner = await has(page, '[data-testid="review-analyze-spinner"]');
  const pill = await has(page, '[data-testid="review-deepening-pill"]');
  await add('REOPEN regenerates-after-dive-without-reanalysing', quick && !spinner && !pill,
    `startable in ${(reopenMs / 1000).toFixed(1)}s; spinner=${spinner}; deepening pill=${pill} — the dive changed the cache key, so a rebuild here is correct; the INSTANT-reopen contract is audit-review-reopen-probe.mjs`);
  // The key-moment dive ran BEHIND the first open (cold open = sweep only) and
  // was frozen out of that walk; this open carries it. Let a still-running dive
  // finish, then read the fixture ply's grade + lead line — David's own
  // example: 6...Nb6 must be flagged and led by its fundamentals.
  await until(async () => !(await has(page, '[data-testid="review-deepening-pill"]')), 120000, 2000);
  // The PROBE ply's own row (FUND_PLY, 1-indexed) — not a hard-coded move: on
  // any game but the old fixture, "6...Nb6" printed a different ply's grade.
  // Every flagged ply's one-search cost is kept too, so a spoken cost can be
  // checked against the number the review read it from.
  const annots2 = await page.evaluate(async ({ gid, ply }) => {
    const open = () => new Promise((res, rej) => { const r = indexedDB.open('ChessAcademyDB'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const db = await open();
    const g = await new Promise((res, rej) => { const t = db.transaction('games', 'readonly'); const rq = t.objectStore('games').get(gid); rq.onsuccess = () => res(rq.result); rq.onerror = () => rej(rq.error); });
    const anns = g?.annotations ?? [];
    const a = anns[ply - 1];
    const lines = anns.map((x, i) => ({ ply: i + 1, san: x.san, cls: x.classification, best: x.bestMove, costCp: x.costCp ?? null, eval: x.evaluation, bestEval: x.bestMoveEval, afterBest: x.pv?.afterBest ?? [], afterPlayed: x.pv?.afterPlayed ?? [] }))
      .filter((x) => /inaccuracy|mistake|blunder/i.test(String(x.cls ?? '')));
    return { depth: g?.analysisDepth, row: a ? `${a.san} ${a.classification} eval=${a.evaluation} bestEval=${a.bestMoveEval} best=${a.bestMove} costCp=${a.costCp ?? 'none'}` : 'none', lines };
  }, { gid: GID, ply: FUND_PLY }).catch((e) => ({ error: String(e) }));
  engineAfterDive = annots2.lines ?? null;
  log(`  [engine after dive] depth=${annots2.depth} ply ${FUND_PLY}: ${annots2.row}`);
  // DIAGNOSTIC (2026-09-06): two prod runs saw the renderer climb to 12 GB at
  // this exact step. Sample the JS heap through the reopened walk and profile
  // it; on a blow-up, stop and name the hot functions instead of hanging.
  const heapMB = async () => Promise.race([page.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576)), new Promise((r) => setTimeout(() => r(-1), 4000))]).catch(() => -1);
  const cdp = await ctx.newCDPSession(page).catch(() => null);
  if (cdp) { await cdp.send('Profiler.enable').catch(() => undefined); await cdp.send('Profiler.setSamplingInterval', { interval: 2000 }).catch(() => undefined); await cdp.send('Profiler.start').catch(() => undefined); }
  const dumpProfile = async (tag) => {
    if (!cdp) return;
    const { profile } = await cdp.send('Profiler.stop').catch(() => ({ profile: null }));
    if (!profile) return;
    const self = new Map(); const nodes = new Map(profile.nodes.map((n) => [n.id, n])); const total = profile.samples.length;
    for (const id of profile.samples) { const n = nodes.get(id); const k = `${n.callFrame.functionName || '(anon)'} ${(n.callFrame.url || '').split('/').slice(-1)[0]}:${n.callFrame.lineNumber}`; self.set(k, (self.get(k) ?? 0) + 1); }
    log(`  [profile ${tag}] ${total} samples`);
    [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).forEach(([k, v]) => log(`    ${(100 * v / total).toFixed(1).padStart(5)}%  ${k}`));
  };
  const workers = async () => { if (!cdp) return -1; const r = await cdp.send('Target.getTargets').catch(() => null); return r ? r.targetInfos.filter((t) => t.type === 'worker' || t.type === 'shared_worker').length : -1; };
  log(`  [heap] before start-walk: ${await heapMB()}MB workers=${await workers()}`);
  await page.locator('[data-testid="start-walk-btn"]').first().click({ timeout: 5000 }).catch(() => undefined);
  await page.locator('[data-testid="coach-game-review-walk"]').first().waitFor({ timeout: 20000 }).catch(() => undefined);
  await page.waitForTimeout(1200);
  log(`  [heap] walk mounted: ${await heapMB()}MB`);
  await page.locator('[data-testid="review-play-pause-btn"]').first().click({ timeout: 3000 }).catch(() => undefined);
  let blown = null; // null = healthy; otherwise the REASON string this run tripped on
  let onFund2 = false;
  const workerList = async () => { if (!cdp) return []; const r = await Promise.race([cdp.send('Target.getTargets'), new Promise((res) => setTimeout(() => res(null), 4000))]).catch(() => null); return r ? r.targetInfos.filter((t) => t.type === 'worker').map((t) => (t.url || '?').split('/').pop()) : []; };
  // A DEADLINE, not just a counter. 40 iterations of ~1s is a minute of real
  // walking; anything past this budget means a read is hanging rather than the
  // walk being slow, and the run must say so instead of sitting (2026-09-20).
  const walkDeadline = Date.now() + 180_000;
  for (let i = 0; i < 40 && !blown; i++) {
    if (Date.now() > walkDeadline) { blown = 'reopened-walk loop exceeded its 180s deadline — a read is hanging, not the walk'; break; }
    await resolveCards();
    const n = (await raced(readWalkPly(page), null))?.n ?? 0;
    const h = await heapMB();
    const wl = await workerList();
    const by = {}; for (const u of wl) by[u] = (by[u] ?? 0) + 1;
    if (i % 2 === 0 || wl.length > 20) log(`  [heap] reopened walk ply=${n}: ${h}MB workers=${wl.length} ${JSON.stringify(by)}`);
    // The blow-up is WORKERS, not JS heap (2026-09-06: 128 DedicatedWorkers at
    // 230 MB of heap). Trip on the census, dump the profile, and get out
    // before the renderer wedges the box.
    if (h > 2500 || h === -1 || wl.length > 40) {
      blown = h > 2500 ? `JS heap ${h}MB > 2500MB`
        : h === -1 ? 'JS heap UNREADABLE (renderer wedged or evaluate timed out)'
        : `${wl.length} live worker targets > 40 — heap was fine at ${h}MB`;
      log(`  [heap] BLOW-UP at ply ${n} (${h}MB, ${wl.length} workers) — ${blown} — dumping profile`);
      // The OS sample FIRST — it is the only reader that works while the main
      // thread is blocked (five wedges, zero profiles: `Profiler.stop` cannot
      // land on a spinning isolate). Names the native frames (#21).
      mkdirSync('audit-reports', { recursive: true });
      // Is the page's execution context reachable at all? A raw CDP evaluate
      // that HANGS means the main thread is blocked; one that ERRORS means the
      // context/renderer is gone — different bugs.
      const probe = cdp ? await Promise.race([
        cdp.send('Runtime.evaluate', { expression: '1+1', returnByValue: true }).then((r) => `answered ${JSON.stringify(r.result?.value)}`, (e) => `error ${String(e.message ?? e).slice(0, 100)}`),
        new Promise((r) => setTimeout(() => r('HUNG >3s'), 3000)),
      ]) : 'no cdp';
      log(`  [wedge] url=${page.url()} closed=${page.isClosed()} cdp Runtime.evaluate: ${probe}`);
      // INTERRUPTIBLE OR NOT — the second half of the diagnosis. V8 checks for
      // interrupts at loop back-edges, so a plain JS loop CAN be paused and its
      // stack read; a regex match or a recursive C++ builtin cannot. Whichever
      // answer comes back rules out half the remaining causes.
      if (cdp) {
        const paused = new Promise((r) => { cdp.on('Debugger.paused', (e) => r(e)); });
        await cdp.send('Debugger.enable').catch(() => undefined);
        void cdp.send('Debugger.pause').catch(() => undefined);
        const got = await Promise.race([paused, new Promise((r) => setTimeout(() => r(null), 10000))]);
        if (!got) log('  [wedge] Debugger.pause NEVER LANDED in 10s — the call has no interrupt check (regex match, or a recursive C++ builtin)');
        else {
          log(`  [wedge] Debugger.pause LANDED (${got.reason}) — it IS interruptible JS; top frames:`);
          for (const f of (got.callFrames || []).slice(0, 12)) log(`     ${f.functionName || '(anon)'} @ ${String(f.url || '').split('/').pop()}:${f.location?.lineNumber}`);
        }
      }
      // The tracer's verdict, read off the listener (it never touched the page).
      const tr = listener.getCapturedEvents().filter((e) => e.kind === 'wedge-trace').map((e) => ({ s: String(e.summary || ''), site: String(e.site || '') }));
      if (tr.length) {
        const open = new Map();
        for (const e of tr) {
          const m = /^(enter|exit)#(\d+) (.*)$/.exec(e.s);
          if (!m) continue;
          if (m[1] === 'enter') open.set(m[2], `${m[3]}  @ ${e.site}`); else open.delete(m[2]);
        }
        const beats = tr.filter((e) => /^alive/.test(e.s));
        log(`  [wedge] tracer: ${tr.length} beacons, last heartbeat ${beats.length ? beats[beats.length - 1].s : '(none)'}`);
        if (open.size === 0) log('  [wedge] tracer: every traced call RETURNED — the wedge is not in a traced entry point');
        for (const [id, what] of open) log(`  [wedge] NEVER RETURNED #${id}: ${what}`);
      }
      const rs = playwrightRenderers();
      log(`  [sample] playwright renderers: ${JSON.stringify(rs)}`);
      for (const smp of sampleRenderers(`audit-reports/renderer-sample-${GID}`, 5)) {
        log(`  [sample] pid ${smp.pid} cpu=${smp.cpu}% rss=${smp.rssMB}MB → ${smp.file}${smp.error ? ' ERROR ' + smp.error : ''}`);
        for (const l of smp.main) log(`     ${l}`);
      }
      if (process.env.AUDIT_WEDGE_HUNT === '1') {
        // The hunt wants the diagnostics, not the rest of the rubric — every
        // later step evaluates against a blocked page and hangs (n=2 sat 49 min).
        log('  [wedge] AUDIT_WEDGE_HUNT=1 — diagnostics captured, exiting 3');
        await browser.close().catch(() => undefined);
        process.exit(3);
      }
      await dumpProfile('blow-up');
      // WHO spawned them: the app's own audit events since the reopen (captured
      // off the wire, so a 500 from the stream server cannot hide them).
      const recent = events().filter((e) => (e.t ?? e.receivedAt ?? e.timestamp ?? 0) >= t1).slice(-60);
      const kinds = {}; for (const e of recent) kinds[e.kind] = (kinds[e.kind] ?? 0) + 1;
      log(`  [events since reopen] ${JSON.stringify(kinds)}`);
      for (const e of recent.filter((e) => /stockfish|analysis|pool|worker|review-walk|deepen/i.test(e.kind)).slice(-25)) log(`    ${e.kind} | ${String(e.source ?? "")} — ${String(e.summary ?? "").slice(0, 150)}`);
      break;
    }
    if (n === FUND_PLY) { onFund2 = true; break; }
    const sel = n < FUND_PLY ? '[data-testid="review-forward-btn"]' : '[data-testid="review-back-btn"]';
    await page.locator(sel).first().click({ timeout: 2000, force: true }).catch(() => undefined);
    await page.waitForTimeout(700);
  }
  // Pool churn is visible on EVERY run, not only on a blow-up: each pool spawn
  // logs a variant-resolved event, each stall/fallback its own kind. Three warm
  // engines on a reopen means ~3 spawns; a starved box that pings warm workers
  // dead and respawns them shows up here as a spawn count far above the pool.
  {
    const churn = events().filter((e) => (e.receivedAt ?? 0) >= t1 && /stockfish-variant-resolved|analysis-pool|stockfish-analysis-stalled|analysis-worker|wedge/i.test(String(e.kind) + ' ' + String(e.source ?? '')));
    const by = {}; for (const e of churn) { const k = `${e.kind}|${String(e.source ?? '').split('.').pop()}`; by[k] = (by[k] ?? 0) + 1; }
    log(`  [pool churn since reopen] ${JSON.stringify(by)}`);
  }
  // 🚨 REPORT THE PLY IT MEASURED, NEVER THE CONSTANT. This printed
  // "heap 209MB at ply ${FUND_PLY}" — the CONSTANT interpolated into the
  // string — while the walk sat at ply 0 for the entire loop (2026-09-17). A
  // green row quoting a number it never read is the exact failure the vacuity
  // check exists to catch, and it masked the neighbouring red below.
  const heapPly = (await readWalkPly(page))?.n ?? null;
  // 🚨 NAME WHAT TRIPPED, NEVER A GENERIC "EXPLODED". This row printed
  // "renderer heap exploded on the reopened walk" on a run whose heap sat flat
  // at 350MB and whose ONLY trip was the worker census (2026-09-18) — sending
  // the next reader to a heap profile that was 42% idle while the actual
  // finding (one multi-threaded `stockfish-18-lite.js` behind 69
  // `stockfish-18-lite.wasm,worker` pthread targets, climbing 4→34→49→70) went
  // unnamed. The three trip causes are three different bugs; say which.
  if (blown) { await add('HEAP reopened-walk-stays-sane', false, `tripped on: ${blown}`); }
  else { await dumpProfile('reopened-walk'); await add('HEAP reopened-walk-stays-sane', true, `heap ${await heapMB()}MB at ply ${heapPly ?? 'UNREADABLE'}`); }
  // The reopened walk must actually BE a walk before anything navigates it. A
  // null readout makes `goTo` read 0, click forward 80×, and fail — which is
  // what produced the after-dive red: the AUDIT never started the walk, the
  // product was fine.
  await add('REOPEN walk-readout-is-live', heapPly !== null,
    heapPly !== null ? `ply readout reads ${heapPly}` : 'no ply readout on the reopened walk — navigation below cannot work');
  await settle();
  // The banner fills once this ply's line is generated; give it a beat.
  await until(async () => (await txt(page, '[data-testid="review-narration-banner"]')).length > 0, 60000, 1000);
  // Land DETERMINISTICALLY on the fixture ply on the reopened walk. The heap-
  // stress loop above leaves the walk at an arbitrary ply (and `onFund2` only
  // records whether that loop happened to stop there) — read the grade + lead
  // from a clean navigation, exactly as the cold-open FUND check does. Reading
  // off the loop's endpoint was measuring where the stress loop stopped, not the
  // fixture ply, and produced false "badge=none / lead=''" reds (2026-09-13).
  const reachedFund2 = await goTo(FUND_PLY);
  await settle();
  await until(async () => (await txt(page, '[data-testid="review-narration-banner"]')).length > 0, 60000, 1000);
  const fundBadge2 = await txt(page, '[data-testid="review-classification-badge"]');
  const fundNarr2 = await txt(page, '[data-testid="review-narration-banner"]');
  const lead2 = fundNarr2.split(/(?<=[.!?])\s+/)[0] || '';
  const flagged2 = /INACCUR|MISTAKE|BLUNDER/i.test(fundBadge2);
  // The DIVE's job is to DEEPEN the annotation — assert it did that (Dexie is
  // ground truth: a real analysis depth + a real grade for 6...Nb6). Whether the
  // deepened grade is flagged or GOOD is the engine's call at the app's budget on
  // a borderline ~40-60cp move and varies run-to-run — the SAME engine truth the
  // cold-open FUND check treats as informational, not a gate.
  const gradedAfterDive = !annots2.error && typeof annots2.depth === 'number' && !!annots2.row && annots2.row !== 'none';
  await add('FUND probe-ply-graded-after-dive', gradedAfterDive, `ply ${FUND_PLY} depth=${annots2.depth ?? '?'} (${annots2.row ?? annots2.error})`);
  // The PRODUCT contract, identical to the cold-open FUND check: WHEN the
  // reopened+deepened ply is flagged, its narration LEADS with the fundamental;
  // when the engine grades it GOOD, leading with mechanics is correct. Requiring
  // `flagged2` here (the old check) tested engine variance, not the product, and
  // false-red'd a working reopen — the cold-open FUNDLEAD already proves the
  // fundamentals-first narration on the same run.
  await add('FUND probe-ply-leads-with-fundamentals-after-dive', reachedFund2 && (!flagged2 || isFundLead(lead2)), reachedFund2 ? `flagged=${flagged2} lead="${lead2.slice(0, 120)}"` : 'reopened walk did not reach the probe ply');

  // ── THE CRITICAL MOMENT (WO-CRITICAL-MOMENT-01) ───────────────────────────
  //
  // Review has always selected its question by SWING. A student who FOUND the
  // only move has a swing of ZERO, so the most instructive position in the game
  // was the one position the card could never reach. These rows prove the
  // criticality pass ran, that a moment was selected, and — the part no unit
  // test can see — that what the student HEARD names the count and a COMPUTED
  // stake rather than the templated "equality" that is false in both
  // directions.
  const critEvents = events().filter((e) => /criticalMoment|scanCriticalMoments/.test(String(e.source ?? '')));
  const fanEv = critEvents.find((e) => /scanCriticalMoments/.test(String(e.source ?? '')));
  const pickEv = critEvents.find((e) => /CoachGameReview\.criticalMoment/.test(String(e.source ?? '')));
  const fanSummary = String(fanEv?.summary ?? '');
  const pickSummary = String(pickEv?.summary ?? '');
  const scanned = Number(/(\d+) plies/.exec(fanSummary)?.[1] ?? 0);
  await add('CRIT fan-pass-ran', scanned > 0, fanSummary || 'no scanCriticalMoments event — the MultiPV pass never ran');
  // 🔴 A MOMENT MUST BE SELECTED OR THE ROW IS RED (WO-STANDARD-01 I4). This
  // row used to pass on "no ply resolved" — and with it the two CRIT rows below,
  // which then asserted nothing. A quiet rotation is not a pass; it is a run
  // that verified nothing about the critical-moment computer. Pin a game that
  // resolves one (AUDIT_GAME_ID=<id> from a prior run, or AUDIT_GAME=fixture).
  const resolved = Number(/(\d+) speak/.exec(fanSummary)?.[1] ?? 0);
  await add('CRIT moment-selected', !!pickEv,
    pickEv ? pickSummary
      : `NO moment selected — ${resolved === 0 ? 'no ply resolved to a 1- or 2-move count' : `${resolved} resolved but none picked`} (${fanSummary}). `
        + 'Nothing below this line was verified; pin a game with a resolved moment.');

  // THE SIX COMPUTED STAKES — the phrasing rotates, the claim never does.
  // Present for Learn, PAST for review — the two narration registers. A regex
  // that knew only the present tense would read a correct retrospective line as
  // silence, which is the false red this row exists to avoid.
  const STAKE_RE = /(keeps?|kept) (the forced mate|the win|you on top|you level|you in it)|(limits?|limited) the damage/i;
  const COUNT_RE = /\b(only )?one move\b|\btwo moves\b/i;
  const critLines = spoken().map((x) => x.text).filter((t) => COUNT_RE.test(t) && (STAKE_RE.test(t) || /critical moment|fork in the road/i.test(t)));
  // 🔒 A MOMENT THE QUESTION PLAN OWNS IS SUPPOSED TO STAY QUIET HERE — but the
  // row may only excuse it on EVIDENCE that the owner actually spoke (fixed
  // 2026-09-21, from a 48/50 prod run).
  //
  // `handleWalkForward` suppresses the critical beat when `questionPlan` already
  // stops at that ply: "that card owns the moment — speaking the critical
  // reveal first would hand it the answer". So on a game where the plan claims
  // the selected ply, silence in THIS register is the correct computed verdict
  // and a hard fail here is the audit asserting a contract the product
  // deliberately does not hold — the same class as the retired R2 and the RECAP
  // regex that pinned a phrasing which had stopped shipping.
  //
  // But "another card owns it" must never be ASSUMED, because an unconditional
  // yield to a sibling that never claims it is a real defect and the student
  // gets nothing (measured on this same run at ply 64: "the punishment Bd7+ is
  // immediate — another fundamental owns it", and no other fundamental fired).
  // So the excuse is granted only when some spoken line actually NAMES the
  // move the moment was selected on. On the run that prompted this, the
  // turning-point reveal did exactly that — "The game turned at move 34, king
  // to e6" for a moment selected at ply 68 with played=Ke6 — which is the owner
  // speaking, in its own register.
  //
  // Three outcomes, never two: SPOKEN here (pass), CLAIMED elsewhere (pass,
  // and it says by what), or SILENT (fail — the yield went nowhere).
  // ONE DECIDER, SHARED WITH ITS TEST. This judgement lived inline here and
  // one of its three branches had never executed after three prod runs — a
  // rare game is not a test plan. It is now `audit-lib/critical-moment-voice`,
  // exercised by `criticalMomentVoice.test.ts` including the
  // CLAIMED-ELSEWHERE path prod would not produce. Keeping a second copy here
  // is the duplicated-judgement rot this repo names everywhere else.
  const playedSan = /played=(\S+)/.exec(pickSummary)?.[1] ?? null;
  const voice = judgeCriticalVoice({
    momentSelected: !!pickEv,
    criticalLines: critLines,
    playedSan,
    spoken: spoken().map((x) => x.text),
  });
  await add('CRIT spoken-names-count-and-stake',
    voice.pass,
    `${voice.verdict}: ${voice.detail}`);
  // "Keeps equality" is a claim about the EVALUATION and it is false when they
  // are winning (it keeps the WIN) and when they are lost (it promises a draw
  // that is not there). It must never appear.
  const templated = spoken().map((x) => x.text).filter((t) => /keeps? equality/i.test(t));
  await add('CRIT stake-is-computed-never-templated', templated.length === 0,
    templated.length ? `templated stake spoken: "${templated[0].slice(0, 140)}"` : 'no "keeps equality" anywhere in the run');
  // §G4.5.2 — never ask a student to find a move they played. When the selected
  // register is `credit` (their move HELD), no question card may render.
  const register = /register=(\w+)/.exec(pickSummary)?.[1] ?? null;
  const cardShown = await has(page, '[data-testid="review-critical-card"]');
  // Asserts on a SELECTED moment or fails (I4): with no register there is no
  // move to have played, and "no moment selected" was a green that meant nothing.
  await add('CRIT never-asks-a-move-they-played', !!register && (register !== 'credit' || !cardShown),
    register ? `register=${register} card=${cardShown}` : 'no moment selected on this game — nothing verified; pin a game with a resolved moment');
  log(`\n===== CRITICAL MOMENT (${critLines.length} spoken) =====`);
  if (critLines.length === 0) log('  (none — the fan resolved no 1- or 2-move count on this game)');
  critLines.forEach((t, i) => log(`  [${i + 1}] ${t.slice(0, 260)}`));

  await add('WALK readout-stayed-readable', unreadable === 0,
    unreadable === 0 ? 'the ply readout answered on every poll'
      : `the ply readout went unreadable for the last ${unreadable} poll(s) — every "ply 0" in the tail above is that, not a reset`);

  await add('ERR no-errors', errs.length === 0, errs.length ? errs.slice(0, 3).join(' | ') : 'none');

  const streamAfter = await pullAuditStream(Date.now() - 600000);
  log('\n===== 3-INSTRUMENT COVERAGE =====');
  log(`  Playwright: drove list → open → walk → explore → show-me → end → reopen`);
  log(`  Narration listener: ${spoken().length} spoken lines, ${events().length} other events`);
  log(`  Audit-stream: before=${JSON.stringify(streamBefore)} after=${JSON.stringify(streamAfter)}`);
  // ── THE METHOD LAYER, REPORTED DIRECTLY ────────────────────────────────
  // "Built" is not "speaks". The beats are gated on the student's own recurrence
  // (habitNeedFrom) and say-once per game, so the honest measure is how many
  // actually reached the voice on a real game — printed here rather than left
  // for a grep. Stems come from methodBeat.ts; keep the two in sync.
  const METHOD_STEMS = /habit that catches this|their threat before your plan|what is their move doing|list the checks and the captures|checks and captures first|every check, every capture|moment to slow down|fork in the road, and those deserve|Name your candidates|candidate moves, written down|discipline here is listing/i;
  const methodBeats = spoken().map((x) => x.text).filter((t) => METHOD_STEMS.test(t));
  log(`\n===== METHOD BEATS (${methodBeats.length}) — seedWeakness=${process.env.AUDIT_SEED_WEAKNESS === '1' ? 'ON' : 'off (cold device)'} =====`);
  if (methodBeats.length === 0) log('  (none — the habit gates did not clear on this game)');
  methodBeats.forEach((t, i) => {
    const m = METHOD_STEMS.exec(t);
    const at = m ? Math.max(0, m.index - 40) : 0;
    log(`  [${i + 1}] ...${t.slice(at, at + 260)}`);
  });

  log('\n===== SPOKEN (first 30) =====');
  spoken().slice(0, 30).forEach((s, i) => log(`  [${String(i + 1).padStart(2)}] ${s.text.slice(0, 160)}`));
  log('===== SPOKEN (last 10) =====');
  const all = spoken();
  all.slice(-10).forEach((s, i) => log(`  [${String(all.length - 10 + i + 1).padStart(2)}] ${s.text.slice(0, 200)}`));
  // ── THE DECIDING COMPUTER IS OBSERVABLE (the ASSERT half of the algo-audit
  // rule). The door emits one row per decision; these read the WEIGHTING as a
  // distribution instead of judging narration by eye. Review is the surface
  // where the posture contract is load-bearing.
  const decisions = [];
  for (const e of listener.getCapturedEvents()) {
    if (e.kind !== 'coach-decision') continue;
    try {
      // AGGREGATED (2026-09-21): one entry carries the whole burst in `rows`;
      // the older single-row shape is still accepted so a run against an older
      // bundle reads it rather than silently counting zero. Emitting per
      // decision put 54 POSTs on the listener sidecar and cost the coach its
      // narration — see the note in appAuditor.
      const p = JSON.parse(e.details ?? '');
      for (const row of (Array.isArray(p?.rows) ? p.rows : [p])) {
        if (row && typeof row.posture === 'string' && typeof row.speak === 'boolean') decisions.push(row);
      }
    } catch { /* a row we cannot read is not a row */ }
  }
  // THE NEED TERMS as a distribution (`coach-need-scores`, aggregated by the
  // subscriber). This is the weighted speaking itself: which term carried the
  // plies, how often the cold-start prior stood in for data, and — the one a
  // distribution catches that prose never could — that the only LOWERING term
  // never raises. A sign inversion in `capabilityTerm` would make proving a
  // capability make the coach LOUDER, and every sentence would still read fine.
  const needAgg = [];
  for (const e of listener.getCapturedEvents()) {
    if (e.kind !== 'coach-need-scores') continue;
    try { const r = JSON.parse(e.details ?? ''); if (r && r.totals) needAgg.push(r); } catch { /* not a row */ }
  }
  await add('NEED term-distribution-emitted', needAgg.length > 0, `${needAgg.length} aggregated need rows; ${needAgg.reduce((n, r) => n + (r.plies ?? 0), 0)} plies scored`);
  if (needAgg.length > 0) {
    const totals = {};
    const fired = {};
    let plies = 0; let spoke = 0; let prior = 0;
    for (const r of needAgg) {
      plies += r.plies ?? 0; spoke += r.spoke ?? 0; prior += r.prior ?? 0;
      for (const [k, v] of Object.entries(r.totals ?? {})) totals[k] = (totals[k] ?? 0) + v;
      for (const [k, v] of Object.entries(r.fired ?? {})) fired[k] = (fired[k] ?? 0) + v;
    }
    const WANT = ['departure', 'weakness', 'unfamiliarity', 'resultDeficit', 'capability', 'asked', 'thread'];
    const missing = WANT.filter((k) => !(k in totals));
    await add('NEED every-term-reported', missing.length === 0, missing.length ? `terms missing from the emission: ${missing.join(',')}` : `terms fired: ${WANT.map((k) => `${k}=${fired[k] ?? 0}`).join(' ')}`);
    await add('NEED capability-term-never-raises', (totals.capability ?? 0) <= 0,
      `capability total=${totals.capability ?? 0} (the ONLY lowering term — positive means a sign inversion, and the prose would read fine either way)`);
    await add('NEED not-every-term-is-dead', Object.values(fired).some((n) => n > 0),
      `${plies} plies, ${spoke} cleared the bar, ${prior} on the cold-start prior; totals ${JSON.stringify(totals)}`);
  }
  await add('DECIDER rows-emitted', decisions.length > 0, `${decisions.length} coach-decision rows off the wire`);
  if (decisions.length > 0) {
    // G4.5.15: review is a WALK — the student asked for the sequence, so
    // importance RANKS the moment and must NEVER decide whether the ply
    // speaks. This is the exact failure that cut a 46-ply walk to SIX while
    // every unit test stayed green; it is one number here.
    const walk = decisions.filter((d) => d.posture === 'walk');
    const importanceClosed = walk.filter((d) => d.speak === false && d.reason === 'importance');
    await add('DECIDER walk-posture-never-gated-by-importance', importanceClosed.length === 0,
      `${walk.length}/${decisions.length} rows judged as walk; ${importanceClosed.length} closed on importance (must be 0 — that is the 46-ply-to-6 bug)`);
    const silent = decisions.filter((d) => d.speak === false);
    const unattributed = silent.filter((d) => d.reason !== 'importance' && d.reason !== 'need' && d.reason !== 'unsupported' && d.reason !== 'said-already' && d.reason !== 'empty' && d.reason !== 'proven' && d.reason !== 'board');
    await add('DECIDER every-silence-names-its-gate', unattributed.length === 0,
      `silent=${silent.length} importance=${silent.filter((d) => d.reason === 'importance').length} need=${silent.filter((d) => d.reason === 'need').length} unsupported=${silent.filter((d) => d.reason === 'unsupported').length} said-already=${silent.filter((d) => d.reason === 'said-already').length} empty=${silent.filter((d) => d.reason === 'empty').length} proven=${silent.filter((d) => d.reason === 'proven').length} board=${silent.filter((d) => d.reason === 'board').length} unattributed=${unattributed.length}`);
    // THE COMPUTED ORDER (2026-09-23): facts carry STAKES from the computer that
    // made them and the door orders by them. A run where no row ever carried
    // stakes means the wire does not fire and every ply fell back to the tie table.
    const stakedRows = decisions.filter((d) => (d.stakedCount ?? 0) > 0);
    const ledStaked = decisions.filter((d) => d.leadStaked === true);
    await add('DECIDER computed-order-carries-stakes', stakedRows.length > 0 && ledStaked.length > 0,
      `${stakedRows.length}/${decisions.length} rows carried stakes; ${ledStaked.length} led by a staked fact`);
    // THE PROOF BACKLOG (one-coach P3): conclusions that spoke with no proof.
    // Reported, not gated, until producers fill it; the row must CARRY it.
    const unprovenRows = decisions.filter((d) => typeof d.unproven === 'number');
    await add('DECIDER proof-backlog-measured', unprovenRows.length === decisions.length && decisions.length > 0,
      `${decisions.reduce((n, d) => n + (d.unproven ?? 0), 0)} unproven conclusion(s) spoke across ${decisions.length} rows; by kind ${JSON.stringify(decisions.flatMap((d) => d.unprovenKinds ?? []).reduce((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {}))}`);
    // NEEDS AND CAUSES (WO-STORY-MATRIX-01 P1-11): how each fact that spoke
    // after the lead is joined to it — cause → effect, a shared square, or
    // nothing. Reported, not gated: the row must CARRY it on every spoken row.
    const linkRows = decisions.filter((d) => d.speak && d.supportLinks && typeof d.supportLinks.square === 'number');
    await add('DECIDER support-links-measured', linkRows.length === decisions.filter((d) => d.speak).length,
      `facts after the lead: ${linkRows.reduce((n, d) => n + (d.supportLinks['cause-effect'] ?? 0), 0)} cause-effect / ${linkRows.reduce((n, d) => n + (d.supportLinks.square ?? 0), 0)} square / ${linkRows.reduce((n, d) => n + (d.supportLinks.none ?? 0), 0)} unlinked, across ${linkRows.length} spoken rows`);
    const spoke = decisions.filter((d) => d.speak);
    // SUBSUMPTION — the knob behind "calling out the pins and the batteries was
    // a bit much" (David 2026-09-16). It is the mechanism the rule says to
    // tighten instead of raising the bar, and until now the only way to know
    // whether it was doing anything was to read the tape and count repeats.
    const quietBy = {};
    for (const d of decisions) for (const [k, v] of Object.entries(d.quietBy ?? {})) quietBy[k] = (quietBy[k] ?? 0) + v;
    const pairs = decisions.flatMap((d) => d.subsumed ?? []);
    await add('DECIDER quiet-attributed-by-mechanism', Object.keys(quietBy).length > 0 || decisions.every((d) => (d.quietCount ?? 0) === 0),
      `${JSON.stringify(quietBy)} — subsumption and the floor are different bugs and quietCount alone cannot tell them apart`);
    // THE ONE SHORTENER (2026-11-21): on David's record some facts are said
    // shorter or silenced by what he has proven; the row says how many, so a
    // shortener that never fires (the old Learn hole) is visible here.
    const shortened = decisions.reduce((n, d) => n + (d.shortenedCount ?? 0), 0);
    await add('DECIDER shortener-reported', decisions.every((d) => typeof d.shortenedCount === 'number'),
      `shortened=${shortened} silencedProven=${decisions.reduce((n, d) => n + (d.quietBy?.proven ?? 0), 0)} over ${decisions.length} rows`);
    // B9 (2026-09-22): a row the DOOR closed files every one of its facts under
    // the gate that closed it — `quietBy.importance` or `quietBy.need`, the same
    // name `reason` carries — never under 'below-bar', which is the FLOOR's
    // name and a different diagnosis. A silent row whose facts are filed
    // elsewhere is the collapse this emission exists to prevent.
    // `proven` is the one exception, and a deliberate one: a fact in a layer the
    // student has PROVEN is quieted BEFORE the door's gates by the green-layer
    // step (WO-LAYERS-01), so it keeps its own name on any row — relabelling it
    // would erase the heat map's only visible trace in the decision row.
    // `said-already` likewise: the say-once verdict is on the fact (the student
    // already heard it), not on the row.
    // The BOARD's verdicts (`in-flux`, `beside-mate`, 2026-09-25) are on the
    // fact too — a recapture pending or a mate on the board — and a row they
    // empty says so with reason 'board'.
    const ownVerdict = (d) => (d.reason === 'proven' ? 0 : (d.quietBy?.proven ?? 0)) + (d.quietBy?.['said-already'] ?? 0)
      + (d.quietBy?.['in-flux'] ?? 0) + (d.quietBy?.['beside-mate'] ?? 0);
    const misfiled = silent.filter((d) => (d.quietCount ?? 0) > 0
      && ((d.quietBy?.[d.reason] ?? 0) + ownVerdict(d)) !== d.quietCount);
    await add('DECIDER door-closed-rows-file-facts-under-their-gate', misfiled.length === 0,
      `${silent.length} silent rows; ${misfiled.length} file facts under a mechanism other than their own gate${misfiled[0] ? ` (e.g. reason=${misfiled[0].reason} quietBy=${JSON.stringify(misfiled[0].quietBy)})` : ''}`);
    // Every subsumption names BOTH sides. A pair with no winner means a fact
    // was silenced and the reason cannot be reconstructed, which is the
    // silence-as-a-guess this whole pass exists to prevent.
    const halfPairs = pairs.filter(([loser, winner]) => !loser || !winner);
    await add('DECIDER every-subsumption-names-what-ate-it', halfPairs.length === 0,
      `${pairs.length} collapses${pairs.length ? `; e.g. "${pairs[0][0].slice(0, 60)}" → "${pairs[0][1].slice(0, 60)}"` : ''}${halfPairs.length ? ` — ${halfPairs.length} UNATTRIBUTED` : ''}`);
    await add('DECIDER weighting-non-degenerate', spoke.length > 0,
      `spoke=${spoke.length} silent=${silent.length} rows-with-quieted-facts=${decisions.filter((d) => d.quietCount > 0).length} method-beats=${decisions.filter((d) => d.method).length}`);
  }
  // THE TURNING POINTS — the biggest few, asked on the board; every reveal
  // carries the move AND its why (David: "We need to have the why!").
  // The app's own verdict per flagged ply — a game that asks nothing must say
  // WHY (small swing / decided / no eval), or the zero above is a silent wire.
  const planRow = listener.getCapturedEvents().filter((e) => e.kind === 'review-turning-plan').pop();
  const planAsked = Number(/asked=(\d+)/.exec(String(planRow?.summary ?? ''))?.[1] ?? NaN);
  log(`  [turning-plan] ${planRow?.summary ?? 'NO ROW'}`);
  // A reopened review asks again (a second walk): count each question once.
  await add('TURNING plan-row-names-every-verdict', !!planRow && Number.isFinite(planAsked) && new Set(turningQs).size <= planAsked,
    planRow ? `${planRow.summary} — heard ${turningQs.length} question(s)` : 'no review-turning-plan row — the plan was never computed');
  const voiced = listener.getCapturedEvents().filter((e) => e.kind === 'coach-narration-spoken');
  const unmuted = voiced.filter((e) => !/voice=audit-muted/.test(String(e.summary ?? '')));
  await add('MUTE audit-ran-silent', unmuted.length === 0 && ttsRequests === 0, `${voiced.length} spoken lines, ${unmuted.length} unmuted, ${ttsRequests} /api/tts requests`);
  // 🔒 THE WEDGE GUARD (PLAN §B #21, 2026-09-20). About one reopen in several
  // pins this browser's renderer in one non-returning JS call: the walk stops
  // at ply 0 and every row read after it goes red — HEAP, REOPEN, RECAP,
  // THESIS, CRIT — which reads exactly like a pile of product failures and is
  // not one. Two runs were thrown away to that before it was recognised.
  // PostHog says no real user has ever hit it (802 review events, 90 days, max
  // 47s gap), so this is an INSTRUMENT failure, and the honest verdict is
  // CONTAMINATED rather than FAILS: rows taken after a wedge are not evidence
  // about the product. Exit 4 so a chain can retry the run instead of filing
  // a bug that does not exist.
  const wedged = wedgedReason || blown;
  await add('WEDGE renderer-answered-throughout', !wedged, wedged ? `WEDGED: ${wedged} — rows taken after it are NOT a product verdict` : 'renderer answered every probe, walk and reopen');
  log('\n===== CONTRACT GRID =====');
  let allPass = true;
  for (const r of results) { log(`  ${r.pass ? '✅ PASS' : '❌ FAIL'}  ${r.id.padEnd(40)} ${r.detail}`); if (!r.pass) allPass = false; }
  log(`\n===== VERDICT: ${wedged ? '⚠️ CONTAMINATED (instrument wedged — rerun, do not file these reds)' : allPass ? '✅ MEETS STANDARD' : '❌ FAILS STANDARD'} =====`);
  try {
    const dir = `audit-reports/review-overhaul-${new Date().toISOString().replace(/[:.]/g, '-')}`;
    mkdirSync(dir, { recursive: true });
    // Remember this game and its reads for the next run.
    rememberGame({ ...GAME, how: GAME.how?.replace(/\s*\(reused.*\)$/, '') });
    log(`[reuse] saved ${await saveReads(page, GAME.movetext).catch(() => 0)} engine reads for the next run`);
    writeFileSync(`${dir}/report.json`, JSON.stringify({ base: BASE, gid: GID, verdict: wedged ? 'CONTAMINATED (instrument wedged)' : allPass ? 'MEETS STANDARD' : 'FAILS STANDARD', wedged: wedged ?? null, results, engine: annots, engineAfterDive, spoken: all.map((x) => x.text), plies: [...plyNarr.entries()].map(([ply, v]) => ({ ply, ...v })), streamBefore, streamAfter, coachDecisions: decisions, needScores: needAgg, needCoverage: (() => { const ev = listener.getCapturedEvents().filter((e) => e.kind === 'review-need-coverage').pop(); try { return ev ? JSON.parse(ev.details ?? '{}').rows ?? null : null; } catch { return null; } })(), errors: errs }, null, 2));
    log(`report: ${dir}/report.json`);
  } catch (e) { log(`(report not written: ${String(e).slice(0, 80)})`); }
  await listener.stop();
  await browser.close();
  process.exit(wedged ? 4 : allPass ? 0 : 1);
};
run().catch((e) => { console.error('fatal:', e); process.exit(1); });
