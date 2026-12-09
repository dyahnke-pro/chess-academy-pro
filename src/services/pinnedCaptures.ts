// THE CAPTURE A LINE FORBIDS (Danya transcript gold, kinds tactic-found /
// why-not-move, 2026-12-07). His "after dxe5, …Nxe5 is illegal: the knight on
// d7 is pinned to the king", "the d4 knight is untouchable: taking it pins the
// queen on e4", "…fxe5 drops the f8 rook — that is why the rooks were doubled
// on the f-file". Each is a capture the side to move would like to make and a
// LINE that forbids it, read statically with chess.js on the board itself:
//
//   cannot-take  a piece that attacks an enemy unit cannot take it: it is
//                pinned to its king (the capture is illegal), or to its queen
//                by a cheaper piece (the capture loses the queen);
//   self-pin     a legal capture leaves one of the capturer's own pieces
//                pinned to its king and hit by the pinner, which then wins it;
//   uncovers     a legal capture moves the piece off a line and lets an enemy
//                slider take an own unit that stood behind it, for more than
//                the capture won.
//
// Data only: `teachingSentence.renderPinnedCapture` writes the sentence.
import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import { legalSeeGainFor, bestCaptureGainFor } from './positionReadingService';

const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const other = (c: Color): Color => (c === 'w' ? 'b' : 'w');

export interface PlacedUnit { piece: string; square: string }

export type PinnedCapture =
  | { kind: 'cannot-take'; side: Color; taker: PlacedUnit; target: PlacedUnit; behind: PlacedUnit; pinner: PlacedUnit; absolute: boolean }
  | { kind: 'self-pin'; side: Color; capture: string; pinned: PlacedUnit; behind: PlacedUnit; pinner: PlacedUnit; wins: string }
  | { kind: 'uncovers'; side: Color; capture: string; line: string; lost: PlacedUnit; slider: PlacedUnit; wins: string };

export interface PinnedCaptureFact { data: PinnedCapture; key: string; squares: string[] }

const DIRS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const sqOf = (f: number, r: number): Square => `${String.fromCharCode(97 + f)}${r + 1}` as Square;
const fr = (s: string): [number, number] => [s.charCodeAt(0) - 97, Number(s[1]) - 1];
const slides = (t: PieceSymbol, diag: boolean): boolean => t === 'q' || (diag ? t === 'b' : t === 'r');

/** The first two pieces met walking from `from` along (df, dr). */
function ray(b: Chess, from: Square, df: number, dr: number): Array<{ sq: Square; type: PieceSymbol; color: Color }> {
  const out: Array<{ sq: Square; type: PieceSymbol; color: Color }> = [];
  let [f, r] = fr(from);
  for (;;) {
    f += df; r += dr;
    if (f < 0 || f > 7 || r < 0 || r > 7) break;
    const s = sqOf(f, r);
    const p = b.get(s);
    if (p) { out.push({ sq: s, type: p.type, color: p.color }); if (out.length === 2) break; }
  }
  return out;
}

/** The enemy slider pinning `sq` (of `side`) to the unit behind it on the
 *  other side of the line: [pinner, behind], or null. */
function pinOf(b: Chess, sq: Square, side: Color): { pinner: { sq: Square; type: PieceSymbol }; behind: { sq: Square; type: PieceSymbol } } | null {
  for (const [df, dr] of DIRS) {
    const fwd = ray(b, sq, df, dr)[0];
    const back = ray(b, sq, -df, -dr)[0];
    if (!fwd || !back) continue;
    const diag = df !== 0 && dr !== 0;
    if (fwd.color === other(side) && slides(fwd.type, diag) && back.color === side && (back.type === 'k' || back.type === 'q')) {
      return { pinner: { sq: fwd.sq, type: fwd.type }, behind: { sq: back.sq, type: back.type } };
    }
  }
  return null;
}

