#!/usr/bin/env node
/**
 * HIS WORDS AT EACH MOVE, from the video itself (David 2026-12-04: "I want you
 * to compare to his video transcripts. We have copies of those. We are not
 * going word for word but trying to mirror the ideas he speaks at each move").
 *
 * The bench compares our narration against the DISTILLED notes — our paraphrase
 * of each moment, FEN-keyed but lossy. This aligns the RAW auto-sub transcript
 * to the game's moves instead, so the comparison is against what he actually
 * said at that board.
 *
 * HOW IT ALIGNS. In a speedrun he says the move out loud as he plays it, and
 * always says the destination square ("bishop takes c6", "king h1", "d4"). So
 * each move gets its candidate cues — the ones naming its destination, plus the
 * piece word when the move has a piece letter — and the moves are then matched
 * to cues in TIME ORDER by the alignment that matches the most moves.
 *
 * 🔴 NOT GREEDY FIRST-MATCH, which was the first build and read 11% on a game
 * it covers almost fully. A video does not start at move 1 — this one opens
 * mid-position ("Check. Good. What could he be thinking?") — so the first cue
 * naming "e4" belonged to something else, and that one false hit pushed the
 * cursor past the whole game. A monotone best-alignment cannot be dragged by a
 * single wrong candidate: a hit survives only if the moves after it still line
 * up behind it.
 *
 * WHAT IT DOES NOT DO. It never guesses: a move he plays without saying it
 * leaves an EMPTY span. The report says how many aligned, because an aligner
 * that silently matched half the game would read as "he says nothing about
 * these moves", which is the costliest kind of wrong here.
 *
 * 🔒 REFERENCE ONLY (CLAUDE.md §G9.1 step 8, the plagiarism guard). The output
 * goes to gitignored `audit-reports/` and his sentences are never committed,
 * never shipped and never stored as narration. Only DERIVED judgements — did we
 * say this idea — may enter the repo.
 *
 *   node scripts/bench/transcript-align.mjs <videoId> [--json <out>]
 */
import fs from 'node:fs';
import path from 'node:path';
import { Chess } from 'chess.js';

const TRANSCRIPTS = 'data/sources/danielnaroditsky-voice/transcripts';
const NOTES = 'public/data/voiced-teachings.json';

const PIECE_WORD = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };

/** The VTT as time-ordered cues, with the rolling-caption duplicates dropped. */
export function cuesOf(vttPath) {
  const raw = fs.readFileSync(vttPath, 'utf8');
  const out = [];
  let at = null;
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || /^(WEBVTT|Kind:|Language:|NOTE)/.test(t)) continue;
    const m = /^(\d\d):(\d\d):(\d\d)[.,](\d\d\d)\s*-->/.exec(t);
    if (m) { at = (+m[1] * 3600 + +m[2] * 60 + +m[3]) * 1000 + +m[4]; continue; }
    if (/^\d+$/.test(t)) continue;
    const text = t.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim();
    if (!text || at === null) continue;
    const prev = out[out.length - 1];
    if (prev && (prev.text === text || prev.text.endsWith(text))) continue;
    out.push({ ms: at, text });
  }
  return out;
}

/** The game this video walks: the longest line any of its notes carries. */
export function gameOf(videoId) {
  const notes = JSON.parse(fs.readFileSync(NOTES, 'utf8')).notes;
  const mine = notes.filter((n) => n.id.slice(3).replace(/-\d+$/, '') === videoId);
  let best = [];
  for (const n of mine) if ((n.lineSan ?? []).length > best.length) best = n.lineSan;
  return best;
}

/** Does this cue name the move? Destination square always; the piece word too
 *  when the move has one (in this cue or the one before, since he often says
 *  "the bishop" and the square a beat later). */
