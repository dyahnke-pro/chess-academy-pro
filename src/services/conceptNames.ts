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
import type { MisconceptionTagId } from '../data/misconceptionTags';

/** The pieces a material concept can name (never the king). */
export type MaterialPiece = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen';
/** WHAT WAS ACTUALLY LOST OR MISSED, by piece (fix C, the concept names were
 *  too coarse: "a free piece" for a queen and for a missed queen win alike).
 *  `hanging-*`: your piece, unguarded, taken; `free-*`: theirs, unguarded, there
 *  to take; `winning-*`: theirs, guarded, won all the same. */
export type MaterialConceptId = `hanging-${MaterialPiece}` | `free-${MaterialPiece}` | `winning-${MaterialPiece}`;
/** The board ideas a line difference shows that no motif or fundamental names. */
export type BoardConceptId = 'losing-exchange' | 'bishop-pair' | 'king-safety' | 'their-threat' | 'counting' | 'stalemate' | 'passed-pawn' | 'tempo'
  | 'pawn-break' | 'piece-activity' | 'development' | 'king-shield' | 'king-in-centre' | 'open-file' | 'active-king' | 'space' | 'back-rank' | 'cut-off' | 'weak-pawn' | 'infiltration' | 'counter-threat' | 'colour-complex'
  | 'prophylaxis' | 'blockade' | 'key-defender' | 'outpost' | 'minor-matchup' | 'simplify' | 'piece-route' | 'loose-piece' | 'pawn-majority' | 'trapped-piece' | 'bad-bishop'
  | 'pawn-centre' | 'seventh-rank' | 'opposition' | 'breakthrough' | 'outside-passer'
  | 'hole' | 'minority-attack' | 'rook-lift'
  | 'move-order' | 'false-alarm' | 'pattern-fails' | 'desperado' | 'poisoned-piece' | 'pawn-chain'
  | 'threat' | 'safe-square' | 'tension' | MaterialConceptId;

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
  'pawn-break': 'the pawn break',
  development: 'development',
  'king-shield': "the king's pawn shield",
  'king-in-centre': 'the king in the centre',
  'open-file': 'the open file',
  'active-king': 'the active king',
  space: 'space',
  'back-rank': 'the back rank',
  'cut-off': 'cutting the king off',
  'piece-activity': 'piece activity',
  'weak-pawn': 'the weak pawn',
  infiltration: 'getting into their camp',
  'counter-threat': 'the counter-threat',
  'colour-complex': 'the weak colour complex',
  prophylaxis: 'prophylaxis',
  blockade: 'the blockade',
  'key-defender': 'trading off the key defender',
  outpost: 'the outpost',
  'minor-matchup': 'the minor-piece matchup',
  simplify: 'trading down when ahead',
  'piece-route': 'rerouting a piece',
  'loose-piece': 'the loose piece',
  'pawn-majority': 'the pawn majority',
  'trapped-piece': 'the trapped piece',
  'bad-bishop': 'the bad bishop',
  'pawn-centre': 'the pawn centre',
  'seventh-rank': 'the rook on the seventh',
  opposition: 'the opposition',
  breakthrough: 'the breakthrough',
  'outside-passer': 'the outside passed pawn',
  hole: 'the hole',
  'minority-attack': 'the minority attack',
  'rook-lift': 'the rook lift',
  'move-order': 'the order of captures',
  'false-alarm': 'the threat that can wait',
  'pattern-fails': 'the stock shot that fails here',
  desperado: 'the desperado',
  'poisoned-piece': 'the poisoned piece',
  'pawn-chain': 'the base of the pawn chain',
  threat: 'the threat',
  'safe-square': 'the safe square',
  tension: 'keeping the tension',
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

/** A MATERIAL CAUSE'S CONCEPT IS NAMED BY ITS PIECE, which the cause kind does
 *  not know: `material:loss` (a piece of yours taken), `material:gain` (one of
 *  theirs there to win). The why reads the piece off the cause's own line
 *  (`whyUnit.materialConceptOn`) — never "a free piece" for a queen. */
