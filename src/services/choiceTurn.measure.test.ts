// THE ONE-GAME PROTOTYPE (David 2026-12-04): the Sicilian 1200 replay game told
// as choices. Run: CHOICE_TURN=1 npx vitest run src/services/choiceTurn.measure.test.ts
// Writes audit-reports/choice-turn-sicilian1200.txt.
import { it } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { replayPlies, linesOf, type ReplayGame } from '../test/replayGame';
import { moveThoughtFacts } from './moveThoughtFacts';
import { writerFor } from './writerRegister';
import { proofCut } from './exchangeLedger';
const STOCK = /stakes out the center and grabs space|tucks (your|their) king into safety|opens the diagonal for the bishop|^(You|They) (go|play) \S+(,| —| which)? ?(it |which )?develops into the game|clears the way to castle|prepares to fianchetto|completes (your|their) development|can come to [a-h][1-8] and hold there|fights for [a-h][1-8] from the side|half-opens the [a-h]-file/;

const lineMaterial = (fen: string, line: readonly string[], horizon = 12): { net: number; took: string[]; lost: string[]; moves: string[] } => {
  const mover = fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const cut = line.slice(0, horizon);
  const proof = cut.length ? proofCut(fen, cut, mover, null, line.slice(horizon)) : null;
  if (!proof || proof.mate || !proof.ledger) return { net: 0, took: [], lost: [], moves: [] };
  return { net: proof.ledger.netPawns, took: [...proof.ledger.studentWon], lost: [...proof.ledger.opponentWon], moves: proof.sans.slice(0, proof.plies) };
};
import type { AnalysisLine } from '../types';
import { tradeWords as tradeWords3 } from './teachingSentence';
const tradeWords = (l: string[], t: string[]): string => (tradeWords3(l, t) ?? '').replace(/^the queen/, 'your queen');
import type { ThoughtFact } from './thoughtComposer';
import { detectOpeningByOrder } from './openingDetectionService';
import { isWaypointOpening } from './openingIdentity';

// The prototype's own candidate reader (the app reads the same choice through
// `lineCompare` / `playedEarly`, wired as registry computers).
/** One move weighed: its SAN, its score in the mover's view, its line. */
interface Candidate {
  san: string;
  /** Centipawns in the MOVER's view. */
  cp: number;
  /** The engine line from this move on, in SAN (the move first). */
  line: string[];
}

/** The facts a computer said about one candidate, keyed by what they claim. */
type FactsFor = (c: Candidate) => ThoughtFact[];

/** What a fact claims, without the moving piece's own squares: two moves that
 *  both "develop" or both "fight for d5" make the same claim. */
function claimOf(f: ThoughtFact, own: ReadonlySet<string>): string {
  const sq = [...new Set(f.squares)].filter((s) => !own.has(s)).sort().join(',');
  return `${f.idea}|${sq}`;
}

function moveSquares(fen: string, san: string): Set<string> {
  try { const m = new Chess(fen).move(san); return new Set([m.from, m.to]); } catch { return new Set(); }
}

/** THE DIFFERENCE: the facts of `a` no fact of `b` makes, and the reverse.
 *  Only the move's own steps and the tactics — the standing reads of the board
 *  are true after either move and are never the difference. */
function differingFacts(fen: string, a: Candidate, b: Candidate, factsFor: FactsFor): { a: ThoughtFact[]; b: ThoughtFact[] } {
  const STEPS = new Set(['yours', 'theirs', 'choices', 'notYet', 'line', 'danger']);
  const keep = (f: ThoughtFact): boolean => STEPS.has(f.step) && f.text.trim().length > 0 && f.restates !== true;
  const fa = factsFor(a).filter(keep);
  const fb = factsFor(b).filter(keep);
  const ka = new Set(fa.map((f) => claimOf(f, moveSquares(fen, a.san))));
  const kb = new Set(fb.map((f) => claimOf(f, moveSquares(fen, b.san))));
  return {
    a: fa.filter((f) => !kb.has(claimOf(f, moveSquares(fen, a.san)))),
    b: fb.filter((f) => !ka.has(claimOf(f, moveSquares(fen, b.san)))),
  };
}

/** Is this a moment with a real choice? The best move beats the next by a
 *  margin a player at the rating would feel, or the move played cost that. */
function isChoice(cands: readonly Candidate[], playedCost: number | null, rating: number): boolean {
  const bar = rating < 1400 ? 70 : rating < 2000 ? 50 : 35;
  if (playedCost !== null && playedCost >= bar) return true;
  return cands.length >= 2 && cands[0].cp - cands[1].cp >= bar;
}

/** The candidates from the engine's fan before the move: the best two, and the
 *  move played when it is neither. Mover's view. */
