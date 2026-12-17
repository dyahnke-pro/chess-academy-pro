// A CLAIM'S SHAPE — a research tool only (David 2026-12-17: the build no
// longer depends on Danya; the his-idea gate that read this at every door is
// deleted). `scripts/danya-gold/build-idea-types.ts` still uses it to build
// `danya-idea-types.json` from the fire rows for measurement.

/** A claim's shape: its words with the board's particulars (squares, moves,
 *  pieces, sides, numbers) taken out, so one idea matches on every board. */
export function ideaShape(text: string): string {
  return text
    .toLowerCase()
    .replace(/…/g, ' ')
    .replace(/\b(?:o-o-o|o-o)\b/g, ' m ')
    .replace(/\b[kqrbn]?[a-h]?[1-8]?x?[a-h][1-8](?:=[qrbn])?[+#]?/g, ' m ')
    .replace(/\b(?:king|queen|rook|bishop|knight|pawn|piece|minor|unit)s?\b/g, ' p ')
    .replace(/\b(?:light|dark)-squared\b/g, ' ')
    .replace(/\b(?:your|their|you|they|them|yours|theirs|white|black|white's|black's)\b/g, ' s ')
    .replace(/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b/g, ' n ')
    .replace(/[^a-z ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

