// Check (Builder b19): every fire row's san is legal on the board it is read on (readFen ?? fen).
import {Chess} from 'chess.js'; import fs from 'fs';
for (const r of JSON.parse(fs.readFileSync(process.env.FIRES ?? 'scripts/danya-gold/fires-b19.json','utf8'))) { if (r.status) continue; try { new Chess(r.readFen ?? r.fen).move(r.san); } catch { console.log('ILLEGAL', r.id, r.san, r.readFen ? 'readFen' : 'fen'); } }
