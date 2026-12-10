// ONLY HIS IDEAS ARE SPOKEN (David 2026-12-09 22:48: "I only want Danya's
// ideas spoken. The other facts/computers are only there to help compute what
// he would say."). The list of his idea types is ONE table — the built fire
// rows' computer and claim shape (`scripts/danya-gold/build-idea-types.ts`,
// from every `fires-*.json`), never typed by hand. A fact not on it is still
// computed and still feeds the record and the other computers; it is held as
// `not-his-idea` wherever the coach narrates. Chat answers anything (David
// 22:50) and the Openings tab keeps its own narration (22:52): neither is
// gated here.
import TYPES from '../data/danya-idea-types.json';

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

const SHAPES: Readonly<Record<string, readonly string[]>> = TYPES as Record<string, string[]>;

/** Is this computer's fact one of his idea types: a built fire row of the
 *  same computer whose claim shape the fact's words carry. */
export function isHisIdea(computer: string, text: string): boolean {
  const shapes = SHAPES[computer];
  if (!shapes || shapes.length === 0) return false;
  const t = ` ${ideaShape(text)} `;
  return shapes.some((s) => t.includes(` ${s}`));
}

/** The computers that carry at least one of his idea types. */
export const HIS_COMPUTERS: ReadonlySet<string> = new Set(Object.keys(SHAPES));

const ALL_SHAPES: readonly string[] = [...new Set(Object.values(SHAPES).flat())];

/** A sentence with no computer behind it (a line handed straight to the
 *  voice): is it one of his idea types, whichever computer says it. */
export function isHisIdeaText(sentence: string): boolean {
  const t = ` ${ideaShape(sentence)} `;
  return ALL_SHAPES.some((s) => t.includes(` ${s}`));
}

/** The surfaces that keep their own narration (David 2026-12-09 22:52: the
 *  Openings tab) and the kids' section, which has its own contract (kid-safe
 *  prose, milestone praise). Everything else is gated at the voice. */
export function voiceExemptRoute(pathname: string | null | undefined): boolean {
  const p = pathname ?? '';
  return p.startsWith('/openings') || p.startsWith('/kid');
}
