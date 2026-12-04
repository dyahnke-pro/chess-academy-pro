#!/usr/bin/env node
/**
 * THE TEN-GAME FIXTURE SET — 5 WHITE, 5 BLACK (David 2026-12-04: "Pick 10
 * games. 5 white and 5 black").
 *
 * Writes one `notes-<slug>.json` per game, the same shape the bench already
 * reads, so nothing downstream changes: the notes are that video's subset of
 * `public/data/voiced-teachings.json`.
 *
 * 🔴 THE NOTES ARE THE BOARDS, NOT HIS SIDE OF THE COMPARISON. His side is his
 * own words: the cloud tags (`data/sources/danya-ideas/`), with the FEN-keyed
 * video dump (`data/video-narration/`) where a tag join has none. The notes
 * only say WHICH boards of the game to measure — scoring our output against
 * the notes' own prose is scoring us against our paraphrase of him, which is
 * the mistake this whole set exists to stop making.
 *
 * PICKED, not taken: every game here carries cloud tags AND a dump AND >= 18
 * notes AND a median >= 15 words a note AND a >= 95% FEN join between its
 * notes and the dump, and the ten were then chosen for OPENING VARIETY so the
 * number is not five Caro-Kanns. The candidate pool was 122 videos (68 white,
 * 54 black) out of the 428 with notes.
 *
 * 🔒 REFERENCE ONLY (§G9.1 step 8): his words stay in gitignored data/ and
 * audit-reports/; only derived verdicts are ever committed.
 *
 *   node scripts/bench/build-10g-fixtures.mjs
 */
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';

/** slug -> videoId. The slug names the side and the opening so a report row
 *  says what it measured without a lookup. */
export const GAMES = {
  'w1-jobava': '_X7t6o3o6JM',
  'w2-carokann': 'Jt5bST3j-Cw',
  'w3-alekhine': 'Nd2NeAbF3k8',
  'w4-kid-averbakh': '8wVtlbPj9bo',
  'w5-threeknights': '1PI3xfMiUE4',
  'b1-alapin': 'ktoa6lk6qNk',
  'b2-vienna': 'RehhbTF00qQ',
  'b3-speedrun2000': '7f2sPY2U204',
  'b4-najdorf': 'zEqoGIgzk1E',
  'b5-kid': '9JUlD51s6zE',
};

const posKey = (fen) => String(fen ?? '').split(' ').slice(0, 4).join(' ');
const words = (s) => String(s ?? '').split(/\s+/).filter(Boolean).length;
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

const vt = JSON.parse(readFileSync('public/data/voiced-teachings.json', 'utf8'));
const allNotes = Array.isArray(vt) ? vt : (vt.notes ?? []);
const ideasDir = 'data/sources/danya-ideas/unpacked/ideas/';
const haveTags = new Set(readdirSync(ideasDir).map((f) => f.replace(/\.json$/, '')));

const byVideo = new Map();
for (const n of allNotes) {
  const src = (n.sources ?? []).find((s) => String(s).startsWith('yt:'));
  if (!src) continue;
  const v = src.slice(3);
  if (!byVideo.has(v)) byVideo.set(v, []);
  byVideo.get(v).push(n);
}

// A fixture the bench would score against captions, or against a board his
// words never reach, is REFUSED rather than written — the guard that caught
// the first sicilian2 (median 6 words, move captions).
const MIN_NOTES = 18;
const MIN_MEDIAN_WORDS = 15;
const MIN_JOIN_PC = 95;

let wrote = 0;
const rows = [];
for (const [slug, video] of Object.entries(GAMES)) {
  const notes = (byVideo.get(video) ?? []).slice().sort((a, b) => a.lineSan.length - b.lineSan.length);
  const dumpPath = `data/video-narration/${video}.json`;
  if (!notes.length) { console.error(`${slug}: REFUSED — no notes for ${video}`); continue; }
  if (!existsSync(dumpPath)) { console.error(`${slug}: REFUSED — no dump for ${video}`); continue; }
  if (!haveTags.has(video)) { console.error(`${slug}: REFUSED — no cloud tags for ${video}`); continue; }

  const med = median(notes.map((n) => words([n.explains, n.teaches, n.plans].filter(Boolean).join(' '))));
  const dump = JSON.parse(readFileSync(dumpPath, 'utf8'));
  const spoken = new Set((dump.moves ?? []).filter((m) => String(m.said ?? '').trim()).map((m) => posKey(m.fen)));
  const joined = notes.filter((n) => spoken.has(posKey(n.positionKey))).length;
  const joinPc = Math.round((100 * joined) / notes.length);
  const ideas = JSON.parse(readFileSync(`${ideasDir}${video}.json`, 'utf8'));
  const tagCount = (Array.isArray(ideas) ? ideas : (ideas.ideas ?? [])).length;
  const sides = new Set(notes.map((n) => n.studentSide).filter(Boolean));

  if (notes.length < MIN_NOTES) { console.error(`${slug}: REFUSED — ${notes.length} notes (need >= ${MIN_NOTES})`); continue; }
  if (med < MIN_MEDIAN_WORDS) { console.error(`${slug}: REFUSED — median ${med} words is captions (need >= ${MIN_MEDIAN_WORDS})`); continue; }
  if (joinPc < MIN_JOIN_PC) { console.error(`${slug}: REFUSED — only ${joinPc}% of notes have his speech (need >= ${MIN_JOIN_PC}%)`); continue; }
  if (sides.size !== 1) { console.error(`${slug}: REFUSED — notes carry ${sides.size} seats (${[...sides].join('/')})`); continue; }

  const out = `audit-reports/.fixtures/notes-${slug}.json`;
  writeFileSync(out, `${JSON.stringify({ notes }, null, 0)}\n`);
  wrote += 1;
  rows.push({ slug, video, side: [...sides][0], notes: notes.length, med, tags: tagCount, joinPc });
}

console.log(`\nwrote ${wrote} of ${Object.keys(GAMES).length} fixtures\n`);
console.log('slug'.padEnd(18) + 'video'.padEnd(14) + 'side'.padEnd(7) + 'notes'.padStart(6) + 'median'.padStart(8) + 'tags'.padStart(6) + 'join'.padStart(6));
for (const r of rows) {
  console.log(r.slug.padEnd(18) + r.video.padEnd(14) + r.side.padEnd(7) + String(r.notes).padStart(6) + `${r.med}w`.padStart(8) + String(r.tags).padStart(6) + `${r.joinPc}%`.padStart(6));
}
const w = rows.filter((r) => r.side === 'white');
const b = rows.filter((r) => r.side === 'black');
const sum = (a, k) => a.reduce((t, r) => t + r[k], 0);
console.log(`\n${w.length} white (${sum(w, 'notes')} notes, ${sum(w, 'tags')} tagged ideas) · ${b.length} black (${sum(b, 'notes')} notes, ${sum(b, 'tags')} tagged ideas)`);
console.log(`TOTAL ${sum(rows, 'notes')} notes, ${sum(rows, 'tags')} tagged ideas`);
if (w.length !== 5 || b.length !== 5) { console.error(`\nFAIL: need 5 white and 5 black, got ${w.length}/${b.length}`); process.exit(1); }