function lineName(a: string, b: string): string {
  if (a[0] === b[0]) return `${a[0]}-file`;
  if (a[1] === b[1]) return `${a[1]}th rank`.replace(/^1th/, 'first').replace(/^2th/, 'second').replace(/^3th/, 'third').replace(/^8th/, 'eighth');
  return 'diagonal';
}

/** The captures the side to move on `fen` would like and a line forbids. */
export function pinnedCaptures(fen: string, arrived: string | null = null): PinnedCaptureFact[] {
  let b: Chess;
  try { b = new Chess(fen); } catch { return []; }
  if (b.inCheck()) return [];
  const side = b.turn();
  const them = other(side);
  const out: PinnedCaptureFact[] = [];
  const legal = b.moves({ verbose: true });
  const legalCaps = new Set(legal.filter((m) => m.captured).map((m) => `${m.from}${m.to}`));

  // ── cannot-take: every piece of the side to move that attacks an enemy unit
  //    it may not take.
  for (const row of b.board()) for (const p of row) {
    if (!p || p.color !== side || p.type === 'k') continue;
    const pin = pinOf(b, p.square, side);
    if (!pin) continue;
    for (const t of b.board().flat()) {
      if (!t || t.color !== them || t.type === 'k') continue;
      if (!b.attackers(t.square, side).includes(p.square)) continue;
      if (t.square === pin.pinner.sq) continue; // taking the pinner breaks the pin
      const absolute = pin.behind.type === 'k';
      if (absolute && legalCaps.has(`${p.square}${t.square}`)) continue; // along the line
      if (!absolute) {
        // pinned to the queen: the pinner must be cheaper than the queen and
        // the capture must actually leave the queen to be taken.
        if (VALUE[pin.pinner.type] >= VALUE.q || !legalCaps.has(`${p.square}${t.square}`)) continue;
        const c = new Chess(fen);
        c.move({ from: p.square, to: t.square, promotion: 'q' });
        if (!c.attackers(pin.behind.sq, them).includes(pin.pinner.sq)) continue;
        if (legalSeeGainFor(c.fen(), pin.behind.sq, them) < VALUE[t.type] + 1) continue;
      }
      // Worth taking were it free: undefended, or worth more than the taker.
      // The unit that just arrived is the take-back the pin forbids.
      const defended = b.attackers(t.square, them).length > 0;
      if (t.square !== arrived && defended && VALUE[t.type] <= VALUE[p.type]) continue;
      out.push({
        data: { kind: 'cannot-take', side, taker: { piece: NAME[p.type], square: p.square }, target: { piece: NAME[t.type], square: t.square },
          behind: { piece: NAME[pin.behind.type], square: pin.behind.sq }, pinner: { piece: NAME[pin.pinner.type], square: pin.pinner.sq }, absolute },
        key: `pinned-capture:${p.square}${t.square}`, squares: [p.square, t.square, pin.behind.sq, pin.pinner.sq],
      });
    }
  }

  // ── self-pin / uncovers: every legal capture that is not a check.
  for (const m of legal) {
    if (!m.captured || m.san.includes('+') || m.san.includes('#') || m.piece === 'k') continue;
    const won = VALUE[m.captured];
    const c = new Chess(fen);
    c.move(m.san);
    const after = c.fen();
    // What the capture's own square costs back.
    const back = legalSeeGainFor(after, m.to as Square, them);
    let found: PinnedCaptureFact | null = null;
    for (const row of c.board()) for (const q of row) {
      if (found || !q || q.color !== side || q.type === 'k' || q.square === m.to) continue;
      // A pin to the king the capture made (the pinner may have hit the piece
      // before — it is the pin that is new), or an enemy slider that did not
      // hit the piece before the capture.
      const nowPin = pinOf(c, q.square, side);
      const wasPin = pinOf(b, q.square, side);
      const newPin = nowPin && nowPin.behind.type === 'k' && (!wasPin || wasPin.pinner.sq !== nowPin.pinner.sq || wasPin.behind.type !== 'k') ? nowPin.pinner.sq : null;
      const hitters = c.attackers(q.square, them).filter((s) => s === newPin || !b.attackers(q.square, them).includes(s));
      for (const h of hitters) {
        const hp = c.get(h);
        if (!hp || !['b', 'r', 'q'].includes(hp.type)) continue;
        // the line from the hitter to q runs through the square the capturer left
        const [hf, hr] = fr(h); const [qf, qr] = fr(q.square); const [ff, frr] = fr(m.from);
        const df = Math.sign(qf - hf); const dr = Math.sign(qr - hr);
        let through = false;
        for (let f = hf + df, r = hr + dr; f !== qf || r !== qr; f += df, r += dr) if (f === ff && r === frr) through = true;
        if (!through && h !== newPin) continue;
        const gain = legalSeeGainFor(after, q.square, them);
        if (gain - won + Math.max(0, back) < 2 && gain < won + 2) continue;
        if (gain < 2) continue;
        const reply = c.moves({ verbose: true }).find((x: Move) => x.from === h && x.to === q.square);
        if (!reply) continue;
        // …and it must stay won: a capture that leaves something of theirs
        // en prise just as big (the knight that took also hits their queen)
        // wins it back.
        const r2 = new Chess(after);
        r2.move(reply.san);
        if (bestCaptureGainFor(r2.fen(), side) >= gain - 1) continue;
        const pin = pinOf(c, q.square, side);
        const pinnedToKing = pin && pin.pinner.sq === h && pin.behind.type === 'k';
        found = pinnedToKing
          ? { data: { kind: 'self-pin', side, capture: m.san, pinned: { piece: NAME[q.type], square: q.square }, behind: { piece: 'king', square: pin!.behind.sq }, pinner: { piece: NAME[hp.type], square: h }, wins: reply.san },
              key: `pinned-capture:${m.from}${m.to}`, squares: [m.from, m.to, q.square, h] }
          : { data: { kind: 'uncovers', side, capture: m.san, line: lineName(h, q.square), lost: { piece: NAME[q.type], square: q.square }, slider: { piece: NAME[hp.type], square: h }, wins: reply.san },
              key: `pinned-capture:${m.from}${m.to}`, squares: [m.from, m.to, q.square, h] };
        break;
      }
    }
    if (found) out.push(found);
  }
  return out;
}

