// Read the walk output and print the measured rates per bucket, with counts.
// Usage: node scripts/research/analyse.mjs <aggregates.json> <games.json>
import fs from 'node:fs';

const agg = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const gms = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));

const pct = (n, d) => (d ? (100 * n / d).toFixed(1).padStart(5) : '  n/a');

/** Aggregate rows: weight each choice by the games that played it. */
// A position must carry at least this many games to get a position-weighted
// vote. 0 lets a 1-game position count as loudly as a 115,755-game tabiya;
// a floor of ~20 is what makes the position-weighted rule readable.
const MIN_POS_GAMES = Number(process.env.MIN_POS_GAMES || 0);

function tally(rows, keyFn, { onlyKnight = true, state = 'attacked' } = {}) {
  const out = new Map();
  for (const r of rows) {
    if (state && r.read.state !== state) continue;
    if (onlyKnight && !r.read.knightAvailable) continue;
    if (r.total < MIN_POS_GAMES) continue;
    const keys = keyFn(r);
    for (const k of (Array.isArray(keys) ? keys : [keys])) {
      if (k == null) continue;
      const a = out.get(k) || { positions: 0, games: 0, take_knight: 0, retreat: 0, hold: 0, take_pawn: 0, take_other: 0,
        posShare: { take_knight: 0, retreat: 0, hold: 0, take_pawn: 0, take_other: 0 } };
      a.positions++;
      let tot = 0;
      for (const [kind, g] of Object.entries(r.choices)) { a[kind] = (a[kind] || 0) + g; a.games += g; tot += g; }
      // each POSITION contributes its own within-position shares, summing to 1
      if (tot) for (const [kind, g] of Object.entries(r.choices)) a.posShare[kind] = (a.posShare[kind] || 0) + g / tot;
      out.set(k, a);
    }
  }
  return out;
}

/**
 * Two weightings, both printed, because they answer different questions and
 * disagree: GAMES-weighted says "of all the games that reached one of these
 * positions, what was played" — dominated by a handful of famous tabiyas (the
 * Ruy Morphy position alone carries 115,755 games). POSITION-weighted gives
 * every distinct position one vote, so a rule read off it generalises.
 */
function printTally(title, m, { min = 0 } = {}) {
  console.log(`\n### ${title}`);
  console.log('bucket'.padEnd(30), 'posns'.padStart(6), 'games'.padStart(8),
    '| games-weighted      | position-weighted');
  console.log(''.padEnd(30), ''.padStart(6), ''.padStart(8), '| take% retr% hold% | take% retr% hold%');
  const rows = [...m.entries()].filter(([, a]) => a.games >= min).sort((a, b) => b[1].games - a[1].games);
  for (const [k, a] of rows) {
    const p = a.posShare;
    console.log(String(k).padEnd(30), String(a.positions).padStart(6), String(a.games).padStart(8), '|',
      pct(a.take_knight, a.games), pct(a.retreat, a.games), pct(a.hold, a.games), '|',
      p ? (100 * p.take_knight / a.positions).toFixed(1).padStart(5) : '  n/a',
      p ? (100 * p.retreat / a.positions).toFixed(1).padStart(5) : '  n/a',
      p ? (100 * p.hold / a.positions).toFixed(1).padStart(5) : '  n/a');
  }
}

/** W/D/L by choice, from the mover's side — only pops that carry results. */
function results(rows, keyFn, { onlyKnight = true } = {}) {
  const out = new Map();
  for (const r of rows) {
    if (r.read.state !== 'attacked') continue;
    if (onlyKnight && !r.read.knightAvailable) continue;
    if (!r.results) continue;
    const k = keyFn(r);
    if (k == null) continue;
    const a = out.get(k) || {};
    for (const [kind, v] of Object.entries(r.results)) {
      const acc = (a[kind] ||= { w: 0, d: 0, l: 0 });
      acc.w += v.w; acc.d += v.d; acc.l += v.l;
    }
    out.set(k, a);
  }
  return out;
}

function printResults(title, m) {
  console.log(`\n### ${title} — score for the side whose bishop is challenged`);
  console.log('bucket'.padEnd(26), 'choice'.padEnd(12), 'games'.padStart(8), 'score%'.padStart(7));
  for (const [k, byKind] of [...m.entries()].sort()) {
    for (const kind of ['take_knight', 'retreat', 'hold']) {
      const v = byKind[kind]; if (!v) continue;
      const n = v.w + v.d + v.l; if (n < 200) continue;
      console.log(String(k).padEnd(26), kind.padEnd(12), String(n).padStart(8), ((100 * (v.w + v.d / 2)) / n).toFixed(1).padStart(7));
    }
  }
}

