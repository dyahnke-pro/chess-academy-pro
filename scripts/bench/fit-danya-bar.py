#!/usr/bin/env python3
"""FIT THE BAR between the decider and the composer (David 2026-12-04: "all
board facts are getting through and marked as important. We need to mark
Danya's ideas as important and leave the rest out from being sent to the
composer. We don't delete the computers, we just don't send the facts to be
spoken").

🔴 THE SCORE IS THE FITTED COVER RATE, NOT THE FAMILY PRIOR. The first cut of
this fitter scored each fact by `danya-idea-prior.json`'s family prior — his
share of a family against ours — and it CANNOT do this job: measured on 382 of
his notes, a covering fact outscored a non-covering one 47.9% of the time (AUC
0.479, worse than a coin flip), because a family's share says how much TIME he
spends on it, never whether THIS fact on THIS board is one he would say. Our
biggest family, `plan`, scores -0.91 and lands on one of his ideas 26.5% of the
time; `choice` scores +0.92 and lands 7.0%. Deleted rather than annotated (the
Lake Butler rule): the prior stays in the file for the ORDER it was fitted for,
and the bar reads these rates instead.

What is fitted here is P(he says it | the fact's own cell) — the empirical rate
at which facts of that (idea, computer), idea, computer and depth cover one of
his tagged ideas on the same board, smoothed toward the corpus rate and backed
off across the four cells. Fitted on half his videos, scored on the half never
fitted on: held-out AUC 0.677.

  any       his ideas said at all        — must not fall; this is the teaching
  lead      his FIRST idea said          — must not fall
  precision our said facts that are his  — what the bar buys
  said      facts a note speaks          — he says 3.3 ideas a move, median 1

  python3 scripts/bench/fit-danya-bar.py audit-reports/danya-bench/dump-*.jsonl [--write]
"""
import glob, json, os, sys
from collections import defaultdict
sys.path.insert(0, os.path.dirname(__file__))
import thought_replay as T

ARGS = [a for a in sys.argv[1:] if not a.startswith('--')]
PATHS = sorted({p for a in ARGS for p in glob.glob(a)})
if not PATHS:
    sys.exit('usage: fit-danya-bar.py <dump.jsonl ...> [--write]')
HERE = os.path.dirname(__file__)
PRIOR_PATH = os.path.join(HERE, '..', '..', 'src', 'data', 'danya-idea-prior.json')
DOC = json.load(open(PRIOR_PATH))
EXEMPT = {'name', 'danger'}
STAKE_CLEARS = DOC['gate']['stakeClearsCp']
# How much of his coverage a bar may cost, in points of `any`. Precision bought
# by losing his ideas is not a win: the teaching IS his ideas.
COST = 1.0
# The cells, widest last — a rate is smoothed toward the corpus rate by `m`
# pseudo-counts, so a thin cell falls back on the wider ones instead of
# swinging on three facts.
CELLS = (('is', 30), ('i', 20), ('c', 20), ('d', 20))

NOTES = [n for p in PATHS for n in T.load(p, T.extended()) if n['danya']]
TRAIN = [n for n in NOTES if T.train_half(n['video'])]
TEST = [n for n in NOTES if not T.train_half(n['video'])]
POLICY = T.shipped_policy()


def covered(note, f, also=False):
    """Does this fact say something he said on this board?"""
    return any(T.covers(f['alsoIdeas'] if also else f['ideas'], d) for d in note['danya'])


def keyed(f):
    return {'is': (f['idea'], f['source']), 'i': f['idea'], 'c': f['computer'], 'd': T.depth(f)}


def fit(notes):
    hits = defaultdict(lambda: [0, 0])
    for n in notes:
        for f in n['facts']:
            hit = covered(n, f)
            for kind, k in keyed(f).items():
                cell = hits[(kind, k)]
                cell[0] += hit
                cell[1] += 1
    tot = sum(c[1] for (kind, _), c in hits.items() if kind == 'd')
    base = sum(c[0] for (kind, _), c in hits.items() if kind == 'd') / max(1, tot)
    rates = {}
    for (kind, k), (h, t) in hits.items():
        m = dict(CELLS)[kind]
        rates[(kind, k)] = (h + m * base) / (t + m)
    return {'base': round(base, 4), 'rates': {f'{kind}|{k if kind != "is" else k[0] + "|" + k[1]}': round(v, 4)
                                              for (kind, k), v in rates.items()}}


def scorer(model):
    base, rates = model['base'], model['rates']
    def score(f):
        ks = keyed(f)
        parts = [rates.get(f'is|{ks["is"][0]}|{ks["is"][1]}', base), rates.get(f'i|{ks["i"]}', base),
                 rates.get(f'c|{ks["c"]}', base), rates.get(f'd|{ks["d"]}', base)]
        return sum(parts) / len(parts)
    return score