/** THE GUARD THAT ONLY WORKS ON PAPER (danya b3, 6si_sctYAS0#30: "…a6 fails
 *  because axb5 axb5 drops the a8 rook"), read with this computer's own
 *  'uncovers': the move played adds a NEW guard to a unit of its side, the
 *  other side takes that unit, and the take-back by the new guard is a capture
 *  that opens a line onto a piece of its own, which falls. Null when the move
 *  captures, gives check or adds no such guard. */
export interface PaperGuard { mover: Color; san: string; unit: string; capture: string; uncovers: Extract<PinnedCapture, { kind: 'uncovers' }>; squares: string[] }

export function guardOnPaper(fenBefore: string, san: string): PaperGuard | null {
  let c: Chess; let m: Move;
  try { c = new Chess(fenBefore); m = c.move(san); } catch { return null; }
  if (m.captured || c.inCheck()) return null;
  const me = m.color;
  const before = new Chess(fenBefore);
  const caps = c.moves({ verbose: true }).filter((x) => x.captured).sort((a, b) => VALUE[a.piece] - VALUE[b.piece]);
  for (const cap of caps) {
    const u = cap.to as Square;
    if (!c.attackers(u, me).includes(m.to as Square) || before.attackers(u, me).includes(m.from as Square)) continue;
    const t = new Chess(c.fen());
    t.move(cap.san);
    for (const f of pinnedCaptures(t.fen())) {
      if (f.data.kind !== 'uncovers' || f.key !== `pinned-capture:${m.to}${u}`) continue;
      return { mover: me, san: m.san, unit: u, capture: cap.san, uncovers: f.data, squares: f.squares };
    }
  }
  return null;
}
