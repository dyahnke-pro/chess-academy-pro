// THE CONCEPT NAMES (fix C/E, docs/danya-build/PLAN-WHY-DECIDER.md): ONE table
// that names every idea a why can rest on, in FIXED words. The same concept is
// always said the same way, so the student learns its name; rotation
// (`rotateStem`) only ever varies the words AROUND it.
//
// Built from the two vocabularies the app already teaches: the tactic motifs
// (`tacticMotifs.MOTIFS`, their spoken `word`) and the fundamentals
// (`fundamentalsCatalog.FUNDAMENTAL_LABEL`), plus the handful of board ideas a
// line difference can show that neither list names (losing the exchange, the
// bishop pair, king safety). PURE: data only.
import { MOTIFS, MOTIF_OF_TACTIC, type MotifId } from '../data/tacticMotifs';
import { FUNDAMENTAL_LABEL } from './fundamentalsCatalog';
import type { FundamentalId } from './principleAttribution';
import type { MistakeCauseKind } from './mistakeCause';
import type { TacticType } from '../types';

/** The pieces a material concept can name (never the king). */
export type MaterialPiece = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen';
/** WHAT WAS ACTUALLY LOST OR MISSED, by piece (fix C, the concept names were
 *  too coarse: "a free piece" for a queen and for a missed queen win alike).
 *  `hanging-*`: your piece, unguarded, taken; `free-*`: theirs, unguarded, there
 *  to take; `winning-*`: theirs, guarded, won all the same. */
export type MaterialConceptId = `hanging-${MaterialPiece}` | `free-${MaterialPiece}` | `winning-${MaterialPiece}`;
/** The board ideas a line difference shows that no motif or fundamental names. */
export type BoardConceptId = 'losing-exchange' | 'bishop-pair' | 'king-safety' | 'their-threat' | 'counting' | 'stalemate' | 'passed-pawn' | 'tempo' | MaterialConceptId;

export type ConceptId = `motif:${MotifId}` | `fundamental:${FundamentalId}` | `board:${BoardConceptId}`;

const MATERIAL_PIECES: readonly MaterialPiece[] = ['pawn', 'knight', 'bishop', 'rook', 'queen'];
const art = (w: string): string => (/^[aeiou]/.test(w) ? 'an' : 'a');
/** One fixed name per concept and piece ("a hanging rook", "a free queen").
 *  A pawn left en prise is "a loose pawn": "hanging pawns" is a structure. */
const MATERIAL_NAME = Object.fromEntries(MATERIAL_PIECES.flatMap((p) => [
  [`hanging-${p}`, p === 'pawn' ? 'a loose pawn' : `a hanging ${p}`],
  [`free-${p}`, `a free ${p}`],
  [`winning-${p}`, `winning ${art(p)} ${p}`],
])) as Record<MaterialConceptId, string>;

/** The fixed words of the board ideas: a noun phrase, said mid-sentence. */
const BOARD_CONCEPT_NAME: Readonly<Record<BoardConceptId, string>> = {
  ...MATERIAL_NAME,
  'losing-exchange': 'losing the exchange',
  'bishop-pair': 'the bishop pair',
  'king-safety': 'king safety',
  'their-threat': 'answering their threat',
  counting: 'counting attackers and defenders',
  stalemate: 'stalemate',
  'passed-pawn': 'the passed pawn',
  tempo: 'tempo',
};

/** THE ONE NAME OF A CONCEPT. Never rotated. */
export function conceptName(id: ConceptId): string {
  const [kind, key] = id.split(':') as [string, string];
  if (kind === 'motif') return MOTIFS[key as MotifId].word;
  if (kind === 'fundamental') return FUNDAMENTAL_LABEL[key as FundamentalId].toLowerCase();
  return BOARD_CONCEPT_NAME[key as BoardConceptId];
}

/** The motif a tactic classifier name files under, as a concept (or null). */
export function conceptOfTactic(t: TacticType | null): ConceptId | null {
  const m = t ? MOTIF_OF_TACTIC[t] : null;
  return m ? `motif:${m}` : null;
}

/** THE CONCEPT OF A MISTAKE CAUSE. A `Record` over the cause union, so a new
 *  cause fails to compile until someone names its concept. `null` = the cause
 *  names no one idea (the why records `no-concept`, never a guessed name). */
export const CAUSE_CONCEPT: Readonly<Record<MistakeCauseKind, ConceptId | null>> = {
  'allowed-mate': 'motif:mate',
  'missed-mate': 'motif:mate',
  'took-guarded': 'board:counting',
  'eyed-guarded': 'board:counting',
  'answered-by-check': 'board:king-safety',
  'left-hanging': 'motif:free-piece',
  'abandoned-defender': 'motif:removing-the-guard',
  'abandoned-fork-square': 'motif:fork',
  'walks-into-fork': 'motif:fork',
  'allowed-tactic': null,
  'allowed-capture': 'motif:free-piece',
  'allowed-threat': 'board:their-threat',
  'king-hunt': 'board:king-safety',
  'ignored-threat': 'board:their-threat',
  'missed-win': 'motif:free-piece',
  stalemate: 'board:stalemate',
  'technique-broken': null,
  'passer-handed': 'board:passed-pawn',
  'compensation-lost': null,
  'traded-into-target': null,
  'colour-conceded': null,
  'tempo-wasted': 'board:tempo',
  positional: null,
  unexplained: null,
};

/** The concept as it is said after a cause ("…: a free piece."): the fixed
 *  name, with an article where English needs one. */
export function conceptPhrase(id: ConceptId): string {
  const name = conceptName(id);
  if (!id.startsWith('motif:') || id === 'motif:mate' || id === 'motif:removing-the-guard') return name;
  return `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`;
}
