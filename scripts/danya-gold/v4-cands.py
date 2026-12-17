# Candidates for the video-4 judge (two games: walk rows keyed by game AND ply).
# usage: python3 scripts/danya-gold/v4-cands.py <walk.jsonl> <ids-file-or-'all'> <out.json> [TOP]
import json, re, sys
V = '26ZXZEiudhA'; R = 'audit-reports/mirror/'
walkP, idsArg, out = sys.argv[1:4]; TOP = int(sys.argv[4]) if len(sys.argv) > 4 else 12
rows = {(r['game'], r['ply']): r for r in map(json.loads, open(walkP))}
recs = json.load(open(f'{R}map--{V}.json'))['records']
probe = {}
for l in open(f'{R}probe--{V}.v1.jsonl'):
    r = json.loads(l); probe[r['id']] = r
lines = [json.loads(l) for l in open(f'{R}walk-lines--{V}.v1.jsonl')]
ids = None if idsArg == 'all' else set(json.load(open(idsArg)))
def toks(s):
    s = s.replace('…', '')
    return set(re.findall(r"[a-h][1-8]|O-O(?:-O)?", s)) | set(w for w in re.findall(r"[a-z]{4,}", s.lower()))
res = {}
for r in recs:
    if ids is not None and r['id'] not in ids: continue
    B = r.get('board') or {}
    if r['status'] != 'mapped':
        res[r['id']] = {'status': r['status'], 'gist': r['gist'], 'why': r.get('setAside') or r.get('why') or r.get('evidence')}
        continue
    g = B.get('game'); p = B.get('ply') if B.get('ply') is not None else (B.get('from') or {}).get('ply')
    pool = {}
    for q in (p, p + 1) if p is not None else ():
        w = rows.get((g, q))
        if not w: continue
        for src in ('said', 'all', 'held'):
            for x in w[src]:
                pool.setdefault(x['text'], {'ply': q, 'move': w['san'], 'computer': x['computer'], 'src': src if src != 'held' else 'held:' + x.get('why', '')})
    for L in lines:
        if r['id'] in L['ids']:
            for x in L['all']:
                pool.setdefault(x['text'], {'where': f"line board {L['fenBefore']} {L['san']}", 'computer': x['computer'], 'src': 'line'})
    pr = probe.get(r['id'])
    if pr:
        for x in pr['said']:
            pool.setdefault(x['text'], {'where': 'probe', 'computer': 'tryLines:' + x['kind'], 'src': 'probe'})
    gt = toks(r['gist'] + ' ' + (B.get('move') or '') + ' ' + ' '.join(B.get('line') or []))
    ranked = sorted(pool.items(), key=lambda kv: -len(gt & toks(kv[0])))
    res[r['id']] = {'t': r['t'], 'game': g, 'ply': p, 'gist': r['gist'], 'kind': r['kind'], 'whose': r.get('whose'), 'hasWhy': r.get('hasWhy'),
                    'boardKind': B.get('kind'), 'fen': B.get('fen'), 'move': B.get('move'), 'moveIsGameMove': B.get('moveIsGameMove'), 'line': B.get('line'),
                    'engine': r.get('engine'), 'checkerFlag': r.get('checkerFlag'), 'probeRank': pr and f"{pr.get('rank')}/{pr.get('of')}",
                    'cands': [dict(text=t, **v) for t, v in ranked[:TOP]], 'poolSize': len(pool)}
json.dump(res, open(out, 'w'), indent=1, ensure_ascii=False)
print(len(res), 'ideas')
