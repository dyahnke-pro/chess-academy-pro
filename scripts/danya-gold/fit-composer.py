#!/usr/bin/env python3
"""Score and fit the composer's selector on all 7 transcript-gold games.

Inputs (<dir>, from gold-moves.py, composerGold.measure.test.ts, judge-claims.py):
  ideas.json, out/facts-<tag>.jsonl, claims.json (which facts state each idea).
Per register (live → lessons/Learn, review → Review), on every gold idea tied to
a move:
  computed — some fact of that register on its move states the same claim;
  said     — a door kept such a fact;
  precision— of the lines a door kept on gold moves, the share that are his idea there.
Fits danyaSelect's table held out by video (leave one game out, and the 5/2
split with lLkqjBOGgek + Y-a6cV08zDM held out), writes per-fold tables to
<dir>/tables/select-<reg>-<video>.json for the composer's real run, and with
--write the shipped tables fitted on all 7.

  python3 scripts/danya-gold/fit-composer.py /tmp/c2 <tag> [--write] [--features v1|v2]
"""
import json, sys, math, re, collections, os
import chess
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression

DIR, TAG = sys.argv[1], sys.argv[2]
FEATS = sys.argv[sys.argv.index('--features') + 1] if '--features' in sys.argv else 'v1'
# KNwKz9Ssi8c and lLkqjBOGgek are never fitted on (the build's held-out pair)
HELD = ['KNwKz9Ssi8c', 'lLkqjBOGgek']
SQ = re.compile(r'[a-h][1-8]')
SAN = re.compile(r'(?<![\w])(?:O-O(?:-O)?|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h]x[a-h][1-8]|[a-h][1-8])(?:=[QRBN])?[+#]?(?![\w])')
C = float(os.environ.get('FIT_C', '0.1'))


def load():
    claims = json.load(open(f'{DIR}/claims.json'))
    ideas = json.load(open(f'{DIR}/ideas.json'))
    rows = [json.loads(l) for l in open(f'{DIR}/out/facts-{TAG}.jsonl') if l.strip()]
    by_gold = collections.defaultdict(list)
    for i in ideas:
        if i['move']:
            by_gold[i['move']].append(i)
    prev = {}
    last = {}
    for r in rows:
        if r['main']:
            prev[r['key']] = last.get(r['video'])
            last[r['video']] = r
        else:
            prev[r['key']] = None
    return rows, by_gold, claims, prev


def move_squares(r):
    b = chess.Board(r['fenBefore'])
    m = b.parse_san(r['san'])
    return {chess.square_name(m.from_square), chess.square_name(m.to_square)}


def own_move(facts):
    y = sum(1 for f in facts if f['group'] == 'move' and f['step'] == 'yours')
    t = sum(1 for f in facts if f['group'] == 'move' and f['step'] == 'theirs')
    return 1 if (y > 0 and y >= t) else 0


def features(f, ms, own, prevkeys, san=''):
    """MUST mirror danyaSelect.selectorFeatures."""
    played = 1 if san and san.replace('…', '') in f['text'].replace('…', '') else 0
    sq = set(f['squares']) | set(SQ.findall(f['text']))
    about = 1 if sq & ms else 0
    novel = 0 if (prevkeys is not None and f['computer'] + '|' + f['idea'] in prevkeys) else 1
    o = str(own)
    out = [f"c:{f['computer']}", f"i:{f['idea']}", f"s:{f['step']}", f"src:{f['source']}", f"o:{o}", f"a:{about}", f"n:{novel}",
           f"co:{f['computer']}|{o}", f"io:{f['idea']}|{o}", f"ca:{f['computer']}|{about}", f"ia:{f['idea']}|{about}",
           f"cn:{f['computer']}|{novel}"]
    if FEATS == 'v2':
        sans = len(SAN.findall(f['text']))
        ln = '0' if sans <= 1 else '1' if sans <= 3 else '2'
        lead = 'if' if f['text'].startswith('If ') else 'after' if f['text'].startswith('After ') else 'x'
        out += [f"k:{f['kind']}", f"ko:{f['kind']}|{o}", f"ka:{f['kind']}|{about}", f"g:{f['group']}",
                f"l:{ln}", f"cl:{f['computer']}|{ln}", f"ld:{lead}", f"cld:{f['computer']}|{lead}", f"pl:{played}", f"cpl:{f['computer']}|{played}"]
    if FEATS == 'v3':
        out += [f"sr:{f['_sr']}", f"csr:{f['computer']}|{f['_sr']}", f"wr:{f['_wr']}", f"cwr:{f['computer']}|{f['_wr']}", f"sro:{f['_sr']}|{o}"]
    return out


