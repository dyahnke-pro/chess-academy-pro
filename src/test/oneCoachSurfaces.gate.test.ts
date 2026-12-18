// ONE COACH ON EVERY SURFACE (David 2026-11-18: "Unify the other coach
// surfaces as well"). The opening Play rung's slip reveal kept its own copy of
// the error computer (a hanging-piece read, the engine walk reworded, no
// habit), and the puzzle family's wrong-try reader said "what it allowed" in
// private templates before it asked the one error computer. Both now speak
// through the one computer; this fails if either drifts back.
import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

const code = (p: string): string => readFileSync(p, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');

describe('one coach on the other surfaces', () => {
  it('the Play rung slip reveal is the one error computer and the one habit', () => {
    const src = code('src/services/discussionPractice.ts');
    const body = src.slice(src.indexOf('export function buildSlipReveal'), src.indexOf('export function gradeReasonLead'));
    expect(body).toMatch(/errorCallFor\(/);
    expect(body).toMatch(/correctionHabit\(/);
    expect(body).not.toMatch(/assembleEngineReasoning|hangingPieces/);
  });
  it('a puzzle wrong try asks the one error computer before any private template', () => {
    const src = code('src/services/puzzleTeaching.ts');
    const body = src.slice(src.indexOf('export async function refuteWrongTry'));
    expect(body.indexOf('errorWhyFor(')).toBeGreaterThan(-1);
    expect(body.indexOf('errorWhyFor(')).toBeLessThan(body.indexOf('lineWins('));
  });
});

// THE UNIFIED COACH MAY NOT REGRESS (David 2026-11-18: "make sure the unified
// coach is gated so it never regresses"). A surface that grades or reveals a
// move in its own words is a second coach. The answer has one wording
// (`answerShown`), the why of a mistake has one computer (`errorCallFor` /
// `errorWhy`, gate oneErrorComputer), and a grade said with a mover is said by
// the files named here, each with its reason. A new file that writes its own
// verdict fails here until it is moved onto the one computer or named.
import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { answerShown } from '../services/discussionPractice';

function sources(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'test') sources(p, out); continue; }
    if (/\.(ts|tsx)$/.test(f) && !/\.test\.|\.d\.ts$/.test(f)) out.push(p);
  }
  return out;
}
const ALL = sources('src');

/** Files that may write "The best move was <move>", and why. */
const ANSWER_WORDING: Record<string, string> = {
  'src/services/discussionPractice.ts': 'answerShown — the one wording of the shown answer',
  'src/components/Puzzles/MistakePuzzleBoard.tsx': 'the solved-puzzle confirmation: the student just played that move',
};
/** Files that may say a grade with its mover ("… was a mistake / a blunder"), and why. */
const GRADE_WORDING: Record<string, string> = {
  'src/services/inaccuracyCall.ts': 'the one error computer',
  'src/services/reviewFullData.ts': 'Review\'s grade label with its mover; the why comes from errorWhy',
  'src/services/groundedAnswer.ts': 'chat "rate my move": errorCall first, the bare ladder only with no engine line',
  'src/services/mistakeNarration.ts': 'the My Mistakes question: it asks the student to find the move, it explains nothing',
  'src/data/lessons/watch/twoKnightsDefence.ts': 'a hand-written lesson beat',
};

