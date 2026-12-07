#!/usr/bin/env python3
"""Which facts the composer is handed: a study on the transcript gold.

Reads the composer dump (composerGold.measure.test.ts) and the same-claim judge
(judge-claims.py) the way fit-composer.py does, and prints, on the TRAINING
videos only (the held-out pair is never read for a choice):
  1. tryLines — his rate by the try's usefulness features (played move, the
     human model's P at three ratings, the one-capture face loss, the cost),
     each with its AUC;
  2. per computer and per fact kind (`factKind`, the id with its squares and
     numbers blanked): facts, his, rate;
and writes <dir>/pass-<reg>.json — the fact kinds his talk ever matched on the
training videos (the pass list `handedToVoice` reads).

  python3 scripts/danya-gold/select-study.py /tmp/c3 base
"""
import json, sys, re, collections, os, math
sys.argv += [] if len(sys.argv) > 2 else ['base']
DIR, TAG = sys.argv[1], sys.argv[2]
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fit-composer.py')).read().replace('\nmain()\n', '\n')
_g = {'__name__': 'fc'}
_old = sys.argv
sys.argv = ['x', DIR, TAG]
exec(compile(_src, 'fit-composer.py', 'exec'), _g)
sys.argv = _old
build, HELD = _g['build'], _g['HELD']


def fact_kind(f):
    """MUST mirror danyaPass.factKind."""
    k = re.sub(r'[a-h][1-8]', '#', f['id'])
    k = re.sub(r'#+[qrbn]?', '#', k)
    k = re.sub(r'\d+', 'N', k)
    return ':'.join(k.split(':')[:4])


def auc(pos, neg):
    if not pos or not neg:
        return float('nan')
    s = 0.0
    for p in pos:
        for n in neg:
            s += 1 if p > n else .5 if p == n else 0
    return s / (len(pos) * len(neg))


def main():
    for reg in ('live', 'review'):
        notes = [n for n in build(reg) if n['gold']]
        train = [n for n in notes if n['r']['video'] not in HELD]
        print(f'\n===== {reg.upper()}: {len(train)} training gold moves, {len(notes) - len(train)} held out')
        tries = [f for n in train for f in n['facts'] if f['computer'] == 'tryLines' and f['text'].strip()]
        print(f'tryLines: {len(tries)} facts, his {sum(f["his"] for f in tries)}')
        T = [f for f in tries if f.get('try')]
        def rate(sel, name):
            xs = [f for f in T if sel(f)]
            print(f'   {name:34s} n={len(xs):5d} his={sum(f["his"] for f in xs):4d} rate={sum(f["his"] for f in xs) / max(len(xs), 1):.3f}')
        rate(lambda f: f['try']['played'], 'played move')
        rate(lambda f: not f['try']['played'], 'not played')
        rate(lambda f: f['try']['board'] == 'after', 'their reply board (after)')
        for lo, hi in ((0, .02), (.02, .05), (.05, .1), (.1, .2), (.2, 1.01)):
            rate(lambda f, lo=lo, hi=hi: not f['try']['played'] and lo <= f['try']['p1200'] < hi, f'not played, p1200 in [{lo},{hi})')
        rate(lambda f: not f['try']['played'] and (f['try'].get('faceLoss') or 0) > 0, 'not played, loses on its face')
        rate(lambda f: not f['try']['played'] and (f['try'].get('faceLoss') or 0) <= 0, 'not played, nothing hangs')
        for kind, n in collections.Counter(fact_kind(f).split(':')[3] if len(fact_kind(f).split(':')) > 3 else '?' for f in T).most_common():
            rate(lambda f, kind=kind: fact_kind(f).endswith(':' + kind), f'claim {kind}')
        pos = [f for f in T if f['his']]; neg = [f for f in T if not f['his']]
        for k in ('p400', 'p1200', 'p2000'):
            print(f'   AUC {k:6s} {auc([f["try"][k] for f in pos], [f["try"][k] for f in neg]):.3f}   rank: {auc([-f["try"]["rank" + k[1:]] for f in pos], [-f["try"]["rank" + k[1:]] for f in neg]):.3f}')
        print(f'   AUC played {auc([int(f["try"]["played"]) for f in pos], [int(f["try"]["played"]) for f in neg]):.3f}')
        print(f'   AUC -faceLoss {auc([-(f["try"].get("faceLoss") or 0) for f in pos], [-(f["try"].get("faceLoss") or 0) for f in neg]):.3f}')
        print(f'   AUC -cost {auc([-(f.get("stake") or 0) for f in pos], [-(f.get("stake") or 0) for f in neg]):.3f}')
        np_ = [f for f in T if not f['try']['played']]
        pos = [f for f in np_ if f['his']]; neg = [f for f in np_ if not f['his']]
        print(f'   (not played) AUC p1200 {auc([f["try"]["p1200"] for f in pos], [f["try"]["p1200"] for f in neg]):.3f}  -faceLoss {auc([-(f["try"].get("faceLoss") or 0) for f in pos], [-(f["try"].get("faceLoss") or 0) for f in neg]):.3f}')
        comp = collections.defaultdict(lambda: [0, 0])
        kinds = collections.defaultdict(lambda: [0, 0])
        for n in train:
            for f in n['facts']:
                if not f['text'].strip():
                    continue
                comp[f['computer']][0] += 1; comp[f['computer']][1] += f['his']
                kinds[fact_kind(f)][0] += 1; kinds[fact_kind(f)][1] += f['his']
        print(f'computers: {len(comp)}, zero-match {sum(1 for v in comp.values() if v[1] == 0)} ({sum(v[0] for v in comp.values() if v[1] == 0)} facts)')
        for c, (a, b) in sorted(comp.items(), key=lambda x: -x[1][0])[:45]:
            print(f'   {c:36s} facts {a:5d} his {b:4d} rate {b / a:.3f}')
        print(f'fact kinds: {len(kinds)}, matched {sum(1 for v in kinds.values() if v[1])}')
        json.dump({k: v for k, v in kinds.items()}, open(f'{DIR}/kinds-{reg}.json', 'w'))


main()
