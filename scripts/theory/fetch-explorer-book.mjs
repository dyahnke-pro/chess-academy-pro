#!/usr/bin/env node
// THE EXPLORER BOOK — where the masters' book file (`openings-masters-db.json`,
// ~15 plies deep) and the TWIC continuations stop, the live masters explorer
// still knows the line. This script asks the app's own explorer proxy for the
// positions the repertoire and the Naroditsky gold games actually reach, keeps
// every answer in a resumable cache, and writes `public/data/masters-explorer-book.json`
// (read by `mastersContinuation.ts` after the book and the TWIC table).
//
// Every move in the file is one masters played at that position (G3): the
// explorer's own counts, nothing typed. It also asks, for the opening plies, how
// often each move was played in master games through 2005 and since 2016 — the
// raw counts `openingTrend` reads to say a line has grown (or faded) in
// popularity.
//
// Usage:
//   node scripts/theory/fetch-explorer-book.mjs fetch   # resumable; ~1.2 s a request
//   node scripts/theory/fetch-explorer-book.mjs build   # cache → public/data file
// Env: EXPLORER_URL (default the prod proxy), MAX_REQ (stop after N requests).
import { readFileSync, writeFileSync, existsSync, appendFileSync, readdirSync, mkdirSync } from 'node:fs';
import { Chess } from 'chess.js';

const PROXY = process.env.EXPLORER_URL ?? 'https://chess-academy-pro.vercel.app/api/lichess-explorer';
const CACHE = 'data/sources/explorer-book/cache.jsonl';
const OUT = 'public/data/masters-explorer-book.json';
const GAP_MS = 1200;
/** Book walks stop where fewer master games than this reach the board. */
const WALK_MIN_GAMES = 30;
const WALK_MAX_PLY = 40;
/** Trend counts are asked for the opening plies only. */
const TREND_MAX_PLY = 24;
export const TREND_WINDOWS = { old: { until: 2005 }, recent: { since: 2016 } };

const key = (fen) => fen.split(' ').slice(0, 4).join(' ');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadCache() {
  const m = new Map();
  if (!existsSync(CACHE)) return m;
  for (const line of readFileSync(CACHE, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { const r = JSON.parse(line); m.set(`${r.k}|${r.w ?? ''}`, r); } catch { /* torn line */ }
  }
  return m;
}

/** Lines to walk: the repertoire's main lines and variations, and the gold games. */
function seedLines() {
  const lines = [];
  // The boards the graded book ideas sit on (their own lines, analysis included).
  if (existsSync('scripts/danya-gold/book-spec.json')) {
    for (const s of JSON.parse(readFileSync('scripts/danya-gold/book-spec.json', 'utf8')).ideas) {
      if (s.history && s.san) lines.push([...s.history, s.san]);
    }
  }
  if (process.env.SPEC_ONLY === '1') return lines;
  const gold = 'data/danya-gold-transcript';
  const bankDir = process.env.BANK_DIR ?? '/tmp/bank';
  for (const f of existsSync(gold) ? readdirSync(gold) : []) {
    const id = f.replace(/\.json$/, '');
    if (process.env.SEEDS && !process.env.SEEDS.split(',').includes(id)) continue;
    const bank = `${bankDir}/${id}.json`;
    if (!existsSync(bank)) continue;
    // The game: a beat whose ply goes back is analysis, so only beats past the
    // highest ply so far extend it. Analysis beats are walked from their board too.
    let max = 0; const game = [];
    for (const m of JSON.parse(readFileSync(bank, 'utf8')).moves) {
      if (m.ply > max) { game.push(...m.line); max = m.ply; }
    }
    lines.push(game);
  }
  // The gold games first (they are graded), then the repertoire.
  if (process.env.REPERTOIRE === '0') return lines;
  for (const o of JSON.parse(readFileSync('src/data/repertoire.json', 'utf8'))) {
    lines.push(o.pgn.split(/\s+/).filter(Boolean));
    for (const v of o.variations ?? []) lines.push(v.pgn.split(/\s+/).filter(Boolean));
  }
  return lines;
}

/** Every position a line reaches up to WALK_MAX_PLY (the board BEFORE each move). */
function boardsOf(line) {
  const c = new Chess(); const out = [{ fen: c.fen(), ply: 0 }];
  for (const san of line.slice(0, WALK_MAX_PLY)) {
    try { c.move(san); } catch { break; }
    out.push({ fen: c.fen(), ply: c.history().length });
  }
  return out;
}

async function ask(fen, window) {
  const u = new URL(PROXY);
  u.searchParams.set('source', 'masters');
  u.searchParams.set('fen', fen);
  u.searchParams.set('moves', '20');
  u.searchParams.set('topGames', '0');
  if (window?.until) u.searchParams.set('until', String(window.until));
  if (window?.since) u.searchParams.set('since', String(window.since));
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch(u, { headers: { 'user-agent': 'chess-coach-book-builder' } });
      if (res.status === 429) { console.log('[book] 429 — backing off 60 s'); await sleep(60_000); continue; }
      if (!res.ok) { console.log(`[book] HTTP ${res.status}`); await sleep(5000); continue; }
      const j = await res.json();
      return (j.moves ?? []).map((m) => ({ san: m.san, white: m.white, draws: m.draws, black: m.black, rating: m.averageRating }));
    } catch (e) { console.log(`[book] fetch error ${e}`); await sleep(5000); }
  }
  return null;
}

