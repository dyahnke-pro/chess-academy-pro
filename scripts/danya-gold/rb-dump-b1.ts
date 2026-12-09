// Dump (Builder b1, reboard): every computed fact and what each composer keeps, per reboarded idea of one round.
// Args: <round>. Env DANYA_FACTS_DIR must be that round's bench. Writes JSON lines to stdout.
import { readFileSync, existsSync } from 'node:fs';
import { factsOn } from '../../src/test/danyaFactsOn';
const round = process.argv[2];
const items = JSON.parse(readFileSync('/home/claude/wt-r1/audit-reports/danya-work-reboarded.json', 'utf8')).filter((i: any) => i.round === round && i.san);
const seatOf = (i: any): 'w' | 'b' => {
  if (i.file !== 'label' && existsSync(`scripts/danya-gold/${i.file}`)) { const r = JSON.parse(readFileSync(`scripts/danya-gold/${i.file}`, 'utf8')).find((x: any) => x.id === i.id); if (r?.student) return r.student; }
  const sp = `${process.env.DANYA_FACTS_DIR}/seats.json`;
  if (existsSync(sp)) { const s = JSON.parse(readFileSync(sp, 'utf8')); const v = s[i.id.split('#')[0]]; if (v) return v; }
  return 'w';
};
for (const i of items) {
  const spoken = { live: [] as any[], review: [] as any[] };
  let all: any[] = [];
  const student = seatOf(i);
  try { all = factsOn(i.readFen, i.san, student, { video: i.id.split('#')[0], spoken } as any) as any[]; } catch (e) { all = []; }
  const t = (f: any) => ({ c: f.computer, t: f.text });
  console.log(JSON.stringify({ id: i.id, student, idea: i.idea, all: all.map(t), live: spoken.live.map(t), review: spoken.review.map(t) }));
}