const A = agg.rows;
console.log('# MEASURED: challenged bishops in position aggregates');
console.log(`# MIN_POS_GAMES = ${MIN_POS_GAMES} (positions with fewer games are excluded from every tally)`);
console.log(`rows=${A.length}  attacked=${A.filter(r => r.read.state === 'attacked').length}  pending=${A.filter(r => r.read.state === 'pending').length}`);
console.log(`attacked WITH a knight to take = ${A.filter(r => r.read.state === 'attacked' && r.read.knightAvailable).length}`);
for (const p of ['masters-db', 'masters-twic', 'club']) {
  const s = A.filter(r => r.pop === p && r.read.state === 'attacked' && r.read.knightAvailable);
  console.log(`  ${p}: ${s.length} positions, ${s.reduce((n, r) => n + r.total, 0)} games`);
}

for (const pop of ['masters-db', 'masters-twic', 'club']) {
  const rows = A.filter(r => r.pop === pop);
  if (!rows.length) continue;
  console.log(`\n\n========== ${pop} ==========`);
  printTally(`${pop} — ALL (bishop attacked, a knight available)`, tally(rows, () => 'all'));
  printTally(`${pop} — by centre`, tally(rows, r => `centre=${r.read.centre}`));
  printTally(`${pop} — by own fixed pawns on the bishop's colour`, tally(rows, r => `complex=${r.read.complexBand}`));
  printTally(`${pop} — does BxN double their pawns`, tally(rows, r => `doubles=${!!r.read.knight?.doubles}`));
  printTally(`${pop} — is the doubling FORCED or avoidable`, tally(rows, r => {
    const k = r.read.knight; if (!k) return null;
    return !k.doubles ? 'no-doubling' : k.doublingForced ? 'doubling-FORCED' : 'doubling-avoidable';
  }));
  printTally(`${pop} — centre x forced doubling`, tally(rows, r => {
    const k = r.read.knight; if (!k) return null;
    return `${r.read.centre}/${!k.doubles ? 'nodbl' : k.doublingForced ? 'FORCED' : 'avoid'}`;
  }), { min: 300 });
  printTally(`${pop} — does the knight guard a castled king`, tally(rows, r => `guardsCastledK=${!!r.read.knight?.guardsCastledKing}`));
  printTally(`${pop} — is a clean retreat available`, tally(rows, r => `retreat=${r.read.retreatBand}`));
  printTally(`${pop} — ACTIVE retreat band (safe AND no less mobile)`, tally(rows, r => `active=${r.read.activeRetreatBand}`));
  printTally(`${pop} — mobility the best safe retreat gives up`, tally(rows, r => {
    const d = r.read.cleanMobilityDelta; if (d == null) return 'no-safe-retreat';
    return d >= 0 ? 'delta>=0 (no loss)' : d >= -3 ? 'delta -1..-3' : 'delta <=-4 (big loss)';
  }));
  printTally(`${pop} — active retreat x forced doubling`, tally(rows, r => {
    const k = r.read.knight; if (!k) return null;
    return `${r.read.activeRetreatBand}/${!k.doubles ? 'nodbl' : k.doublingForced ? 'FORCED' : 'avoid'}`;
  }), { min: 300 });
  printTally(`${pop} — does the mover hold the bishop pair`, tally(rows, r => `myPair=${r.read.hasBishopPair}`));
  printTally(`${pop} — centre x doubles`, tally(rows, r => `${r.read.centre}/dbl=${!!r.read.knight?.doubles}`), { min: 300 });
  printTally(`${pop} — centre x complex`, tally(rows, r => `${r.read.centre}/cx=${r.read.complexBand}`), { min: 300 });
  printTally(`${pop} — pattern B->N`, tally(rows, r => `B${r.read.bishopSquare}x${r.read.knight?.square}`), { min: 400 });
  printTally(`${pop} — opening`, tally(rows, r => r.opening), { min: 600 });
  const res = results(rows, r => `centre=${r.read.centre}`);
  if (res.size) printResults(`${pop} by centre`, res);
  const res2 = results(rows, r => {
    const k = r.read.knight; if (!k) return null;
    return !k.doubles ? 'no-doubling' : k.doublingForced ? 'doubling-FORCED' : 'doubling-avoidable';
  });
  if (res2.size) printResults(`${pop} by doubling kind`, res2);
  const res3 = results(rows, r => `cx=${r.read.complexBand}`);
  if (res3.size) printResults(`${pop} by complex`, res3);
  const res4 = results(rows, r => `active=${r.read.activeRetreatBand}`);
  if (res4.size) printResults(`${pop} by active-retreat band`, res4);
}