/** The book the app already ships: a position it holds needs no main fetch
 *  (its moves are walked from the file), only the trend counts. */
function shippedBook() {
  // The masters book file only: the TWIC table (2500+ players, from move 15)
  // is a thinner sample than the explorer's, so those boards are asked again.
  const book = JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')).positions;
  return (k) => {
    const hit = book[k];
    return hit && hit.length > 0 ? hit.map((m) => ({ san: m.san, white: m.games, draws: 0, black: 0 })) : null;
  };
}

async function fetchAll() {
  mkdirSync('data/sources/explorer-book', { recursive: true });
  const cache = loadCache();
  const shipped = shippedBook();
  let budget = Number(process.env.MAX_REQ ?? Infinity);
  const get = async (fen, w) => {
    const k = key(fen); const id = `${k}|${w ?? ''}`;
    if (cache.has(id)) return cache.get(id).moves;
    if (budget <= 0) return null;
    budget -= 1;
    const moves = await ask(fen, w ? TREND_WINDOWS[w] : null);
    await sleep(GAP_MS);
    if (moves === null) return null;
    const row = { k, w: w ?? '', moves };
    cache.set(id, row);
    appendFileSync(CACHE, `${JSON.stringify(row)}\n`);
    if (cache.size % 25 === 0) console.log(`[book] ${cache.size} answers cached`);
    return moves;
  };
  const total = (ms) => ms.reduce((s, m) => s + m.white + m.draws + m.black, 0);
  const seen = new Set();
  const queue = [];
  for (const line of seedLines()) for (const b of boardsOf(line)) queue.push(b);
  while (queue.length > 0) {
    const { fen, ply } = queue.shift();
    const k = key(fen);
    if (seen.has(k)) continue;
    seen.add(k);
    const moves = shipped(k) ?? await get(fen, null);
    if (!moves) continue;
    if (ply <= TREND_MAX_PLY && total(moves) >= WALK_MIN_GAMES) { await get(fen, 'old'); await get(fen, 'recent'); }
    // THE BOOK WALK: from here, the masters' main move, while enough games
    // reach it — so "how deep the theory runs" can be read off the file.
    const top = [...moves].sort((a, b) => total([b]) - total([a]))[0];
    if (top && total([top]) >= WALK_MIN_GAMES && ply < WALK_MAX_PLY) {
      const c = new Chess(fen);
      try { c.move(top.san); queue.unshift({ fen: c.fen(), ply: ply + 1 }); } catch { /* skip */ }
    }
  }
  console.log(`[book] done: ${seen.size} positions walked, ${cache.size} answers cached`);
}

function build() {
  const cache = loadCache();
  // Boards the book file already holds stay the book's (one source a board).
  const book = JSON.parse(readFileSync('public/data/openings-masters-db.json', 'utf8')).positions;
  const positions = {}; const trend = {};
  for (const r of cache.values()) {
    if (r.w) {
      for (const m of r.moves) {
        const n = m.white + m.draws + m.black;
        if (n === 0) continue;
        trend[r.k] ??= {};
        trend[r.k][m.san] ??= [0, 0];
        trend[r.k][m.san][r.w === 'old' ? 0 : 1] = n;
      }
      continue;
    }
    const moves = r.moves.map((m) => ({ san: m.san, games: m.white + m.draws + m.black, white: m.white, draws: m.draws, black: m.black, rating: m.rating }))
      .filter((m) => m.games > 0).sort((a, b) => b.games - a.games);
    if (moves.length > 0 && !book[r.k]) positions[r.k] = moves;
  }
  const out = {
    meta: { source: 'lichess masters explorer via /api/lichess-explorer', builtAt: new Date().toISOString().slice(0, 10), positions: Object.keys(positions).length, trendPositions: Object.keys(trend).length, trendWindows: TREND_WINDOWS },
    positions, trend,
  };
  writeFileSync(OUT, `${JSON.stringify(out)}\n`);
  console.log(`[book] wrote ${OUT}: ${out.meta.positions} positions, ${out.meta.trendPositions} with trend counts`);
}

const cmd = process.argv[2];
if (cmd === 'fetch') await fetchAll();
else if (cmd === 'build') build();
else console.log('usage: fetch | build');
