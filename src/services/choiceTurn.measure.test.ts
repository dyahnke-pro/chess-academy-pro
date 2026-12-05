// THE ONE-GAME PROTOTYPE (David 2026-12-04): the Sicilian 1200 replay game told
// as choices. Run: CHOICE_TURN=1 npx vitest run src/services/choiceTurn.measure.test.ts
// Writes audit-reports/choice-turn-sicilian1200.txt.
import { it } from 'vitest';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { replayPlies, linesOf, type ReplayGame } from '../test/replayGame';
import { moveThoughtFacts } from './moveThoughtFacts';
import { writerFor } from './writerRegister';
import { candidatesOf, differingFacts, isChoice, type Candidate } from './choiceTurn';
import type { ThoughtFact } from './thoughtComposer';
import { buildDeliberation, deliberationFacts } from './deliberation';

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
const score = (f: ThoughtFact): number => (FORCING.has(f.idea) ? 2 : 0) + (MOVE_LED.test((f.alsoText ?? f.text).trim()) ? 1 : 0) - ((f.alsoText ?? f.text).length > 140 ? 3 : 0);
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
  const g = games.find((x) => x.id === 'sicilian1200')!;
  const plies = replayPlies(g);
  const out: string[] = [];
  for (const p of plies) {
    const who = p.own ? 'You' : 'They';
    const factsFor = (c: Candidate): ThoughtFact[] => moveThoughtFacts({
      register: 'review', soundPlies: null, unpricedCredit: 'refused', moveReads: false, poolDepth: false,
      namesPlayedMove: true, plainThreatsSeen: false, story: false, theory: false, tense: 'now',
      fenBefore: p.fenBefore, san: c.san, moverIsStudent: p.own, prev: p.prev, line: c.line.slice(1),
      history: p.history, theirLast: p.theirLast, phrases: null,
      reads: { before: linesOf(p.before), after: [], passBefore: [], passAfter: [] }, costCp: null,
    });
    const cands = candidatesOf(p.fenBefore, linesOf(p.before), p.san);
    const played = cands.find((c) => c.san.replace(/[+#]/g, '') === p.san.replace(/[+#]/g, ''));
    const choice = cands.length >= 2 && isChoice(cands, p.costCp, g.rating ?? 1200);
    if (!choice) {
      // A calm move: its one job, nothing else.
      const lead = factsFor({ san: p.san, cp: 0, line: [p.san, ...p.line] }).find((f) => (f.step === 'yours' || f.step === 'theirs') && f.restates !== true);
      out.push(`${p.ply}. ${p.san} — ${lead ? lead.text : `${who} play ${p.san}.`}`);
      continue;
    }
    const best = cands[0];
    // The move played, even where the fan never weighed it: its own line is
    // the game's, and its score is the best's less what it cost.
    const playedCand: Candidate = played ?? { san: p.san, cp: best.cp - (p.costCp ?? 0), line: [p.san, ...p.line] };
    const missed = playedCand.san !== best.san && (p.costCp ?? 0) >= 50;
    const other = missed ? playedCand : (cands.find((c) => c.san !== best.san) ?? cands[1]);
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
        register: 'review', soundPlies: null, unpricedCredit: 'refused', moveReads: false, poolDepth: false,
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
      return own ? said(r, own) : '';
    };
    const short = (fs: ThoughtFact[]): ThoughtFact[] => ranked(fs.filter((f) => (f.alsoText ?? f.text).length <= 140));
    // The move named once: its first fact says it, the next ones "It also …".
    const tell = (san: string, fs: ThoughtFact[], n: number): string => short(fs).slice(0, n).map((f, k) => {
      const t = (f.alsoText ?? f.text).trim().replace(/\.$/, '')
        .replace(/^Your move now\b/, `${san} now`).replace(new RegExp(`^Their ${san.replace(/[+#]/g, '\\$&')}\\b`), san);
      if (!MOVE_LED.test(t)) return `${t}.`;
      const c = t.replace(MOVE_LED, '');
      return k === 0 ? `${san} ${c}.` : `It also ${c}.`;
    }).join(' ');
    const lowerLead = (s: string): string => /^(Their|Your|It|The|This)\b/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
    const refute = replyWhy(other, best);
    const otherSays = tell(other.san, diff.b, 1);
    const bestSays = tell(best.san, diff.a, 2);
    if (!refute && !bestSays) { out.push(`${p.ply}. ${p.san}`); continue; }
    let say: string;
    if (missed) {
      say = `${p.ply}. ${p.san}? ${best.san} was the move. ${otherSays}`
        + (refute ? ` But after ${p.san}, ${lowerLead(refute)}` : '')
        + (bestSays ? ` ${bestSays}` : '');
    } else {
      say = `${p.ply}. ${p.san} — the other move here was ${other.san}.`
        + (refute ? ` After ${other.san}, ${lowerLead(refute)}` : ` ${otherSays}`)
        + (bestSays ? ` ${bestSays}` : '');
    }
    out.push(say.replace(/\s+/g, ' ').trim());
  }
  mkdirSync('audit-reports', { recursive: true });
  writeFileSync('audit-reports/choice-turn-sicilian1200.txt', out.join('\n') + '\n');
}, 600_000);
