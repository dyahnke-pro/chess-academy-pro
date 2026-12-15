#!/usr/bin/env python3
"""THE MIRROR SHEET of one video: move by move, his idea (in our words) beside the coach's sentence.
usage: python3 scripts/danya-gold/mirror-sheet.py <video>  → audit-reports/mirror/sheet-<video>.md"""
import json, sys, collections, chess
V = sys.argv[1]; R = 'audit-reports/mirror/'
M = json.load(open(f'{R}mirror-{V}.json'))['ideas']
m = json.load(open(f'{R}map-{V}.json')); m = m['records'] if isinstance(m, dict) and 'records' in m else m
m = {str(r['id']): r for r in (m if isinstance(m, list) else m.values())}
rows = [json.loads(l) for l in open(f'{R}walk-{V}.jsonl')]
sans = [r['san'] for r in rows]
def ply_of(k):
    B = m[k].get('board') or {}
    p = B.get('ply')
    if p is None: p = (B.get('from') or {}).get('ply')
    return p if p is not None else M[k].get('ply') or 0
def move_label(p):
    if p <= 0: return 'Before the game'
    n = (p + 1) // 2; s = sans[p - 1]
    return f"Move {n}{'.' if p % 2 else '…'} {s}"
MARK = {'whole': 'WHOLE', 'corrected': 'CORRECTED', 'no-why': 'PART', 'missing': 'MISSING', 'needs-correction': 'NEEDS TRUE SENTENCE', 'wait-map': 'UNPLACED'}
by = collections.defaultdict(list)
for k, v in M.items():
    if v['verdict'] == 'set-aside' or k not in m: continue
    by[ply_of(k)].append(k)
c = collections.Counter(v['verdict'] for v in M.values())
board = sum(n for k, n in c.items() if k != 'set-aside')
out = [f'# Mirror sheet — {V}', '',
       f"{board} board ideas: {c['whole']} whole, {c['corrected']} corrected (his claim not borne out; the true thing is said), {c['no-why']} part, {c['missing']} missing, {c['needs-correction']} need a true sentence, {c['wait-map']} unplaced. {c['set-aside']} set aside (history, people, clock).", '']
for p in sorted(by):
    out += [f'## {move_label(p)}', '']
    for k in sorted(by[p], key=lambda k: m[k]['t']):
        v = M[k]; r = m[k]; B = r.get('board') or {}
        where = ''
        if B.get('kind') == 'line' and B.get('line'): where = f" _(in the line {' '.join(B['line'])})_"
        t = int(r['t']); out.append(f"**#{k}** [{t // 60}:{t % 60:02d}]{where} — {r['gist']}")
        co = v.get('coach')
        out.append(f"- **{MARK[v['verdict']]}**" + (f": “{co['text']}”" if co else ''))
        if v.get('note'): out.append(f"- note: {v['note']}")
        out.append('')
open(f'{R}sheet-{V}.md', 'w').write('\n'.join(out))
print(len(out), 'lines →', f'{R}sheet-{V}.md')
