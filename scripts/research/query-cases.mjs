// Query the named cases: play the DB-anchored line + the challenging pawn move,
// then read what strong players do there — the live masters explorer AND the
// local aggregates — and classify every reply.
// Usage: node scripts/research/query-cases.mjs <out.json>
import { Chess } from 'chess.js';
import fs from 'node:fs';
import { challengedBishops, readChallenge, classifyMove } from './challenged-bishop-lib.mjs';

const OUT = process.argv[2] || '/tmp/cb-cases.json';
const PROXY = 'https://chess-academy-pro.vercel.app/api/lichess-explorer';

const openings = (() => {
  const d = JSON.parse(fs.readFileSync('src/data/openings-lichess.json', 'utf8'));
  const arr = Array.isArray(d) ? d : Object.values(d).find(Array.isArray);
  return new Map(arr.map((o) => [o.pgn, o]));
})();

// Every `dbPath` below was verified present in openings-lichess.json (G3).
// `challenge` is the pawn move that attacks the bishop; null = the bishop is
// never challenged and the trade is voluntary.
const CASES = [
  { id: 'ruy-morphy-a6', dbPath: 'e4 e5 Nf3 Nc6 Bb5 a6', challenge: null,
    note: 'the challenge move IS a6, already in the DB path' },
  { id: 'ruy-exchange-after', dbPath: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6', challenge: null,
    note: 'the position AFTER the Exchange trade — for the structure, not the decision' },
  { id: 'berlin', dbPath: 'e4 e5 Nf3 Nc6 Bb5 Nf6', challenge: null,
    note: 'Bb5 NOT challenged — a voluntary trade case' },
  { id: 'berlin-oo-nxe4-d4-nd6', dbPath: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6', challenge: null,
    note: 'where 6.Bxc6 is the main line, bishop unchallenged' },
  { id: 'rossolimo', dbPath: 'e4 c5 Nf3 Nc6 Bb5', challenge: null, note: 'voluntary Bxc6' },
  { id: 'rossolimo-g6', dbPath: 'e4 c5 Nf3 Nc6 Bb5 g6', challenge: null, note: 'voluntary Bxc6' },
  { id: 'rossolimo-e6', dbPath: 'e4 c5 Nf3 Nc6 Bb5 e6', challenge: null, note: 'voluntary Bxc6' },
  { id: 'moscow', dbPath: 'e4 c5 Nf3 d6 Bb5+', challenge: null, note: 'Bb5+ check, Bxd7 not a knight' },
  { id: 'nimzo-samisch-a3', dbPath: 'd4 Nf6 c4 e6 Nc3 Bb4 a3', challenge: null,
    note: 'a3 IS the challenge, already in the DB path' },
  { id: 'nimzo-classical-qc2', dbPath: 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2', challenge: 'O-O a3',
    note: 'a3 challenges after castling' },
  { id: 'french-classical-bg5', dbPath: 'e4 e6 d4 d5 Nc3 Nf6 Bg5', challenge: 'h6',
    note: 'Bg5 met by h6' },
  { id: 'french-classical-be7-then-h6', dbPath: 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7', challenge: null,
    note: 'the Classical answer that does NOT challenge' },
  { id: 'trompowsky', dbPath: 'd4 Nf6 Bg5', challenge: 'e6 e4 h6',
    note: 'Bg5 met by h6 after e6/e4 — the queen can recapture' },
  { id: 'trompowsky-d5', dbPath: 'd4 Nf6 Bg5 d5', challenge: 'e3 h6',
    note: 'h6 with the queen blocked by the d-pawn? read the recapture' },
  { id: 'qgd-bg5-h6', dbPath: 'd4 d5 c4 e6 Nc3 Nf6 Bg5', challenge: 'h6',
    note: 'QGD with the knight on c3' },
  { id: 'closed-sicilian', dbPath: 'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 Be3', challenge: null,
    note: 'locked-centre family' },
  { id: 'kid-mar-del-plata', dbPath: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7', challenge: null,
    note: 'the locked centre after d5 — knights regroup' },
  { id: 'kid-classical-be3-ng4-bg5-f6', dbPath: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 Be3 Ng4 Bg5 f6', challenge: null,
    note: 'Gligoric: Bg5 met by f6, bishop must choose — DB-anchored' },
];