// ---- retreat destinations, where retreat was chosen ----
console.log('\n\n# Where the bishop retreats to (games-weighted, masters)');
const dest = new Map();
for (const r of A) {
  if (r.pop === 'club' || r.read.state !== 'attacked' || !r.read.knightAvailable) continue;
  for (const [to, g] of Object.entries(r.retreatTo || {})) {
    const info = r.read.retreats.find(x => x.to === to);
    const k = `${r.read.bishopSquare}->${to}${info?.hitByPawnNow ? ' (hit now)' : info?.hitByPawnNext ? ' (hittable next)' : ''}`;
    dest.set(k, (dest.get(k) || 0) + g);
  }
}
[...dest.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25).forEach(([k, v]) => console.log(String(k).padEnd(34), String(v).padStart(8)));

// ---- the full-game walk ----
console.log('\n\n# MEASURED: full games (position-count, NOT games-weighted)');
console.log(`rows=${gms.rows.length} from ${gms.meta.games} games / ${gms.meta.plies} plies`);
console.log('NOTE: both PGN sources are wins-only, so game results here are NOT outcome evidence.');
function gtally(keyFn) {
  const m = new Map();
  for (const r of gms.rows) {
    const k = keyFn(r); if (k == null) continue;
    const a = m.get(k) || { n: 0, take_knight: 0, retreat: 0, hold: 0, take_pawn: 0, take_other: 0 };
    a.n++; a[r.choice] = (a[r.choice] || 0) + 1; m.set(k, a);
  }
  return m;
}
function gprint(title, m, min = 10) {
  console.log(`\n### ${title}`);
  console.log('bucket'.padEnd(30), 'n'.padStart(5), ' take%', ' retr%', ' hold%');
  [...m.entries()].filter(([, a]) => a.n >= min).sort((a, b) => b[1].n - a[1].n)
    .forEach(([k, a]) => console.log(String(k).padEnd(30), String(a.n).padStart(5), pct(a.take_knight, a.n), pct(a.retreat, a.n), pct(a.hold, a.n)));
}
gprint('games — ALL', gtally(() => 'all'), 1);
gprint('games — by centre', gtally(r => `centre=${r.read.centre}`));
gprint('games — by complex', gtally(r => `complex=${r.read.complexBand}`));
gprint('games — by doubling', gtally(r => `doubles=${!!r.read.knight?.doubles}`));
gprint('games — doubling forced or avoidable', gtally(r => {
  const k = r.read.knight; if (!k) return null;
  return !k.doubles ? 'no-doubling' : k.doublingForced ? 'doubling-FORCED' : 'doubling-avoidable';
}));
gprint('games — knight guards castled king', gtally(r => `guardsCastledK=${!!r.read.knight?.guardsCastledKing}`));
gprint('games — retreat band', gtally(r => `retreat=${r.read.retreatBand}`));
gprint('games — ACTIVE retreat band', gtally(r => `active=${r.read.activeRetreatBand}`));
gprint('games — active x forced doubling', gtally(r => {
  const k = r.read.knight; if (!k) return null;
  return `${r.read.activeRetreatBand}/${!k.doubles ? 'nodbl' : k.doublingForced ? 'FORCED' : 'avoid'}`;
}), 15);
gprint('games — by ply band', gtally(r => `ply<${Math.min(60, 10 * (1 + Math.floor(r.ply / 10)))}`));
gprint('games — pattern', gtally(r => `B${r.read.bishopSquare}x${r.read.knight?.square}`), 12);
gprint('games — opening', gtally(r => r.opening), 12);

// ---- pending family: did they pre-empt? ----
console.log('\n\n# The PENDING family (a pawn could challenge next move, masters, games-weighted)');
printTally('pending — all', tally(A.filter(r => r.pop !== 'club'), () => 'pending-all', { state: 'pending' }));
printTally('pending — by centre', tally(A.filter(r => r.pop !== 'club'), r => `centre=${r.read.centre}`, { state: 'pending' }));
