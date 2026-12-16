/**
 * arrowEngine — the SINGLE authority for board arrows (G0).
 *
 * Arrows are the last surface where the LLM used to decide chess
 * content. They are now ALL computed in code, from one module, so
 * there is one standard — never the LLM picking from/to or color.
 *
 * Two arrow PURPOSES, one path (David 2026-06-10, "all arrows from
 * the same path, no 2 separate standards"):
 *
 *  - VISION (lead-the-eye): walkthrough / plan arrows that direct the
 *    student's eye — "the knight heads to d5", "the bishop eyes f7".
 *    Two deterministic categories, both read straight off the board /
 *    move list, no engine needed (green cue, not an eval verdict):
 *      (a) THREAT     — the most valuable square the moved piece now
 *                       attacks (capture / check / sensitive square).
 *      (b) LOOK-AHEAD — where that SAME piece moves NEXT on the line.
 *    Never the move's own from→to (the board animates that).
 *
 *  - CANDIDATE: arrows for a move the coach SUGGESTS or JUDGES in chat
 *    ("you could play Nf3", "watch the Ng5 threat"). Geometry from
 *    chess.js; COLOR from Stockfish rank (green=#1, blue=#2,
 *    yellow=#3, red=outside top-3 / real eval loss). One multipv
 *    analysis ranks every mentioned candidate at once.
 *
 * Pure utility module: chess.js is passed where a constructor is
 * needed, and the engine is injected as an analyzer callback, so this
 * file has no hard dep on the engine singleton and stays unit-testable.
 */
import { Chess, type Move, type Square } from 'chess.js';
import { ARROW_COLOR, admitArrow, admitArrows, arrowColorName, type ArrowClaim } from './arrowDoor';
import type { BoardArrow } from '../types';

type FromTo = { from: string; to: string };
type ArrowColor = 'green' | 'blue' | 'yellow' | 'red';
/** One ply of a played line: where it moved from/to, whose move, and
 *  the post-move FEN (so threat reads off the resulting position). */
export type LineMove = { from: string; to: string; color: 'w' | 'b'; fen: string };

// ── VISION arrows (deterministic, no engine) ───────────────────────

const SENSITIVE_SQUARES = new Set(['f7', 'f2', 'h7', 'h2', 'g7', 'g2']);
const ARROW_PIECE_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };

/** Flip the side-to-move in a FEN (and clear en-passant) so we can
 *  generate the moves of the side that JUST moved — that reveals what
 *  the piece on its destination square now attacks. Returns null when
 *  the flip would be illegal (e.g. the move was a check, leaving the
 *  opponent's king in check with the mover to move) — the threat is
 *  then self-evident from the SAN's +, and we skip the arrow. */
function withSideToMove(fen: string, color: 'w' | 'b'): string | null {
  const parts = fen.split(' ');
  if (parts.length < 4) return null;
  parts[1] = color;
  parts[3] = '-';
  return parts.join(' ');
}

/** THREAT arrow: the single most valuable square the piece now on
 *  `toSquare` attacks. Null when it threatens nothing concrete. */
function computeThreatArrow(postFen: string, movedColor: 'w' | 'b', toSquare: string): FromTo | null {
  const flipped = withSideToMove(postFen, movedColor);
  if (!flipped) return null;
  const probe = new Chess();
  try {
    probe.load(flipped);
  } catch {
    return null; // illegal flipped position (the move was a check) → skip
  }
  let best: { to: string; score: number } | null = null;
  let moves: Move[];
  try {
    moves = probe.moves({ square: toSquare as Square, verbose: true });
  } catch {
    return null;
  }
  for (const m of moves) {
    let score = 0;
    if (m.isCapture()) score += 10 + (m.captured ? ARROW_PIECE_VALUE[m.captured] ?? 0 : 0);
    if (m.san.includes('+') || m.san.includes('#')) score += 6;
    if (SENSITIVE_SQUARES.has(m.to)) score += 2;
    if (score > 0 && (!best || score > best.score)) best = { to: m.to, score };
  }
  return best ? { from: toSquare, to: best.to } : null;
}

/** LOOK-AHEAD arrow: where the piece now on seq[i].to moves NEXT on
 *  the line (the first later same-colour move departing that square). */
function computeLookAheadArrow(seq: LineMove[], i: number): FromTo | null {
  const square = seq[i].to;
  const color = seq[i].color;
  for (let j = i + 1; j < seq.length; j += 1) {
    if (seq[j].color !== color) continue;
    if (seq[j].from === square) {
      return seq[j].to === square ? null : { from: square, to: seq[j].to };
    }
  }
  return null;
}

