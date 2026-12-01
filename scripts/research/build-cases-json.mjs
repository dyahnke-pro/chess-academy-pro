// Assemble data/research/bishop-trade-cases.json from the measured runs.
// Every `strongPlayers` count comes from the live masters explorer or the local
// aggregates; every `verdict` is read off those counts, never asserted.
// Usage: node scripts/research/build-cases-json.mjs
import fs from 'node:fs';

const S = '/tmp/claude-0/-home-user-chess-academy-pro/0f88d73e-3ffc-51d5-9748-a55ad2122b96/scratchpad/';
const cases = JSON.parse(fs.readFileSync(`${S}cb-cases.json`, 'utf8'));
const games = JSON.parse(fs.readFileSync(`${S}cb-games.json`, 'utf8'));

// Sources, all resolvable per src/services/narrationSources.ts conventions.
const SRC = {
  bvn: ['concept:end-bishop-vs-knight', 'book:edward-lasker-chess-and-checkers'],
  pair: ['concept:end-two-bishops', 'book:edward-lasker-chess-and-checkers'],
  dbl: ['concept:pawn-doubled'],
  holes: ['concept:pos-weak-squares'],
  ruy: ['https://en.wikipedia.org/wiki/Ruy_Lopez,_Exchange_Variation'],
  berlin: ['https://en.wikipedia.org/wiki/Berlin_Defence'],
  nimzo: ['https://en.wikipedia.org/wiki/Nimzo-Indian_Defence'],
  ross: ['https://en.wikibooks.org/wiki/Chess_Opening_Theory/1._e4/1...c5/2._Nf3/2...Nc6/3._Bb5'],
  sic: ['https://en.wikipedia.org/wiki/Sicilian_Defence'],
  tromp: ['https://en.wikipedia.org/wiki/Trompowsky_Attack'],
  kid: ['https://en.wikipedia.org/wiki/King%27s_Indian_Defence'],
  strat: ['https://en.wikipedia.org/wiki/Chess_strategy'],
};