def passes(f, score, bar, topStake):
    """MIRRORS `thoughtComposer.hisIdea`. One rule, two languages, one JSON.

    🔴 THE STAKE EXEMPTION IS THE MOVE'S TOP FACT, NOT EVERY STAKED FACT.
    `stakes` is a per-MOVE number: measured on 396 of his notes, every staked
    fact of a note carries the IDENTICAL value on 69% of them, so exempting
    `sv >= 100` waved through 44.2% of all facts in one go — and those facts
    cover one of his ideas 20.6% of the time against the corpus's 22.0%, i.e.
    slightly LESS often than average. The intent stands (the biggest thing on
    the board is always said); only the move's own top-staked fact gets it."""
    if f['step'] in EXEMPT:
        return True
    sv = f.get('sv') or 0
    if sv >= STAKE_CLEARS and sv >= topStake:
        return True
    return score(f) >= bar


def measure(notes, score, bar):
    n = anyc = leadc = said = hit = 0
    for note in notes:
        top = max([(f.get('sv') or 0) for f in note['facts']] + [0])
        facts = [f for f in note['facts'] if bar is None or passes(f, score, bar, top)]
        chosen = T.compose(facts, POLICY)
        ideas = [i for f, also in chosen for i in (f['alsoIdeas'] if also else f['ideas'])]
        n += 1
        anyc += any(T.covers(ideas, d) for d in note['danya'])
        leadc += T.covers(ideas, note['danya'][0])
        for f, also in chosen:
            said += 1
            hit += covered(note, f, also)
    r = lambda x: round(x, 1)
    return {'notes': n, 'any': r(100 * anyc / max(1, n)), 'lead': r(100 * leadc / max(1, n)),
            'precision': r(100 * hit / max(1, said)), 'said': r(said / max(1, n))}


MODEL = fit(TRAIN)
score = scorer(MODEL)


def auc(notes, score):
    """How often a fact that covers one of his ideas outscores one that does
    not, on videos never fitted on. 0.5 is a coin flip and means the score
    knows nothing — which is what the FAMILY prior measured (0.479)."""
    cov, non = [], []
    for n in notes:
        for f in n['facts']:
            (cov if covered(n, f) else non).append(score(f))
    if not cov or not non:
        return None, 0, 0
    cov.sort()
    import bisect
    # P(cov > non) exactly, counting ties as a half, over every pair.
    wins = sum(bisect.bisect_left(cov, x) + 0.5 * (bisect.bisect_right(cov, x) - bisect.bisect_left(cov, x)) for x in non)
    return 1 - wins / (len(cov) * len(non)), len(cov), len(non)

a, nc, nn = auc(TEST, score)
print(f'HELD-OUT AUC {a:.3f}  (family prior 0.479, the 9-video fit 0.677)'
      if a is not None else 'HELD-OUT AUC — not enough labelled facts')
print(f'  on {nc} covering and {nn} non-covering facts, videos never fitted on\n')
print(f'{len(TRAIN)} notes fitted / {len(TEST)} held out, split by video. '
      f'corpus cover rate {100 * MODEL["base"]:.1f}%\n')
base = measure(TRAIN, score, None)
print(f'{"bar":>6} {"any":>6} {"lead":>6} {"prec":>6} {"said":>6}   (fitted half)')
print(f'{"none":>6} {base["any"]:>6} {base["lead"]:>6} {base["precision"]:>6} {base["said"]:>6}   baseline')
BARS = [round(0.10 + 0.01 * i, 2) for i in range(0, 31)]
rows = {b: measure(TRAIN, score, b) for b in BARS}
for b in BARS:
    m = rows[b]
    print(f'{b:>6} {m["any"]:>6} {m["lead"]:>6} {m["precision"]:>6} {m["said"]:>6}'
          f'{"" if m["any"] >= base["any"] - COST else "  <- costs his coverage"}')

# THE BAR IS NOT AUTO-PICKED OFF THE FITTED HALF. Measured 2026-12-04: the
# fitted half says bar 0.23 costs 1.2 points of his coverage and the HELD-OUT
# half says 6.9 — picking on the fitted number ships a cut three times more
# expensive than it looks. Pass the bar to write; `--bar 0` (the default) keeps
# the gate live with nothing barred, which is where it ships until the score is
# refitted on his full corpus.
pick = float(next((a.split('=', 1)[1] for a in sys.argv if a.startswith('--bar=')), 0.0))
heldNo, heldBar = measure(TEST, score, None), measure(TEST, score, pick)
print(f'\nbar {pick} (pass --bar=<n> to write another; held-out numbers are the only ones that count)')
print('held out, no bar:', heldNo)
print('held out, barred:', heldBar)

if '--write' in sys.argv:
    DOC['gate'] = {**DOC['gate'], 'bar': pick, 'model': MODEL, 'cells': dict(CELLS),
                   'fitted': {'notes': len(TRAIN), 'heldOut': len(TEST), 'cost': COST,
                              'heldOutNoBar': heldNo, 'heldOutBarred': heldBar}}
    json.dump(DOC, open(PRIOR_PATH, 'w'), indent=1)
    print('wrote', os.path.normpath(PRIOR_PATH))