export type MaterialMark = 'material:loss' | 'material:gain';
export const isMaterialMark = (c: ConceptId | MaterialMark | null): c is MaterialMark => c === 'material:loss' || c === 'material:gain';

/** THE CONCEPT OF A MISTAKE CAUSE. A `Record` over the cause union, so a new
 *  cause fails to compile until someone names its concept. `null` = the cause
 *  names no one idea (the why records `no-concept`, never a guessed name). */
export const CAUSE_CONCEPT: Readonly<Record<MistakeCauseKind, ConceptId | MaterialMark | null>> = {
  'allowed-mate': 'motif:mate',
  'missed-mate': 'motif:mate',
  'took-guarded': 'board:counting',
  'eyed-guarded': 'board:counting',
  'answered-by-check': 'board:king-safety',
  'left-hanging': 'material:loss',
  'abandoned-defender': 'motif:removing-the-guard',
  'abandoned-fork-square': 'motif:fork',
  'walks-into-fork': 'motif:fork',
  'allowed-tactic': null,
  'allowed-capture': 'material:loss',
  'allowed-threat': 'board:their-threat',
  'king-hunt': 'board:king-safety',
  'ignored-threat': 'board:their-threat',
  'missed-win': 'material:gain',
  stalemate: 'board:stalemate',
  'technique-broken': null,
  'passer-handed': 'board:passed-pawn',
  'compensation-lost': null,
  'traded-into-target': null,
  'colour-conceded': 'board:colour-complex',
  'tempo-wasted': 'board:tempo',
  positional: null,
  unexplained: null,
};

/** The concept as it is said after a cause ("…: a free piece."): the fixed
 *  name, with an article where English needs one. */
export function conceptPhrase(id: ConceptId): string {
  const name = conceptName(id);
  if (!id.startsWith('motif:') || id === 'motif:mate' || id === 'motif:removing-the-guard') return name;
  return `${/^([aeiou]|x-)/.test(name) ? 'an' : 'a'} ${name}`;
}

/** A MATERIAL CONCEPT RESTATES ITS CAUSE: the cause already names the piece and
 *  who takes it ("your move wins their queen"), so "a free queen" after it says
 *  nothing new. The concept is kept on the unit (the record files it). */
export const isMaterialConcept = (id: ConceptId): boolean => /^board:(hanging|free|winning)-/.test(id);

/** IS THE CONCEPT SAID AFTER THE CAUSE? Only when it adds a NAME the cause does
 *  not already say ("losing the exchange", "the bishop pair"): never a material
 *  concept (the cause's own words), never a name already in the cause. */
export function conceptAddsName(id: ConceptId, cause: string): boolean {
  if (isMaterialConcept(id)) return false;
  const name = conceptName(id).replace(/^the /, '');
  if (new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(cause)) return false;
  return !SAID_AS[id]?.test(cause);
}
/** A cause that already says the concept in other words: "your king loses
 *  castling" IS king safety — ": king safety" after it adds no name. */
const SAID_AS: Partial<Record<ConceptId, RegExp>> = {
  'board:king-safety': /\b(king|castl\w*)\b/i,
  'motif:promotion': /\bpromot\w*/i,
};

/** THE CONCEPT OF A POSITIONAL CAUSE, by the tag the positional reader filed
 *  (`positionalReason`): the `positional` kind names no one idea, its tag does.
 *  Partial on purpose: a tag that is not a positional idea has no row. */
export const POSITIONAL_TAG_CONCEPT: Readonly<Partial<Record<MisconceptionTagId, ConceptId>>> = {
  'neglected-development': 'board:development',
  'king-stuck-center': 'board:king-in-centre',
  'weakened-king-safety': 'board:king-shield',
  'passive-king-endgame': 'board:active-king',
  'passed-pawn-neglected': 'board:passed-pawn',
  'passive-rook': 'board:open-file',
  'space-conceded': 'board:space',
  'misplaced-piece': 'board:piece-activity',
  'tempo-handed': 'board:piece-activity',
  'created-pawn-weakness': 'fundamental:created-pawn-weakness',
  'mistimed-pawn-break': 'board:pawn-break',
};