function names(san, cue, prevCue) {
  const clean = san.replace(/[+#?!]/g, '');
  if (/^O-O/.test(clean)) return /\bcastl/i.test(cue.text);
  const dest = /([a-h][1-8])(?:=[QRBN])?$/.exec(clean);
  if (!dest) return false;
  if (!new RegExp(`\\b${dest[1]}\\b`, 'i').test(cue.text)) return false;
  const piece = PIECE_WORD[clean[0]];
  if (!piece) return true;
  const near = `${prevCue?.text ?? ''} ${cue.text}`;
  return new RegExp(`\\b${piece}s?\\b`, 'i').test(near);
}

/** Each move with the speech he gave it: from the cue that names it up to the
 *  cue that names the next move. A move he never says gets an empty span. */
export function alignMoves(videoId) {
  const vtt = path.join(TRANSCRIPTS, `${videoId}.en.vtt`);
  if (!fs.existsSync(vtt)) throw new Error(`no transcript: ${vtt}`);
  const cues = cuesOf(vtt);
  const sans = gameOf(videoId);
  if (!sans.length) throw new Error(`no line for video ${videoId}`);
  const board = new Chess();
  const played = [];
  for (const san of sans) {
    try { played.push(board.move(san).san); } catch { break; }
  }
  // Candidate cues per move, in time order.
  const cand = played.map((san) => {
    const out = [];
    for (let i = 0; i < cues.length; i += 1) if (names(san, cues[i], cues[i - 1])) out.push(i);
    return out;
  });
  // THE BEST MONOTONE ALIGNMENT: f(k, i) = most moves of k.. matchable using
  // cues from i on. Either move k is skipped, or it takes its earliest
  // candidate at/after i and the rest follow behind that. Memoised on
  // (move, candidate boundary), so the table is moves × candidates, not
  // moves × cues.
  const bounds = [...new Set([0, ...cand.flat().map((i) => i + 1)])].sort((a, b) => a - b);
  const slot = new Map(bounds.map((b, j) => [b, j]));
  const memo = new Int32Array(played.length * bounds.length).fill(-1);
  const firstAt = (k, i) => { for (const c of cand[k]) if (c >= i) return c; return -1; };
  const f = (k, i) => {
    if (k >= played.length) return 0;
    const key = k * bounds.length + (slot.get(i) ?? 0);
    if (memo[key] >= 0) return memo[key];
    let best = f(k + 1, i);
    const c = firstAt(k, i);
    if (c >= 0) best = Math.max(best, 1 + f(k + 1, c + 1));
    memo[key] = best;
    return best;
  };
  const hits = [];
  let at = 0;
  for (let k = 0; k < played.length; k += 1) {
    const c = firstAt(k, at);
    const take = c >= 0 && 1 + f(k + 1, c + 1) >= f(k + 1, at);
    hits.push({ san: played[k], cue: take ? c : -1 });
    if (take) at = c + 1;
  }
  // The span of a hit runs to the next hit (or the end of the video).
  const out = [];
  const b2 = new Chess();
  for (let k = 0; k < hits.length; k += 1) {
    const h = hits[k];
    const fenBefore = b2.fen();
    b2.move(h.san);
    if (h.cue < 0) { out.push({ ply: k + 1, san: h.san, fenBefore, ms: null, words: 0, text: '' }); continue; }
    let end = cues.length;
    for (let j = k + 1; j < hits.length; j += 1) if (hits[j].cue >= 0) { end = hits[j].cue; break; }
    const span = cues.slice(h.cue, Math.max(h.cue + 1, end));
    const text = span.map((c) => c.text).join(' ').replace(/\s+/g, ' ').trim();
    out.push({ ply: k + 1, san: h.san, fenBefore, ms: cues[h.cue].ms, words: text.split(/\s+/).filter(Boolean).length, text });
  }
  return { videoId, cues: cues.length, moves: out };
}

if (process.argv[1] && process.argv[1].endsWith('transcript-align.mjs')) {
  const videoId = process.argv[2];
  if (!videoId) { console.error('usage: transcript-align.mjs <videoId> [--json <out>]'); process.exit(1); }
  const r = alignMoves(videoId);
  const got = r.moves.filter((m) => m.text);
  console.log(`${videoId}: ${r.cues} cues, ${r.moves.length} moves, ${got.length} aligned (${Math.round(100 * got.length / r.moves.length)}%), ${got.reduce((n, m) => n + m.words, 0)} words of his speech`);
  const outIdx = process.argv.indexOf('--json');
  if (outIdx > 0 && process.argv[outIdx + 1]) {
    fs.mkdirSync(path.dirname(process.argv[outIdx + 1]), { recursive: true });
    fs.writeFileSync(process.argv[outIdx + 1], JSON.stringify(r, null, 1));
    console.log(`wrote ${process.argv[outIdx + 1]}`);
  } else {
    for (const m of r.moves) console.log(`  ${String(m.ply).padStart(3)} ${m.san.padEnd(7)} ${m.text ? `${String(m.words).padStart(4)}w  ${m.text.slice(0, 110)}` : '   —  (not said)'}`);
  }
}