describe('the unified coach never grows a second voice', () => {
  it('"The best move was …" is said only through answerShown', () => {
    const hits = ALL.filter((p) => /The best move was \$\{/.test(code(p))).map((p) => p.replace(/\\/g, '/'));
    expect(hits.length).toBeGreaterThan(0); // the scan reads real files
    expect(hits.filter((p) => !(p in ANSWER_WORDING))).toEqual([]);
  });
  it('a grade with its mover is said only by the named files', () => {
    const re = /['"`][^'"`\n]*\bwas an? (mistake|blunder)\b/;
    const hits = ALL.filter((p) => re.test(code(p))).map((p) => p.replace(/\\/g, '/'));
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.filter((p) => !(p in GRADE_WORDING))).toEqual([]);
  });
  it('the practice reveal says the answer in SAN with its job, never raw engine notation', () => {
    const src = code('src/hooks/usePracticePosition.ts');
    expect(src).toMatch(/answerShown\(/);
    expect(src).not.toMatch(/The best move was/);
    const said = answerShown('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', 'e5');
    expect(said).toMatch(/^The best move was e5\./);
    expect(said).not.toMatch(/[a-h][1-8][a-h][1-8]/);
  });
});

// ONE BOARD BAR ON THE PUZZLE BOARDS (David 2026-11-18: "Puzzle board needs to
// be changed to read this position … unified means same name, looks, feel,
// code all the same. No exceptions"). The puzzle family kept its own row —
// "Teach", "Teach me this position", "Teach me", its own hint and show-me
// buttons. It now renders the bar Learn, Play and Review render.
describe('the puzzle boards wear the one board bar', () => {
  const PUZZLE_BOARDS = [
    'src/components/Puzzles/PuzzleBoard.tsx',
    'src/components/Puzzles/MistakePuzzleBoard.tsx',
    'src/components/Tactics/TacticSetupBoard.tsx',
  ];
  it.each(PUZZLE_BOARDS)('%s renders CoachBoardBar and no private read, hint or line button', (p) => {
    const src = code(p);
    expect(src).toMatch(/<CoachBoardBar\b/);
    expect(src).not.toMatch(/<HintButton\b|<ShowMeButton\b|<PlayLineButton\b|teach-position-button/);
  });
  it('no board offers a "Teach me" read: the read is the bar\'s Read', () => {
    // ("Teach me" the opening picker's lesson verb is not a board read.)
    expect(ALL.filter((p) => /Teach me this position/.test(code(p)))).toEqual([]);
    for (const p of PUZZLE_BOARDS) expect(code(p)).not.toMatch(/['">]\s*Teach( me)?\s*['"<]/);
  });
});

// ONE COACH, ONE WHY (David 2026-12-17: "all other coach surfaces need the same
// persona. this is a unified coach"; PLAN-WHY-DECIDER.md fix P). Every surface
// that explains a mistake or a good move opens with the why unit
// (`whyUnit` — `correctionWhy` / `decisionWhy` / `bookDepartureWhy` /
// `offLineWhy`) or reaches it through the one reader that does
// (`refuteWrongTry`). A `Record`: a new surface fails to compile until it says
// where its why comes from. Its own wording ahead of the unit is a second coach.
type WhySurface = 'learn-correction' | 'review-move' | 'puzzle-wrong-try' | 'play-rung-slip' | 'chat-why-best' | 'openings-off-line' | 'practice-wrong-try' | 'lesson-book-move';
const WHY_SOURCES: Record<WhySurface, { file: string; from: string; calls: RegExp }> = {
  'learn-correction': { file: 'src/services/mistakeLadder.ts', from: '', calls: /correctionWhy\(/ },
  'review-move': { file: 'src/services/coachFeatureService.ts', from: 'export function reviewWhyUnit', calls: /bookDepartureWhy\([\s\S]*correctionWhy\([\s\S]*decisionWhy\(/ },
  'puzzle-wrong-try': { file: 'src/services/puzzleTeaching.ts', from: 'export async function refuteWrongTry', calls: /correctionWhy\(/ },
  'play-rung-slip': { file: 'src/services/discussionPractice.ts', from: 'export function buildSlipReveal', calls: /correctionWhy\(/ },
  'chat-why-best': { file: 'src/services/movePurposeEngine.ts', from: 'export async function askedMoveThought', calls: /decisionWhy\(/ },
  'openings-off-line': { file: 'src/components/Openings/PlayableLinePlayer.tsx', from: '', calls: /useOffLineWhy\(/ },
  'practice-wrong-try': { file: 'src/hooks/usePracticePosition.ts', from: '', calls: /refuteWrongTry\(/ },
  // The lessons and walkthroughs ("teach me X"): a book move whose refuted
  // alternative is already computed says the unit built from it.
  'lesson-book-move': { file: 'src/services/openingGenerator.ts', from: '', calls: /lessonBookWhy\(/ },
};

// SURFACES THAT SPEAK ABOUT THE BOARD BUT DO NOT EXPLAIN A MOVE'S WHY — named,
// each with its reason, so a new one cannot slip by unrecorded.
const WHY_EXEMPT: Record<string, string> = {
  'src/hooks/usePhaseNarration.ts': 'the phase change: says what the game became (a turning point), never why a move was right or wrong',
  'src/services/thinkingLesson.ts': 'How to Think: held from release (heldSurfaces); its step answer is the one composer\'s step facts on a board question, not a move\'s correction or decision — the unit is owed when it is released',
  'src/services/openingGenerator.ts#no-refuted': 'a lesson book move with no refuted alternative has no contrast and no line to build a unit from; its computed beat stays, and the tree records each built/missing unit (teaching.refuted[].whyUnit)',
};

describe('every surface that explains a move speaks the one why', () => {
  for (const [surface, w] of Object.entries(WHY_SOURCES)) {
    it(surface, () => {
      const src = code(w.file);
      const body = w.from ? src.slice(src.indexOf(w.from)) : src;
      expect(w.from === '' || src.includes(w.from)).toBe(true);
      expect(body).toMatch(w.calls);
    });
  }
  it('every exemption names a real file and a reason', () => {
    for (const [f, why] of Object.entries(WHY_EXEMPT)) {
      const path = f.split('#')[0];
      expect(existsSync(path), path).toBe(true);
      expect(why.length).toBeGreaterThan(20);
    }
  });
  it('the unit comes before the older computers it replaces', () => {
    const pt = code('src/services/puzzleTeaching.ts');
    const rt = pt.slice(pt.indexOf('export async function refuteWrongTry'));
    expect(rt.indexOf('correctionWhy(')).toBeLessThan(rt.indexOf('errorWhyFor('));
    const dp = code('src/services/discussionPractice.ts');
    const sr = dp.slice(dp.indexOf('export function buildSlipReveal'));
    expect(sr.indexOf('correctionWhy(')).toBeLessThan(sr.indexOf('errorCallFor('));
  });
});
