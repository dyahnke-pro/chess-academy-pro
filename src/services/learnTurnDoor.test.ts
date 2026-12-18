import { claimKey, spokenSentenceKeys } from './voicePackage';
import { NO_PROOF } from './proof';
import type { HeatTile as HeatTileT } from './heatMap';
import { NAMES_NO_MOVE } from './studentMoveNaming';
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { LEARN_LANES, STORY_LANE, type LearnLane } from './learnTurnDoor';
import { costStakes, isStaked, mateStakes } from './factStakes';
import { preventsNamedIdea, preventStakes, STOPPED_THEIR_IDEA } from './learnBoardTeaching';
import { readBoard, readBoardAll } from './boardComputers';
import { laneFacts, decideTurn } from '../test/learnDoorFixtures';
import { onEverything, type EverythingRow } from './everythingEvents';
// The door's mechanics, tested over every lane: which lanes speak in Learn is
// the slot rules' own table (turnSlots.lanes.test.ts).
vi.mock('./turnSlots', async (orig) => ({ ...(await orig<typeof import('./turnSlots')>()), laneMaySpeak: () => true }));


const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
const TEACH = readFileSync('src/components/Coach/CoachTeachPage.tsx', 'utf8');
/** Code only — a comment may name a retired symbol to explain why it went. */
const TEACH_CODE = TEACH.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

