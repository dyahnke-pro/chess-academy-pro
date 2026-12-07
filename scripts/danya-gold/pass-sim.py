#!/usr/bin/env python3
"""Simulate the handover (`danyaPass`) on the transcript gold, held out.

A fact reaches the voice only when its KIND (`factKind`: the id with squares
and numbers blanked) is one his talk matched on the TRAINING videos at a
fitted rate; a try also by its eye; one claim has one owner. Then the
selector (`danyaSelect`) refit on what passes picks k a move. Scored on the
held-out pair only (KNwKz9Ssi8c, lLkqjBOGgek), never fitted on.

  python3 scripts/danya-gold/pass-sim.py /tmp/c3 base [--write]
"""
import json, sys, re, collections, os, math, itertools
DIR, TAG = sys.argv[1], sys.argv[2]
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fit-composer.py')).read().replace('\nmain()\n', '\n')
_g = {'__name__': 'fc'}
_old = sys.argv
sys.argv = ['x', DIR, TAG]
exec(compile(_src, 'fit-composer.py', 'exec'), _g)
sys.argv = _old
build, HELD, evaluate, fit, score = _g['build'], _g['HELD'], _g['evaluate'], _g['fit'], _g['score']


def fact_kind(f):
    k = re.sub(r'[a-h][1-8]', '#', f['id'])
    k = re.sub(r'#+[qrbn]?', '#', k)
    k = re.sub(r'\d+', 'N', k)
    return ':'.join(k.split(':')[:4])


def rates(notes, key):
    t = collections.defaultdict(lambda: [0, 0])
    for n in notes:
        for f in n['facts']:
            if f['text'].strip():
                k = key(f); t[k][0] += 1; t[k][1] += f['his']
    return t


def smooth(t, k, prior, m=5):
    a, b = t.get(k, (0, 0))
    return (b + m * prior) / (a + m)


def main():
    for reg in ('live', 'review'):
        notes = [n for n in build(reg) if n['gold']]
        tr = [n for n in notes if n['r']['video'] not in HELD]
        te = [n for n in notes if n['r']['video'] in HELD]
        base = sum(f['his'] for n in tr for f in n['facts']) / max(1, sum(1 for n in tr for f in n['facts'] if f['text'].strip()))
        kt, ct = rates(tr, fact_kind), rates(tr, lambda f: f['computer'])
        for n in notes:
            for f in n['facts']:
                cr = smooth(ct, f['computer'], base)
                f['_kr'] = smooth(kt, fact_kind(f), cr) if ct.get(f['computer'], (0, 0))[1] > 0 else 0.0
                f['_pl'] = 1 if (f.get('try') or {}).get('played') or (f.get('tryEye') or {}).get('played') else 0
        print(f'\n===== {reg.upper()} train moves {len(tr)} held-out moves {len(te)} base rate {base:.3f}')
        e = evaluate(te, lambda n: set(n['kept'].get('danya', n['kept']['order'])))
        e2 = evaluate(te, lambda n: set(n['kept']['order']))
        print(f"  today held out: danya door P={e['P']:.3f} R={e['R']:.3f} | order door P={e2['P']:.3f} R={e2['R']:.3f}  computed {e['computed']}/{e['ideas']}")
        # the kind rate alone, as a score
        for tau in (0.0, 0.02, 0.05, 0.08, 0.12, 0.2):
            for k in (1, 2, 3, 99):
                def sel(n):
                    c = [i for i, f in enumerate(n['facts']) if f['text'].strip() and f['_kr'] > tau]
                    return set(sorted(c, key=lambda i: -n['facts'][i]['_kr'])[:k])
                e = evaluate(te, sel)
                print(f'  pass kind>{tau:.2f} top{k:2d} by kind rate: P={e["P"]:.3f} R={e["R"]:.3f} lines/move={e["lines"]/max(e["moves"],1):.2f}')
        # refit the selector on what passes, with the kind rate as a feature
        for tau in (0.0, 0.03, 0.06):
            samples = [(f['_sel'] + [f'kr:{min(int(f["_kr"]*20),6)}'], f['his']) for n in tr for f in n['facts'] if f['text'].strip() and f['_kr'] > tau]
            t = fit(samples)
            for n in te:
                for f in n['facts']:
                    f['_p'] = score(t, f['_sel'] + [f'kr:{min(int(f["_kr"]*20),6)}']) if f['_kr'] > tau else -1
            for ko, kt_ in ((1, 1), (2, 1), (3, 2), (5, 3)):
                for bar in (0.0, 0.15, 0.3):
                    def sel(n):
                        k = ko if n['own'] else kt_
                        c = [i for i, f in enumerate(n['facts']) if f['_p'] >= bar and f['text'].strip()]
                        return set(sorted(c, key=lambda i: -n['facts'][i]['_p'])[:k])
                    e = evaluate(te, sel)
                    print(f'  pass>{tau:.2f} refit k{ko}/{kt_} bar{bar:.2f}: P={e["P"]:.3f} R={e["R"]:.3f} lines/move={e["lines"]/max(e["moves"],1):.2f}')


main()
