#!/usr/bin/env node
// PLAY vs REVIEW, SPLIT FROM THE BANK (David 2026-12-06: "we also need to
// separate the play from review. so that our review sections dives in deeper
// and follows the same teaching ideas that he does").
//
// The bank (data/video-narration/<id>.json, recovered from git 09120f6) holds
// every spoken beat with the board on screen: { ply, t, fen, line, said }. A
// speedrun is the game, then his walk back over it. The game ends at the beat
// that reaches the deepest ply; every beat after it is the REVIEW (he goes back
// to the opening — "let's quickly go over the game"). Rewinds inside the game
// (a line shown mid-game) stay PLAY.
//
// Writes audit-reports/danya-split/{play,review}.jsonl — one beat a line,
// { video, title, ply, t, fen, said } — and prints the counts. The raw words
// are REFERENCE ONLY: never shipped, never quoted (CLAUDE.md, plagiarism guard).
//
//   node scripts/bench/play-review-split.mjs <bank dir>
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const bank = process.argv[2] ?? 'data/video-narration';
const out = 'audit-reports/danya-split';
mkdirSync(out, { recursive: true });
const play = [];
const review = [];
const perVideo = [];
for (const f of readdirSync(bank).filter((x) => x.endsWith('.json'))) {
  let d;
  try { d = JSON.parse(readFileSync(join(bank, f), 'utf8')); } catch { continue; }
  const beats = (d.moves ?? []).map((m) => ({ ply: Number(m.ply), t: Number(m.t), fen: m.fen, said: String(m.said ?? '').trim() }))
    .filter((b) => Number.isFinite(b.ply) && b.fen);
  if (!beats.length) continue;
  const maxPly = Math.max(...beats.map((b) => b.ply));
  const end = beats.findIndex((b) => b.ply === maxPly);
  const video = d.videoId ?? f.replace(/\.json$/, '');
  const row = (b) => ({ video, title: d.title ?? '', ply: b.ply, t: b.t, fen: b.fen, said: b.said });
  const p = beats.slice(0, end + 1).filter((b) => b.said);
  const r = beats.slice(end + 1).filter((b) => b.said);
  play.push(...p.map(row));
  review.push(...r.map(row));
  perVideo.push({ video, plays: p.length, reviews: r.length, words: { play: p.reduce((n, b) => n + b.said.split(/\s+/).length, 0), review: r.reduce((n, b) => n + b.said.split(/\s+/).length, 0) } });
}
writeFileSync(join(out, 'play.jsonl'), play.map((x) => JSON.stringify(x)).join('\n') + '\n');
writeFileSync(join(out, 'review.jsonl'), review.map((x) => JSON.stringify(x)).join('\n') + '\n');
writeFileSync(join(out, 'videos.json'), JSON.stringify(perVideo, null, 1));
const withReview = perVideo.filter((v) => v.reviews > 0).length;
const words = (k) => perVideo.reduce((n, v) => n + v.words[k], 0);
console.log(`${perVideo.length} videos · play beats ${play.length} (${words('play')} words) · review beats ${review.length} (${words('review')} words) · ${withReview} videos have a review`);
