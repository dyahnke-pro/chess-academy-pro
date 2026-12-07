#!/usr/bin/env python3
"""The handover as the app will run it (`danyaPass` + `danyaSelect`), simulated
on the gold and scored on the held-out pair only.

  pass   — a fact's kind rate (training videos) above tau; a computer his talk
           never matched passes nothing;
  tries  — a try that is not the move played and loses on its face is held;
  owner  — one claim, one owner: passed facts of one (group, idea) in the move
           and verdict groups keep the highest kind rate;
  exempt — the locked exemptions (the move's top-staked fact >= 100cp, the
           opening's name, the danger step) are said whatever they score;
  select — the selector refit on the training videos over what passes, with
           the kind rate as a feature, k a move.
Writes, with --write, src/data/danya-pass.json and the two selector tables.
  python3 scripts/danya-gold/pass-sim2.py /tmp/c3 base [--write]
"""
import json, sys, re, collections, os
DIR, TAG = sys.argv[1], sys.argv[2]
_src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fit-composer.py')).read().replace('\nmain()\n', '\n')
_g = {'__name__': 'fc'}
_old = sys.argv
sys.argv = ['x', DIR, TAG]
exec(compile(_src, 'fit-composer.py', 'exec'), _g)
sys.argv = _old
build, HELD, evaluate, fit, score = _g['build'], _g['HELD'], _g['evaluate'], _g['fit'], _g['score']
M = 5
OWNED_GROUPS = {'move', 'verdict'}


def fact_kind(fid):
    """MUST mirror danyaPass.factKind."""
    k = re.sub(r'[a-h][1-8]', '#', fid)
    k = re.sub(r'#+[qrbn]?', '#', k)
    k = re.sub(r'\d+', 'N', k)
    return ':'.join(k.split(':')[:4])


def table(tr):
    kinds, comps = collections.defaultdict(lambda: [0, 0]), collections.defaultdict(lambda: [0, 0])
    n_all = his = 0
    for n in tr:
        for f in n['facts']:
            if not f['text'].strip():
                continue
            k = fact_kind(f['id']); kinds[k][0] += 1; kinds[k][1] += f['his']
            comps[f['computer']][0] += 1; comps[f['computer']][1] += f['his']
            n_all += 1; his += f['his']
    return {'base': his / max(n_all, 1), 'kinds': {k: v for k, v in kinds.items()}, 'computers': {k: v for k, v in comps.items()}, 'm': M}


def rate(t, f):
    """MUST mirror danyaPass.passRate."""
    c = t['computers'].get(f['computer'])
    if not c or c[1] == 0:
        return 0.0
    cr = (c[1] + t['m'] * t['base']) / (c[0] + t['m'])
    k = t['kinds'].get(fact_kind(f['id']), [0, 0])
    return (k[1] + t['m'] * cr) / (k[0] + t['m'])


def eye(f):
    e = f.get('tryEye') or None
    if e:
        return e
    t = f.get('try')
    return {'played': t['played'], 'faceLoss': t.get('faceLoss') or 0, 'p': t.get('p400', 0)} if t else None


def exempt(n, f, top):
    return f['step'] in ('name', 'danger')


