/**
 * THE ROBOTIC PATTERNS — one list, read by the counter (`robotic-count.mjs`)
 * and the gate (`src/test/humanVoice.gate.test.ts`). Each is something a
 * coach at the board does not say (David 2026-11-08, reading the threat
 * answer: "I like your wording better than the robotic wording of the app"):
 *
 *  - dash-chain     two or more " — " in one sentence: clauses bolted on;
 *  - move-chain     "you play …, they answer …, you play …" four times or
 *                   more in a sentence: a line read out like a score sheet;
 *  - square-repeat  a square named more often than a person naming it would
 *                   (see `SQUARE_*` below) — never a flat count per line;
 *  - long-sentence  more than 32 words in one sentence;
 *  - eyeing         "eyeing": a machine's word for "attacks";
 *  - stock-opener   "Beyond that", "Anything else, like …": template seams;
 *  - engine-talk    "the engine's …": the coach hiding behind its tool;
 *  - semicolon      a semicolon read aloud.
 *
 * A bracketed lane tag ("[timing] …") is a row label, never spoken.
 */
export const MARKS = ['dash-chain', 'move-chain', 'square-repeat', 'long-sentence', 'eyeing', 'stock-opener', 'engine-talk', 'semicolon'];

// A sentence starts on a capital, an ellipsis, a quote — or a pawn move ("g3
// was stronger", "e5 sidesteps …"): without the last, a line's next sentence
// was glued to the one before it and read as one 37-word sentence.
const sentences = (text) => text.split(/(?<=[.!?])\s+(?=[A-Z…"]|[a-h](?:x[a-h])?[1-8]\b)/).filter((s) => s.trim());

/** The marks in one spoken line, each with the bit that tripped it. */
export function roboticMarks(raw) {
  const text = raw.replace(/\[[a-z][a-z-]*\]\s*/g, '').trim();
  const out = [];
  for (const s of sentences(text)) {
    if ((s.match(/ — /g) ?? []).length >= 2) out.push({ mark: 'dash-chain', hit: s.slice(0, 90) });
    if ((s.match(/\b(?:you|they) (?:play|answer|castle)\b/g) ?? []).length >= 4) out.push({ mark: 'move-chain', hit: s.slice(0, 90) });
    const words = s.split(/\s+/).filter(Boolean).length;
    if (words > 32) out.push({ mark: 'long-sentence', hit: `${words} words: ${s.slice(0, 70)}` });
    if (s.includes(';')) out.push({ mark: 'semicolon', hit: s.slice(Math.max(0, s.indexOf(';') - 40), s.indexOf(';') + 30) });
  }
  // 🔴 A SQUARE IS NAMED AS OFTEN AS A PERSON NAMES IT (David 2026-12-04:
  // "Mirror how ppl talk").
  //
  // This was `n >= 3` per line, from voice rule 3 ("the full name once, then
  // 'it' / 'the knight' — never the same square three times in one line"),
  // which is DELETED rather than annotated (the Lake Butler rule): it was
  // written when a turn was a few sentences, and it punished the deep dive
  // David asked Review to be. All 26 marks it was firing on were read in full
  // and ZERO were three mentions in one sentence; 21 of 26 spread them over
  // three sentences or more.
  //
  // MEASURED against a person actually talking at a board — 4,335 notes of the
  // voiced corpus with a square and 15+ words:
  //
  //                      his short notes   60+ words   100+ words
  //   one square 3+×          4.0%           28.4%        55.4%
  //   one square 4+×          1.3%           12.3%        31.7%
  //   3+ in ONE sentence       —               —           1.0%
  //
  // So in a turn as long as ours a MAJORITY of his notes name one square three
  // times or more. What he almost never does is cram it into one breath.
  //
  // THE RULE IS A LENGTH-SCALED COUNT, NOT A DENSITY. A density was tried
  // first and is wrong for short text by construction: a pair in a 29-word
  // note (his median) is already 6.9/100w, so HALF his notes sit above any bar
  // a long turn could live with. A count read off the table above, at about his
  // p90 for each length, says the same thing without that artefact — plus the
  // one-sentence case as an absolute.
  //
  // NB these counts cannot tell a square NAME from a pawn move's SAN ("e5 is a
  // pawn break" / "your pawn on e5"), and neither can a listener — both are
  // "e5" out loud, so counting them together is right.
  const SQUARE_IN_ONE_SENTENCE = 3;  // he does this in 1.0% of notes, at any length
  /** How many times a person naming this square would name it, by turn length
   *  (his p90: 3+ is 4% of his short notes, 4+ is 12% of his 60+ word ones,
   *  5+ is 14% of his 100+ word ones). */
  const squareBudget = (words) => (words >= 150 ? 5 : words >= 100 ? 4 : words >= 60 ? 3 : 2);
  const squares = text.match(/\b[a-h][1-8]\b/g) ?? [];
  const counts = {};
  for (const sq of squares) counts[sq] = (counts[sq] ?? 0) + 1;
  const totalWords = text.split(/\s+/).filter(Boolean).length;
  const budget = squareBudget(totalWords);
  const ss = sentences(text);
  for (const [sq, n] of Object.entries(counts)) {
    if (n < 2) continue;
    const inOne = Math.max(0, ...ss.map((s) => (s.match(new RegExp(`\\b${sq}\\b`, 'g')) ?? []).length));
    if (inOne >= SQUARE_IN_ONE_SENTENCE) { out.push({ mark: 'square-repeat', hit: `${sq} ×${inOne} in one sentence` }); continue; }
    if (n > budget) out.push({ mark: 'square-repeat', hit: `${sq} ×${n} in ${totalWords} words (budget ${budget})` });
  }
  const eye = /\beyeing\b/i.exec(text);
  if (eye) out.push({ mark: 'eyeing', hit: text.slice(Math.max(0, eye.index - 30), eye.index + 40) });
  const open = /\b(?:Beyond that|Anything else, like)\b/.exec(text);
  if (open) out.push({ mark: 'stock-opener', hit: text.slice(open.index, open.index + 60) });
  const eng = /\bthe engine(?:'s)?\b/i.exec(text);
  if (eng) out.push({ mark: 'engine-talk', hit: text.slice(Math.max(0, eng.index - 20), eng.index + 50) });
  return out;
}

/** A spoken line shown as a sample: whole sentences up to `max` characters,
 *  and a "[…]" marker whenever the line goes on — a sample cut mid-sentence
 *  ("…Bxh7+? Then") reads as a producer that truncated the line. */
export function sampleOf(text, max = 220) {
  if (text.length <= max) return text;
  const sentences = text.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) ?? [text];
  let out = '';
  for (const s of sentences) {
    if ((out + s).trimEnd().length > max) break;
    out += s;
  }
  out = out.trimEnd();
  if (!out) out = text.slice(0, max).replace(/\s+\S*$/, '');
  return `${out} […]`;
}