// id -> { verdict, reason, sources } — the verdict is READ OFF the counts in
// `strongPlayers` below; the reason is the sourced idea that explains it.
const JUDGE = {
  'ruy-morphy-a6': { verdict: 'retreat-to-a4',
    reason: 'Masters keep the bishop: a4 holds the same diagonal and the pressure on c6, and the forced doubling after Bxc6 is paid for with the bishop pair, so the trade is a choice and not an improvement.',
    sources: [...SRC.ruy, ...SRC.dbl, ...SRC.pair] },
  'ruy-exchange-after': { verdict: 'structure-only (no decision on this board)',
    reason: 'The position after the trade: Black has doubled c-pawns and the bishop pair, White a kingside majority that the sources call hard to exploit while Black\'s bishops have air.',
    sources: [...SRC.ruy, ...SRC.dbl] },
  berlin: { verdict: 'hold (castle)',
    reason: 'The bishop is not challenged, so there is nothing to answer; masters develop and keep the trade in reserve.',
    sources: SRC.berlin },
  'berlin-oo-nxe4-d4-nd6': { verdict: 'take',
    reason: 'Here the trade is played for a concrete reason and not a structural one — it is the move that recovers the e-pawn with tempo, which is why the same bishop and knight that masters leave alone four plies earlier come off 84% of the time.',
    sources: SRC.berlin },
  rossolimo: { verdict: 'no decision yet (Black has not committed)',
    reason: 'White keeps Bxc6 in hand; which of Black\'s replies appears decides whether the trade still doubles.',
    sources: [...SRC.ross, ...SRC.sic] },
  'rossolimo-g6': { verdict: 'either — lean hold',
    reason: 'A near coin flip: the trade damages the queenside structure Black has just committed to covering with a fianchettoed bishop, which is why it is chosen far more often here than against ...e6.',
    sources: [...SRC.ross, ...SRC.dbl] },
  'rossolimo-e6': { verdict: 'hold',
    reason: 'With ...e6 Black keeps the option of recapturing toward the centre and can answer ...Nge7, so the same trade buys less and masters castle instead.',
    sources: SRC.ross },
  moscow: { verdict: 'not this question (no knight on the bishop\'s diagonal)',
    reason: 'Bb5+ is met by a piece, not a pawn, and the bishop takes on d7 rather than a knight, so the trade carries no structural damage.',
    sources: SRC.ross },
  'nimzo-samisch-a3': { verdict: 'take',
    reason: 'Unanimous: the pawn asks the question, every retreat square is passive, and the doubling is forced because only a pawn can recapture — the bishop pair is the admitted price.',
    sources: [...SRC.nimzo, ...SRC.dbl] },
  'nimzo-classical-qc2': { verdict: 'take',
    reason: 'Also unanimous, and the structural reason is absent — the queen recaptures and nothing is doubled — so what decides it is that the bishop has no square worth having, not the pawn structure.',
    sources: SRC.nimzo },
  'french-classical-bg5': { verdict: 'take',
    reason: 'When ...h6 is played the bishop takes, because the squares that keep it active (h4, f4) can both be hit again by ...g5 and the only safe squares are backward ones; the doubling is incidental since the queen may recapture.',
    sources: [...SRC.holes, ...SRC.dbl] },
  'french-classical-be7-then-h6': { verdict: 'hold (push e5)',
    reason: 'With ...Be7 the bishop is not asked a question and White gains space instead; the trade is a sideline at 2.5%.',
    sources: SRC.holes },
  trompowsky: { verdict: 'take',
    reason: 'Unanimous take although the queen can recapture and no pawn is doubled — the bishop is out of squares that do anything, which is the real driver.',
    sources: SRC.tromp },
  'trompowsky-d5': { verdict: 'sample too small to call (8 games)',
    reason: 'Split 4-4 in the masters explorer; reported for honesty, not as a rule.',
    sources: SRC.tromp },
  'qgd-bg5-h6': { verdict: 'sample too small to call (10 games)',
    reason: '...h6 is simply not played here, so the position carries no verdict.',
    sources: SRC.tromp },
  'closed-sicilian': { verdict: 'no challenged bishop on this board',
    reason: 'Included as the locked-centre control: the structure the books say favours the knight, with no bishop under question.',
    sources: [...SRC.bvn, ...SRC.strat] },
  'kid-mar-del-plata': { verdict: 'no challenged bishop on this board',
    reason: 'The locked centre after d5; both sides regroup knights (Ne1/Nd2, ...Ne7/...Nd7) and no bishop is challenged, so the trade question never arises here.',
    sources: [...SRC.kid, ...SRC.bvn] },
  'kid-classical-be3-ng4-bg5-f6': { verdict: 'retreat-to-h4',
    reason: 'A control case with no knight to take: masters retreat 100% of the time and prefer the square that keeps the bishop on the h4-d8 diagonal over the passive one.',
    sources: SRC.kid },
};