def passed(n, t, tau, tries_rule, owner, use_exempt):
    fs = n['facts']
    top = max([f.get('stake') or 0 for f in fs if f['text'].strip()] + [0])
    keep, ex = [], set()
    for i, f in enumerate(fs):
        if not f['text'].strip():
            continue
        f['_kr'] = rate(t, f)
        if use_exempt and exempt(n, f, top):
            ex.add(i); keep.append(i); continue
        if f['_kr'] <= tau:
            continue
        if tries_rule and f['computer'] == 'tryLines':
            e = eye(f)
            if e and not e['played'] and e['faceLoss'] > 0:
                continue
        keep.append(i)
    # THE MOVE'S TOP-STAKED FACT, ONE: the highest stake >= 100cp, a tie broken
    # by the kind rate (stakes are per move: many facts share the top value)
    if use_exempt:
        st = [(fs[i].get('stake') or 0, fs[i]['_kr'], -i, i) for i, f2 in enumerate(fs) if f2['text'].strip()]
        st = [x for x in st if x[0] >= 100]
        if st:
            j = max(st)[3]
            if j not in keep:
                keep.append(j)
            ex.add(j)
    if owner:
        loses = set()
        for i in keep:
            f = fs[i]
            if i in ex or f['group'] not in OWNED_GROUPS:
                continue
            for j in keep:
                g = fs[j]
                if j == i or j in ex or g['computer'] == f['computer'] or g['group'] != f['group'] or g['idea'] != f['idea']:
                    continue
                if not set(f['squares']) & set(g['squares']):
                    continue
                if g['_kr'] > f['_kr']:
                    loses.add(i); break
        keep = [i for i in keep if i not in loses]
    return keep, ex


def feats(f):
    """MUST mirror danyaSelect.selectorFeatures' handover features."""
    return f['_sel'] + [f'kr:{min(int(f["_kr"] * 20), 6)}']


def run(reg, tau, tries_rule, owner, use_exempt, ko, kt, bar, write=False):
    notes = [n for n in build(reg) if n['gold']]
    tr = [n for n in notes if n['r']['video'] not in HELD]
    te = [n for n in notes if n['r']['video'] in HELD]
    t = table(tr)
    samples = []
    for n in tr:
        keep, ex = passed(n, t, tau, tries_rule, owner, use_exempt)
        samples += [(feats(n['facts'][i]), n['facts'][i]['his']) for i in keep if i not in ex]
    sel_t = fit(samples)
    def sel(n):
        keep, ex = passed(n, t, tau, tries_rule, owner, use_exempt)
        cand = [i for i in keep if i not in ex]
        sc = {i: score(sel_t, feats(n['facts'][i])) for i in cand}
        k = ko if n['own'] else kt
        return set(ex) | set(sorted([i for i in cand if sc[i] >= bar], key=lambda i: -sc[i])[:k])
    e = evaluate(te, sel)
    if write:
        return t, sel_t
    return e


def main():
    if '--write' in sys.argv:
        out = {}
        for reg, surf, tau, ko, kt, bar in (('live', 'lesson', float(os.environ.get('TAU_LIVE', '0.03')), 5, 3, 0.0), ('review', 'review', float(os.environ.get('TAU_REVIEW', '0.03')), 3, 2, 0.0)):
            t, s = run(reg, tau, True, True, True, ko, kt, bar, write=True)
            out[surf] = {'base': round(t['base'], 5), 'm': M, 'tau': tau, 'computers': t['computers'], 'kinds': dict(t['kinds'])}
            s.update({'bar': bar, 'kOwn': ko, 'kTheirs': kt})
            json.dump(s, open('src/data/danya-select.json' if reg == 'live' else 'src/data/danya-select-review.json', 'w'), indent=0, sort_keys=True)
        json.dump(out, open('src/data/danya-pass.json', 'w'), sort_keys=True, separators=(',', ':'))
        print('wrote')
        return
    for reg in ('live', 'review'):
        print(f'\n== {reg}')
        for tau in [float(x) for x in os.environ.get('TAUS', '0.0,0.03,0.06,0.1').split(',')]:
            for tries_rule, owner, ex in ((False, False, True), (True, True, True), (True, True, False)):
                for ko, kt in ((2, 1), (3, 2), (5, 3), (99, 99)):
                    e = run(reg, tau, tries_rule, owner, ex, ko, kt, 0.0)
                    print(f'  tau{tau:.2f} tries{int(tries_rule)} owner{int(owner)} exempt{int(ex)} k{ko}/{kt}: P={e["P"]:.3f} R={e["R"]:.3f} lines/move={e["lines"]/max(e["moves"],1):.2f}', flush=True)


main()
