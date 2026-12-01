// Pull the benchmark passages out of the (gitignored) auto-translated transcript.
// REFERENCE ONLY — nothing here is ever stored as narration or quoted to a user;
// the output is a local research note that stays out of the repo.
// Usage: node scripts/research/extract-benchmark.mjs <vtt> <out.json>
import fs from 'node:fs';

const [, , VTT, OUT = '/tmp/cb-benchmark-raw.json'] = process.argv;
const raw = fs.readFileSync(VTT, 'utf8');

// ---- 1. cues, with timestamps kept so a passage can be located ----
const cues = [];
{
  const blocks = raw.split('\n');
  let stamp = null;
  for (const ln of blocks) {
    const t = ln.match(/^(\d\d:\d\d:\d\d\.\d\d\d) --> /);
    if (t) { stamp = t[1]; continue; }
    if (/^(WEBVTT|Kind:|Language:)/.test(ln) || !ln.trim()) continue;
    const text = ln.replace(/<[^>]*>/g, '').trim();
    if (text) cues.push({ t: stamp, text });
  }
}
// rolling auto-captions repeat the previous line plus a few words: keep the longest
const deduped = [];
for (const c of cues) {
  const prev = deduped[deduped.length - 1];
  if (prev && (c.text === prev.text || prev.text.endsWith(c.text) || c.text.startsWith(prev.text))) {
    if (c.text.length > prev.text.length) prev.text = c.text;
    continue;
  }
  deduped.push({ ...c });
}

// ---- 2. normalise the Russian->English artifacts ----
// Counted in this file before writing the table: elephant 17, horse 24, eats 60.
const SUBS = [
  [/\belephants?\b/gi, 'bishop'],
  [/\bhorses?\b/gi, 'knight'],
  [/\beats\b/gi, 'takes'],
  [/\bate\b/gi, 'took'],
  [/\beating\b/gi, 'taking'],
  [/\btowers?\b/gi, 'rook'],
  [/\bofficers?\b/gi, 'bishop'],
];
function normalise(s) {
  let out = s;
  for (const [re, to] of SUBS) out = out.replace(re, to);
  return out;
}
const norm = deduped.map((c) => ({ ...c, text: normalise(c.text) }));
const full = norm.map((c) => c.text).join(' ');

// ---- 3. find the passages about a challenged piece / a bishop-for-knight trade /
//         a square chosen because of a coming pawn ----
const TOPIC = [
  // a pawn challenging a piece
  /\b(kick|kicks|kicked|kicking|chase|chases|chased|chasing|harass|harassed|hit by|attacked by)\b.{0,60}\bpawn\b/i,
  /\bpawn\b.{0,60}\b(kick|kicks|chase|chases|attack|attacks|hit|hits|harass)\b/i,
  /\b(a6|b5|h6|g5|a3|b4|c5|d5|f6|c4|d4|e5|f5|g6|h5)\b.{0,50}\b(kick|chase|hit|attack|push)/i,
  // trading bishop for knight
  /\btrade\b.{0,50}\b(bishop|knight)\b/i,
  /\b(bishop|knight)\b.{0,50}\btrade\b/i,
  /\bbishop for\b.{0,20}\bknight\b/i,
  /\bknight for\b.{0,20}\bbishop\b/i,
  /\b(bishop|knight)\s+(pair|is better|is stronger|is worse)/i,
  /\btwo bishops\b/i,
  // retreating / choosing a square
  /\b(retreat|retreats|retreating|back off|step back|where (do|does|to) (i|we|you|it) put)\b/i,
  /\b(good|best|right|wrong|bad) square\b/i,
  /\bdoubl(e|ed|ing)\b.{0,30}\bpawns?\b/i,
  // the Smith-Morra c4 bishop passage the coordinator named
  /\bc4\b.{0,40}\bbishop\b/i,
  /\bbishop\b.{0,40}\bc4\b/i,
];

const hits = [];
for (let i = 0; i < norm.length; i++) {
  const t = norm[i].text;
  const which = TOPIC.map((re, k) => (re.test(t) ? k : -1)).filter((k) => k >= 0);
  if (!which.length) continue;
  // a window of context so the position and the reason are both in view
  const from = Math.max(0, i - 6), to = Math.min(norm.length, i + 7);
  hits.push({
    cue: i, t: norm[i].t, patterns: which,
    window: norm.slice(from, to).map((c) => c.text).join(' '),
  });
}
// merge overlapping windows
const merged = [];
for (const h of hits) {
  const prev = merged[merged.length - 1];
  if (prev && h.cue - prev.lastCue <= 8) { prev.lastCue = h.cue; prev.patterns = [...new Set([...prev.patterns, ...h.patterns])]; continue; }
  merged.push({ firstCue: h.cue, lastCue: h.cue, t: h.t, patterns: h.patterns });
}
for (const m of merged) {
  const from = Math.max(0, m.firstCue - 8), to = Math.min(norm.length, m.lastCue + 10);
  m.text = norm.slice(from, to).map((c) => c.text).join(' ');
  m.cueRange = [from, to];
}

// ---- 4. which cues could not be parsed / still look like artifacts ----
const leftover = norm.filter((c) => /\b(elephant|horse|officer|tower)\b/i.test(c.text)).length;
const moveyProse = norm.filter((c) => /\bpawn (takes|captures)\b/i.test(c.text)).map((c) => c.text);

fs.writeFileSync(OUT, JSON.stringify({
  meta: {
    vtt: VTT, rawCues: cues.length, dedupedCues: deduped.length, chars: full.length,
    substitutionsApplied: SUBS.map(([re, to]) => ({ pattern: String(re), to })),
    leftoverArtifactCues: leftover,
    movePhrasedAsProse: moveyProse.length,
    passages: merged.length,
    generatedAt: new Date().toISOString(),
  },
  moveyProse,
  passages: merged,
}, null, 1));
console.error(`cues raw=${cues.length} deduped=${deduped.length} | passages=${merged.length} | leftover artifacts=${leftover} | move-as-prose=${moveyProse.length}`);