describe('learnTurnDoor — the lane table decides, not a kind whitelist', () => {
  it('every lane says what it teaches', () => {
    for (const [lane, rule] of Object.entries(LEARN_LANES)) {
      expect(rule.why.length, `${lane} has no stated reason`).toBeGreaterThan(10);
    }
  });

  it('a lane speaks (positive control)', () => {
    // True on FEN (the board grader refuses a false claim — a knight "on c3"
    // there is refused, which is the package doing its job).
    const text = 'Your knight on f3 attacks the pawn on e5.';
    const d = decideTurn([{ lane: 'pieceQuality', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text, fen: FEN, squares: ['f3', 'e5'] }]);
    expect(d.pkg.spoken.length).toBeGreaterThan(0);
    expect(d.spoke).toEqual(['pieceQuality']);
  });

  it('the plan arc speaks (behind the walkability check)', () => {
    const d = decideTurn([{ lane: 'planArc', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: "Their plan is taking shape: the knight's walk to e5.", fen: FEN, squares: ['e5'] }]);
    expect(d.spoke).toEqual(['planArc']);
  });

  it('Learn filters every aim through aimWalkableNow before the arc sees it (one stepping, `stepBothArcs`, P1-8e-b)', () => {
    const LOOK = readFileSync('src/services/lookaheadPlan.ts', 'utf8');
    expect(LOOK).toMatch(/aimsOf\(plan\.theirs, 'opponent'\)\.filter\(\(a\) => aimWalkableNow\(/);
    expect(LOOK).toMatch(/aimsOf\(plan\.mine, 'student'\)\.filter\(\(a\) => aimWalkableNow\(/);
    expect(TEACH_CODE).toMatch(/stepBothArcs\(/);
  });

  it('a producer-decided kind rides through (the backward look)', () => {
    const d = decideTurn([{ lane: 'coachMistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'I slipped there — that knight move left f7 loose.', fen: FEN }]);
    expect(d.pkg.kept[0]?.kind).toBe('coachMistake');
  });
});

describe('the gate — Learn assembles its voice ONLY through the door', () => {
  it('no buildVoicePackage call on a live turn in CoachTeachPage', () => {
    // The one allowed call is the empty package for a finished game.
    const calls = TEACH_CODE.match(/buildVoicePackage\(/g) ?? [];
    expect(calls.length, 'a turn assembled its voice outside decideTurn').toBeLessThanOrEqual(1);
    expect(TEACH_CODE).toMatch(/buildVoicePackage\(\[\]\)/);
  });

  it('the kind whitelist and the always-on DNA switch are gone', () => {
    expect(TEACH_CODE).not.toMatch(/DNA_VOICE_KINDS/);
    expect(TEACH_CODE).not.toMatch(/NARRATE_DNA_ONLY/);
  });

  it('every queued line names a real lane', () => {
    const lanes = new Set(Object.keys(LEARN_LANES) as LearnLane[]);
    const calls = [...TEACH_CODE.matchAll(/queueSpokenHint\([^;]*?lane: '([a-zA-Z]+)'/g)].map((m) => m[1]);
    expect(calls.length).toBeGreaterThan(10);
    for (const lane of calls) expect(lanes.has(lane as LearnLane), `unknown lane '${lane}'`).toBe(true);
  });
});

describe('G8.5 — no lane without a live producer, no producer without a lane', () => {
  // The backward look queues under its own verdict kind, one producer for three lanes.
  const VIA_BACKWARD_LOOK = new Set<LearnLane>(['drawback', 'mistake', 'coachMistake']);

  // The board-level teaching lanes are produced in ONE composer the page calls
  // (surfaceComposition gate); a lane there counts only while the page calls it.
  // `studentMoveTeaching` delegates batch 1 to `orderTeaching` — the same
  // composer, so its lanes count only while learnBoardTeaching calls it.
  const BOARD_CODE = readFileSync('src/services/learnBoardTeaching.ts', 'utf8')
    + (/orderTeaching\(/.test(readFileSync('src/services/learnBoardTeaching.ts', 'utf8')) ? readFileSync('src/services/orderTeaching.ts', 'utf8') : '');
  const pageCallsBoard = /studentMoveTeaching\(|theirMoveTeaching\(/.test(TEACH_CODE);

  // The opening's story feeds every lane in `STORY_LANE` from ONE registry
  // read — they count only while the page makes that read and places by it.
  const viaStory = /readBoardAll\('openingStory'/.test(TEACH_CODE) && /lane: STORY_LANE\[/.test(TEACH_CODE)
    ? new Set<LearnLane>(Object.values(STORY_LANE)) : new Set<LearnLane>();

  // The phase report enters through the door's one phase-wave call, which
  // places every fact on the 'phase' lane — it counts while the page calls it.
  const viaPhaseWave = /decidePhaseWave\(/.test(TEACH_CODE) && /lane: 'phase'/.test(readFileSync('src/hooks/usePhaseNarration.ts', 'utf8'))
    ? new Set<LearnLane>(['phase']) : new Set<LearnLane>();

  // The shared fact set (one coach) enters on the 'thought' lane — it counts
  // while the page hands its facts through `sharedFactsForLearn`.
  const viaShared = /learnThoughtTurn\(/.test(TEACH_CODE) && /lane: 'thought'/.test(readFileSync('src/services/learnSharedFacts.ts', 'utf8'))
    ? new Set<LearnLane>(['thought']) : new Set<LearnLane>();

  it('every lane in the table is fed by live code in CoachTeachPage', () => {
    for (const lane of Object.keys(LEARN_LANES) as LearnLane[]) {
      if (VIA_BACKWARD_LOOK.has(lane) || viaStory.has(lane) || viaPhaseWave.has(lane) || viaShared.has(lane)) continue;
      const fed = new RegExp(`queueSpokenHint\\([^;]*'${lane}'|deferIf\\([^;]*'${lane}'|lane: '${lane}'|'${lane}' as const`).test(TEACH_CODE)
        || (pageCallsBoard && new RegExp(`lane: '${lane}'|(?:teachingFact|fromBoard)\\('${lane}'`).test(BOARD_CODE));
      expect(fed, `lane '${lane}' is in the table and nothing feeds it`).toBe(true);
    }
    expect(TEACH_CODE).toMatch(/queueSpokenHint\(cm\.fenAfter, \{ computer: 'backwardLook', text: look\.line, lane: look\.kind[,} ]/);
  });

  it('the producers deleted with their lanes stay deleted', () => {
    // Each of these computed text for a lane that never spoke (2026-09-29).
    for (const gone of ['engineReadLines', 'parseEvalSplit', 'forkOfferAt', 'buildForkTalk', 'buildThinkAloud',
      'lookaheadPlanRef', 'planSaidRef', 'planMarks(', 'trackABestReply', 'factLines', 'borrowedLine']) {
      expect(TEACH_CODE.includes(gone), `${gone} is back in CoachTeachPage`).toBe(false);
    }
  });
});

describe('WO-1b — one lead per turn', () => {
  const F3 = 'Your knight on f3 attacks the pawn on e5.';
  const C6 = 'Their knight on c6 defends the pawn on e5.';
  const F1 = 'Your bishop on f1 can come out to c4.';

  it('the highest-ranked survivor leads and OPENS the utterance', () => {
    const d = decideTurn([
      { lane: 'pieceQuality', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: F3, fen: FEN, squares: ['f3', 'e5'] },
      { lane: 'register', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: C6, fen: FEN, squares: ['c6', 'e5'] },
    ]);
    expect(d.lead?.lane).toBe('register');
    expect(d.pkg.spoken.startsWith('Their knight on c6')).toBe(true);
  });

  // Also the guard on the lead's order (2026-11-05): with his rates the
  // unrelated description carries the highest value, and when it led by value
  // it became the anchor, was held as a second thought, and took the support down.
  it('a fact that shares a square with the lead supports it; one that shares nothing is held', () => {
    const d = decideTurn([
      { lane: 'register', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: C6, fen: FEN, squares: ['c6', 'e5'] },
      { lane: 'pieceQuality', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: F3, fen: FEN, squares: ['f3', 'e5'] },
      { lane: 'behavior', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: F1, fen: FEN, squares: ['f1', 'c4'] },
    ]);
    expect(d.spoke).toEqual(expect.arrayContaining(['register', 'pieceQuality']));
    // Negative control: the unrelated description is held, not spoken.
    expect(d.held).toContain('behavior');
    expect(d.pkg.spoken).not.toContain('f1');
  });

  it('DANGER FIRST — a threat leads the turn, and an always-on lane still speaks after it (David 2026-10-05)', () => {
    const d = decideTurn([
      { lane: 'opening', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: C6, fen: FEN, squares: ['c6'] },
      { lane: 'threat', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: F1, fen: FEN, squares: ['f1', 'c4'] },
    ]);
    expect(d.lead?.lane).toBe('threat');
    expect(d.spoke).toEqual(expect.arrayContaining(['threat', 'opening']));
    expect(d.pkg.spoken.indexOf('f1')).toBeLessThan(d.pkg.spoken.indexOf('c6'));
  });

  it('the late wave: danger leads it; a description that adds nothing is still quiet', () => {
    const prior = { lane: 'tactic' as const, squares: ['a1'] };
    const d = decideTurn([
      { lane: 'pieceQuality', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: F3, fen: FEN, squares: ['f3', 'e5'] },
      { lane: 'threat', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: F1, fen: FEN, squares: ['f1', 'c4'] },
    ], undefined, undefined, prior);
    expect(d.lead?.lane).toBe('threat');
    expect(d.held).toEqual(['pieceQuality']);
    expect(d.spoke).toEqual(['threat']);
    // …and a higher-ranked late fact does lead.
    const lower = { lane: 'pieceQuality' as const, squares: ['a1'] };
    const d2 = decideTurn([{ lane: 'register', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: C6, fen: FEN, squares: ['c6'] }], undefined, undefined, lower);
    expect(d2.lead?.lane).toBe('register');
  });

  it('every lane declares a lead rank; the safety lanes are always-on', () => {
    for (const [lane, rule] of Object.entries(LEARN_LANES)) expect(typeof rule.lead, lane).toBe('number');
    expect(LEARN_LANES.threat.always).toBe(true);
    expect(LEARN_LANES.tactic.always).toBe(true);
    // A character switch is said the move it happens or never — it rides.
    expect(LEARN_LANES.character.always).toBe(true);
    // Purpose outranks description — the scoreboard's finding, pinned.
    expect(LEARN_LANES.movePoint.lead).toBeGreaterThan(LEARN_LANES.pieceQuality.lead);
    expect(LEARN_LANES.planArc.lead).toBeGreaterThan(LEARN_LANES.behavior.lead);
  });
});

describe('WO-1b — board descriptions wait for the turn\'s one decision', () => {
  it('the instant wave carries only urgent lanes; descriptions are deferred to the late wave', () => {
    const start = TEACH_CODE.indexOf("const instantDecision = coachTurn({ posture: 'learn', boards: { now: args.fenAfterReply, studentMove: args.fenBeforeReply }, turn: { kind: 'instant', ply: args.historyAfterReply.length - 1, slipCp: args.slipCp, priceSettled: args.priceSettled, price: args.priceSearch, midExchange: midExchangeOn, decision: args.decision, whyUnit: args.whyUnit, ladder: null }, facts: [");
    const end = TEACH_CODE.indexOf('priorKeys: turnHeard().sentences, priorLead: null', start);
    const instantCall = TEACH_CODE.slice(start, end);
    for (const lane of ['commentary', 'behavior', 'positional', 'kingSafety']) {
      expect(instantCall, `${lane} speaks instantly again — it will lead the turn by arriving first`).not.toContain(`'${lane}'`);
    }
    // Positive control: the urgent lanes are still there.
    for (const lane of ['tactic', 'threat']) expect(instantCall).toContain(`'${lane}'`);
    // …and the deferred ones reach the late wave.
    expect(TEACH_CODE).toMatch(/for \(const d of instant\.deferred\) queueSpokenHint\(/);
  });
});

describe('WO-2 — a verdict on a good move carries its reason', () => {
  it('clear-best speaks only with the move\'s computed point', () => {
    expect(TEACH_CODE).toMatch(/\(grade\.reason !== 'clear-best' && grade\.reason !== 'only-move'\) \|\| !!goodPoint/);
    expect(TEACH_CODE).toMatch(/studentMovePoint\(fenBefore, move\.san/);
    // A recapture is never graded aloud unless it is a fault (hand walk 2026-09-30).
    expect(TEACH_CODE).toMatch(/&& !\(isRecapture && !grade\.fault\)/);
    // The bishop pair is said once a game, by whichever owner says it first.
    expect(TEACH_CODE).toMatch(/pairHeard \? allHits\.filter\(\(x\) => x\.id !== 'bishop-pair'\)/);
    // …written once the door KEEPS the line (its claim), never when offered.
    expect(TEACH_CODE).toMatch(/hit\.id === 'bishop-pair' \? \['bishop-pair'\] : \[\]/);
    expect(TEACH_CODE).toMatch(/rememberKeptClaims\(hintPkg\.kept, \(k\) => \{ claims\.push\(k\); \}\);\s*learnMemRef\.current\.story\.commit\(gameRef\.current\.plies, \{ sentences: spokenSentenceKeys\(hintPkg\), claims \}\);/);
    // A board move counts as starting, so the welcome greeting never lands mid-game.
    // (The optional second argument is a mission's or a focus's "Play on" —
    // the owner already checked the move, WO-MISSIONS-01 / WO-LEARN-FOCUS-01.)
    expect(TEACH_CODE).toMatch(/handleStudentMove = useCallback\(\(move: MoveResult(?:, opts\?: \{ ownerCleared\?: boolean \})?\): void => \{[\s\S]{0,800}userInteractedRef\.current = true/);
  });
});

describe('a spoken LINE draws its moves (David 2026-09-29: "I have never seen any!" → "deeper lines")', () => {
  it('the kept fact carries its line through the door, and it replays into arrows', async () => {
    const { keptLines } = await import('./learnTurnDoor');
    const text = "You'd love to grab the pawn with Nxe5 — but they answer Nxe5 and the knight is gone.";
    const d = decideTurn([{ lane: 'register', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text, fen: FEN, lines: [{ fen: FEN, sans: ['Nxe5', 'Nxe5'] }] }]);
    expect(d.spoke).toEqual(['register']);
    const drawn = keptLines(d.pkg, 'w');
    expect(drawn[0].arrows.map((a) => `${a.from}${a.to}:${a.side}`)).toEqual(['f3e5:student', 'c6e5:opponent']);
  });
  it('a line starts on its OWN board — a deeper line from an earlier position replays there', async () => {
    const { keptLines } = await import('./learnTurnDoor');
    const earlier = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    const drawn = keptLines({ kept: [{ kind: 'computed', text: 'x', fen: FEN, lines: [{ fen: earlier, sans: ['Nf3', 'Nc6', 'Bb5'] }] }] }, 'w');
    expect(drawn[0].fen).toBe(earlier);
    expect(drawn[0].arrows.map((a) => a.san)).toEqual(['Nf3', 'Nc6', 'Bb5']);
  });
  it('an illegal move ends the line — never a spliced one', async () => {
    const { keptLines } = await import('./learnTurnDoor');
    const drawn = keptLines({ kept: [{ kind: 'computed', text: 'x', fen: FEN, lines: [{ fen: FEN, sans: ['Nxe5', 'Qh5', 'Nxe5'] }] }] }, 'w');
    expect(drawn[0].arrows).toHaveLength(1);
  });
  // A trimmed fact keeps the marks its kept words still state (marks sweep
  // 2026-11-08: it used to drop every line of a trimmed fact, so a line the
  // kept sentence said was never drawn).
  it('a fact that lost a sentence to the novelty set loses the line that sentence said', () => {
    const text = "Your knight on f3 attacks the pawn on e5. You'd love to grab the pawn with Nxe5 — but they answer Nxe5 and the knight is gone.";
    const d = decideTurn([{ lane: 'register', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text, fen: FEN, lines: [{ fen: FEN, sans: ['Nxe5', 'Nxe5'] }] }], "You'd love to grab the pawn with Nxe5 — but they answer Nxe5 and the knight is gone.");
    expect(d.pkg.kept[0]?.text).toBe('Your knight on f3 attacks the pawn on e5.');
    expect(d.pkg.kept[0]?.lines).toBeUndefined();
  });
  it('a fact that lost a sentence keeps the line its kept sentence says', () => {
    const text = "You'd love to grab the pawn with Nxe5 — but they answer Nxe5 and the knight is gone. Your knight on f3 attacks the pawn on e5.";
    const d = decideTurn([{ lane: 'register', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text, fen: FEN, lines: [{ fen: FEN, sans: ['Nxe5', 'Nxe5'] }] }], 'Your knight on f3 attacks the pawn on e5.');
    expect(d.pkg.kept[0]?.lines?.[0]?.sans).toEqual(['Nxe5', 'Nxe5']);
  });
  it('Learn hands every line-speaking producer\'s lines to the queue, and draws on-screen lines and never takes the board for an earlier one', () => {
    expect(TEACH_CODE).toMatch(/queueSpokenHint\(probe\.fen\(\), \{ computer: [^,]*?pendingRegisterComputers\.full, text: registerNow, lane: 'register', .*?, lines: pendingRegisterLines \}\)/);
    // The student's best move is never drawn before they play it (prod walk 2026-10-19).
    expect(TEACH_CODE).not.toMatch(/sans: \[compareRead\.bestSan\]/);
    expect(TEACH_CODE).toMatch(/queueSpokenHint\(probe\.fen\(\), \{ computer: c\.computer, text: c\.text, lane, .*?, namesStudentMove: c\.namesStudentMove, squares: c\.squares, claims: clauseClaims\(pf, ci, probe\.fen\(\)\), gradeFen: c\.fen, lines: c\.lines, stakes: c\.stakes \?\? undefined, role: FACT_ROLE\[c\.kind\], factKind: c\.kind, skill: c\.skill, \.\.\.\(c\.heldForm \? \{ heldForm: c\.heldForm \} : \{\}\) \}\)/);
    expect(TEACH_CODE).toMatch(/(?:fundamental|fund)\?\.lines[,)]/);
    expect(TEACH_CODE).toMatch(/lane: 'fundamental', proof: NO_PROOF\.method, namesStudentMove: false, squares: \[\], claims: fundamental\.howOnly \? undefined : fundamentalClaims, gradeFen: move\.fen, lines: fundamental\.lines, skill: FUNDAMENTAL_TAG\[fundamental\.id\] \?\? undefined \}\)/);
    // Each kept fact's lines, grouped per line for the mark schedule.
    expect(TEACH_CODE).toMatch(/linesOfKept\(hintPkg\.kept,/);
    // Their move's purpose leads over a board description (hand walk 2026-09-30, …g6).
    expect(TEACH_CODE).toMatch(/c\.kind === 'stopped' \? 'theirPurpose' as const/);
    // An earlier board is spoken, never shown: showing it took the board from
    // the student on their turn (David 2026-10-19: "never freeze for the user").
    expect(TEACH_CODE).not.toMatch(/lineWalk\.hold\(/);
  });
});

describe("their move's purpose leads over a description (hand walk 2026-09-30)", () => {
  it('"g6 has a point" speaks; "Qd3 takes aim" is held', () => {
    // The Ruy position after 20.Qd3 g6, student White to move.
    const fen = 'r2q1rk1/5p1p/p2p1bp1/1p1P4/8/3Q4/PPB2PPP/R1B1R1K1 w - - 0 21';
    const d = decideTurn([
      { lane: 'positionFacts', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your queen on d3 takes aim at the center, hitting d4 and e4.', fen, squares: ['d3', 'd4', 'e4'] },
      { lane: 'theirPurpose', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'g6 has a point: it stops the mate with Qxh7.', fen, squares: ['h7'] },
    ]);
    expect(d.lead?.lane).toBe('theirPurpose');
    expect(d.spoke).toEqual(['theirPurpose']);
  });
});

describe('a smaller attacker you can take back is not "it has to move" (hand walk 2026-09-30, Ruy 14.d4 cxd4)', () => {
  it('cxd4 answers the pawn on d4 without losing material', async () => {
    const { legalSeeGainFor } = await import('./positionReadingService');
    const fen = 'r2q1rk1/4bppp/p1npbn2/1p2p3/3pP3/2P1NN2/PPB2PPP/R1BQR1K1 w - - 0 15';
    expect(legalSeeGainFor(fen, 'd4', 'w')).toBeGreaterThanOrEqual(0);
    // The cheaper-attacker alert answers it on the board: cxd4 takes the
    // attacker back, so the knight on e3 is not "attacked by a pawn".
    const { cheaperAttackerHit } = await import('./learnBoardTeaching');
    expect(cheaperAttackerHit(fen, 'w')).toBeNull();
    expect(TEACH_CODE).toMatch(/cheaperAttackerHit\(args\.fenAfterReply, studentCC\)/);
  });
});

describe('a description restating the lead\'s piece is held (hand walk 2026-09-30, Ruy 9…Bg4)', () => {
  const RUY = 'r2qk2r/2p1bppp/p1np1n2/1p2p3/4P1b1/1BPP1N2/PP3PPP/RNBQR1K1 w kq - 1 9';
  it('the pin speaks; "their bishop on g4 is their best piece" is held', () => {
    const d = decideTurn([
      { lane: 'threat', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Watch out — their bishop on g4 pins your knight on f3 against your queen on d1.', fen: RUY, squares: ['g4', 'f3', 'd1'] },
      { lane: 'pieceQuality', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their bishop on g4 is the piece doing the most work for them — trading it off takes the sting out of the position.', fen: RUY, squares: ['g4'] },
    ]);
    expect(d.spoke).toEqual(['threat']);
    expect(d.held).toEqual(['pieceQuality']);
  });
  it('a description that ADDS a square still rides as support', () => {
    const d = decideTurn([
      { lane: 'threat', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Watch out — their bishop on g4 pins your knight on f3 against your queen on d1.', fen: RUY, squares: ['g4', 'f3', 'd1'] },
      { lane: 'positional', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your bishop on b3 bears down on f7, with your knight on f3 ready to join it.', fen: RUY, squares: ['f3', 'b3', 'f7'] },
    ]);
    expect(d.spoke).toContain('positional');
  });
});

describe('the character read counts tactics, not a piece that can step away (hand walk 2026-09-30)', () => {
  // One computer reads it for Learn and Review (`characterTurn`, P1-9c-4).
  const QUIET = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  it('a hanging piece alone does not make the position sharp', async () => {
    const { characterTurn } = await import('./positionCharacter');
    const read = (wins: 'live' | 'none') => ({ fen: QUIET, studentColor: 'white' as const, immediate: [{ wins }], topLines: [], lastSan: 'Nc6' });
    let state = { current: 'positional' as const, pending: null } as Parameters<typeof characterTurn>[0];
    for (let k = 0; k < 2; k += 1) {
      const step = characterTurn(state, {}, read('none'));
      expect(step.switched).toBeNull();
      state = step.next;
    }
    expect(state.current).toBe('positional');
    // A proven tactic, held for two reads, does.
    const first = characterTurn(state, {}, read('live'));
    expect(characterTurn(first.next, {}, read('live')).switched?.to).toBe('tactical');
    // The Learn page reads the detectors' tactics, never the hanging list.
    expect(TEACH_CODE).toMatch(/characterTurn\(story\.plans\(\)\.character, switchesSaid\(story\.current\(\)\), \{\s*fen: probe\.fen\(\), studentColor: playerColor, immediate: tctxNow\.immediate/);
  });
});

describe('"the tactics have settled" is never said with material loose (run J, UVJ ply 50)', () => {
  it('the positional switch is held while either side can win a piece by exchange', async () => {
    const { characterTurn } = await import('./positionCharacter');
    const fromSharp = { current: 'tactical' as const, pending: 'positional' as const } as Parameters<typeof characterTurn>[0];
    // 1.e4 e5 2.Nf3: the pawn on e5 is loose — the switch is held, the state still steps.
    const loose = characterTurn(fromSharp, {}, { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', studentColor: 'white', immediate: [], topLines: [], lastSan: 'Nf3' });
    expect(loose.switched).toBeNull();
    expect(loose.next.current).toBe('positional');
    // …Nc6 guards it: nothing loose, and the switch is said.
    expect(characterTurn(fromSharp, {}, { fen: QUIET_SETTLED, studentColor: 'white', immediate: [], topLines: [], lastSan: 'Nc6' }).switched?.to).toBe('positional');
  });
});
const QUIET_SETTLED = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';

describe('the fade — short phrasing when the skill is green (David 2026-09-30)', () => {
  const TWO = 'That trade gives up your better minor piece. Keep the bishop that has open diagonals and trade the one blocked by its own pawns.';
  it('a lane on a PROVEN tag says nothing (green silent); amber says its first sentence', async () => {
    const { fadeWhenGreen } = await import('./learnTurnDoor');
    expect(fadeWhenGreen('trade', TWO, new Set(['bad-trade']), undefined, null)).toBe('');
    expect(fadeWhenGreen('trade', TWO, new Map([['bad-trade', 'short' as const]]), undefined, null)).toBe('That trade gives up your better minor piece.');
  });
  it('grey or red keeps the full teaching (negative controls)', async () => {
    const { fadeWhenGreen } = await import('./learnTurnDoor');
    expect(fadeWhenGreen('trade', TWO, new Set(), undefined, null)).toBe(TWO);
    expect(fadeWhenGreen('trade', TWO, null, undefined, null)).toBe(TWO);
    expect(fadeWhenGreen('trade', TWO, new Set(['hung-material']), undefined, null)).toBe(TWO);
  });
  it('a lane whose held half is not wired never fades — the app cannot see it green', async () => {
    const { fadeWhenGreen } = await import('./learnTurnDoor');
    // blunderCheck is tagged hung-material but only speaks on a slip.
    expect(fadeWhenGreen('blunderCheck', TWO, new Set(['hung-material']), undefined, null)).toBe(TWO);
  });
  it('a warning said BEFORE the move fades on its skill proven elsewhere (David 2026-10-18)', async () => {
    const { fadeWhenGreen } = await import('./learnTurnDoor');
    const WARN = 'This loses the game if you ignore it — their bishop on g4 hits your queen on d1. Guarding it does not save it.';
    expect(fadeWhenGreen('threat', WARN, new Set(['missed-opponents-threat']), undefined, null)).toBe('This loses the game if you ignore it — their bishop on g4 hits your queen on d1.');
    expect(fadeWhenGreen('threat', WARN, new Set(), undefined, null)).toBe(WARN);
  });
  it('the door records the fade on its row', () => {
    const d = decideTurn([{ lane: 'trade', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: TWO, fen: FEN }], undefined, undefined, null, new Set(['bad-trade']));
    expect(d.faded).toEqual(['trade']);
    const cold = decideTurn([{ lane: 'trade', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: TWO, fen: FEN }], undefined, undefined, null, null);
    expect(cold.faded).toEqual([]);
  });
});

describe('the verdict on the student\'s own move is never held (Learn walk 2026-10-01, game 1 ply 66)', () => {
  it('a back-rank threat leads and the blunder grade still speaks', () => {
    const fen = '4r2k/pp1R2pp/5r2/2P5/1P4P1/7P/3KR3/8 b - - 0 34';
    const d = decideTurn([
      { lane: 'threat', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Watch out — your king on h8 has no escape square and the back rank can be invaded from e2.', fen, squares: ['h8', 'e2'] },
      { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Rf6 was a blunder — it let them win the pawn on e2. Rc8 was the move.', fen, squares: ['f6', 'c8'] },
    ]);
    expect(d.spoke).toContain('threat');
    expect(d.spoke).toContain('mistake');
  });
});

describe('beginner mode — the fundamental behind a slip always rides (David 2026-10-02)', () => {
  const LEAD = 'Their knight on c6 defends the pawn on e5.';
  const FUND = 'You moved the same piece twice — develop a new one first.';
  const facts = (): Parameters<typeof decideTurn>[0] => [
    { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: LEAD, fen: FEN, squares: ['c6', 'e5'] },
    { lane: 'fundamental', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: FUND, fen: FEN, squares: ['g1'] },
  ];

  it('an unrelated, unstaked aside waits for everyone else (2026-10-06: important is computed)', () => {
    const d = decideTurn(facts());
    expect(d.held).toContain('fundamental');
    expect(d.pkg.spoken).not.toContain('same piece twice');
  });

  it('spoken for a beginner, without changing what leads', () => {
    const d = decideTurn(facts(), undefined, undefined, null, null, true);
    expect(d.spoke).toContain('fundamental');
    expect(d.lead?.lane).toBe('mistake');
    expect(d.pkg.spoken).toContain('same piece twice');
  });
});

describe('ONE ORDER, NO HOLD (David 2026-10-05)', () => {
  const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  it('a staked fact leads over a higher-lane unstaked one, and both speak', () => {
    const d = decideTurn([
      { lane: 'planArc', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their plan is the queenside push.', fen: FEN, squares: ['b5'] },
      { lane: 'positionFacts', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their knight on c6 is the glue — it alone holds e5.', fen: FEN, squares: ['c6', 'e5'], stakes: { points: 3, plies: 1 } },
    ]);
    expect(d.lead?.lane).toBe('positionFacts');
    expect(d.spoke).toEqual(expect.arrayContaining(['positionFacts', 'planArc']));
  });
  it('five IMPORTANT facts on one move (a pawn or more at stake each): all five speak', () => {
    const st = { points: 1.5, plies: 0 };
    const d = decideTurn([
      { lane: 'moveIntent', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your move stops Bb4.', fen: FEN, squares: ['b4'], stakes: st },
      { lane: 'planArc', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their plan is the queenside push.', fen: FEN, squares: ['b5'], stakes: st },
      { lane: 'openingIdea', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Masters break with d5 here.', fen: FEN, squares: ['d5'], stakes: st },
      { lane: 'gap', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their move left f7 undefended.', fen: FEN, squares: ['f7'], stakes: st },
      { lane: 'positionFacts', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Keep the tension on e5.', fen: FEN, squares: ['e5'], stakes: st },
    ]);
    expect(d.spoke).toHaveLength(5);
  });
  it('five small asides: the lead and what must ride speak, the rest waits (not laborious)', () => {
    const d = decideTurn([
      { lane: 'moveIntent', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your move stops Bb4.', fen: FEN, squares: ['b4'] },
      { lane: 'openingIdea', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Masters break with d5 here.', fen: FEN, squares: ['d5'] },
      { lane: 'gap', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their move left f7 undefended.', fen: FEN, squares: ['f7'] },
      { lane: 'positionFacts', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Keep the tension on e5.', fen: FEN, squares: ['e5'], stakes: { points: 0.3, plies: 0 } },
    ]);
    expect(d.spoke.length).toBeLessThan(4);
    expect(d.held.length).toBeGreaterThan(0);
  });
});

describe('a danger turn stays on the danger (prod tape 2026-10-06)', () => {
  const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  it('an off-topic plan waits; a fact on the danger squares speaks', () => {
    const d = decideTurn([
      { lane: 'threat', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Careful — your queen on d1 is attacked.', fen: FEN, squares: ['d1', 'g4'] },
      { lane: 'planArc', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their plan is the queenside push.', fen: FEN, squares: ['b5'] },
      { lane: 'moveIntent', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your move guards g4.', fen: FEN, squares: ['g4'] },
    ]);
    expect(d.spoke).toEqual(expect.arrayContaining(['threat', 'moveIntent']));
    expect(d.pkg.spoken).not.toContain('queenside push');
  });
});

describe('one claim, one seat (unity U6, Learn walk #26)', () => {
  // Black's pawn on d5 stands between White's rook on d1 and Black's queen on
  // d8: one geometry, read twice from opposite sides.
  const FEN = '3q2k1/5ppp/8/3p4/8/8/5PPP/3R2K1 w - - 0 1';
  it('two facts on the same squares speak once — the bigger stake wins', () => {
    const d = decideTurn([
      { lane: 'theirIntent', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their pawn on d5 is a discovered attack in waiting against the rook on d1.', fen: FEN, squares: ['d5', 'd1', 'd8'] },
      { lane: 'tactic', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your rook on d1 pins their pawn on d5 against their queen on d8.', fen: FEN, squares: ['d1', 'd5', 'd8'] },
    ]);
    expect(d.spoke).toEqual(['tactic']);
    expect(d.held).toContain('theirIntent');
  });
  it('facts on different squares both stay in the running', () => {
    const d = decideTurn([
      { lane: 'positional', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your pawn on h2 is weak.', fen: FEN, squares: ['h2'] },
      { lane: 'tactic', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your rook on d1 pins their pawn on d5 against their queen on d8.', fen: FEN, squares: ['d1', 'd5', 'd8'] },
    ]);
    expect(d.held).not.toContain('tactic');
  });
});

describe('ONE DOOR — Learn is a posture of coachTurn (one coach P1, 2026-10-07)', () => {
  const LEAD = 'Their knight on c6 defends the pawn on e5.';
  const FUND = 'You moved the same piece twice — develop a new one first.';
  const facts = (): Parameters<typeof decideTurn>[0] => [
    { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: LEAD, fen: FEN, squares: ['c6', 'e5'] },
    { lane: 'fundamental', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.method, text: FUND, fen: FEN, squares: ['g1'] },
  ];

  it('the door decides exactly what the Learn ranking decided — nothing changed on the way in', async () => {
    const { coachTurn } = await import('./coachDecider');
    for (const beginner of [false, true]) {
      const viaDoor = coachTurn({ posture: 'learn', turn: { kind: 'phase', ply: 1, slipCp: null, priceSettled: true, price: null, midExchange: null, decision: null }, facts: laneFacts(facts()), priorLead: null, green: null, beginner, turnHolds: new Set(), owner: 'open', chance: null });
      // The same turn on both paths (fix A: the turn's moment decides its slots).
      const direct = decideTurn(facts(), undefined, undefined, null, null, beginner, { kind: 'phase', ply: 1, slipCp: null, priceSettled: true, price: null, midExchange: null, decision: null });
      expect(viaDoor).toEqual(direct);
    }
  });

  it('a conclusion on the "stated" escape is counted on the decision — Learn answers the same ledger as review', () => {
    const d = decideTurn(facts(), undefined, undefined, null, null, true);
    expect(d.spoke).toContain('mistake');
    expect(d.unprovenLanes).toEqual(['mistake']);
    expect(d.unproven).toBe(1);
    // A method line has a reason not to need one — it is not counted.
    expect(d.unprovenLanes).not.toContain('fundamental');
  });
});

describe('a mate turn stays on the mate (hard-question walk 2026-10-11, 21.e6)', () => {
  it('the allowed mate speaks; the weak-pawn aside and the plan wait', () => {
    const F = '2r2r1k/pp5p/2q1P3/8/4pN2/4P1Q1/bPP2P2/2KR2N1 w - - 1 22';
    const d = decideTurn([
      { lane: 'register', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'A structural cost: e6 is a weak pawn now.', fen: F, squares: ['e6'], stakes: { points: 1, plies: 2 } },
      { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'e6 was a blunder — it let them force mate in 6.', fen: F, stakes: mateStakes('them', 11, true) },
    ]);
    expect(d.spoke).toContain('mistake');
    expect(d.spoke).not.toContain('register');
  });
});

describe('a verdict turn stays on the verdict (the "very good" bar, 2026-10-11)', () => {
  it('Qg3+: the blunder and its why speak; the route aside waits', () => {
    const F = '2r1qr1k/pp5p/8/4P3/4pN2/4P1Q1/bPP2P2/2KR2N1 w - - 2 21';
    const d = decideTurn([
      { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Qg3+ was a blunder — it let them go after your king.', fen: F, stakes: { points: 4, plies: 0 } },
      { lane: 'planArc', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: "Don't park a piece on f3 — it's the first stop for your knight on g1.", fen: F, squares: ['f3', 'g1'] },
    ]);
    expect(d.spoke).toContain('mistake');
    expect(d.spoke).not.toContain('planArc');
  });
});

describe('your forced mate comes before their threat (2026-10-13)', () => {
  // White to move: Qxf7 is mate. Black's knight on c6 can still go to d4.
  const F = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
  const threat = { lane: 'threat' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'They threaten Nd4, hitting c2.', fen: F, squares: ['c6', 'd4', 'c2'], stakes: { points: 5, plies: 2 } };
  const mate = (forced: boolean) => ({ lane: 'kingAttack' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Qxf7 is mate — the queen takes on f7 and the king has no square.', fen: F, squares: ['h5', 'f7', 'e8'], stakes: mateStakes('you', 0, forced) });

  it('a forced mate of yours holds their threat', () => {
    const d = decideTurn([threat, mate(true)]);
    expect(d.spoke).toContain('kingAttack');
    expect(d.spoke).not.toContain('threat');
  });

  it('a mate you only threaten does not (they move first)', () => {
    const d = decideTurn([threat, mate(false)]);
    expect(d.spoke).toContain('threat');
  });
});

describe('a REASON outranks a description (David 2026-10-13: "value why statements over others")', () => {
  const lead = { lane: 'movePoint' as LearnLane, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your knight on f3 attacks the pawn on e5.', fen: FEN, squares: ['f3', 'e5'], stakes: { points: 1, plies: 1 } };
  const rule = 'Castle soon: a king left in the middle gets caught the moment the center opens.';
  it('a position fact whose role TEACHES speaks beside the lead', () => {
    const d = decideTurn([lead, { lane: 'positionFacts', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: rule, fen: FEN, squares: ['e1'], role: 'teach' }]);
    expect(d.pkg.spoken).toContain('gets caught');
    expect(d.held).not.toContain('positionFacts');
  });
  it('the same line marked DESCRIBE stays held, as a description always was', () => {
    const d = decideTurn([lead, { lane: 'positionFacts', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: rule, fen: FEN, squares: ['e1'], role: 'describe' }]);
    expect(d.pkg.spoken).not.toContain('gets caught');
    expect(d.held).toContain('positionFacts');
  });
  it('the producer passes the role from the ONE table over its clause kind', () => {
    expect(TEACH_CODE).toMatch(/lines: c\.lines, stakes: c\.stakes \?\? undefined, role: FACT_ROLE\[c\.kind\], factKind: c\.kind, skill: c\.skill, \.\.\.\(c\.heldForm \? \{ heldForm: c\.heldForm \} : \{\}\) \}/);
  });
});

describe('a forced mate leads however far away it is (Learn walk 2026-10-14)', () => {
  it('"Bd6 was a blunder — it let them force mate in 12" leads a critical-moment line', () => {
    const d = decideTurn([
      { lane: 'timing', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Critical moment — only one move limits the damage. Slow down here.', fen: FEN, stakes: { points: 3, plies: 0 } },
      { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Bc4 was a blunder — it let them force mate in 12.', fen: FEN, stakes: mateStakes('them', 23, true) },
    ]);
    expect(d.lead?.lane).toBe('mistake');
    // A mate turn stays on the mate: the critical-moment line waits.
    expect(d.pkg.spoken).toBe('Bc4 was a blunder — it let them force mate in 12.');
    expect(d.held).toContain('timing');
  });
});

describe('the turn holds decide before its lead (Learn audit 2026-10-14, LD2)', () => {
  it('a far mate holds the board read — and the lead is the mate verdict that spoke, never the held read', () => {
    const d = decideTurn([
      { lane: 'checkMethod', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Before you let go of a piece, run checks, captures and threats for them.', fen: FEN },
      { lane: 'positionFacts', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'The centre is still closed.', fen: FEN, stakes: costStakes(300) ?? undefined },
      { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Bc5 was a blunder — it let them force mate in 14.', fen: FEN, stakes: mateStakes('them', 27, true) },
    ]);
    expect(d.held).toContain('positionFacts');
    expect(d.spoke).toEqual(['mistake']);
    expect(d.lead?.lane).toBe('mistake');
  });
});

describe('a book departure is never said without its reason (Learn audit 2026-10-14, game 1)', () => {
  const RUY = 'r2qk2r/2p1bppp/p1np1n2/1p2p3/4P1b1/1BPP1N2/PP3PPP/RNBQR1K1 w kq - 1 9';
  it('a threat turn keeps the book move beside the departure it explains', () => {
    const d = decideTurn([
      { lane: 'threat', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Watch out — their bishop on g4 pins your knight on f3 against your queen on d1.', fen: RUY, squares: ['g4', 'f3', 'd1'] },
      { lane: 'opening', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.name, text: 'You left the book with d3.', fen: RUY },
      { lane: 'bookMove', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'The usual move there brings the last knight out toward d2.', fen: RUY, squares: ['b1', 'd2'], role: 'teach' },
    ]);
    expect(d.spoke).toContain('opening');
    expect(d.spoke).toContain('bookMove');
  });
});

describe('the blunder check rides with the verdict it explains (Learn audit 2026-10-14)', () => {
  it('a verdict turn keeps the line that names what the move lost', () => {
    const F = '2kr1b1r/ppp2ppp/2n1pn2/q2P4/6b1/2N2N1P/PPPB1PP1/R2QKB1R w KQ - 0 9';
    const d = decideTurn([
      { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'e6 was a blunder — it cost three or four points of advantage.', fen: F, stakes: costStakes(350) ?? undefined },
      { lane: 'blunderCheck', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.method, text: 'Blunder check before you let go of a piece: run CCT for them — what checks, captures and threats do they have once it lands? Here the answer was your bishop on g4.', fen: F, squares: ['g4'], stakes: { points: 3, plies: 1 } },
    ]);
    expect(d.spoke).toContain('mistake');
    expect(d.spoke).toContain('blunderCheck');
  });
});

describe('the door says whether the student\'s own move got its reason (David 2026-10-14)', () => {
  it('an own-move lane that spoke is emitted as its DNA beat; a board read alone is null', async () => {
    const { onLearnTurn } = await import('./coachDecisionEvents');
    const rows: Array<{ ownMove: string | null }> = [];
    const off = onLearnTurn((r) => rows.push(r));
    decideTurn([{ lane: 'pieceQuality', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your knight on f3 attacks the pawn on e5.', fen: FEN, squares: ['f3', 'e5'] }]);
    decideTurn([{ lane: 'coachMistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'I slipped there — that knight move left f7 loose.', fen: FEN }]);
    decideTurn([{ lane: 'movePoint', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your knight on f3 attacks the pawn on e5, so they must guard it.', fen: FEN, squares: ['f3', 'e5'] }]);
    off();
    expect(rows.map((r) => r.ownMove)).toEqual([null, null, 'affirm']);
  });
});

describe('the row names WHAT spoke inside a many-fact lane (A-plan P0)', () => {
  it('a position-facts weighing is emitted as its kind, so the grade can count choices', async () => {
    const { onLearnTurn } = await import('./coachDecisionEvents');
    const rows: Array<{ spokeKinds?: string[] }> = [];
    const off = onLearnTurn((r) => rows.push(r));
    decideTurn([{ lane: 'positionFacts', factKind: 'deliberation', role: 'teach', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Bxf7+ looks tempting, but after Kxf7 the bishop is simply gone.', fen: FEN, squares: ['f7'] }]);
    off();
    expect(rows[0]?.spokeKinds).toEqual(['deliberation']);
  });
});

describe('a good move always gets its own reason (David 2026-10-14)', () => {
  it('the same reason for the move is said once, not by two lanes (prod walk 2026-10-18)', () => {
    // The exact Learn turn from prod: the strong-choice affirmation and the
    // queen's rescue rule both explained …Qa5, and both spoke.
    const B = 'rnb1kbnr/ppp1pppp/8/q7/8/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 4';
    const A = 'rnb1kbnr/ppp1pppp/8/q7/3P4/2N5/PPP2PPP/R1BQKBNR b KQkq - 0 4';
    const d = decideTurn([
      { lane: 'theirIntent', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'They play d4 first, to free their bishop on c1 for Bd2.', fen: B, squares: ['d4', 'd2'] },
      { lane: 'strongChoice', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.description, claims: ['strong-choice:affirm'], text: "That's what strong players play here — it saves it from their knight on c3, and hits it back from a5; it also lines up an x-ray at their rook on a1.", fen: B, squares: [] },
      { lane: 'structureJudgement', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your bishop on f8 looks dead for now, but your pawns on c7 and e7 are what block it — moving them brings it to life.', fen: A, squares: ['f8'] },
      { lane: 'positionFacts', factKind: 'rule', role: 'teach', ownMoveReason: true, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your Qa5 saves it from their knight on c3, and hits it back from a5.', fen: B },
    ]);
    const said = d.pkg.kept.map((f) => f.text).join(' ');
    expect(said.match(/saves it from their knight on c3/g)?.length).toBe(1);
  });

  // A good move's turn is a DECISION. FIX C: its why is the why unit's (said
  // once by the mistake turn), so neither wave of the door says the move's
  // reason; their move still speaks in its own slot.
  it('one reason for the move across BOTH waves: the why unit\'s, never the door\'s (Learn tape 2026-10-19)', () => {
    const B = 'rnb1kbnr/ppp1pppp/8/q7/8/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 4';
    // The unit was built (a decision whose unit is missing speaks the door's
    // own why — whyUnit.boards.test.ts).
    const dec = { kind: 'late' as const, ply: 6, slipCp: null, priceSettled: true, price: null, midExchange: null, decision: 'clear-best' as const, whyUnit: 'built' as const };
    const first = decideTurn([
      { lane: 'strongChoice', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.description, claims: ['strong-choice:affirm'], text: "That's what strong players play here — it saves it from their knight on c3, and hits it back from a5.", fen: B, squares: [] },
    ], undefined, undefined, null, null, false, dec);
    const prior = new Set(spokenSentenceKeys(first.pkg));
    const second = decideTurn([
      { lane: 'theirIntent', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'They play d4 first, to free their bishop on c1 for Bd2.', fen: B, squares: ['d4', 'd2'] },
      { lane: 'positionFacts', factKind: 'rule', role: 'teach', ownMoveReason: true, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your queen to a5 saves it from their knight on c3, and hits it back from a5.', fen: B },
    ], undefined, prior, null, null, false, { ...dec, kind: 'instant' as const });
    expect(first.pkg.kept.map((f) => f.text).join(' ')).not.toMatch(/saves it from/);
    expect(second.pkg.kept.map((f) => f.text).join(' ')).not.toMatch(/saves it from/);
    expect(second.pkg.kept.map((f) => f.text).join(' ')).toMatch(/free their bishop/);
  });

  it('their move gets one reason too, across both waves (Learn tape 2026-10-29: d4 explained twice)', () => {
    const B = 'rnb1kbnr/ppp1pppp/8/q7/3P4/2N5/PPP2PPP/R1BQKBNR b KQkq - 0 4';
    // A turn Learn speaks on with a their-move slot: a decision (FIX C step 1 —
    // a correction's their-move slot is the ladder's).
    const turn = { kind: 'late' as const, ply: 6, slipCp: null, priceSettled: true, price: null, midExchange: null, decision: 'clear-best' as const };
    const one = decideTurn([
      { lane: 'theirIntent', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their d4 frees their bishop on c1 to come out with bishop to d2.', fen: B, squares: ['d4', 'c1', 'd2'] },
      // The board job, as `theirBoardPoint` emits it: the fallback reason for
      // their move, which gives way to a sharper computer's.
      { lane: 'theirPurpose', role: 'teach', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.description, text: 'Their d4 stakes a claim in the center and opens lines for the pieces.', fen: B, squares: ['d4'], claims: [`their-board:d4:${B.split(' ').slice(0, 2).join(' ')}`] },
    ], undefined, undefined, null, null, false, turn);
    const said = one.pkg.kept.map((f) => f.text).join(' ');
    expect(said).toMatch(/frees their bishop/);
    expect(said).not.toMatch(/stakes a claim/);
    const prior = new Set(spokenSentenceKeys(one.pkg));
    const next = decideTurn([
      { lane: 'theirPurpose', role: 'teach', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.description, text: 'Their d4 opens the c1–h6 diagonal for the bishop.', fen: B, squares: ['d4'] },
    ], undefined, prior, null, null, false, { ...turn, kind: 'instant' as const });
    expect(next.pkg.kept.map((f) => f.text).join(' ')).not.toMatch(/Their d4/);
  });

  it('the move\'s point speaks even when a plan leads the turn', () => {
    const d = decideTurn([
      { lane: 'planArc', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: "Their plan is taking shape: the knight's walk to e5.", fen: FEN, squares: ['e5'] },
      { lane: 'movePoint', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.description, text: 'That gets your last piece into the game, so your rooks can connect.', fen: FEN, squares: [] },
    ]);
    expect(d.spoke).toContain('movePoint');
  });
});

describe('no word cap — length never decides what speaks (David 2026-10-15)', () => {
  it('every reason for a slip speaks, however long the turn runs', () => {
    const pad = (w: string, n: number): string => `This ${Array.from({ length: n }, () => w).join(' ')} happened.`;
    const d = decideTurn([
      { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: pad('mistake', 20), fen: FEN, stakes: costStakes(300) ?? undefined },
      { lane: 'blunderCheck', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: pad('check', 25), fen: FEN, stakes: costStakes(300) ?? undefined },
      { lane: 'fundamental', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: pad('rule', 26), fen: FEN, stakes: costStakes(100) ?? undefined },
      { lane: 'drawback', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: pad('cost', 27), fen: FEN, stakes: costStakes(50) ?? undefined },
    ]);
    expect(d.spoke).toEqual(expect.arrayContaining(['mistake', 'blunderCheck', 'fundamental', 'drawback']));
  });
  it('a plan keeps its how-to beside a danger and the move\'s own reason', () => {
    const pad = (w: string, n: number): string => `This ${Array.from({ length: n }, () => w).join(' ')} happened.`;
    const plan = "The plan from here is to attack their king on e1 before it gets out. Here's how: tuck your own king away, double your rooks on the open d-file, bring pieces in with tempo, and look for a sacrifice on d2 or f2.";
    const d = decideTurn([
      { lane: 'positionFacts', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: pad('danger', 26), fen: FEN, squares: ['d6'], stakes: costStakes(300) ?? undefined },
      { lane: 'moveIntent', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: pad('reason', 18), fen: FEN, squares: ['f5'] },
      { lane: 'planArc', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: plan, fen: FEN, squares: ['e1'] },
    ]);
    expect(d.pkg.kept.map((f) => f.text)).toContain(plan);
  });
});

describe('the turn\'s lead is a fact that spoke (prod Learn audit 2026-10-29, ply 18: LD2)', () => {
  it('a lead held by "one habit a turn" hands the lead to what spoke', () => {
    // The prod turn: the blunder check led (its stake), the mistake verdict
    // carried its own habit, and "one habit a turn" kept the verdict's — the
    // row still named the held blunder check as the lead, and the next wave
    // anchored on a sentence nobody heard.
    // FIX C step 1: on a correction both lanes are the ladder's, so the lead
    // rule is read on an open turn (no moment).
    const d = decideTurn([
      { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, claims: ['method:what-it-left'], text: 'Bishop to d6 was a mistake. The question that catches this: what did their last move attack?', fen: FEN, squares: ['d6'], stakes: costStakes(242) ?? undefined },
      { lane: 'blunderCheck', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.method, claims: ['method:blunder-check'], text: 'Blunder check before you let go of a piece: run CCT for them. Here the answer was your rook on h8.', fen: FEN, squares: ['h8'], stakes: { points: 5, plies: 1 } },
    ], undefined, undefined, null, null, false, null);
    expect(d.spoke.length).toBeGreaterThan(0);
    if (d.lead) expect(d.spoke).toContain(d.lead.lane);
  });
});

describe('the habit closes the turn, the verdict opens it (Learn tape 2026-10-15)', () => {
  it('a big-stake blunder check still speaks AFTER the mistake it explains', () => {
    const verdict = 'Castle queenside was a mistake — it cost more than a point of advantage.';
    const habit = 'Blunder check before you let go of a piece: run CCT for them. Here the answer was your bishop on g4.';
    const d = decideTurn([
      { lane: 'blunderCheck', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: habit, fen: FEN, squares: ['g4'], stakes: costStakes(300) ?? undefined },
      { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: verdict, fen: FEN, squares: ['e8', 'c8'], stakes: costStakes(120) ?? undefined },
    ]);
    expect(d.pkg.spoken.indexOf('was a mistake')).toBeGreaterThanOrEqual(0);
    expect(d.pkg.spoken.indexOf('was a mistake')).toBeLessThan(d.pkg.spoken.indexOf('Blunder check'));
  });
});

describe('Learn tries the plan thread on a copy and adopts only what spoke (A-plan P3)', () => {
  it('the live thread is never handed to the producer, and the door\'s kept claims decide', () => {
    expect(TEACH_CODE).toMatch(/readBoardAll\('planThread', \{\s*thread: planTrial,/);
    expect(TEACH_CODE).toMatch(/adoptPlanTrial\(desk\.thread, planTry\.trial, planTry\.offered, hintPkg\.kept\.flatMap/);
    // The trial is a copy of the story's thread, and what spoke goes back to it.
    expect(TEACH_CODE).toMatch(/const planTrial = story\.plans\(\)\.thread;/);
    expect(TEACH_CODE).toMatch(/\)\) learnMemRef\.current\.story\.setPlans\(gameRef\.current\.plies, desk\);/);
  });
});


describe('their next idea speaks by what it would win (A-plan P2, prod Learn 2026-10-16)', () => {
  const lead = { lane: 'movePoint' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'That gets your last piece into the game, so your rooks can connect.', fen: FEN, squares: ['c1', 'd2'] };
  const theirs = (points: number) => ({ lane: 'theirIntent' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their knight on c6 is getting ready for …Nd4, to hit your knight on f3.', fen: FEN, squares: ['c6', 'd4'], stakes: { points, plies: 1 } });
  it('a preparation that wins a pawn and more speaks beside a lead it shares no square with', () => {
    expect(decideTurn([lead, theirs(2)]).spoke).toContain('theirIntent');
  });
  it('…when another computed fact leads the wave (the prod case: held as an aside 6 of 8)', () => {
    const other = { lane: 'structureJudgement' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your pawn on e4 is the one they can lean on now.', fen: FEN, squares: ['e4'], stakes: { points: 3, plies: 0 } };
    expect(decideTurn([other, theirs(1.5)]).spoke).toContain('theirIntent');
    // Unstaked it speaks too now: it is their move's one reason, said beside
    // the board's idea (WO-THINK-01 — what their move changed is a step of the
    // thought, never an aside). A second reason for the same move waits.
    const unstaked = { ...theirs(1.5), stakes: undefined };
    const second = { lane: 'theirPurpose' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their knight on c6 adds a guard to e5.', fen: FEN, squares: ['c6', 'e5'] };
    const d = decideTurn([other, unstaked, second]);
    expect(d.spoke.filter((l) => l === 'theirIntent' || l === 'theirPurpose')).toHaveLength(1);
  });
  it('Learn stakes it at emission and commits its principle only when it speaks', () => {
    expect(TEACH_CODE).toMatch(/prep\.gainCp > 0 \? \{ points: prep\.gainCp \/ 100, plies: 1 \} : undefined/);
    expect(TEACH_CODE).not.toMatch(/for \(const k of (?:theirRule|prepRule)\.keys\) learnMemRef\.current\.principleTaught\.add/);
  });
});

describe('a plan trial whose lines were all graded away is not adopted (prod Learn 2026-10-17)', () => {
  it('Learn adopts an empty trial only when nothing was produced', () => {
    expect(TEACH_CODE).toMatch(/if \(plansNow\.length === 0\) story\.setPlans\(gameRef\.current\.plies, \{ \.\.\.story\.plans\(\), thread: planTrial \}\);\s*else if \(planOffered\.length > 0\) planTrialRef\.current =/);
  });
});

describe('the choices speak by what they decide (A-plan P1, prod Learn 2026-10-17: choices 1 of 67 turns)', () => {
  const lead = { lane: 'movePoint' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'That gets your last piece into the game, so your rooks can connect.', fen: FEN, squares: ['c1', 'd2'] };
  it('count-before-you-take carries the exchange net and speaks beside an unrelated lead', () => {
    const read = readBoard('countMethod', { fenBefore: '4k3/8/2p1p3/3p4/8/2N5/8/4K3 w - - 0 1', playedSan: 'Nxd5', student: 'w', costCp: 200 });
    const cnt = read ? { lane: 'countMethod' as const, namesStudentMove: NAMES_NO_MOVE, proof: read.proof, text: read.text, fen: FEN, squares: read.squares, stakes: read.stakes } : null;
    expect(cnt && isStaked(cnt.stakes) ? cnt.stakes.points : 0).toBeGreaterThanOrEqual(1);
    expect(decideTurn([lead, cnt!]).spoke).toContain('countMethod');
  });
  it('the priority before the move is a reason, never an aside', () => {
    const pri = { lane: 'priorityFirst' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: "What's the priority here? Their pawn on d5 — it's isolated.", fen: FEN, squares: ['d5'], role: 'teach' as const };
    // A staked fact leads the turn, as on prod, where it was held 2 of 2.
    const staked = { ...lead, stakes: { points: 3, plies: 0 } };
    expect(decideTurn([staked, pri]).spoke).toContain('priorityFirst');
    // The idea for the move to come is ONE thread (WO-THINK-01): the priority
    // leads it, and an unrelated second idea waits for a calm move.
    const aside = { lane: 'structureJudgement' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Their pawn on h7 is the one to aim at later.', fen: FEN, squares: ['h7'], role: 'teach' as const };
    const d = decideTurn([staked, pri, aside]);
    expect(d.spoke).toContain('priorityFirst');
    expect(d.spoke).not.toContain('structureJudgement');
  });
  it('Learn hands both to the door with their stake and role', () => {
    // The count reads the student's own move, priced by the turn's slip (2026-10-28).
    expect(TEACH_CODE).toMatch(/readBoard\('countMethod', \{ fenBefore: b\.fen\(\), playedSan: h\[h\.length - 2\], student: studentCC, costCp: args\.slipCp \}\)/);
    expect(TEACH_CODE).toMatch(/lane: 'countMethod' as const, computer: countRead\.computer, text: countRead\.text, fen: args\.fenAfterReply, squares: countRead\.squares, claims: countRead\.claims, stakes: countRead\.stakes \?\? undefined, role: countRead\.role/);
    expect(TEACH_CODE).not.toMatch(/readBoard\('countMethod', \{ fen: probe\.fen\(\)/);
    // One forwarder for every computed hint — arrows, stakes and role ride.
    expect(TEACH_CODE).toMatch(/queueSpokenHint\(fen, \{ lane: hint\.lane, computer: hint\.computer, text: hint\.text, proof: hint\.proof, namesStudentMove: hint\.namesStudentMove, squares: hint\.squares, claims: hint\.claims, gradeFen, arrows: hint\.arrows, stakes: hint\.stakes \?\? undefined, role: hint\.role, ownMoveReason: hint\.ownMoveReason, \.\.\.\(hint\.heldForm \? \{ heldForm: hint\.heldForm \} : \{\}\) \}\)/);
    expect(TEACH_CODE).not.toMatch(/queueSpokenHint\([^,\n]*, \{ text: (\w+)\.text, lane: \1\.lane, proof: \1\.proof, squares: \1\.squares, claims: \1\.claims \}\)/);
    // Priority-first speaks its reason with NO arrow: the arrow would be the answer.
    expect(TEACH_CODE).toMatch(/queueSpokenHint\(probe\.fen\(\), \{ computer: 'buildPriorityFirst', text: pfLine, lane: 'priorityFirst', [^\n]*, squares: \[pf\.targetSquare\], role: 'teach' \}\)/);
    expect(TEACH_CODE).not.toMatch(/source: 'learn\.priorityFirst'/);
  });
});

describe('prevention closes its loop (A-plan P2, 2026-10-17)', () => {
  const B = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  it('a move from the named board that takes their prepared move away is the stop', () => {
    expect(preventsNamedIdea({ uci: 'c6d4', fen: B }, B.replace(' 2 3', ' 4 9'), 'c6d4')).toBe(true);
    expect(preventsNamedIdea({ uci: 'c6d4', fen: B }, B, 'f8c5')).toBe(false);
    expect(preventsNamedIdea(null, B, 'c6d4')).toBe(false);
    expect(preventsNamedIdea({ uci: 'c6d4', fen: B }, B.replace(' w ', ' b '), 'c6d4')).toBe(false);
  });
  it('the stop, staked at the threat, speaks beside an unrelated staked lead', () => {
    const lead = { lane: 'structureJudgement' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your pawn on e4 is the one they can lean on now.', fen: FEN, squares: ['e4'], stakes: { points: 3, plies: 0 } };
    const stop = { lane: 'moveIntent' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: `The point of c3: it takes …Nd4 away. ${STOPPED_THEIR_IDEA}`, fen: FEN, squares: ['c6', 'd4'], stakes: preventStakes({ threatCp: 150 }), factKind: 'stopped' };
    expect(decideTurn([lead, stop]).spoke).toContain('moveIntent');
  });
  it('Learn remembers their prepared move and stakes + tags the stop', () => {
    expect(TEACH_CODE).toMatch(/learnMemRef\.current\.theirPrep = \{ uci: prep\.uci, fen: fenAfterReply \}/);
    expect(TEACH_CODE).toMatch(/stakes: preventStakes\(intent\.prevents\), factKind: intent\.prevents \? 'stopped' : undefined \}\)/);
  });
});

describe('a structure judgement is a reason, never an aside (A-plan P3, prod Learn: held 10 of 23)', () => {
  it('the registry carries the teaching role and Learn hands it to the door', () => {
    const KP = '3q2k1/5ppp/8/3p4/4p3/2N3P1/PP3PBP/6K1 w - - 0 20';
    const reads = readBoardAll('structureBoard', { fen: KP, student: 'w' });
    const key = reads.find((r) => /key pawn/.test(r.text));
    expect(key?.role).toBe('teach');
    const lead = { lane: 'movePoint' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'That gets your knight into the game.', fen: KP, squares: ['c3'], stakes: { points: 3, plies: 0 } };
    const sj = { lane: 'structureJudgement' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: key!.text, fen: KP, squares: key!.squares, role: key!.role };
    expect(decideTurn([lead, sj]).spoke).toContain('structureJudgement');
    // One thread for the move to come (WO-THINK-01): a second judgement about
    // other squares waits behind the one that leads.
    const other = { ...sj, text: 'The bishop on g2 is your best piece.', squares: ['g2'], role: 'teach' as const };
    expect(decideTurn([lead, sj, other]).spoke.filter((l) => l === 'structureJudgement')).toHaveLength(1);
    expect((TEACH_CODE.match(/lane: 'structureJudgement', proof: st\.proof, namesStudentMove: false, squares: st\.squares, claims: st\.claims, stakes: st\.stakes \?\? undefined, role: st\.role \}\)/g) ?? []).length).toBe(2);
  });
});

describe('the fade follows the heat map: amber one short line, green silent (David 2026-11-16)', () => {
  const THREE = 'That trade gives up your better minor piece. Your bishop on c4 has open diagonals. Keep the bishop that has open diagonals and trade the one blocked by its own pawns.';
  it('a green skill says nothing', async () => {
    const { fadeWhenGreen } = await import('./learnTurnDoor');
    expect(fadeWhenGreen('trade', THREE, new Map([['bad-trade', 'silent' as const]]), undefined, null)).toBe('');
  });
  it('an amber skill keeps the point alone; an unknown skill keeps the whole lesson', async () => {
    const { fadeWhenGreen } = await import('./learnTurnDoor');
    expect(fadeWhenGreen('trade', THREE, new Map([['bad-trade', 'short' as const]]), undefined, null)).toBe('That trade gives up your better minor piece.');
    expect(fadeWhenGreen('trade', THREE, new Map([['hung-material', 'short' as const]]), undefined, null)).toBe(THREE);
  });
  it('the hold rate decides the level: green is silent, short (amber) is one line, red and grey are full', async () => {
    const { fadeLevelFor } = await import('./fadeText');
    const t = (state: HeatTileT['state']): HeatTileT =>
      ({ tag: 'hung-material', label: 'x', state, hold: { posed: 20, held: 0, heldWeight: 0, missed: 0, rate: 0 }, openCount: 0, openWeight: 0, held: 0, broken: 0, heldStreak: 0, streakGames: 0, progress: 0 });
    expect(fadeLevelFor(t('green'))).toBe('silent');
    expect(fadeLevelFor(t('short'))).toBe('short');
    expect(fadeLevelFor(t('grey'))).toBeNull();
    expect(fadeLevelFor(t('red'))).toBeNull();
    expect(fadeLevelFor(undefined)).toBeNull();
    expect(readFileSync('src/services/weaknessSignalLoader.ts', 'utf8')).toMatch(/recordLevels\(r\.heat, layerStandings\(r\.weaknesses, r\.capabilities\)\)/);
    expect(TEACH_CODE).toMatch(/const provenTagsRef = useFadeLevels\(\);/);
  });
});

describe('rules and theory fade per skill (item 8, 2026-10-17)', () => {
  const RULE = 'Your Nf3 develops a piece toward the centre. A piece out early is a piece working, so bring the rest out before the queen goes hunting.';
  it('a rule line on a proven skill speaks its point alone; on an unknown skill, all of it', async () => {
    const { fadeWhenGreen } = await import('./learnTurnDoor');
    const levels = new Map([['neglected-development', 'short' as const]]);
    expect(fadeWhenGreen('positionFacts', RULE, levels, 'neglected-development', null)).toBe('Your Nf3 develops a piece toward the centre.');
    expect(fadeWhenGreen('positionFacts', RULE, levels, 'passive-rook', null)).toBe(RULE);
    // No skill on the fact: the lane's own tag decides, and positionFacts has none.
    expect(fadeWhenGreen('positionFacts', RULE, levels, undefined, null)).toBe(RULE);
  });
  it('the rule, the fundamental and the book move carry their skill to the door', () => {
    const pf = readFileSync('src/services/positionFacts.ts', 'utf8');
    expect(pf).toMatch(/\.\.\.\(ruleSkill\(a\.rule\.id\) \? \{ skill: ruleSkill\(a\.rule\.id\) \} : \{\}\)/);
    expect(TEACH_CODE).toMatch(/role: FACT_ROLE\[c\.kind\], factKind: c\.kind, skill: c\.skill, \.\.\.\(c\.heldForm \? \{ heldForm: c\.heldForm \} : \{\}\) \}/);
    expect(TEACH_CODE).toMatch(/skill: FUNDAMENTAL_TAG\[fundamental\.id\] \?\? undefined \}\)/);
    // The book move's skill rides on its fact, from the computer (P1-6a), and
    // Learn hands the fact's own skill to the door.
    expect(readFileSync('src/services/boardComputers.ts', 'utf8')).toMatch(/skill: FUNDAMENTAL_TAG\['left-book-early'\]/);
    expect(TEACH_CODE).toMatch(/\.\.\.\(bookMoveRead\.skill \? \{ skill: bookMoveRead\.skill \} : \{\}\)/);
  });
});

describe('one reason for one move (Learn audit 2026-10-18)', () => {
  const Q = 'r1b1kbnr/ppp1pppp/2n5/q7/3P4/2N5/PPP2PPP/R1BQKBNR w KQkq - 3 5';
  it('the board-teacher fallback stands down when a sharper reason for the same move speaks', () => {
    const d = decideTurn([
      { lane: 'positionFacts', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Your queen to a5 saves it from their knight on c3, and hits it back from a5.', fen: Q, squares: ['a5', 'c3'], ownMoveReason: true, role: 'teach' },
      { lane: 'movePoint', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.description, text: 'The queen bears down on c5, backing your c-pawn\'s push there.', fen: Q, squares: ['c5'], claims: ['board-teacher:Qa5:x'], role: 'teach' },
    ]);
    expect(d.pkg.spoken).toContain('saves it');
    expect(d.pkg.spoken).not.toContain('bears down');
  });
  it('NEGATIVE CONTROL: alone, the fallback still gives the move its reason', () => {
    const d = decideTurn([
      { lane: 'movePoint', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.description, text: 'The queen bears down on c5, backing your c-pawn\'s push there.', fen: Q, squares: ['c5'], claims: ['board-teacher:Qa5:x'] },
    ]);
    expect(d.pkg.spoken).toContain('bears down');
  });
});

describe('"nothing hinges" never sits beside a stake (Alekhine walk 2026-10-19)', () => {
  const calm = { lane: 'positionFacts' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Nothing hinges on your next move — several do the same job.', fen: FEN, claims: ['srr:any-move-fine'] };
  const fork = { lane: 'positionFacts' as const, namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'Watch c2 — a knight lands there in 2 and forks your king on e1 and rook on a1, so take the square away before it arrives.', fen: FEN, squares: ['c2'], stakes: { points: 5, plies: 3 } };
  it('the calm read stands down when something else is at stake', () => {
    const d = decideTurn([fork, calm]);
    expect(d.pkg.kept.map((k) => k.text).join(' ')).not.toMatch(/Nothing hinges/);
  });
  it('NEGATIVE CONTROL: alone, it speaks', () => {
    expect(decideTurn([calm]).pkg.kept.map((k) => k.text).join(' ')).toMatch(/Nothing hinges/);
  });
});

describe('one habit a turn (prod Learn audit 2026-10-20)', () => {
  const F = '2kr1b1r/ppp2ppp/2n1pn2/q2P4/6b1/2N2N1P/PPPB1PP1/R2QKB1R w KQ - 0 9';
  const VERDICT = 'Your bishop on g4 was left hanging. End every move with a count: for each of your pieces, who attacks it, who guards it, and who would take first.';
  const CHECK = 'Blunder check before you let go of a piece: run CCT for them — what checks, captures and threats do they have once it lands? Here the answer was your bishop on g4.';
  it('the verdict\'s own habit speaks; the blunder check beside it is held', () => {
    const d = decideTurn([
      { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: VERDICT, fen: F, squares: ['g4'], claims: ['method:mistake-turn'], stakes: costStakes(350) ?? undefined },
      { lane: 'blunderCheck', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.method, text: CHECK, fen: F, squares: ['g4'], claims: ['method:blunder-check'], stakes: { points: 3, plies: 1 } },
    ]);
    expect(d.spoke).toContain('mistake');
    expect(d.spoke).not.toContain('blunderCheck');
    expect(d.held).toContain('blunderCheck');
    expect(d.pkg.spoken).not.toMatch(/Blunder check/);
  });
  it('a verdict that taught no habit leaves the blunder check to teach it', () => {
    const d = decideTurn([
      { lane: 'mistake', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.stated, text: 'e6 was a blunder — it cost three or four points of advantage.', fen: F, stakes: costStakes(350) ?? undefined },
      { lane: 'blunderCheck', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.method, text: CHECK, fen: F, squares: ['g4'], claims: ['method:blunder-check'], stakes: { points: 3, plies: 1 } },
    ]);
    expect(d.spoke).toContain('blunderCheck');
  });
  it('a habit said in an earlier wave holds the next wave\'s', () => {
    const turnHolds = new Set<string>();
    decideTurn([{ lane: 'blunderCheck', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.method, text: CHECK, fen: F, squares: ['g4'], claims: ['method:blunder-check'], stakes: { points: 3, plies: 1 } }],
      undefined, undefined, null, null, false, null, turnHolds);
    const d = decideTurn([{ lane: 'kneeJerk', namesStudentMove: NAMES_NO_MOVE, proof: NO_PROOF.method, text: 'Before you recapture, ask whether you have to: what else does the board offer?', fen: F, claims: ['method:knee-jerk'] }],
      undefined, undefined, null, null, false, null, turnHolds);
    expect(d.spoke).not.toContain('kneeJerk');
  });
});

describe('pointers by the record (David 2026-11-05: "keep the point at moves without stating them for beginners but not … for players that don\'t need it")', () => {
  const FEN = 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  const named = (points?: 'misplaced-piece') => ({
    lane: 'pieceQuality' as const, namesStudentMove: true, proof: NO_PROOF.description, fen: FEN, squares: ['c6'],
    text: 'Their knight on c6 is doing the most work — Bb5 challenges it.',
    heldForm: { text: 'Their knight on c6 is doing the most work — one of your moves challenges it.', proof: NO_PROOF.description, squares: ['c6'], ...(points ? { points } : {}) },
  });
  it('red or grey (no fade level): the pointer speaks, and the move it points at counts as prompted', () => {
    const d = decideTurn([named('misplaced-piece')], '', undefined, null, null);
    expect(d.pkg.spoken).toContain('one of your moves challenges it');
    expect(d.pkg.spoken).not.toMatch(/Bb5/);
    expect(d.pointed).toBe(true);
  });
  it('amber or green: the student finds it alone — the pointer waits', () => {
    for (const level of ['short', 'silent'] as const) {
      const d = decideTurn([named('misplaced-piece')], '', undefined, null, new Map([['misplaced-piece', level]]));
      expect(d.pkg.spoken).toBe('');
      expect(d.pointed).toBe(false);
    }
  });
  it('once a game per skill: a pointer already said for the skill is not said again', () => {
    const d = decideTurn([named('misplaced-piece')], '', new Set([claimKey('pointer:misplaced-piece')]), null, null);
    expect(d.pkg.spoken).toBe('');
  });
  it('a held form that is no pointer (the fact about the move played, minus the move) speaks for everyone', () => {
    const d = decideTurn([named()], '', undefined, null, new Map([['misplaced-piece', 'short' as const]]));
    expect(d.pkg.spoken).toContain('one of your moves challenges it');
    expect(d.pointed).toBe(false);
  });
  it('NEGATIVE CONTROL: no held form, the fact waits in silence', () => {
    const { heldForm: _h, ...bare } = named('misplaced-piece');
    expect(decideTurn([bare], '').pkg.spoken).toBe('');
  });
  it("the owner's drawer reports the pointer as it was said — never the move it held back", () => {
    const rows: EverythingRow[] = [];
    const off = onEverything((r) => rows.push(r));
    try { decideTurn([named('misplaced-piece')], '', undefined, null, null); } finally { off(); }
    const said = rows.flatMap((r) => r.lines).filter((l) => l.said);
    expect(said.map((l) => l.text)).toEqual(['Their knight on c6 is doing the most work — one of your moves challenges it.']);
    expect(said[0].claims).toContain('pointer:misplaced-piece');
  });
});
