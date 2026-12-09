// Every situationLesson on each listed idea's pairs (board only). Args: <id,id,...>
import { readFileSync } from 'node:fs';
import { situationLessons } from '../../src/services/situationLesson';
const ids = process.argv[2].split(',');
const jobs = JSON.parse(readFileSync('/home/claude/wt-r1/audit-reports/danya-grade-jobs-r6.json', 'utf8')) as Array<{ id: string; idea: string; pairs: [string, string][] }>;
for (const j of jobs) if (ids.includes(j.id)) for (const [fen, san] of j.pairs) console.log(j.id, san, situationLessons(fen, san).map((l) => l.id).join(' '));
