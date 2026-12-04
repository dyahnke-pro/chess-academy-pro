#!/usr/bin/env python3
"""DOES A FACT'S RELATION TO THE DECISION PREDICT WHETHER HE SAYS IT?

The bar (`fit-danya-bar.py`) scores a fact by its own cell (idea, source,
computer, depth) and separates the facts he says from the ones he does not at
held-out AUC 0.677. The hypothesis tested here (2026-12-04): whether Naroditsky
says a fact depends less on WHAT KIND of fact it is and more on WHERE IT SITS
in the move's decision — does it separate the top two moves, does it lie on the
line that was played or the best line, does it carry a consequence. Those are
relations to the board, not properties of the cell, so no amount of refitting
the four cells can see them.

The test: the same held-out split by video, three logistic models —
  A  the four cell rates (the shipped score, as features)
  B  the relational features alone
  C  both
If C clearly beats A held out, the turn should be built around the decision.
If it does not, the hypothesis is wrong and the cell refit is the path.

  python3 scripts/bench/fit-danya-bar-relational.py <dump.jsonl ...> --reads <dir>
"""
import glob, json, os, sys
from collections import defaultdict
sys.path.insert(0, os.path.dirname(__file__))
import thought_replay as T
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import roc_auc_score

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
READS_DIR = next((sys.argv[i + 1] for i, a in enumerate(sys.argv) if a == '--reads'), 'audit-reports/.fixtures/danya-bench')
PATHS = sorted({p for a in ARGS if a != READS_DIR for p in glob.glob(a)})
if not PATHS:
    sys.exit('usage: fit-danya-bar-relational.py <dump.jsonl ...> --reads <dir>')

READS = {}
for f in glob.glob(f'{READS_DIR}/reads-*.jsonl'):
    for line in open(f):
        if line.strip():
            r = json.loads(line)
            READS[r['id']] = r

NOTES = [n for p in PATHS for n in T.load(p, T.extended()) if n['danya']]
CELLS = (('is', 30), ('i', 20), ('c', 20), ('d', 20))


def covered(note, f):
    return any(T.covers(f['ideas'], d) for d in note['danya'])


def keyed(f):
    return {'is': f"{f['idea']}|{f['source']}", 'i': f['idea'], 'c': f['computer'], 'd': T.depth(f)}


def fit_cells(notes):
    hits = defaultdict(lambda: [0, 0])
    for n in notes:
        for f in n['facts']:
            h = covered(n, f)
            for kind, k in keyed(f).items():
                hits[(kind, k)][0] += h
                hits[(kind, k)][1] += 1
    tot = sum(c[1] for (kind, _), c in hits.items() if kind == 'd')
    base = sum(c[0] for (kind, _), c in hits.items() if kind == 'd') / max(1, tot)
    rates = {key: (h + dict(CELLS)[key[0]] * base) / (t + dict(CELLS)[key[0]]) for key, (h, t) in hits.items()}
    return base, rates


def squares_of(uci_moves, plies):
    out = set()
    for m in uci_moves[:plies]:
        out.add(m[0:2]); out.add(m[2:4])
    return out


def relational(note, f):
    """The fact's relation to this move's decision, read off the engine's own
    lines on the board before the move."""
    r = READS.get(note['id'])
    sq = set(f['squares'] or [note['to']])
    lines = (r or {}).get('before') or []
    a = lines[0]['pv'] if len(lines) > 0 else []
    b = lines[1]['pv'] if len(lines) > 1 else []
    sa, sb = squares_of(a, 4), squares_of(b, 4)
    sep = (sa ^ sb)
    near = sa | sb
    gap = 0.0
    if len(lines) > 1 and lines[0].get('cp') is not None and lines[1].get('cp') is not None:
        gap = min(abs(lines[0]['cp'] - lines[1]['cp']), 400) / 400
    return [
        len(sq & sep) / len(sq),                       # separates the top two
        len(sq & near) / len(sq),                      # on either top line
        1.0 if note['to'] in sq else 0.0,              # about the move played
        1.0 if f.get('line') else 0.0,                 # carries a line
        1.0 if (f.get('causes') or f.get('needs')) else 0.0,  # a consequence link
        1.0 if f.get('decision') else 0.0,             # answers a decision
        min((f.get('sv') or 0), 1000) / 1000,          # stakes
        gap,                                           # how real the choice is
        gap * (len(sq & sep) / len(sq)),               # separates, where it matters
    ]


REL_NAMES = ['separates-top-two', 'on-top-lines', 'about-move-played', 'has-line', 'consequence-link',
             'answers-decision', 'stakes', 'choice-gap', 'separates-x-gap']


def rows(notes, base, rates):
    X_cell, X_rel, y, groups = [], [], [], []
    for n in notes:
        for f in n['facts']:
            ks = keyed(f)
            X_cell.append([rates.get((kind, ks[kind]), base) for kind, _ in CELLS])
            X_rel.append(relational(n, f))
            y.append(1 if covered(n, f) else 0)
            groups.append(n['id'])
    return np.array(X_cell), np.array(X_rel), np.array(y), groups


train = [n for n in NOTES if T.train_half(n['video'])]
test = [n for n in NOTES if not T.train_half(n['video'])]
base, rates = fit_cells(train)
Ac, Ar, ay, _ = rows(train, base, rates)
Bc, Br, by, _ = rows(test, base, rates)
missing = sum(1 for n in NOTES if n['id'] not in READS)
print(f'{len(train)} notes fitted / {len(test)} held out by video; '
      f'{len(ay)} / {len(by)} facts; cover rate {100 * ay.mean():.1f}% / {100 * by.mean():.1f}%; '
      f'notes without engine reads: {missing}\n')

shipped = roc_auc_score(by, Bc.mean(axis=1))
print(f'SHIPPED SCORE (mean of the four cells), held out: AUC {shipped:.3f}')
res = {}
for name, tr, te in [('A cells', Ac, Bc), ('B relational', Ar, Br), ('C both', np.hstack([Ac, Ar]), np.hstack([Bc, Br]))]:
    m = LogisticRegression(max_iter=2000, C=1.0).fit(tr, ay)
    res[name] = roc_auc_score(by, m.predict_proba(te)[:, 1])
    print(f'{name:<14} held-out AUC {res[name]:.3f}')
    if name == 'C both':
        coef = m.coef_[0][len(CELLS):]
        print('   relational weights:', ', '.join(f'{k} {v:+.2f}' for k, v in zip(REL_NAMES, coef)))

print('\nEach relational feature alone, held out:')
for i, k in enumerate(REL_NAMES):
    try:
        a = roc_auc_score(by, Br[:, i])
    except ValueError:
        a = float('nan')
    print(f'  {k:<20} AUC {a:.3f}   share of facts with it {100 * (Br[:, i] > 0).mean():.0f}%  '
          f'cover rate with / without {100 * by[Br[:, i] > 0].mean() if (Br[:, i] > 0).any() else 0:.1f}% / '
          f'{100 * by[Br[:, i] == 0].mean() if (Br[:, i] == 0).any() else 0:.1f}%')

lift = res['C both'] - res['A cells']
print(f'\nLIFT of the decision relation over the cells: {lift:+.3f}')
print('VERDICT:', 'the relation carries real signal — build the turn around the decision' if lift >= 0.05
      else 'small lift — the relation helps but is not the missing piece' if lift >= 0.02
      else 'no meaningful lift — the hypothesis is wrong; refit the cells on the full corpus')
