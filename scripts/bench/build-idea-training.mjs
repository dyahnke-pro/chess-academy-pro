// BUILD THE TRAINING SET FOR THE HANDOVER BAR (David 2026-12-04: "Use the
// cloud file to train the gate on what to say. If training goes well it will
// cap naturally where Danya does").
//
// Pairs HIS hand-tagged ideas to OUR boards, so the bar is fitted on what he
// said about a position rather than on a family's share of his talk time.
//
// THE JOIN IS THE TIMESTAMP, and that is what makes this possible. His tagged
// ideas carry `t` ("12:04"); the video bank carries `t`, `fen`, `line` and
// `ply` for EVERY ply of the game. So an idea belongs to the last move played
// before he said it. Measured: 13,906 of his 18,368 ideas land on a real board
// (75.7%) across 283 videos — against 1,637 (8.9%) when matching his `atMove`
// to a voiced note, because the voiced corpus only covers the opening (median
// 21 plies) while he narrates the whole game.
//
// THE SEAT IS PART OF THE SELECTION (CLAUDE.md): only videos whose student side
// the voiced corpus states are used, so no board is ever read from the wrong
// seat. Ideas before the first move (his intro) have no board and are dropped.
//
// Writes, both gitignored — his words are reference data and never ship:
//   <out>/notes.json   { notes: [...] }  the boards, in the bench's note shape
//   <out>/labels.json  { "<note id>": [{ kind, squares, idea }] }  his tags
//
//   node scripts/bench/build-idea-training.mjs [outDir]
//
// Then: engine reads over notes.json, the bench with DANYA_BENCH_NOTES +
// DANYA_BENCH_DUMP, and scripts/bench/fit-danya-bar.py --labels <labels.json>.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const OUT = process.argv[2] ?? 'audit-reports/.fixtures/danya-train';
const BANK = 'data/video-narration';
const IDEAS = 'data/sources/danya-ideas/unpacked/ideas';
const VOICED = 'public/data/voiced-teachings.json';
for (const p of [BANK, IDEAS, VOICED]) {
  if (!existsSync(p)) {
    console.error(`missing ${p} — the bank comes from git (git checkout 09120f6 -- data/video-narration/),`
      + ' the ideas from his cloud file (danya-speedrun-ideas.zip), unpacked under data/sources/danya-ideas/unpacked.');
    process.exit(1);
  }
}

/** The video a note id belongs to — the bench's own rule, which must survive a
 *  video id that itself starts with a dash (`-4hTQEnwa7s`): never `split('-')`. */
const videoOf = (id) => id.replace(/^vc-/, '').replace(/-\d+$/, '');
const secs = (t) => String(t ?? '0').split(':').reverse()
  .reduce((sum, part, i) => sum + Number(part) * 60 ** i, 0);

const voiced = JSON.parse(readFileSync(VOICED, 'utf8'));
const rows = Array.isArray(voiced) ? voiced : voiced.notes ?? [];
const seat = new Map();
for (const r of rows) if (r.studentSide && !seat.has(videoOf(r.id))) seat.set(videoOf(r.id), r.studentSide);

const bank = new Map();
for (const f of readdirSync(BANK)) {
  if (!f.endsWith('.json')) continue;
  const d = JSON.parse(readFileSync(join(BANK, f), 'utf8'));
  bank.set(d.videoId, [...d.moves].sort((a, b) => a.t - b.t));
}

/** The phase a ply sits in — the note shape carries one, and the fixtures use
 *  these three words. */
const phaseOf = (ply) => (ply <= 24 ? 'opening' : ply <= 60 ? 'middlegame' : 'endgame');

const notes = new Map();
const labels = new Map();
let placed = 0, noSeat = 0, noBank = 0, beforeFirstMove = 0, afterLastMove = 0;
for (const f of readdirSync(IDEAS)) {
  if (!f.endsWith('.json')) continue;
  const d = JSON.parse(readFileSync(join(IDEAS, f), 'utf8'));
  const side = seat.get(d.video);
  const moves = bank.get(d.video);
  if (!side) { noSeat += d.ideas.length; continue; }
  if (!moves) { noBank += d.ideas.length; continue; }
  for (const idea of d.ideas) {
    const at = secs(idea.t);
    // 🔴 ONLY WHAT A VERIFIED BOARD CARRIES (David 2026-12-04: "Don't waste
    // time if we can't verify with video positions"). The bank's clock stops
    // at the game's last move, so an idea said AFTER it is his post-game
    // recap: real teaching, in the register Review wants, but about moves all
    // over the game with no board on the bank's clock to pin it to. The first
    // cut of this join filed all 6,720 of them under the FINAL position —
    // 41% of his tagged ideas, every one mislabelled. Dropped, not guessed.
    if (at > moves[moves.length - 1].t) { afterLastMove++; continue; }
    // The last move played before he said it.
    let k = -1;
    for (let i = 0; i < moves.length; i++) { if (moves[i].t <= at) k = i; else break; }
    if (k < 0) { beforeFirstMove++; continue; }
    const m = moves[k];
    const id = `vc-${d.video}-${m.ply}`;
    if (!notes.has(id)) {
      notes.set(id, {
        id, lineSan: m.line, phase: phaseOf(m.ply), studentSide: side,
        // The bench reads these for ITS tagger; the labels below are his own
        // hand tags and are what the bar is fitted on, so these stay empty.
        explains: '', teaches: '', plans: '', concepts: [], sources: [],
        positionKey: m.fen, positionSource: 'video-bank',
      });
      labels.set(id, []);
    }
    labels.get(id).push({ kind: idea.kind, squares: idea.squares ?? [], idea: idea.idea });
    placed++;
  }
}

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'notes.json'), JSON.stringify({ notes: [...notes.values()] }));
writeFileSync(join(OUT, 'labels.json'), JSON.stringify(Object.fromEntries(labels)));
const videos = new Set([...notes.keys()].map(videoOf));
console.log(`ideas placed on a board: ${placed}`);
console.log(`  boards: ${notes.size}   videos: ${videos.size}`);
console.log(`  dropped — no stated seat: ${noSeat}, not in the bank: ${noBank},`
  + ` before the first move: ${beforeFirstMove}, after the last move (his recap): ${afterLastMove}`);
console.log(`wrote ${join(OUT, 'notes.json')} and ${join(OUT, 'labels.json')}`);
