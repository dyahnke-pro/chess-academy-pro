# THE LEARNED DECIDER'S TRAINER (offline, David 2026-12-17: "build the structure so we can start
# training it on what little we do have so we can get proof of concept").
#
# Reads his tag labels (board id -> his tagged ideas: kind, squares, moves) and the bench's fact
# dump for those boards (DANYA_BENCH_DUMP). Both stay gitignored: his words never leave this
# machine. Scores held-out VIDEOS (K folds), and with --write fits on everything and writes ONLY
# feature weights to src/data/danya-decider-weights.json. Features: features.py, which mirrors
# src/services/danyaDecider.ts one for one (parity test).
#
#   python3 scripts/danya-train/train.py --labels <labels.json> [--write <weights.json>] <dump.jsonl ...>
import argparse, collections, json, os, sys
import numpy as np, chess
from sklearn.linear_model import LogisticRegression
from sklearn.feature_extraction import DictVectorizer
sys.path.insert(0, os.path.dirname(__file__))
from features import view, board_of, ranks, feats, fmove

ap = argparse.ArgumentParser()
ap.add_argument('--labels', required=True)
ap.add_argument('--write')
ap.add_argument('--budget', type=int, default=2)
ap.add_argument('--folds', type=int, default=5)
ap.add_argument('--seed', type=int, default=0, help='shuffles which videos share a fold')
ap.add_argument('--reads', help='bench reads dir: splits the scores on the student\'s mistake boards')
ap.add_argument('dumps', nargs='+')
A = ap.parse_args()
L = json.load(open(A.labels))
D = {}
for f in A.dumps:
    for line in open(f):
        if line.strip():
            x = json.loads(line)
            if x['id'] in L: D[x['id']] = x
vid = lambda i: i[3:].rsplit('-', 1)[0]
LOSS = {}
if A.reads:
    import glob
    for p in glob.glob(os.path.join(A.reads, 'reads-*.jsonl')):
        for line in open(p):
            try: r = json.loads(line)
            except Exception: continue
            if r.get('before'): LOSS[r['id']] = r['before']
def loss_of(x):
    # The played move's cost against the best, from the side to move (cp; a mate counts 1000).
    lines = LOSS.get(x['id'])
    if not lines: return None
    sc = lambda l: l['cp'] if l.get('cp') is not None else (1000 if (l.get('mate') or 0) > 0 else -1000)
    played = chess.Board(x['fenBefore']).parse_san(x['san']).uci()
    best = sc(lines[0]); mine = next((sc(l) for l in lines if l['uci'] == played), None)
    return None if mine is None else best - mine

def his_targets(x):
    """His tagged moves (as UCI, on the board before or after the move) and squares."""
    bs = [chess.Board(x['fenBefore'])]
    a = chess.Board(x['fenBefore']); a.push_san(x['san']); bs.append(a)
    mv, sq = set(), set()
    for t in L[x['id']]:
        sq |= set(t['squares'])
        for m in t['moves']:
            for b in bs:
                try: mv.add(b.parse_san(m.replace('…', '')).uci()); break
                except Exception: pass
    return mv, sq

def on_his_tag(v, mv, sq):
    """A fact is on his tag when it is about a move he names, or names two of his squares."""
    m, _ = fmove(v)
    if m and m in mv: return 1
    fs = set(v.get('squares', [])) | ({m[:2], m[2:4]} if m else set())
    return 1 if len(fs & sq) >= 2 else 0

rows = []
for x in D.values():
    b = board_of(x); mv, sq = his_targets(x)
    facts = x['facts']; views = [view(f) for f in facts]
    for v, f in zip(views, facts): v['squares'] = list(f['squares'])
    rk = ranks(views)
    kept = [(f['source'], f['text']) for f in x['composer']['kept']]
    for v, f, r in zip(views, facts, rk):
        key = (f['source'], f['text'])
        rows.append(dict(v=vid(x['id']), id=x['id'], mistake=bool((loss_of(x) or 0) >= 100), X=feats(v, b, r), y=on_his_tag(v, mv, sq), sv=v['sv'],
                         kr=kept.index(key) if key in kept else None))

vs = sorted({r['v'] for r in rows})
import random
random.Random(A.seed).shuffle(vs)
print(f"boards {len(D)}  videos {len(vs)}  facts {len(rows)}  facts on his tags {np.mean([r['y'] for r in rows]):.1%}")
res = collections.defaultdict(collections.Counter)
for k in range(A.folds):
    te = {v for i, v in enumerate(vs) if i % A.folds == k}
    tr = [r for r in rows if r['v'] not in te]
    if not tr or not any(r['y'] for r in tr): continue
    dv = DictVectorizer(); m = LogisticRegression(C=0.5, max_iter=3000, class_weight='balanced')
    m.fit(dv.fit_transform([r['X'] for r in tr]), [r['y'] for r in tr])
    by = collections.defaultdict(list)
    for r in rows:
        if r['v'] in te: by[r['id']].append(r)
    for i, rs in by.items():
        p = m.predict_proba(dv.transform([r['X'] for r in rs]))[:, 1]
        picks = {
            'learned': [r for _, r in sorted(zip(p, rs), key=lambda t: -t[0])][:A.budget],
            'current composer': sorted([r for r in rs if r['kr'] is not None], key=lambda r: r['kr'])[:A.budget],
            'by stakes': sorted(rs, key=lambda r: -r['sv'])[:A.budget],
        }
        for name, pick in picks.items():
          for scope in (['all', 'mistake'] if rs[0]['mistake'] else ['all']):
            t = res[(name, scope)]; t['b'] += 1
            t['hit'] += any(r['y'] for r in pick); t['said'] += len(pick); t['on'] += sum(r['y'] for r in pick)
            t['lead'] += pick[0]['y'] if pick else 0; t['ceil'] += any(r['y'] for r in rs)
for (n, scope), t in sorted(res.items(), key=lambda kv: (kv[0][1], kv[0][0])):
    print(f"  [{scope:7s}] {n:17s} boards where one of {A.budget} said is on his tag {t['hit']/t['b']:.0%} | of what it said, on his tag {t['on']/max(t['said'],1):.0%} | first said on his tag {t['lead']/t['b']:.0%}   (ceiling {t['ceil']/t['b']:.0%}, {t['b']} held-out boards)")

if A.write:
    dv = DictVectorizer(); m = LogisticRegression(C=0.5, max_iter=3000, class_weight='balanced')
    m.fit(dv.fit_transform([r['X'] for r in rows]), [r['y'] for r in rows])
    w = {n: round(float(c), 6) for n, c in zip(dv.feature_names_, m.coef_[0]) if abs(c) > 1e-9}
    json.dump({'version': f'tags-{len(D)}boards-{len(vs)}videos', 'bias': round(float(m.intercept_[0]), 6), 'w': w},
              open(A.write, 'w'), indent=1, sort_keys=True)
    print('wrote', A.write, len(w), 'weights')