def ranks(facts):
    """MUST mirror danyaSelect.moveRanks: each fact's stake rank and weight
    rank among the move's spoken facts."""
    live = [f for f in facts if f['text'].strip()]
    staked = sorted({f.get('stake') for f in live if f.get('stake') is not None}, reverse=True)
    weights = sorted([f.get('weight', 0) for f in live], reverse=True)
    for f in facts:
        st = f.get('stake')
        if st is None:
            f['_sr'] = 'n'
        else:
            r = staked.index(st)
            f['_sr'] = '0' if r == 0 else '1' if r <= 2 else '2'
        w = f.get('weight', 0)
        higher = sum(1 for x in weights if x > w)
        f['_wr'] = '0' if higher < 3 else '1' if higher < 10 else '2'


def build(reg):
    rows, by_gold, claims, prev = load()
    notes = []
    for r in rows:
        R = r.get(reg)
        if not R:
            continue
        facts = R['facts']
        ms = move_squares(r)
        own = own_move(facts)
        p = prev[r['key']]
        pk = None if p is None or not p.get(reg) else {g['computer'] + '|' + g['idea'] for g in p[reg]['facts'] if g['text'].strip()}
        ranks(facts)
        for f in facts:
            f['_sel'] = features(f, ms, own, pk, r['san'])
            f['his'] = 0
            f['hisAny'] = 0
        ideas = []
        gk = r.get('goldKey')
        if gk and gk in claims:
            m = claims[gk]['match']
            for i in by_gold[gk]:
                texts = set(m.get(str(i['k']), []))
                idx = [j for j, f in enumerate(facts) if f['text'] in texts]
                for j in idx:
                    facts[j]['hisAny'] = 1
                # a Theory-tab idea also belongs to its register's door
                # (David 2026-12-07: theory ideas feed both)
                if i.get('register') == reg:
                    for j in idx:
                        facts[j]['his'] = 1
                    ideas.append({'k': i['k'], 'idx': idx, 'kind': i['kind'], 'idea': i['idea'], 'matchedElsewhere': bool(texts) and not idx})
        notes.append({'r': r, 'facts': facts, 'ideas': ideas, 'own': own, 'kept': R['kept'], 'gold': bool(ideas)})
    return notes


def fit(samples):
    dv = DictVectorizer()
    X = dv.fit_transform([{k: 1 for k in fs} for fs, _ in samples])
    m = LogisticRegression(C=C, max_iter=5000).fit(X, [y for _, y in samples])
    w = {n: round(float(c), 5) for n, c in zip(dv.get_feature_names_out(), m.coef_[0]) if abs(c) > 1e-5}
    return {'bias': round(float(m.intercept_[0]), 5), 'w': w}


def score(t, fs):
    z = t['bias'] + sum(t['w'].get(k, 0) for k in fs)
    return 1 / (1 + math.exp(-z))


def evaluate(notes, sel, label='his'):
    pk = his = cov = tot = comp = 0
    for n in notes:
        if not n['gold']:
            continue
        s = sel(n)
        pk += len(s)
        his += sum(n['facts'][i][label] for i in s)
        for i in n['ideas']:
            tot += 1
            if i['idx']:
                comp += 1
                cov += int(any(j in s for j in i['idx']))
    return {'P': his / max(pk, 1), 'R': cov / max(comp, 1), 'computed': comp, 'ideas': tot, 'lines': pk, 'moves': sum(1 for n in notes if n['gold'])}


