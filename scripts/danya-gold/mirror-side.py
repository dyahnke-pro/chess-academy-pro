#!/usr/bin/env python3
"""SIDE BY SIDE, move by move: each idea of his (timestamp link + our one-line note of the idea) with a mark,
then EVERY sentence the coach says at that move, verbatim from the recording, nothing cut.
usage: mirror-side.py <video> <walk.jsonl> → audit-reports/mirror/side-<video>.md"""
import json, sys, re, collections, glob
V = sys.argv[1]; R = 'audit-reports/mirror/'
K = json.load(open(f'{R}mirror-{V}.json'))['ideas']
m = {str(r['id']): r for r in json.load(open(f'{R}map-{V}.json'))['records']}
W = [json.loads(l) for l in open(sys.argv[2])]
byply = {r['ply']: r for r in W}
built = {}
for f in sorted(glob.glob(f'{R}progress-build-*.txt')):
    for line in open(f):
        for mm in re.finditer(r'#(\d+)', line.split('|')[0]):
            st = re.search(r'\|\s*(FIXED|CORRECTED|ALREADY|PART|BLOCKED)', line)
            if st: built[mm.group(1)] = st.group(1)
MARK = {'whole': '✅', 'corrected': '✅', 'no-why': '🟡', 'missing': '❌', 'needs-correction': '❌', 'wait-map': '❌'}
def ply_of(k):
    B = m[k].get('board') or {}
    p = B.get('ply')
    if p is None: p = (B.get('from') or {}).get('ply')
    return p if p is not None else (K[k].get('ply') or 0)
by = collections.defaultdict(list)
for k, v in K.items():
    if v['verdict'] == 'set-aside' or k not in m: continue
    by[ply_of(k)].append(k)
c = collections.Counter(v['verdict'] for v in K.values())
said = c['whole'] + c['corrected']; tot = sum(n for x, n in c.items() if x != 'set-aside')
out = [f'# Side by side — {V}', '',
       f'✅ said fully ({said})  🟡 said without his reason ({c["no-why"]})  ❌ not said ({c["missing"] + c["wait-map"] + c["needs-correction"]}).  {said} of {tot} = {round(100*said/tot)}%.',
       'Marks are from the last judged recording. "built this round" = a builder logged it fixed after that; it gets checked before it turns green.',
       'His column: tap the time to hear him at that moment. Our column: every sentence the coach says at that move, verbatim.', '']
sans = {r['ply']: r['san'] for r in W}
for p in sorted(set(by) | set(byply)):
    if p <= 0: label = 'Before the game'
    else: label = f"Move {(p + 1) // 2}{'.' if p % 2 else '…'} {sans.get(p, '?')}"
    out += [f'## {label}', '', '**His ideas**', '']
    for k in sorted(by.get(p, []), key=lambda k: m[k]['t']):
        v = K[k]; r = m[k]; B = r.get('board') or {}; t = int(r['t'])
        where = f" (in the line {' '.join(B['line'])})" if B.get('kind') == 'line' and B.get('line') else ''
        extra = f" — built this round: {built[k]}" if k in built and v['verdict'] not in ('whole', 'corrected') else ''
        out.append(f"- {MARK[v['verdict']]} **#{k}** [{t // 60}:{t % 60:02d}]({r['link']}){where}: {r['gist']}{extra}")
        co = v.get('coach')
        if co and co.get('text'): out.append(f"  - we say: “{co['text']}”")
        if v.get('note'): out.append(f"  - gap: {v['note']}")
    if not by.get(p): out.append('- (no board idea from him at this move)')
    r = byply.get(p)
    if r:
        out += ['', f'**Coach says at this move ({len(r["said"])} sentences)**', '']
        for x in r['said']: out.append(f"- {x['text']}")
    out.append('')
open(f'{R}side-{V}.md', 'w').write('\n'.join(out))
print(f'{R}side-{V}.md', said, tot)
