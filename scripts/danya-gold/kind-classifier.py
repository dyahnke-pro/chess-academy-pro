"""Per-kind talk rates over the whole bank, minus the held-out videos (David 2026-12-08:
"the test is on the 400 minus the hold out" -> classifier + the lead's eye sweep).

Train: each tagged moment's spoken words -> the set of idea kinds Haiku tagged there
(merged/<v>, held-out excluded). Model: TF-IDF word/bigram + one logistic regression per kind.
Accuracy that matters is the RATE: leave-videos-out, compare predicted vs true rate per kind
(mean predicted probability, not thresholded counts). Then predict every untagged video.
"""
import json, glob, os, re, random, collections, sys
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold

H = '/home/claude/haiku'
held = set(json.load(open('/home/claude/chess-academy-pro/docs/danya-build/held-out.json'))['heldOut'])
TGT = re.compile(r'\[TARGET i=(\d+) t=[\d.]+\][^\n]*\nFEN:[^\n]*\nBoard:.*?\nHe says: "(.*?)"\s*(?=\n\n\[|\Z)', re.S)


def moments_of(v):
    out = {}
    for f in sorted(glob.glob(f'{H}/in/{v}/c*.txt')):
        for m in TGT.finditer(open(f).read()):
            out[int(m.group(1))] = m.group(2)
    return out


X, Y, G = [], [], []
tagged = sorted(os.path.basename(d.rstrip('/')) for d in glob.glob(f'{H}/merged/*/'))
for v in tagged:
    if v in held:
        continue
    words = moments_of(v)
    for f in glob.glob(f'{H}/merged/{v}/c*.json'):
        for m in json.load(open(f)).get('moments', []):
            w = words.get(m['i'])
            if w is None:
                continue
            X.append(w); Y.append({i.get('kind') for i in m.get('ideas', []) if i.get('kind')}); G.append(v)
kinds = sorted({k for y in Y for k in y if sum(k in yy for yy in Y) >= 30})
print(f'train: {len(X)} moments from {len(set(G))} videos, {len(kinds)} kinds', flush=True)

vec = TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True, max_features=60000)
Xv = vec.fit_transform(X)
Ym = np.array([[k in y for k in kinds] for y in Y], dtype=int)

# leave-videos-out rate accuracy
pred = np.zeros(Ym.shape)
for tr, te in GroupKFold(n_splits=5).split(Xv, Ym, G):
    v2 = TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True, max_features=60000)
    a = v2.fit_transform([X[i] for i in tr]); b = v2.transform([X[i] for i in te])
    for j in range(len(kinds)):
        y = Ym[tr, j]
        if y.sum() == 0:
            continue
        pred[te, j] = LogisticRegression(max_iter=2000, C=4, class_weight=None).fit(a, y).predict_proba(b)[:, 1]
cv = {}
for j, k in enumerate(kinds):
    true, est = Ym[:, j].mean(), pred[:, j].mean()
    # per-video rate error: what a builder would see comparing one video's rate
    pv = collections.defaultdict(lambda: [0, 0.0, 0])
    for i, g in enumerate(G):
        pv[g][0] += Ym[i, j]; pv[g][1] += pred[i, j]; pv[g][2] += 1
    vid_err = np.mean([abs(a / n - b / n) for a, b, n in pv.values()])
    cv[k] = {'trueRate': round(true, 4), 'predRate': round(est, 4), 'relErr': round(abs(est - true) / max(true, 1e-9), 3), 'perVideoAbsErr': round(vid_err, 4)}
print(json.dumps(cv, indent=0), flush=True)

# final model on all tagged (held-out excluded), predict every untagged, non-held-out video
models = [LogisticRegression(max_iter=2000, C=4).fit(Xv, Ym[:, j]) for j in range(len(kinds))]
sums = np.zeros(len(kinds)); n = 0; nv = 0
untagged = sorted(os.path.basename(d.rstrip('/')) for d in glob.glob(f'{H}/in/*/'))
samples = []
for v in untagged:
    if v in held or v in tagged:
        continue
    w = list(moments_of(v).values())
    if not w:
        continue
    p = np.column_stack([mdl.predict_proba(vec.transform(w))[:, 1] for mdl in models])
    sums += p.sum(0); n += len(w); nv += 1
    for i in random.Random(v).sample(range(len(w)), min(2, len(w))):
        samples.append({'v': v, 'said': w[i][:400], 'pred': {k: round(float(p[i, j]), 2) for j, k in enumerate(kinds) if p[i, j] >= 0.35}})
tagged_rate = {k: Ym[:, j].mean() for j, k in enumerate(kinds)}
out = {'measured': '2026-12-08', 'trainMoments': len(X), 'trainVideos': len(set(G)),
       'predictedVideos': nv, 'predictedMoments': n, 'heldOutExcluded': sorted(held),
       'cv': cv,
       'perMoment': {k: {'all': round((Ym[:, j].sum() + sums[j]) / (len(X) + n), 4), 'tagged': round(tagged_rate[k], 4), 'untaggedPred': round(sums[j] / max(n, 1), 4)} for j, k in enumerate(kinds)}}
json.dump(out, open('/home/claude/sweeptools/kind-rates-all.json', 'w'), indent=1)
random.Random(1).shuffle(samples)
json.dump(samples[:60], open('/home/claude/sweeptools/kind-samples.json', 'w'), indent=1)
print(f'predicted {nv} videos, {n} moments', flush=True)