def pick(n, bar, ko, kt):
    k = ko if n['own'] else kt
    s = sorted(range(len(n['facts'])), key=lambda i: (-n['facts'][i]['_p'], i))
    return {i for i in s[:k] if n['facts'][i]['_p'] >= bar and n['facts'][i]['text'].strip()}


def fold_fit(notes, train_vids):
    return fit([(f['_sel'], f['his']) for n in notes if n['r']['video'] in train_vids for f in n['facts'] if f['text'].strip()])


def main():
    out = {}
    os.makedirs(f'{DIR}/tables', exist_ok=True)
    for reg in ('live', 'review'):
        notes = build(reg)
        vids = sorted({n['r']['video'] for n in notes})
        print(f'\n== {reg.upper()} ==')
        base = evaluate(notes, lambda n: set())
        print(f"ideas {base['ideas']}, computed {base['computed']} ({base['computed']/max(base['ideas'],1):.1%}), gold moves {base['moves']}")
        for door in ('order', 'danya'):
            if door in notes[0]['kept']:
                for name, vs in (('all7', vids), ('heldout2', HELD), ('first5', [v for v in vids if v not in HELD])):
                    e = evaluate([n for n in notes if n['r']['video'] in vs], lambda n: set(n['kept'][door]))
                    eany = evaluate([n for n in notes if n['r']['video'] in vs], lambda n: set(n['kept'][door]), 'hisAny')
                    print(f"  door {door:5s} {name:8s} P={e['P']:.3f} (any-register {eany['P']:.3f}) R={e['R']:.3f} said/computed lines={e['lines']}")
        # held out: leave-one-game-out, and the 5/2 split
        for scheme in (() if '--score-only' in sys.argv else ('loo', 'split')):
            for v in vids:
                train = [x for x in vids if x != v and x not in HELD] if scheme == 'loo' else [x for x in vids if x not in HELD] if v in HELD else None
                if train is None:
                    continue
                t = fold_fit(notes, set(train))
                for n in notes:
                    if n['r']['video'] == v:
                        for f in n['facts']:
                            f['_p'] = score(t, f['_sel'])
                t2 = dict(t); t2.update({'bar': BAR, 'kOwn': KO, 'kTheirs': KT})
                d = f'{DIR}/tables' if scheme == 'loo' else f'{DIR}/tables-split'
                os.makedirs(d, exist_ok=True)
                json.dump(t2, open(f'{d}/select-{reg}-{v}.json', 'w'))
            sub = notes if scheme == 'loo' else [n for n in notes if n['r']['video'] in HELD]
            print(f'  selector held out [{scheme}] (python pick, before the composer\'s other holds):')
            for ko, kt in [(1, 1), (2, 1), (3, 2), (5, 3), (99, 99)]:
                for bar in (0.0, 0.1, 0.15, 0.2, 0.3):
                    e = evaluate(sub, lambda n: pick(n, bar, ko, kt))
                    print(f"    k{ko}/{kt} bar{bar:.1f}  P={e['P']:.3f} R={e['R']:.3f} lines/move={e['lines']/max(e['moves'],1):.2f}")
        if '--write' in sys.argv:
            t = fold_fit(notes, set(vids) - set(HELD)); t.update({'bar': BAR, 'kOwn': KO, 'kTheirs': KT})
            out[reg] = t
    if '--write' in sys.argv:
        json.dump(out['live'], open('src/data/danya-select.json', 'w'), indent=0, sort_keys=True)
        json.dump(out['review'], open('src/data/danya-select-review.json', 'w'), indent=0, sort_keys=True)
        print('wrote tables')


KO, KT, BAR = int(os.environ.get('K_OWN', 5)), int(os.environ.get('K_THEIRS', 3)), float(os.environ.get('BAR', 0))
main()