async function explorer(uci) {
  const url = `${PROXY}?source=masters&play=${uci.join(',')}`;
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(25000) });
      if (r.status === 429) { await new Promise((s) => setTimeout(s, 4000 * (i + 1))); continue; }
      if (!r.ok) return { error: `HTTP ${r.status}` };
      return await r.json();
    } catch (e) { if (i === 2) return { error: String(e.message || e) }; await new Promise((s) => setTimeout(s, 2000)); }
  }
  return { error: 'retries exhausted' };
}

const localDbs = {
  'masters-db': JSON.parse(fs.readFileSync('public/data/openings-masters-db.json', 'utf8')).positions,
  'masters-twic': JSON.parse(fs.readFileSync('public/data/masters-continuations.json', 'utf8')).positions,
  club: JSON.parse(fs.readFileSync('public/data/danya-play-db.json', 'utf8')),
};

const out = [];
for (const c of CASES) {
  const entry = openings.get(c.dbPath);
  const chess = new Chess();
  const uci = [];
  let ok = true;
  for (const san of [...c.dbPath.split(' '), ...(c.challenge ? c.challenge.split(' ') : [])]) {
    let m; try { m = chess.move(san); } catch { ok = false; break; }
    if (!m) { ok = false; break; }
    uci.push(m.from + m.to + (m.promotion || ''));
  }
  if (!ok) { console.error(`[bad line] ${c.id}`); out.push({ ...c, error: 'illegal line' }); continue; }

  const fen = chess.fen();
  const key4 = fen.split(' ').slice(0, 4).join(' ');
  const challenged = challengedBishops(chess, { pending: true });
  const reads = challenged.map((b) => readChallenge(chess, b));

  const ex = await explorer(uci);
  const exMoves = Array.isArray(ex.moves) ? ex.moves.map((m) => {
    const g = (m.white || 0) + (m.draws || 0) + (m.black || 0);
    const kinds = reads.map((r) => ({ bishop: r.bishopSquare, ...(classifyMove(chess, r.bishopSquare, m.san) || {}) }));
    return { san: m.san, games: g, white: m.white, draws: m.draws, black: m.black, averageRating: m.averageRating, kinds };
  }).sort((a, b) => b.games - a.games) : null;

  const local = {};
  for (const [id, db] of Object.entries(localDbs)) {
    const mv = db[key4];
    if (!mv) continue;
    local[id] = (Array.isArray(mv) ? mv : mv.moves || []).map((m) => ({
      san: m.san, games: m.games ?? 0,
      kinds: reads.map((r) => ({ bishop: r.bishopSquare, ...(classifyMove(chess, r.bishopSquare, m.san) || {}) })),
    })).sort((a, b) => b.games - a.games);
  }

  out.push({
    ...c,
    eco: entry?.eco || null, dbName: entry?.name || null,
    dbPathVerified: !!entry,
    fen, uci: uci.join(','),
    challengedBishops: reads.map((r) => ({
      square: r.bishopSquare, state: r.state, challengers: r.challengers,
      centre: r.centre, centreBlockedPairs: r.centreBlockedPairs,
      complexBand: r.complexBand, fixedOwnPawnsOnOwnComplex: r.fixedOwnPawnsOnOwnComplex,
      hasBishopPair: r.hasBishopPair, retreatBand: r.retreatBand,
      retreats: r.retreats, knight: r.knight,
    })),
    explorer: ex.error ? { error: ex.error } : { total: (ex.white || 0) + (ex.draws || 0) + (ex.black || 0), moves: exMoves },
    local,
  });
  console.error(`[ok] ${c.id} — ${entry ? entry.eco : '??'} — explorer ${ex.error ? ex.error : exMoves?.length + ' moves'}`);
  await new Promise((s) => setTimeout(s, 900)); // pace the proxy
}

fs.writeFileSync(OUT, JSON.stringify({ meta: { generatedAt: new Date().toISOString(), proxy: PROXY, cases: out.length }, cases: out }, null, 1));
console.error(`wrote ${OUT}`);