function candidatesOf(fen: string, fan: readonly AnalysisLine[], playedSan: string): Candidate[] {
  const mover = new Chess(fen).turn();
  const sign = mover === 'w' ? 1 : -1;
  const toSan = (uciLine: readonly string[]): string[] => {
    const c = new Chess(fen); const out: string[] = [];
    for (const u of uciLine) {
      try { const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: (u[4] as 'q' | undefined) }); out.push(m.san); } catch { break; }
    }
    return out;
  };
  const all = fan.map((l) => ({ san: toSan(l.moves)[0], cp: sign * l.evaluation, line: toSan(l.moves) })).filter((c) => !!c.san);
  const strip = (s: string): string => s.replace(/[+#!?]/g, '');
  const top = all.slice(0, 2);
  const played = all.find((c) => strip(c.san) === strip(playedSan));
  if (played && !top.some((c) => c.san === played.san)) top.push(played);
  return top;
}




const RUN = process.env.CHOICE_TURN === '1';

const FORCING = new Set(['mate', 'win-material', 'threat', 'pressure', 'tactic', 'rescue', 'attack-king', 'promote']);
const MOVE_LED = /^(?:It also |(?:You|They) (?:go|play|went for|played|castle)\b[^,—:]*?(?:, which |: it | — it ))/;
/** The fact said about the move named before it: a clause when the fact is the
 *  move's own job ("cxd4 opens the c-file"), its own sentence otherwise. */
const said = (san: string, f: ThoughtFact): string => {
  const t = (f.alsoText ?? f.text).trim().replace(/\.$/, '');
  if (MOVE_LED.test(t)) return `${san} ${t.replace(MOVE_LED, '')}.`;
  return `${t}.`;
};
const score = (f: ThoughtFact): number => (FORCING.has(f.idea) ? 2 : 0) + (f.idea === 'threat' || f.idea === 'win-material' ? 2 : 0) + (MOVE_LED.test((f.alsoText ?? f.text).trim()) ? 1 : 0) - ((f.alsoText ?? f.text).length > 140 ? 3 : 0);
const ranked = (fs: ThoughtFact[]): ThoughtFact[] => [...fs].sort((a, b) => score(b) - score(a));
const clause = (f: ThoughtFact): string => {
  // The fact's own words, the move's name taken off: "It also attacks …" /
  // "You go d5, which attacks …" → "attacks …".
  const t = (f.alsoText ?? f.text).trim();
  return t
    .replace(/^It also /, '')
    .replace(/^(?:You|They) (?:go|play|went for|played|take on [a-h][1-8]|castle)[^,—]*?(?:, which | — it | — )/, '')
    .replace(/^(?:Your|Their) [^ ]+ /, '')
    .replace(/\.$/, '');
};

(RUN ? it : it.skip)('the Sicilian 1200 game, told as choices', () => {
  const games = (JSON.parse(readFileSync('src/test/fixtures/learn-replay-games.json', 'utf8')) as { games: (ReplayGame & { id: string })[] }).games;
  const g = process.env.CHOICE_FILE ? JSON.parse(readFileSync(process.env.CHOICE_FILE, 'utf8')) as ReplayGame & { id: string; rating?: number } : games.find((x) => x.id === (process.env.CHOICE_GAME ?? 'sicilian1200'))!;
  const plies = replayPlies(g);
  const out: string[] = [];
  const learn: string[] = [];
  let ownCalm = 0;
  let lastPlanQ = -99;
  const saidOnce = new Set<string>();
  let named = false;
  /** Every computer's facts on the move played, with both reads — the tries,
   *  the verdict, the plan, the name — as the app's own walk reads them. */
  const fullFacts = (p: ReturnType<typeof replayPlies>[number]): ThoughtFact[] => moveThoughtFacts({
    studentRating: 400, register: 'review', soundPlies: null, unpricedCredit: 'refused', moveReads: false, poolDepth: false,
    namesPlayedMove: true, plainThreatsSeen: false, story: p.ply <= 20, theory: p.ply <= 20, tense: 'now',
    fenBefore: p.fenBefore, san: p.san, moverIsStudent: p.own, prev: p.prev, line: p.line, history: p.history, theirLast: p.theirLast, phrases: null,
    reads: { before: linesOf(p.before), after: linesOf(p.after), passBefore: [], passAfter: [] }, costCp: p.costCp,
  });
  // THE BALANCE IN WORDS: said when the kind of material each side holds
  // changes and the captures have stopped ("two pieces for a rook").
  let lastBalance = '';
  const balanceAt = (fen: string): string => {
    const b = fen.split(' ')[0];
    const n = (ch: string): number => [...b].filter((x) => x === ch).length;
    const minors = (n('N') + n('B')) - (n('n') + n('b'));
    const rooks = n('R') - n('r'); const queens = n('Q') - n('q');
    const pawns = n('P') - n('p');
    const W = ['', 'a', 'two', 'three'];
    const pc = (k: number): string => `${W[k] ?? k} piece${k > 1 ? 's' : ''}`;
    if (minors > 0 && rooks < 0 && queens === 0) return `${pc(minors)} for ${-rooks === 1 ? 'a rook' : `${-rooks} rooks`}${pawns ? `, and ${pawns > 0 ? `you are ${pawns} pawn${pawns > 1 ? 's' : ''} up` : `${-pawns} pawn${pawns < -1 ? 's' : ''} down`} too` : ''}`;
    if (minors < 0 && rooks > 0 && queens === 0) return `a rook for ${pc(-minors)}`;
    if (minors === 0 && rooks === 0 && queens === 0) return pawns ? `${pawns > 0 ? 'a' : 'a'} pawn${Math.abs(pawns) > 1 ? 's' : ''} ${pawns > 0 ? 'up' : 'down'}` : 'level';
    return '';
  };
  const TRY = /tempting|takes the sting|\? Then|fails|both fail|So first|So the quiet/;
  const PIECE: Record<string, string> = { N: 'knight', B: 'bishop', R: 'rook', Q: 'queen', K: 'king' };
  const pieceOf = (san: string): string => PIECE[san[0]] ?? (san.startsWith('O-O') ? 'king' : 'pawn');
  /** A QUESTION that leads to the move without naming it: built from the
   *  fact that makes the best move better (its target, its piece, its job). */
  const askFor = (f: ThoughtFact | undefined, bestSan: string, fen: string): string => {
    if (!f) return '';
    const txt = f.text;
    let from = '';
    try { from = new Chess(fen).move(bestSan).from; } catch { /* */ }
    const piece = pieceOf(bestSan);
    if (/x/.test(bestSan) && piece !== 'pawn') return 'Count what is loose. Is there something you can take that they cannot take back well?';
    if (piece === 'king' && !bestSan.startsWith('O-O')) return '';
    const yourPiece = piece === 'pawn' ? 'one of your pawns' : `your ${piece}`;
    const target = txt.match(/their (knight|bishop|rook|queen|pawn) on ([a-h][1-8])/);
    if (f.idea === 'mate' || /checkmate|mate\b|#/.test(txt)) return 'Look at their king. Which of your pieces can threaten mate right now?';
    if (f.idea === 'win-material' && !/their (knight|bishop|rook|queen|pawn) on/.test(txt)) return 'Count what is loose. Is there something you can take that they cannot take back well?';
    if (/luft|back rank|flight square/.test(txt)) return 'Your king has no air on the back rank. What does it need before the heavy pieces start checking?';
    if (/out of reach|steps out|is attacked|hanging/.test(txt) && from) return `Your ${piece} on ${from} can be hit. Where is it safe — and does that square leave anything else loose?`;
    if (target && ['threat', 'pressure', 'tactic', 'win-material'].includes(f.idea)) return `Their ${target[1]} on ${target[2]} — can ${yourPiece} hit it with gain of time?`;
    if (target) return `Look at their ${target[1]} on ${target[2]}. Which move makes it uncomfortable?`;
    if (/file/.test(txt)) { const fm = txt.match(/([a-h])-file/); return fm ? `Who owns the ${fm[1]}-file — and which piece should take it?` : ''; }
    if (/center|centre/.test(txt)) return 'What is the most useful thing to do in the center right now?';
    return '';
  };
  let lastTradeHabit = -99;
  let lastFamily = ''; let lastVariation = '';
  const ruleSaid = new Set<string>();
  const heads: [number, string][] = [];
  for (const p of plies) {
    // THE NAME, AS IT NARROWS (his "you know you're facing the Sicilian", then
    // "c3 — the Alapin"): the move order's own name, family first, then the
    // variation, each said once. A transposition's other name is not the name.
    const nm = p.ply <= 24 ? detectOpeningByOrder([...p.history, p.san])?.name ?? '' : '';
    const [family, variation] = [nm.split(':')[0].trim(), (nm.split(':')[1] ?? '').split(',')[0].trim()];
    let nameLine = '';
    if (family && family !== lastFamily && !isWaypointOpening(family)) { nameLine = `This is the ${family}.`; lastFamily = family; lastVariation = variation; }
    else if (variation && variation !== lastVariation && !isWaypointOpening(family) && !/^Normal Variation$/.test(variation)) { nameLine = `${p.san} makes it the ${variation}.`; lastVariation = variation; }
    const student = g.studentSide === 'white' ? 'w' : 'b';
    // THE SPEEDRUN READS, now the app's own computers (structureRule,
    // lostSquare, breakCount, tradeRun, queenGrab): read off the move's facts
    // as every surface gets them, each said once a game.
    const ffNow = fullFacts(p);
    const pickOnce = (rx: RegExp): string => { const f = ffNow.find((x) => rx.test(x.text) && !ruleSaid.has(x.text)); if (!f) return ''; ruleSaid.add(f.text); return f.text; };
    const ruleLine = [pickOnce(/^No rush to take on/), pickOnce(/will stand alone/), pickOnce(/want to keep the pieces on/)].filter(Boolean).join(' ');
    const lostLine = pickOnce(/lost its guard|no longer guards/);
    const lostM = lostLine.match(/^Their (\w+(?:-pawn)?) (?:left|moved up)(?: ([a-h][1-8]))?/);
    const lostQ = lostM ? `Their ${lostM[1]} just ${lostM[2] ? `left ${lostM[2]}` : 'moved'}. Which square did it stop guarding?` : '';
    const breakLine = pickOnce(/the push isn't ready yet/);
    let tradeLine = '';
    if (p.ply - lastTradeHabit >= 10) { const f = ffNow.find((x) => /^After a run of trades/.test(x.text)); if (f) { tradeLine = f.text; lastTradeHabit = p.ply; } }
    const grabLine = (ffNow.find((x) => /can it be trapped\?/.test(x.text))?.text) ?? '';
    // THE OPENING'S STORY (his "the Accelerated Dragon — fast, clean setup:
    // trade in the centre, fianchetto"): the story computer's beats, each said
    // once, the choice the student made first.
    let storyLine = '';
    if (p.ply <= 24) {
      const st = fullFacts(p).filter((f) => ((f as { source?: string }).source === 'openingStory' || /transposes into/.test(f.text)) && !saidOnce.has(f.text) && !/^Turn the board around/.test(f.text));
      const pick = st.find((f) => /^You chose the|^They chose the/.test(f.text)) ?? st.find((f) => f.step === 'name') ?? st.find((f) => /crossroads/.test(f.text));
      if (pick) { saidOnce.add(pick.text); storyLine = pick.text; }
    }
    // THE NAME ONCE: the story's "You chose the X" names it already.
    if (storyLine && variation && storyLine.includes(variation)) nameLine = '';
    const head = [nameLine, storyLine, ruleLine, lostLine, breakLine, tradeLine, grabLine].filter(Boolean).join(' ');
    if (head) heads.push([p.ply, lostQ ? [nameLine, ruleLine].filter(Boolean).join(' ') + ` Q: ${lostQ} → after you answer: ${lostLine}` : head]);
    const nextIsCapture = (() => { const n = plies[p.ply]; return !!n && /x/.test(n.san); })();
    const bal = balanceAt(p.fenAfter);
    const balanceLine = !nextIsCapture && bal && bal !== lastBalance && lastBalance !== '' && /piece|rook/.test(bal)
      ? `Count it up: ${p.own ? 'you have' : 'they have'} ${bal}.` : '';
    if (!nextIsCapture && bal) lastBalance = bal;
    const who = p.own ? 'You' : 'They';
    const factsFor = (c: Candidate): ThoughtFact[] => moveThoughtFacts({
      studentRating: 400, register: 'review', soundPlies: null, unpricedCredit: 'refused', moveReads: false, poolDepth: false,
      namesPlayedMove: true, plainThreatsSeen: false, story: p.ply <= 20, theory: p.ply <= 20, tense: 'now',
      fenBefore: p.fenBefore, san: c.san, moverIsStudent: p.own, prev: p.prev, line: c.line.slice(1),
      history: p.history, theirLast: p.theirLast, phrases: null,
      reads: { before: linesOf(p.before), after: [], passBefore: [], passAfter: [] }, costCp: null,
    });
    const cands = candidatesOf(p.fenBefore, linesOf(p.before), p.san);
    // Every move the fan weighed, mover's view: the set a slip is measured against.
    const candidatesOfAll = (): Candidate[] => {
      const sign = p.mover === 'w' ? 1 : -1;
      return linesOf(p.before).map((l) => { try { const m = new Chess(p.fenBefore).move({ from: l.moves[0].slice(0, 2), to: l.moves[0].slice(2, 4), promotion: (l.moves[0][4] as 'q' | undefined) }); return { san: m.san, cp: sign * l.evaluation, line: [m.san] }; } catch { return null; } }).filter((c): c is Candidate => c !== null);
    };
    const played = cands.find((c) => c.san.replace(/[+#]/g, '') === p.san.replace(/[+#]/g, ''));
    const decided = cands.length > 0 && ((cands[0].cp >= 300 && cands[0].cp - (p.costCp ?? 0) >= 300) || cands[0].cp <= -300);
    const choice = !decided && cands.length >= 2 && isChoice(cands, p.costCp, g.rating ?? 1200);
    if (!choice) {
      // A calm move: its one job, nothing else.
      const lead = factsFor({ san: p.san, cp: 0, line: [p.san, ...p.line] }).find((f) => (f.step === 'yours' || f.step === 'theirs') && f.restates !== true);
      let why = '';
      const runner = cands.find((c) => c.san.replace(/[+#]/g, '') !== p.san.replace(/[+#]/g, ''));
      const self = played ?? cands[0];
      // Two ways to take the same piece are one idea: the 'why not' would set a
      // tactic name against a pawn-centre line (d_1PI3xfMiUE4 ply 10: "Why not
      // Nxe5? … but dxe5 stakes out the center").
      const sameTake = (a: string, b: string): boolean => a.includes('x') && b.includes('x') && a.replace(/[+#]/g, '').slice(-2) === b.replace(/[+#]/g, '').slice(-2);
      // HIS "WHY NOT": only a TEMPTING move — a capture or a check — that falls
      // well short. Two job descriptions side by side is not a why (David
      // 2026-12-05 on "Why not d6? It opens the diagonal… — but Nc6 develops").
      const isTempting = (san: string): boolean => /x|\+/.test(san);
      if (runner && played && self.cp - runner.cp >= 60 && isTempting(runner.san) && !sameTake(runner.san, p.san)) {
        const d = differingFacts(p.fenBefore, self, runner, factsFor);
        const rf = ranked(d.b.filter((f) => f.step === 'yours' || f.step === 'theirs'))[0];
        const sf = ranked(d.a.filter((f) => f.step === 'yours' || f.step === 'theirs'))[0];
        if (rf && sf && sf.text !== lead?.text && rf.idea !== sf.idea) {
          const c = (f: ThoughtFact): string => (f.alsoText ?? f.text).trim().replace(MOVE_LED, '').replace(/\.$/, '');
          const led = (f: ThoughtFact): boolean => MOVE_LED.test((f.alsoText ?? f.text).trim());
          const rs = led(rf) ? `It ${c(rf)}` : `After ${runner.san}, ${c(rf).charAt(0).toLowerCase()}${c(rf).slice(1)}`;
          const ss = led(sf) ? `${p.san} ${c(sf)}` : `after ${p.san}, ${c(sf).charAt(0).toLowerCase()}${c(sf).slice(1)}`;
          why = ` Why not ${runner.san}? ${rs} — but ${ss}.`;
        }
      }
      // HIS SHAPE ON A QUIET MOVE: the move's job, the tempting try and why it
      // fails, the plan when a new one appears, the opening's name once.
      const ff = fullFacts(p);
      const extra: string[] = [];
      const soMove = (s: string): string | null => (s.match(/So (?:first|the quiet) ([^ .]+)/) ?? [])[1] ?? null;
      const tryFs = ff.filter((f) => (f.step === 'verdict' || f.step === 'choices' || f.step === 'notYet' || (f.step === 'board' && /^So /.test(f.text))) && TRY.test(f.text) && (p.own || /tempting/.test(f.text)) && !saidOnce.has(f.text)
        && (soMove(f.text) === null || soMove(f.text)!.replace(/[+#]/g, '') === p.san.replace(/[+#]/g, '')));
      const tryText = tryFs.map((f) => f.text).join(' ');
      if (tryText) { tryFs.forEach((f) => saidOnce.add(f.text)); extra.push(tryText); }
      const planF = ff.find((f) => (f.idea === 'plan') && /plan|wanted|wants/i.test(f.text) && !/^So /.test(f.text) && !saidOnce.has(f.text));
      if (planF) { saidOnce.add(planF.text); extra.push(planF.text); }
      if (balanceLine) extra.unshift(balanceLine);
      if (head) extra.push(head);
      const backRank = p.own ? (student === 'w' ? '1' : '8') : (student === 'w' ? '8' : '1');
      let fromSq = ''; try { fromSq = new Chess(p.fenBefore).move(p.san).from; } catch { /* */ }
      const tempoNote = !p.san.includes('+') && /^[NBQ]/.test(p.san) && fromSq.endsWith(backRank) && /attacks (their|your) (queen|rook|bishop|knight)/.test(lead?.text ?? '') ? ' It develops with tempo.' : '';
      const checkNote = (p.san.includes('+') && !/check/.test(lead?.text ?? '') ? ' It comes with check.' : '') + tempoNote;
      // HE LETS ROUTINE MOVES PASS (David 2026-12-05, "these sentences are
      // garbage"): a move whose only fact is a stock job — the centre, the
      // diagonal, castling, development — is not narrated. It speaks when it
      // answers something, carries a check or tempo, or brings a real idea.
      if (process.env.CHOICE_DUMP && lead) console.log('LEADFACT', p.ply, lead.idea, lead.source, lead.computer, JSON.stringify(lead.squares), lead.text);
      const stock = !!lead && STOCK.test(lead.text) && !/which (your|their) .* attacks|attacks (your|their)/.test(lead.text);
      // THE OPENING ONCE: "e5 makes it the Modern Variation. You chose the
      // Modern Variation: …" says the name twice.
      const named = extra.map((x) => (x.match(/You chose the ([^:,.]+)/) ?? [])[1]).find(Boolean);
      const extras = named ? extra.filter((x) => !new RegExp(`makes it the ${named.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(x)) : extra;
      const body = stock && !checkNote && !why ? '' : (lead ? lead.text : `${who} play ${p.san}.`) + checkNote + why;
      const spokenLine = [body, ...extras].filter(Boolean).join(' ').trim();
      out.push(`${p.ply}. ${p.san} — ${spokenLine || "(silent)"}`);
      const tempting = tryText.match(/([NBRQK]?[a-h]?x?[a-h][1-8]\+?) is tempting/);
      if (p.own && tempting) {
        learn.push(`${p.ply}. Q: ${tempting[1]} is tempting here. What is their answer to it — and what do you play instead? → you ${p.san}: ${tryText}`);
        ownCalm++;
        continue;
      }
      if (p.own && planF && /^Your plan/.test(planF.text) && ownCalm - lastPlanQ >= 4) {
        lastPlanQ = ownCalm;
        learn.push(`${p.ply}. Q: What is your plan from here? → you ${p.san}: ${planF.text}`);
        ownCalm++;
        continue;
      }
      if (!p.own) {
        const forcing = factsFor({ san: p.san, cp: 0, line: [p.san, ...p.line] }).find((f) => (f.step === 'theirs' || f.step === 'yours') && ['threat', 'tactic', 'win-material', 'mate'].includes(f.idea) && /queen|rook|king|fork|mate|nothing guards|wins/.test(f.text) && !/offering to trade|offers a trade/.test(f.text));
        learn.push(forcing ? `${p.ply}. (they ${p.san}) Q: What does their move want? → after you answer: ${forcing.text}` : `${p.ply}. (they ${p.san})`);
      } else {
        ownCalm++;
        let mv: { from: string; to: string; piece: string } | null = null;
        try { mv = new Chess(p.fenBefore).move(p.san); } catch { mv = null; }
        // WHICH ONE? Two of the same piece can go there (his "which rook do
        // you go to d8 with?"): the SAN's own disambiguation says so.
        const which = /^[NBRQ][a-h1-8]x?[a-h][1-8]/.test(p.san.replace(/[+#]/g, '')) && mv ? `Which ${pieceOf(p.san)} goes to ${mv.to}?` : '';
        const where = mv && !/x/.test(p.san) && !['p', 'k'].includes(mv.piece) ? `Where does your ${pieceOf(p.san)} on ${mv.from} belong?` : '';
        const raw = p.san.startsWith('O-O') ? 'Your king is still in the middle. What should it do before the center opens?'
          : which || (lead ? askFor(lead, p.san, p.fenBefore) : '') || (ownCalm % 2 === 0 ? where : '');
        const q = (which || ownCalm % 2 === 0) && raw && !/most useful thing/.test(raw) && !(lead && STOCK.test(lead.text)) ? raw : '';
        learn.push(q ? `${p.ply}. Q: ${q} → you ${p.san}: Right. ${lead?.text ?? ''}` : `${p.ply}. (you ${p.san})`);
      }
      continue;
    }
    const best = cands[0];
    // The move played, even where the fan never weighed it: its own line is
    // the game's, and its score is the best's less what it cost.
    const playedCand: Candidate = played ?? { san: p.san, cp: best.cp - (p.costCp ?? 0), line: [p.san, ...p.line] };
    const rating = (g as { rating?: number }).rating ?? 1200;
    const missBar = rating < 1000 ? 150 : rating < 2000 ? 100 : 50;
    const missed = playedCand.san !== best.san && (p.costCp ?? 0) >= missBar;
    const other = (missed || playedCand.san !== best.san) ? playedCand : (cands.find((c) => c.san !== best.san) ?? cands[1]);
    const diff = differingFacts(p.fenBefore, best, other, factsFor);
    const gapPawns = (best.cp - other.cp) / 100;
    const sayTwo = (san: string, fs: ThoughtFact[]): string => [...new Set(ranked(fs).slice(0, 2).map((f) => said(san, f)))].join(' ');
    // WHY THE OTHER FALLS SHORT: what the reply to it FORCES — a mate, a
    // win, a threat, a hit on a big or loose piece — and only when the same
    // reply does not do the same thing after the better move (the difference
    // check, run on the reply too).
    const replyFacts = (mv: string, reply: string, line: readonly string[]): ThoughtFact[] => {
      let fen: string; try { const ch = new Chess(p.fenBefore); ch.move(mv); fen = ch.fen(); } catch { return []; }
      return moveThoughtFacts({
        studentRating: 400, register: 'review', soundPlies: null, unpricedCredit: 'refused', moveReads: false, poolDepth: false,
        namesPlayedMove: true, plainThreatsSeen: false, story: false, theory: false, tense: 'now',
        fenBefore: fen, san: reply, moverIsStudent: !p.own, prev: { square: null, capturedValue: 0, net: 0 }, line: [...line],
        history: [...p.history, mv], theirLast: { fenBefore: p.fenBefore, san: mv }, phrases: null, reads: null, costCp: null,
      }).filter((f) => f.step === 'yours' || f.step === 'theirs');
    };
    const forces = (f: ThoughtFact): boolean => !/offering to trade|offers a trade|to trade/.test(f.text)
      && (['mate', 'win-material', 'threat', 'tactic'].includes(f.idea)
        || (f.idea === 'pressure' && /queen|rook|nothing guards|no guard|hangs/.test(f.text)));
    const replyWhy = (c: Candidate, against: Candidate): string => {
      const r = c.line[1];
      if (!r) return '';
      const here = replyFacts(c.san, r, c.line.slice(2)).filter(forces);
      if (here.length === 0) return '';
      const there = new Set(replyFacts(against.san, r, []).filter(forces).map((f) => `${f.idea}|${[...f.squares].sort().join(',')}`));
      const own = here.find((f) => !there.has(`${f.idea}|${[...f.squares].sort().join(',')}`));
      return own ? said(r, own).replace(/^Your move now\b/, `${r} now`) : '';
    };
    const lowerLead = (s: string): string => /^(?:[NBRQK][a-hx1-8]|[a-h][1-8x]|O-O)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);
    const short = (fs: ThoughtFact[]): ThoughtFact[] => ranked(fs.filter((f) => (f.alsoText ?? f.text).length <= 140));
    // The move named once: its first fact says it, the next ones "It also …".
    const oneEach = (fs: ThoughtFact[]): ThoughtFact[] => { const seen = new Set<string>(); return fs.filter((f) => {
      const target = (f.text.match(/(?:knight|bishop|rook|queen|pawn) (?:on|off) ([a-h][1-8])/) ?? [])[1];
      const key = target ? `t|${target}` : f.idea;
      const words = (f.text.match(/\b(luft|outpost|open file|c-file|e-file|d-file)\b/) ?? [''])[0];
      const k2 = words ? `w|${words}` : '';
      if (seen.has(key) || (k2 && seen.has(k2))) return false; seen.add(key); if (k2) seen.add(k2); return true; }); };
    const tell = (san: string, fs: ThoughtFact[], n: number): string => oneEach(short(fs.filter((f) => f.step === 'yours' || f.step === 'theirs' || /tempting|^After /.test(f.text)))).slice(0, n).map((f, k) => {
      const t = (f.alsoText ?? f.text).trim().replace(/\.$/, '')
        .replace(/^Your move now\b/, `${san} now`).replace(new RegExp(`^Their ${san.replace(/[+#]/g, '\\$&')}\\b`), san);
      if (!MOVE_LED.test(t)) return k === 0 && !t.startsWith(san) && !/^After /.test(t) ? `After ${san}, ${lowerLead(t)}.` : t.startsWith(san) ? `${t}.` : '';
      const c = t.replace(MOVE_LED, '');
      return k === 0 ? `${san} ${c}.` : `It also ${c}.`;
    }).filter(Boolean).join(' ');
    // THE LINES COMPARED: what each move's line does to the material, played
    // until the captures stop. A difference of a pawn or more is the reason.
    const engineLineOf = (c: Candidate): boolean => c !== playedCand || played !== undefined;
    const you = p.own ? 'you' : 'they';
    const mOther = lineMaterial(p.fenBefore, other.line, engineLineOf(other) ? 6 : 2);
    const mBest = lineMaterial(p.fenBefore, best.line);
    const engineLine = (c: Candidate): boolean => c !== playedCand || played !== undefined;
    let lineWhy = '';
    let bestWins = '';
    if (engineLine(best) && mBest.net - mOther.net >= 1 && mBest.net > 0 && best.cp >= 100 && best.cp - other.cp >= 100) {
      const what = tradeWords(mBest.took, mBest.lost).replace(/^your queen/, p.own ? 'their queen' : 'your queen');
      if (what) bestWins = `After ${mBest.moves.slice(0, 7).join(' ')}, ${you} win ${what}.`;
    }
    if (engineLine(other) && mBest.net - mOther.net >= 1 && mOther.net < 0) {
      const what = tradeWords(mOther.lost, mOther.took).replace(/^your queen/, p.own ? 'your queen' : 'their queen');
      const shown = mOther.moves.slice(0, 7).join(' ');
      if (what) lineWhy = `After ${shown}, ${you} ${mOther.took.length && /for/.test(what) ? 'give up' : 'lose'} ${what}.`;
    } else if (mOther.net - mBest.net >= 1 && mBest.net > 0 && !missed) {
      lineWhy = '';
    }
    const refute = lineWhy || replyWhy(other, best);
    const otherSays = tell(other.san, diff.b, 1);
    const bestSays = bestWins ? `${bestWins} ${tell(best.san, diff.a.filter((f) => !/real point/.test(f.text)), 1)}`.trim() : tell(best.san, diff.a, 2);
    if (!refute && !bestSays) {
      const lead = factsFor(playedCand).find((f) => (f.step === 'yours' || f.step === 'theirs') && f.restates !== true);
      out.push(`${p.ply}. ${p.san} — ${lead ? lead.text : `${who} play ${p.san}.`}`);
      learn.push(`${p.ply}. (${p.own ? 'you' : 'they'} ${p.san})`);
      continue;
    }
    // NOT YET, FIRST THIS: the move played is the best line's own next move —
    // right idea, wrong order.
    const strip = (s: string): string => s.replace(/[+#]/g, '');
    const moveOrder = missed && !!best.line[2] && strip(best.line[2]) === strip(p.san) && best.cp - other.cp >= 70;
    const habit = !missed ? ''
      : moveOrder ? `Habit: before ${/x/.test(p.san) ? 'you take' : 'the plan move'}, look for a check or a hit on a big piece first.`
      : (lineWhy || refute) ? 'Habit: before every move, ask what their checks, captures and attacks are after it.'
      : (() => {
        const lf = oneEach(short(diff.a))[0]?.text ?? '';
        if (/file/.test(lf)) return 'Habit: when a file opens, ask which of your pieces belongs on it.';
        if (/luft|back rank/.test(lf)) return 'Habit: give your king air before the heavy pieces come out.';
        if (/their (knight|bishop|rook|queen) on/.test(lf) && /^[a-h]/.test(best.san)) return 'Habit: every move, look at their pieces your pawns can hit.';
        return 'Habit: every move, ask which of their pieces you can hit.';
      })();
    let say: string;
    if (moveOrder) {
      const bf = oneEach(short(diff.a))[0];
      const bc = bf ? (bf.alsoText ?? bf.text).trim().replace(MOVE_LED, '').replace(/\.$/, '') : '';
      say = `${p.ply}. ${p.san}? Right idea, wrong order. First ${best.san}${bc && MOVE_LED.test((bf!.alsoText ?? bf!.text).trim()) ? ` — it ${bc} — and` : ', and'} ${p.san} comes next.`
        + (bestWins ? ` ${bestWins}` : '') + (lineWhy ? ` ${/x/.test(p.san) ? 'Taking' : 'Playing it'} at once: ${lineWhy}` : '');
    } else if (missed) {
      say = `${p.ply}. ${p.san}? ${best.san} was the move. ${otherSays}`
        + (lineWhy ? ` ${lineWhy}` : refute ? ` But after ${p.san}, ${lowerLead(refute)}` : '')
        + (bestSays ? ` ${bestSays}` : '');
    } else if (playedCand.san !== best.san && !p.own) {
      say = `${p.ply}. ${p.san} — ${tell(p.san, diff.b, 1) || 'a playable move.'} ${best.san} was a bit better: ${bestSays || 'it keeps more.'}`;
    } else if (playedCand.san !== best.san && p.own) {
      // A good move that is not the engine's first choice: its own reason, and
      // the other good move with its own — two roads, both fine.
      say = `${p.ply}. ${p.san} — ${tell(p.san, diff.b, 1) || `a fine move.`} ${best.san} was the other good road: ${bestSays || 'about as strong.'}`;
    } else {
      say = `${p.ply}. ${p.san} — the other move here was ${other.san}.`
        + (lineWhy ? ` ${lineWhy}` : refute ? ` After ${other.san}, ${lowerLead(refute)}` : ` ${otherSays}`)
        + (bestSays ? ` ${bestSays}` : '');
    }
    const alts = missed ? candidatesOfAll().filter((c) => c.san !== best.san && best.cp - c.cp <= 30).map((c) => c.san) : [];
    if (alts.length) say = say.replace(`${best.san} was the move.`, `${best.san} was the move — ${alts.length === 1 ? `${alts[0]} was fine too` : `${alts.slice(0, -1).join(', ')} and ${alts[alts.length - 1]} were fine too`}.`);
    if (head) say += ` ${head}`;
    out.push(`${say} ${p.own ? habit : ''}`.replace(/\s+/g, ' ').replace(/ ,/g, ',').trim());
    if (p.own) {
      const lead = oneEach(short(diff.a))[0] ?? ranked(diff.a)[0];
      const q = askFor(lead, best.san, p.fenBefore);
      const replySan = lineWhy ? mOther.moves[1] : refute ? (refute.match(/^([NBRQK]?[a-h]?x?[a-h][1-8]|O-O)/) ?? [])[1] : undefined;
      const hit = (refute || lineWhy).match(/your (queen|rook|bishop|knight|pawn) on [a-h][1-8]/);
      const trap = !(refute || lineWhy) ? ''
        : moveOrder ? ` Is there a move with tempo to play before you ${/x/.test(p.san) ? 'take' : 'do that'}?`
        : replySan && hit ? ` And careful with the natural move: after it, can their ${pieceOf(replySan)} hit your ${hit[1]}?`
        : replySan ? ` And careful with the natural move: what does their ${pieceOf(replySan)} do after it?`
        : ' And before the natural move: what can they take or hit if you play it?';
      const before = q ? `Q: ${q}${trap}` : trap ? `Q: ${trap.trim().replace(/^And c/, 'C').replace(/^And b/, 'B')}` : '';
      const tgt = (q.match(/their \w+ on [a-h][1-8]/i) ?? [''])[0].replace(/^Their/, 'their');
      const after = missed && !lineWhy && !refute
        ? `Fine, but there was more.${tgt ? ` Look again at ${tgt}.` : ' Look again before you settle.'} Want to take it back?`
        : missed
        ? `Not quite. ${lineWhy ? lineWhy.replace(new RegExp(`^After ${p.san.replace(/[+#]/g, '\\$&')}\\b`), 'After your move,') : refute ? `After your move, ${lowerLead(refute)}` : ''} Want to take it back and look again?`
                : playedCand.san !== best.san ? `Good — that works too. ${tell(p.san, diff.b, 1) || ''} ${best.san} was the other road.`
        : missed ? '' : `Right. ${(tell(best.san, diff.a, 1) || (factsFor(best).find((f) => f.step === 'yours' || f.step === 'theirs')?.text ?? '')).replace(new RegExp(`^${best.san.replace(/[+#]/g, '\\$&')}\\b`), 'That')}`;
      if (!before && !missed) { learn.push(`${p.ply}. (you ${p.san})`); continue; }
      learn.push(`${p.ply}. ${before ? `${before} ` : ''}→ you ${p.san}: ${moveOrder ? `Right idea, wrong order. Look for the move that comes first. Want to take it back?` : after} ${habit}`.replace(/\s+/g, ' ').trim());
    } else {
      let warn = '';
      if (missed && bestWins) {
        try {
          const m = new Chess(p.fenBefore).move(best.san);
          const loss = bestWins.replace(/^After [^,]+, they win /, '').replace(/\.$/, '').replace(/^a /, 'your ');
          warn = `They missed one: their ${pieceOf(best.san)} on ${m.from} could have gone to ${m.to} and won ${loss}. Is that jump still there? Check before you move.`;
        } catch { /* */ }
      }
      learn.push(`${p.ply}. (they ${p.san}) ${warn}`.trim());
    }
  }
  mkdirSync('audit-reports', { recursive: true });
  for (const [ply, h] of heads) { const i = learn.findIndex((l) => l.startsWith(`${ply}. `)); if (i >= 0) learn[i] += ` ${learn[i].includes('Q:') ? h.replace(/ ?Q: .*?→ after you answer: /, ' ') : h}`; }
  writeFileSync(`audit-reports/choice-turn-${g.id}.txt`, out.join('\n') + '\n');
  writeFileSync(`audit-reports/choice-turn-${g.id}-learn.txt`, learn.join('\n') + '\n');
}, 600_000);
