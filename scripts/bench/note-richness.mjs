// IS THIS VIDEO'S CORPUS ACTUALLY TEACHING? (2026-12-03) Prints the median
// words per note, so a video whose notes are MOVE CAPTIONS can never be
// benchmarked again as if they were teaching.
//
// The miss this exists to stop: CQFSXmfxMV8 was verified a genuine Sicilian
// speedrun from its transcript and benched — and its distilled notes turned
// out to be captions ("You play the rook to d1.", median 6 words), so the
// 52% / 41% it reported measured our output against captions, not teaching.
// Checking the transcript is not checking the NOTES.
import { readFileSync } from 'node:fs';
const notes = JSON.parse(readFileSync(process.argv[2], 'utf8')).notes;
const words = notes.map((n) => String(n.explains ?? n.teaches ?? '').split(/\s+/).filter(Boolean).length).sort((a, b) => a - b);
const median = words.length ? words[Math.floor(words.length / 2)] : 0;
console.log(median);
