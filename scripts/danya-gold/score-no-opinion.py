"""Each judged video's mirror score with and without opinions (David 2026-12-16:
"Drop the opinions from the percentages."; test: docs/danya-build/OPINION-TEST.md).
Reads the judge file(s) for the verdicts, the map for the section (play/review), and
audit-reports/mirror/opinion-<video>.json for the class and re-verdict of each row.
said = whole + corrected; counted = every row not set aside (needs-correction counts, unsaid).
usage: python3 scripts/danya-gold/score-no-opinion.py [--md]"""
import json, os, subprocess, sys, collections
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
MIR = os.path.join(ROOT, 'audit-reports', 'mirror')
JUDGE = {'FRuDd_oXz4': ['mirror--FRuDd_oXz4.json'], '6si_sctYAS0': ['judge-6si-v3.json'],
         '1671V8LrEwk': ['judge-1671-v2.json'], 'PmStO-m1Eu4': ['judge-PmStO-m1Eu4-v3.json'],
         '26ZXZEiudhA': ['mirror--26ZXZEiudhA.json'],
         '358seoKegqA': ['mirror--358seoKegqA.json']}
def load(name):
    p = os.path.join(MIR, name)
    if os.path.exists(p): return json.load(open(p))
    return json.loads(subprocess.check_output(['git', '-C', ROOT, 'show', 'origin/danya-v4:audit-reports/mirror/' + name]))
SAID = ('whole', 'corrected')
def tally(rows):
    c = collections.Counter(rows)
    n = sum(c.values())
    return n, c, (100 * (c['whole'] + c['corrected']) / n if n else 0.0)
def fmt(n, c, p):
    return f"{p:5.1f}% of {n:3} (whole {c['whole']}, corr {c['corrected']}, no-why {c['no-why']}, missing {c['missing'] + c['needs-correction']})"
md = '--md' in sys.argv
if md: print('| video | section | with opinions | without opinions | opinion rows | mixed rows |\n|---|---|---|---|---|---|')
for v, fs in JUDGE.items():
    J = {}
    for f in fs: J.update(load(f)['ideas'])
    m = load(f'map--{v}.json'); sec = {str(r['id']): r.get('section', 'play') for r in (m.get('records') or m['ideas'])}
    op = load(f'opinion-{v}.json')
    # history, game statistics, mindset with no board lesson (David 2026-12-17): out of the count like opinions
    hp = os.path.join(MIR, f'history-{v}.json')
    hist = json.load(open(hp))['rows'] if os.path.exists(hp) else {}
    for part in ('overall', 'play', 'review'):
        old, new, nop, nmix = [], [], 0, 0
        for k, j in J.items():
            if j['verdict'] in ('set-aside', 'wait-map'): continue
            if part != 'overall' and sec.get(k, 'play') != part: continue
            old.append(j['verdict'])
            o = op.get(k) or {'class': 'board', 'new_verdict': j['verdict']}
            if o['class'] == 'opinion' or k in hist: nop += 1; continue
            if o['class'] == 'mixed': nmix += 1
            # a judge re-run after the opinion pass: its verdict stands for a board row, and for a mixed row
            # whose opinion re-verdict was made on another verdict (video 4's opinion file is from run 1)
            nv = o.get('new_verdict', j['verdict'])
            if o['class'] == 'board' or o.get('old_verdict', j['verdict']) != j['verdict']: nv = j['verdict']
            new.append(nv)
        a, b = tally(old), tally(new)
        if md: print(f"| {v} | {part} | {a[2]:.1f}% of {a[0]} | {b[2]:.1f}% of {b[0]} | {nop} | {nmix} |")
        else: print(f"{v:12} {part:7} with  {fmt(*a)}\n{'':20} w/o   {fmt(*b)}  [opinion {nop}, mixed {nmix}]")