/** Per-ply lead-the-eye (VISION) arrows for a played line — threat +
 *  look-ahead, computed from board geometry alone. Max 2 per ply,
 *  deduped. These are green cues (applied by the renderer / caller). */
export function computeLeadEyeArrows(seq: LineMove[]): FromTo[][] {
  return seq.map((mv, i) => {
    const arrows: FromTo[] = [];
    const threat = computeThreatArrow(mv.fen, mv.color, mv.to);
    if (threat) arrows.push(threat);
    const ahead = computeLookAheadArrow(seq, i);
    if (ahead && !arrows.some((a) => a.from === ahead.from && a.to === ahead.to)) {
      arrows.push(ahead);
    }
    return arrows;
  });
}

// ── CANDIDATE arrows (chat — geometry in code, color from Stockfish) ─

/** SAN-token regex — the common move shapes the coach mentions in
 *  prose (pawn/piece moves, captures, promotions, castling).
 *  Relocated from the now-deleted arrowClaimValidator. */
const SAN_TOKEN_RE = /\b(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|[a-h]x?[a-h][1-8](?:=[QRBN])?[+#]?|[a-h][1-8](?:=[QRBN])?[+#]?|O-O(?:-O)?[+#]?)\b(?![a-z])/g;

/** SAN-shaped tokens that are actually descriptive square references
 *  ("the e4 square", "Black's d-file") — not move mentions. */
const NON_MOVE_PHRASE_PRECEDERS = new Set([
  'the', 'a', 'on', 'at', 'square', 'pawn', 'piece', 'file',
  'rank', 'diagonal', 'point', 'about', 'around', 'near',
  // Square-NOUN preceders: a coordinate after one of these names a square
  // the coach is pointing at ("the backward c6 pawn", "the d5 outpost"),
  // not a move — so it's a highlight, never an arrow. Kept in sync with
  // SQUARE_REF_PRECEDERS so the two extractors never fight over a coord.
  'outpost', 'target', 'weak', 'weakness', 'backward', 'isolated',
  'passed', 'break', 'hole', 'controls', 'covers', 'eyes', 'hits',
  // PAST/DIRECTIONAL preceders (David 2026-08-07, "arrows still not
  // accurate"): "from d6 to b4" / "eyeing c5" narrate history or a gaze,
  // not a candidate move — his board grew a red b4→d6 arrow because the
  // prose mentioned the bishop's OLD square and the resolver turn-flipped
  // it into a hypothetical retreat.
  'from', 'to', 'toward', 'towards', 'via', 'eyeing', 'eyed', 'controlling',
  'covering', 'hitting', 'targeting', 'attacking', 'defending', 'guarding',
  // "kicks their knight off c6" names the square the piece LEAVES (Learn walk
  // 2026-10-01: a c7→c6 arrow grew out of it). Same for "onto"/"into"/"past".
  'off', 'onto', 'into', 'past',
]);

/** The direction words of the list above, which precede a piece's move too:
 *  "…Ke7 runs into Ng5+", and a move weighed against another, "gives up two
 *  pawns next to Rxh6" (mirror-key marks 2026-12-16: the better move it was
 *  weighed against went unarrowed). A bare square after them is a square. */
const DIRECTION_PRECEDERS = new Set(['off', 'onto', 'into', 'past', 'to']);

/** Strip `[BOARD: ...]` directives so the SAN scan doesn't match the
 *  coordinates inside an arrow marker (and so we can re-derive arrows
 *  from scratch, discarding any the LLM may have emitted). */
export function stripBoardMarkers(text: string): string {
  return text.replace(/\[BOARD:[^\]]*\]/g, ' ');
}

/** Every SAN-shaped move the coach mentioned in prose, descriptive
 *  square-references filtered out. Markers stripped first. */
export function extractMentionedSans(text: string): string[] {
  return extractMentionedSanSpans(text).map((t) => t.san);
}

/** A bare square after one of these is the square, never a pawn move:
 *  "costs them d3", "guard e5 before the push", "by way of b2", "via c4,
 *  then d2", "Watch c7" (Learn walk 2026-10-01: each drew a pawn arrow). Kept
 *  apart from NON_MOVE_PHRASE_PRECEDERS because these words DO precede real
 *  piece moves ("then Bxf7", "guard it with Nf3"). */
// "fights for d4", "prepares e5" (marks sweep 2026-11-08: a d2→d4 arrow for
// "it fights for d4", and their "…d6: it prepares e5" drew White's e4→e5).
// "takes c5 from their bishop", "sees as far as h3", "only g6 is open" (Review
// marks check 2026-12-16: each drew a pawn arrow; a capture is written dxc5).
const SQUARE_ONLY_PRECEDERS = new Set(['them', 'us', 'you', 'of', 'guard', 'guards', 'then', 'watch', 'reach', 'reaches', 'over', 'behind', 'beside', 'for', 'prepares', 'prepare', 'preparing', 'left', 'takes', 'take', 'as', 'only']);

/** The mentioned SANs with where they sit in the (marker-stripped) text, so a
 *  run of moves can be read as one LINE. Same filtering as
 *  `extractMentionedSans`. */
export function extractMentionedSanSpans(text: string): Array<{ san: string; index: number; end: number; text: string }> {
  const cleaned = stripBoardMarkers(text);
  const out: Array<{ san: string; index: number; end: number; text: string }> = [];
  let match: RegExpExecArray | null;
  SAN_TOKEN_RE.lastIndex = 0;
  while ((match = SAN_TOKEN_RE.exec(cleaned)) !== null) {
    const san = match[0];
    const before = cleaned.slice(Math.max(0, match.index - 16), match.index);
    const precedingWord = before.trim().split(/\s+/).pop()?.toLowerCase() ?? '';
    // "into"/"onto"/"off"/"past" name a square only when a bare square follows:
    // "…Ke7 runs into Ng5+" names the knight's move (Review marks with the
    // mirror key 2026-12-16: the discovered check that punishes …Ke7 went unarrowed).
    if (NON_MOVE_PHRASE_PRECEDERS.has(precedingWord) && (/^[a-h][1-8]$/.test(san) || !DIRECTION_PRECEDERS.has(precedingWord))) continue;
    // A square in a LIST of squares ("hitting d4 and e5", "d4, e5") is a
    // square too (Learn walk 2026-10-01: an e7→e5 arrow off "and e5").
    if (/^[a-h][1-8]$/.test(san)) {
      // …but "then a3 takes b4 from their bishop" is a plan's next pawn move: a
      // bare square after "then" that does something is a move, a stop on a
      // route ("via c4, then d2") is not (mirror-key marks 2026-12-16).
      const acts = precedingWord === 'then' && /^\s+(?:takes|hits|attacks|kicks|gains|opens|wins|threatens|stops|frees|chases|undermines|challenges)\b/.test(cleaned.slice(match.index + san.length, match.index + san.length + 16));
      if (!acts && SQUARE_ONLY_PRECEDERS.has(precedingWord.replace(/[,;:]$/, ''))) continue;
      const words = cleaned.slice(Math.max(0, match.index - 24), match.index).trim().split(/\s+/);
      const w1 = (words[words.length - 1] ?? '').toLowerCase();
      const w2 = words[words.length - 2] ?? '';
      if (/^[a-h][1-8],$/.test(w1) || ((w1 === 'and' || w1 === 'or') && /^[a-h][1-8],?$/.test(w2))) continue;
      // …and a square that is the SUBJECT of a sentence ("c5 is a hole in their
      // camp") names the square, never the pawn move (Learn walk 2026-10-01: a
      // c6→c5 arrow grew out of it).
      // A move judged as a MOVE stays one: "f6 was stronger", "e5 is the best
      // move", "d4 was the better move" (human voice 2026-11-08 — the better
      // move leads its own sentence, and a pawn move lost its arrow).
      const after = cleaned.slice(match.index + san.length, match.index + san.length + 40);
      // …and opening theory names moves the same way: "…c5 is the main
      // move", "Nf3 is a known mistake" (2026-11-12: lit as a square).
      const judgedMove = /^\s+(?:is|was|isn't)\s+(?:stronger|better|cleaner|best|the\s+(?:better|best|only|right|stronger|main|usual)\s+move|the\s+move|the\s+one|one\s+of\s+the\s+main\s+moves|a\s+known\s+(?:mistake|trap))\b/.test(after);
      if (!judgedMove && /^\s+(?:is|are|was|were|stays|remains)\b/.test(after)) continue;
      // …and the first of two squares that are the subject together ("a6 and
      // c6 are light-square holes" drew an a7→a6 arrow, mirror-key marks 2026-12-16).
      if (/^,?\s+(?:and|or)\s+[a-h][1-8]\s+(?:are|were)\b/.test(after)) continue;
    }
    out.push({ san, index: match.index, end: match.index + san.length, text: cleaned });
  }
  return out;
}

/** THE SQUARES A SENTENCE NAMES THAT ARE NOT MOVES — the marks the board
 *  lights while it is said (David 2026-11-05: "If a single square is being
 *  named it must also be highlighted"). A move token is the arrows' job; a bare
 *  square that is no legal pawn move on either board is a square. The words
 *  are computed (G0), so this lights exactly what was said — a MARK, never a
 *  fact's squares: subsumption reads the computers' own squares only. */
export function squaresNamedNotMoves(text: string, boards: readonly string[]): string[] {
  const legalOn = (san: string): boolean => boards.some((f) => {
    try { return !!new Chess(f).move(san.replace(/^…/, '')); } catch { return false; }
  });
  // PER SENTENCE: a square that is a move's square in one sentence is still a
  // square named in another ("Your d5 attacks their pawn on e4" … "after
  // …dxe4 you win a pawn" left e4 unlit, 2026-11-12).
  const out = new Set<string>();
  for (const sentence of text.split(/(?<=[.!?])\s+/)) {
    const moveSquares = new Set(
      extractMentionedSanSpans(sentence)
        .filter((sp) => !/^[a-h][1-8]$/.test(sp.san) || legalOn(sp.san))
        .flatMap((sp) => sp.san.match(/[a-h][1-8]/g) ?? []),
    );
    for (const q of stripBoardMarkers(sentence).match(/\b[a-h][1-8]\b/g) ?? []) if (!moveSquares.has(q)) out.add(q);
  }
  return [...out];
}

/** SANs the text rules out: the one a move STOPS / prevents / takes away, a
 *  "Why not X?", and an "X didn't work" / "X doesn't work". */
export function ruledOutSans(text: string): Set<string> {
  const out = new Set<string>();
  const SAN = String.raw`(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?`;
  const before = new RegExp(String.raw`\b(?:stops|stop|prevents|prevent|takes away|rules out|why not)\s+(?:your\s+|their\s+|my\s+)?…?(${SAN})`, 'gi');
  const after = new RegExp(String.raw`…?(${SAN})\s+(?:didn't|doesn't|does not|did not|no longer)\s+work`, 'g');
  // "it takes Rxe5 away" and a move the line calls a mistake: said, never arrowed.
  const away = new RegExp(String.raw`\btakes\s+(?:your\s+|their\s+)?…?(${SAN})\s+away`, 'gi');
  const bad = new RegExp(String.raw`…?(${SAN})\s+(?:was|is)\s+(?:a|an)\s+(?:known\s+)?(?:mistake|blunder|inaccuracy|trap)`, 'g');
  // …and the move club players walk into, named as a known mistake or trap
  // (Review's `knownSlip`: "A known mistake here: f6", "Club players go wrong
  // with f6"): the slip is said so it is avoided, never drawn as a move to play.
  const clubSlip = new RegExp(String.raw`(?:known (?:mistake|trap) here:|go wrong with)\s+…?(${SAN})`, 'g');
  // "it stops the mate with Qxg7" names the move it stops after its purpose.
  const stopsWith = new RegExp(String.raw`\b(?:stops|prevents)\s+the\s+(?:mate|check|fork|pin|skewer|capture|threat)\s+(?:with|on)\s+…?(${SAN})`, 'gi');
  for (const re of [before, after, away, bad, clubSlip, stopsWith]) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) out.add(m[1]);
  }
  // "Take back your c3 and their …d6 and this is the Old Sicilian": the moves
  // undone to reach another opening are said, never drawn.
  const undone = /\btake back\s+([^.]*?)\s+and this (?:is|would be)\b/gi;
  let u: RegExpExecArray | null;
  const tokU = new RegExp(SAN, 'g');
  while ((u = undone.exec(text)) !== null) for (const t of u[1].match(tokU) ?? []) out.add(t);
  // …and the WHOLE refuted line after it: "h4 didn't work: h4, hxg5 and hxg5 —
  // you come out behind" (Learn walk 2026-10-01, game 2 ply 39: Nc5 was drawn
  // green and …Nf4 red out of a line the sentence says fails).
  // "Rc8? Then Bc2, c5, dxc5 … — you come out behind" (walk oct1b, game 3
  // ply 30): the questioned candidate and its refutation are a failing line too.
  const asked = new RegExp(String.raw`(${SAN})\?\s+Then\s+([^—.]*)`, 'g');
  let q: RegExpExecArray | null;
  const tok0 = new RegExp(SAN, 'g');
  while ((q = asked.exec(text)) !== null) {
    out.add(q[1]);
    for (const t of q[2].match(tok0) ?? []) out.add(t);
  }
  // The line after the colon is the refuted line only when it restates the
  // move that fails ("h4 didn't work: h4, hxg5 …"). "…Kh7 looked natural, but
  // it doesn't work: you play Rg5+ …" is the REFUTATION — the line that
  // punishes the try, arrowed ply by ply (G6; Review marks with the mirror key
  // 2026-12-16: the mate after …Kh7 was ruled out and its line read as unsaid).
  const line = new RegExp(String.raw`(?:…?(${SAN})\s+)?(?:didn't|doesn't|does not|did not|no longer)\s+work:\s*([^—.]*)`, 'g');
  let l: RegExpExecArray | null;
  const tok = new RegExp(SAN, 'g');
  const bareTok = (x: string): string => x.replace(/^…/, '').replace(/[+#]+$/, '');
  while ((l = line.exec(text)) !== null) {
    const toks = (l[2] ?? '').match(tok) ?? [];
    if (!l[1] || !toks.length || bareTok(toks[0] ?? '') !== bareTok(l[1])) continue;
    for (const t of toks) out.add(t);
  }
  // ONE spelling: the mention reader hands moves over without their check or
  // mate sign ("stops Rf7+" is mentioned as Rf7), so a ruled-out move must be
  // keyed the same way or it is never matched — and is drawn as a move to play.
  return new Set([...out].map((x) => x.replace(/[+#]+$/, '')));
}
/** The SANs a line may ARROW: every mentioned move except the ones it rules
 *  out (a move it stops, a "Why not X?", a line that "didn't work", an
 *  "X? Then …" refutation). One rule for every surface — Learn, chat, the
 *  live coach, Middlegame Practice (Learn walk 2026-10-01: the rule lived in
 *  Learn only, so chat still arrowed a refuted candidate). */
export function extractArrowableSans(text: string): string[] {
  const out = ruledOutSans(text);
  return extractMentionedSans(text).filter((s) => !out.has(s));
}

/** Resolve a SAN to its from→to squares, trying the running position,
 *  then the original FEN, then turn-flipped variants (the coach often
 *  cites hypothetical / opponent / branch moves that aren't legal for
 *  the side to move). Mirrors the old synthesizeMissingArrows retry. */
export function resolveSanToArrow(san: string, fens: string[]): FromTo | null {
  for (const fen of fens) {
    for (const f of [fen, toggleTurn(fen)]) {
      try {
        const probe = new Chess(f);
        const mv = probe.move(san, { strict: false });
        if (mv) return { from: mv.from, to: mv.to };
      } catch {
        /* try next */
      }
    }
  }
  return null;
}

function toggleTurn(fen: string): string {
  const parts = fen.split(' ');
  if (parts.length < 2) return fen;
  parts[1] = parts[1] === 'w' ? 'b' : 'w';
  return parts.join(' ');
}

/** Resolve a SAN ONLY when it is a forcing move (capture or check) from
 *  `fen` or its turn-flip. Quiet resolutions return null — used by the
 *  red THREAT arrow pass, where a non-forcing mention is by definition
 *  not a threat worth an arrow. */
function resolveForcingMove(san: string, fen: string): FromTo | null {
  for (const f of [fen, toggleTurn(fen)]) {
    try {
      const probe = new Chess(f);
      const mv = probe.move(san, { strict: false });
      if (mv && (mv.isCapture() || mv.san.includes('+') || mv.san.includes('#'))) {
        return { from: mv.from, to: mv.to };
      }
    } catch {
      /* try next */
    }
  }
  return null;
}

/** A move the engine ranked at this position. */
export interface RankedCandidate {
  from: string;
  to: string;
  rank: number; // 1-based multipv rank
}

/** Engine analyzer injected by the caller (adapts the stockfish
 *  singleton). Returns the top moves at `fen`, ranked. */
type MultipvAnalyzer = (fen: string) => Promise<RankedCandidate[]>;

/** Color a candidate by its engine rank — GREEN and YELLOW ONLY (David
 *  2026-07-06). Green = the engine's #1 (the move being suggested); yellow =
 *  a real secondary candidate (#2/#3). A move OUTSIDE the top 3 returns
 *  null: it is NOT drawn at all. We never put a red arrow on a mistake — an
 *  arrow on a bad move reads as the coach telling the student to play it.
 *  Green must populate whenever a suggestion is made; the best move always
 *  ranks #1, so it always lands green. */
export function colorForRank(rank: number | null): ArrowColor | null {
  if (rank === 1) return 'green';
  if (rank === 2 || rank === 3) return 'yellow';
  return null; // off-top-3 (mistake/threat) — draw nothing
}

/** Inject CANDIDATE arrows for every move the coach mentioned: strip
 *  any LLM-emitted markers, extract SANs, resolve geometry in code,
 *  color by one multipv analysis, append `[BOARD: arrow:from-to:color]`
 *  markers. The LLM never picks geometry or color.
 *
 *  `fen` is the position the prose describes. `analyze` ranks the
 *  position's top moves (one engine call). Returns the text with
 *  code-derived markers and the list injected. */
export async function injectCandidateArrows(
  text: string,
  fen: string,
  analyze: MultipvAnalyzer,
  opts?: { excludeSan?: string; spokenText?: string; endorsedSans?: readonly string[] },
): Promise<{ text: string; injected: { san: string; color: ArrowColor }[] }> {
  // Strip any pre-existing markers (we re-derive every arrow) but
  // preserve newlines — only collapse the double-spaces a stripped
  // inline marker leaves behind.
  const base = stripBoardMarkers(text).replace(/ {2,}/g, ' ').trim();
  const sans = Array.from(new Set(extractArrowableSans(text)));
  if (sans.length === 0) return { text: base, injected: [] };

  // The just-played move is ALREADY on the board — don't arrow it (David
  // 2026-07-13: "we don't need to arrow a move that was already played"). We
  // exclude by RESOLVED GEOMETRY, not the SAN string, so a differently-spelled
  // but same-squares mention is still dropped.
  const excludeArrow = opts?.excludeSan ? resolveSanToArrow(opts.excludeSan, [fen]) : null;
  const excludeKey = excludeArrow ? `${excludeArrow.from}-${excludeArrow.to}` : null;

  let ranked: RankedCandidate[] = [];
  try {
    ranked = await analyze(fen);
  } catch {
    ranked = [];
  }
  const rankOf = (a: FromTo): number | null => {
    const hit = ranked.find((r) => r.from === a.from && r.to === a.to);
    return hit ? hit.rank : null;
  };

  const resolved: { san: string; from: string; to: string; rank: number | null }[] = [];
  const seen = new Set<string>();
  for (const san of sans) {
    const arrow = resolveSanToArrow(san, [fen]);
    if (!arrow) continue;
    const key = `${arrow.from}-${arrow.to}`;
    if (key === excludeKey) continue; // the move already on the board — skip
    if (seen.has(key)) continue;
    seen.add(key);
    resolved.push({ san, from: arrow.from, to: arrow.to, rank: rankOf(arrow) });
  }
  // Cap + prioritize: a teaching answer that names many moves must NOT
  // flood the board with arrows ("arrows all over the place", David
  // 2026-06-16). Keep the few that matter — engine-ranked candidates
  // first (the real best moves), then the rest — hard-capped. The
  // masterclass standard: one well-anchored arrow beats a paragraph.
  resolved.sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
  // DROP any move that isn't a real suggestion (green/yellow). A mistake the
  // coach names in prose gets NO arrow — we don't point at a bad move
  // (David 2026-07-06). Filter BEFORE the cap so the drawable candidates
  // aren't crowded out by dropped ones.
  // A move a COMPUTED answer recommends (typed, never read off the prose) is
  // a real suggestion even off the engine's top 3 — "bring the knight out with
  // Nc3" must point at c3 (walk 5: the recommended move had no arrow).
  const endorsed = new Set((opts?.endorsedSans ?? []).map((s) => {
    const a = resolveSanToArrow(s, [fen]);
    return a ? `${a.from}-${a.to}` : '';
  }));
  const drawable = resolved
    .map((r) => ({ ...r, color: colorForRank(r.rank) ?? (endorsed.has(`${r.from}-${r.to}`) ? 'yellow' as ArrowColor : null) }))
    .filter((r): r is typeof r & { color: ArrowColor } => r.color !== null);
  const capped = drawable.slice(0, MAX_CANDIDATE_ARROWS);

  // THREAT arrows (David 2026-07-13): a move the coach CALLS OUT LOUD (present
  // in `spokenText`) that is NOT one of its own top-3 suggestions is a THREAT —
  // the opponent's danger, not a move for the student to play. Draw it RED so
  // it reads as a warning, never a recommendation (this is the one sanctioned
  // exception to the green/yellow-only rule: red on a THREAT ≠ red on the
  // student's own mistake-move). Sourced ONLY from the spoken text, so a threat
  // merely written in the chat bubble — not said aloud — gets no arrow.
  const drawnKeys = new Set(capped.map((r) => `${r.from}-${r.to}`));
  const threats: { san: string; from: string; to: string; color: ArrowColor }[] = [];
  if (opts?.spokenText) {
    for (const san of Array.from(new Set(extractMentionedSans(opts.spokenText)))) {
      // A red arrow must depict a FORCING move — a capture or a check
      // (David 2026-08-07: his board carried red arrows on quiet pawn
      // pushes d4/d5 and a hypothetical bishop RETREAT to d6, all
      // resolved from past-tense / positional mentions via the
      // turn-flip retry). A mention that resolves only to a quiet move
      // is not a threat; it gets no arrow at all.
      const forcing = resolveForcingMove(san, fen);
      if (!forcing) continue;
      const key = `${forcing.from}-${forcing.to}`;
      if (key === excludeKey || drawnKeys.has(key)) continue; // played move / already drawn
      const rank = rankOf(forcing);
      if (rank === 1 || rank === 2 || rank === 3) continue; // a suggestion, not a threat
      drawnKeys.add(key);
      threats.push({ san, from: forcing.from, to: forcing.to, color: 'red' });
    }
  }

  // Suggestions first (they're the point), then spoken threats fill the rest.
  const finalArrows = [
    ...capped.map((r) => ({ san: r.san, from: r.from, to: r.to, color: r.color, rank: r.rank })),
    ...threats.map((t) => ({ ...t, rank: null as number | null })),
  ].slice(0, MAX_CANDIDATE_ARROWS);
  // THROUGH THE DOOR (`arrowDoor`): a suggestion is the engine's own ranked move
  // for the side to move; a threat must be THEIRS, legal now and winning
  // something now (the chat once drew "Qxd3" red — the punishment of a move the
  // student had not played). The marker carries the door's colour.
  const studentColor: 'white' | 'black' = fen.split(' ')[1] === 'b' ? 'black' : 'white';
  const markers: string[] = [];
  const injected: { san: string; color: ArrowColor }[] = [];
  for (const { san, from, to, color, rank } of finalArrows) {
    const admitted = admitArrow(
      color === 'red'
        ? { from, to, role: 'threat', source: 'arrowEngine.threat' }
        : { from, to, role: 'play', rank, vouchedBy: 'engine', source: 'arrowEngine.candidate' },
      { fen, studentColor },
    );
    if (!admitted) continue;
    markers.push(`[BOARD: arrow:${from}-${to}:${arrowColorName(admitted.color)}]`);
    injected.push({ san, color });
  }
  if (markers.length === 0) return { text: base, injected: [] };
  return { text: `${base} ${markers.join(' ')}`, injected };
}

/** Hard cap on arrows rendered for one coach answer. More than a few and
 *  the board stops leading the eye and starts hiding it. */
export const MAX_CANDIDATE_ARROWS = 3;
/** Hard cap on highlights rendered for one coach answer (same reasoning). */
export const MAX_CANDIDATE_HIGHLIGHTS = 3;

/** Words that mark a following coordinate as a SQUARE the coach is
 *  pointing at (an outpost, a target, a pawn) rather than part of a move.
 *  The mirror of the arrow extractor: a coordinate after one of these is a
 *  HIGHLIGHT, never an arrow. */
const SQUARE_REF_PRECEDERS = new Set([
  'the', 'a', 'on', 'at', 'to', 'square', 'outpost', 'pawn', 'piece',
  'target', 'weak', 'weakness', 'backward', 'isolated', 'passed', 'break',
  'file', 'rank', 'diagonal', 'hole', 'controls', 'covers', 'eyes', 'hits',
]);
const SQUARE_TOKEN_RE = /\b([a-h][1-8])\b/g;

/** Every board SQUARE the coach explicitly pointed at in prose ("the d5
 *  outpost", "the backward c6-pawn") — markers stripped first, and any
 *  coordinate that belongs to a named MOVE (those become arrows) excluded.
 *  This is the highlight twin of `extractMentionedSans` (G0: highlights are
 *  code-derived from the squares the LLM names, never LLM-drawn markup). */
export function extractMentionedSquares(text: string): string[] {
  const cleaned = stripBoardMarkers(text);
  const moveSquares = new Set<string>();
  for (const san of extractMentionedSans(text)) {
    let mm: RegExpExecArray | null;
    const re = /([a-h][1-8])/g;
    while ((mm = re.exec(san)) !== null) moveSquares.add(mm[1]);
  }
  const out: string[] = [];
  let match: RegExpExecArray | null;
  SQUARE_TOKEN_RE.lastIndex = 0;
  while ((match = SQUARE_TOKEN_RE.exec(cleaned)) !== null) {
    const sq = match[1];
    if (moveSquares.has(sq)) continue;
    const before = cleaned.slice(Math.max(0, match.index - 20), match.index);
    const precedingWord = (before.trim().split(/\s+/).pop() ?? '')
      .toLowerCase()
      .replace(/[^a-z]/g, '');
    if (!SQUARE_REF_PRECEDERS.has(precedingWord)) continue;
    if (!out.includes(sq)) out.push(sq);
  }
  return out;
}

/** Code-derived HIGHLIGHT markers for the squares the coach named in prose.
 *  Capped + deduped. Yellow (the "key square you're calling out" cue) —
 *  the one grounded default, since color-intent (target vs outpost) isn't
 *  recoverable without the LLM deciding, and the LLM no longer decides. */
export function injectCandidateHighlights(text: string): { markers: string[]; squares: string[] } {
  const squares = extractMentionedSquares(text).slice(0, MAX_CANDIDATE_HIGHLIGHTS);
  if (squares.length === 0) return { markers: [], squares: [] };
  return { markers: [keySquareHighlightMarker(squares)], squares };
}

/** THE one builder of a code-authored `[BOARD: highlight:…]` marker. Every
 *  computed highlight (the on-demand read's key squares, the prose-named
 *  squares above) is rendered through this so the marker grammar has a
 *  single source; nothing else in `src/` spells the marker by hand. */
export function keySquareHighlightMarker(squares: readonly string[]): string {
  return `[BOARD: highlight:${squares.map((s) => `${s}:yellow`).join(',')}]`;
}

/** Board colours for a spoken puzzle line's arrows. */
/** The door's own colours — a spoken line is drawn by the one arrow door. */
export const LINE_ARROW_GOOD = ARROW_COLOR.mine;
export const LINE_ARROW_THREAT = ARROW_COLOR.theirs;

/**
 * EVERY MOVE A PUZZLE SAYS, ON THE BOARD (David 2026-10-02: "Make sure all
 * stated moves have arrows"). Walks the SANs a spoken line names IN ORDER
 * through the real position — "b5? Then Qc6, forking…" resolves Qc6 on the
 * board AFTER b5 — so a follow-up move lands on its true squares, never on a
 * turn-flipped guess (the source of the stray red arrows of 2026-08-07).
 *
 * Colour is the seat plus the line's verdict (David, same day):
 *  - the student's move in a line about a MISTAKE gets NO arrow — an arrow on
 *    a bad move reads as "play this";
 *  - the opponent's move is RED — it punishes, or it threatens;
 *  - the student's move in a good line is GREEN.
 * A move already on the board (`exclude`) keeps its highlight and no arrow.
 * A SAN that will not play legally along the chain is skipped, never guessed.
 */
export function spokenLineArrows(
  text: string,
  fen: string,
  opts: { studentColor: 'w' | 'b'; studentMovesAreBad?: boolean; exclude?: readonly FromTo[] },
): BoardArrow[] {
  const sans = lineMoveSans(text);
  if (sans.length === 0) return [];
  const skip = new Set((opts.exclude ?? []).map((e) => `${e.from}-${e.to}`));
  // Each ply as a `line` claim on the board BEFORE it — the one arrow door
  // colours it by whose piece it is (green yours, red theirs).
  const claims: ArrowClaim[] = [];
  let running: Chess;
  try { running = new Chess(fen); } catch { return []; }
  for (const san of sans) {
    const before = running.fen();
    let mv: ReturnType<Chess['move']> | null = null;
    const mover = running.turn();
    try { mv = running.move(san, { strict: false }); } catch { mv = null; }
    if (!mv) continue;
    const key = `${mv.from}-${mv.to}`;
    if (skip.has(key)) continue;
    skip.add(key);
    if (mover === opts.studentColor && opts.studentMovesAreBad) continue;
    claims.push({ from: mv.from, to: mv.to, role: 'line', fen: before, source: 'arrowEngine.spokenLine' });
  }
  return admitArrows(claims, { fen, studentColor: opts.studentColor === 'w' ? 'white' : 'black' }).arrows;
}

/** Words after which a bare coordinate is a pawn MOVE, not a square. */
const PAWN_MOVE_VERBS = new Set([
  'then', 'play', 'plays', 'played', 'playing', 'answer', 'answers', 'answered',
  'reply', 'replies', 'push', 'pushes', 'pushing', 'meet', 'meets',
]);

/** The moves a line names, in order. A bare coordinate ("c4") is a pawn move
 *  only where the prose plays it — sentence-initial, or marked "c4?" / "c4!" —
 *  never inside a list of squares ("eyeing d5, c4 and f5"). */
function lineMoveSans(text: string): string[] {
  const cleaned = stripBoardMarkers(text);
  const out: string[] = [];
  const re = new RegExp(SAN_TOKEN_RE.source, 'g');
  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    const san = m[0];
    const before = cleaned.slice(0, m.index);
    const precedingWord = before.trim().split(/\s+/).pop()?.toLowerCase().replace(/[^a-z']/g, '') ?? '';
    if (NON_MOVE_PHRASE_PRECEDERS.has(precedingWord)) continue;
    if (/^[a-h][1-8]$/.test(san)) {
      const after = cleaned.charAt(m.index + san.length);
      const sentenceStart = /(^|[.!?]\s*|—\s*)$/.test(before);
      const played = PAWN_MOVE_VERBS.has(precedingWord);
      if (after !== '?' && after !== '!' && !sentenceStart && !played) continue;
    }
    out.push(san);
  }
  return out;
}
