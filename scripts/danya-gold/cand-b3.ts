import { readFileSync } from 'node:fs';
import { weighCandidateUcis } from '../../src/services/weighedMoves';
import { foldScore } from '../../src/services/humanReply';
import { linesOf } from '../../src/test/replayGame';
const key = (f: string): string => f.split(' ').slice(0, 4).join(' ');
const [fen, san] = process.argv.slice(2);
const t = readFileSync('data/danya-build-benchmark/try-reads.jsonl', 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((r) => key(r.fen) === key(fen));
if (!t) { console.log('no try read'); process.exit(0); }
const wide = linesOf(t.wide.filter((x: any) => x.uci.length).map((x: any) => ({ uci: x.uci[0], cp: x.cp, mate: x.mate, pv: x.uci }))).map((l) => ({ uci: l.moves[0], evaluation: l.evaluation, mate: l.mate }));
console.log(weighCandidateUcis(fen, san, wide, foldScore));
