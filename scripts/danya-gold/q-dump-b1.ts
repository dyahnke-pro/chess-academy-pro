// Dump (Builder b1, board-none queue): per idea, per legal pair (fenBefore, san),
// every computed fact and what the Review composer keeps. Args: <round>.
// Env DANYA_FACTS_DIR = that round's bench. JSON lines to stdout.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { factsOn } from '../../src/test/danyaFactsOn';
const round = process.argv[2];
const rowed = new Set<string>();
for (const wt of readdirSync('/home/claude').filter((d) => d.startsWith('wt-'))) {
  const dir = `/home/claude/${wt}/scripts/danya-gold`;
  if (!existsSync(dir)) continue;
  for (const f of readdirSync(dir).filter((x) => /^fires-.*\.json$/.test(x))) {
    try { for (const r of JSON.parse(readFileSync(`${dir}/${f}`, 'utf8'))) rowed.add(r.id); } catch { /* not rows */ }
  }
}
if (process.env.DONE_FILE && existsSync(process.env.DONE_FILE)) for (const x of readFileSync(process.env.DONE_FILE, 'utf8').split(/\s+/)) if (x) rowed.add(x);
const queue = process.env.Q_FILE ?? '/home/claude/wt-r1/audit-reports/danya-queue-board-none.json';
const items = JSON.parse(readFileSync(queue, 'utf8')).filter((i: any) => (i.round === round || round === 'all') && !rowed.has(i.id));
console.error(`dump ${round}: ${items.length} ideas`);
const seats: Record<string, 'w' | 'b'> = existsSync(`${process.env.DANYA_FACTS_DIR}/seats.json`) ? JSON.parse(readFileSync(`${process.env.DANYA_FACTS_DIR}/seats.json`, 'utf8')) : {};
for (const i of items) {
  const video = i.id.split('#')[0];
  const student = seats[video] ?? 'w';
  const pairs: Array<[string, string]> = (i.pairs ?? []).filter(([f, s]: [string, string]) => { try { return !!new Chess(f).move(s); } catch { return false; } });
  for (const [fen, san] of pairs) {
    const spoken = { live: [] as any[], review: [] as any[] };
    let all: any[] = [];
    try { all = factsOn(fen, san, student, { video, spoken } as any) as any[]; } catch { all = []; }
    const t = (f: any) => ({ c: f.computer, t: f.text });
    const seen = new Set<string>();
    console.log(JSON.stringify({ id: i.id, kind: i.kind, idea: i.idea, student, fen, san, all: all.map(t).filter((x) => !seen.has(x.t) && seen.add(x.t)), review: spoken.review.map(t) }));
  }
}