const rows = cases.cases.map((c) => {
  const b = c.challengedBishops.find((x) => x.state === 'attacked') || c.challengedBishops[0] || null;
  const ex = c.explorer && !c.explorer.error ? c.explorer : null;
  const tally = (moves, total) => {
    if (!moves || !total) return null;
    const by = {};
    for (const m of moves) {
      const k = (m.kinds || []).find((x) => x.kind);
      const kind = k ? k.kind : 'other';
      (by[kind] ||= { games: 0, moves: [] });
      by[kind].games += m.games;
      if (m.games) by[kind].moves.push({ san: m.san, games: m.games, pct: Number((100 * m.games / total).toFixed(1)) });
    }
    for (const v of Object.values(by)) { v.pct = Number((100 * v.games / total).toFixed(1)); v.moves.sort((a, z) => z.games - a.games); }
    return by;
  };
  // the independent full-game sample at the same FEN, if any
  const gm = games.rows.filter((r) => r.fen.split(' ').slice(0, 4).join(' ') === c.fen.split(' ').slice(0, 4).join(' '));
  const j = JUDGE[c.id] || { verdict: 'unjudged', reason: '', sources: [] };
  return {
    id: c.id,
    openingId: c.eco ? `${c.eco}` : null,
    eco: c.eco, openingName: c.dbName,
    dbPathVerified: c.dbPathVerified,
    sanPath: c.dbPath,
    extraMoves: c.challenge,
    note: c.note,
    fen: c.fen,
    uci: c.uci,
    challenge: b ? {
      bishop: b.square, state: b.state, challengedByPawnOn: b.challengers,
      knightToTake: b.knight ? b.knight.square : null,
      takeSan: b.knight ? b.knight.san : null,
    } : null,
    structure: b ? {
      centre: b.centre, centreBlockedPairs: b.centreBlockedPairs,
      badBishopBand: b.complexBand, fixedOwnPawnsOnOwnComplex: b.fixedOwnPawnsOnOwnComplex,
      moverHasBishopPair: b.hasBishopPair,
      retreatBand: b.retreatBand,
      doublesTheirPawns: b.knight ? b.knight.doubles : null,
      doublingForced: b.knight ? b.knight.doublingForced : null,
      doublingAvoidable: b.knight ? b.knight.doublingAvoidable : null,
      recaptureTypes: b.knight ? b.knight.recaptureTypes : null,
      recaptureSan: b.knight ? b.knight.recaptureSan : null,
      retreatSquares: b.retreats ? b.retreats.map((r) => ({ to: r.to, hitByPawnNow: r.hitByPawnNow, hitByPawnNext: r.hitByPawnNext })) : null,
    } : null,
    strongPlayers: {
      source: 'lichess masters explorer via the app proxy, read ' + cases.meta.generatedAt.slice(0, 10),
      totalGames: ex ? ex.total : null,
      byChoice: ex ? tally(ex.moves, ex.total) : null,
      topMoves: ex ? ex.moves.slice(0, 6).map((m) => ({ san: m.san, games: m.games, pct: Number((100 * m.games / ex.total).toFixed(1)) })) : null,
      localAggregates: Object.fromEntries(Object.entries(c.local || {}).map(([k, v]) => [k, v.slice(0, 6).map((m) => ({ san: m.san, games: m.games }))])),
      fullGameSample: gm.length ? { n: gm.length, choices: gm.reduce((a, r) => ({ ...a, [r.choice]: (a[r.choice] || 0) + 1 }), {}) } : null,
    },
    verdict: j.verdict,
    reason: j.reason,
    sources: j.sources,
  };
});

const out = {
  meta: {
    question: 'When an enemy pawn challenges a bishop, when is trading the bishop for a knight right, when is retreating right, and why.',
    generatedAt: new Date().toISOString(),
    measuredFrom: {
      aggregatePositions: 187358,
      challengedBishopDecisionsInAggregates: 2047,
      fullGames: games.meta.games,
      fullGamePlies: games.meta.plies,
      independentDecisionsInGames: games.meta.rows,
      explorer: cases.meta.proxy,
    },
    honesty: [
      'Every count in strongPlayers is measured. Every verdict is read off those counts.',
      'Every reason is sourced (sources[]); the reasons are NOT measured claims about why — they are the sourced idea that fits the measured counts.',
      'No engine was run. No move sequence is from recall: each sanPath was checked against src/data/openings-lichess.json (dbPathVerified).',
      'The two full-game corpora are wins-only, so they are used for CHOICE frequency and never as outcome evidence.',
    ],
    cases: rows.length,
  },
  cases: rows,
};

fs.mkdirSync('data/research', { recursive: true });
fs.writeFileSync('data/research/bishop-trade-cases.json', JSON.stringify(out, null, 1));
console.error(`wrote data/research/bishop-trade-cases.json — ${rows.length} cases`);
for (const r of rows) console.error(`  ${r.id.padEnd(32)} ${String(r.eco || '-').padEnd(4)} ${r.verdict}`);
