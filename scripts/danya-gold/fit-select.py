#!/usr/bin/env python3
"""Fit the composer's selector (src/services/danyaSelect.ts) on the transcript gold.

Input: scripts/danya-gold/select-facts.jsonl — every fact the lesson composer
had on each of the 133 moves of his 5 gold games (the bench dump:
DANYA_BENCH=1 DANYA_BENCH_SOURCES=lesson DANYA_BENCH_IDS=<gold note ids>
DANYA_BENCH_DUMP=<file>), and data/danya-gold-transcript/*.json — his ideas at
those moves, each with the computers whose fact carries it (`computedBy`).

A fact is HIS when a gold idea on its move names its computer and, among that
computer's facts on the move, its words share the most with the idea.

Everything is scored HELD OUT BY VIDEO: each game by a table fitted on the
other four. Prints the precision (share of picked facts that are his idea)
and recall (share of his computed ideas picked) of today's composer and of the
selector at each operating point; writes the shipped table (fitted on all
five) and, with --heldout <dir>, one table per held-out game for the bench.

  python3 scripts/danya-gold/fit-select.py [--heldout /tmp/heldout] [--write]
"""
import json, re, sys, math, collections
import chess
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression

FACTS = 'scripts/danya-gold/select-facts.jsonl'
GOLD = 'data/danya-gold-transcript/%s.json'
OUT = 'src/data/danya-select.json'
C = 0.1
# The lesson/Learn selector reads his LIVE ideas only (play and review are
# separate registers; Review is the deep dive and keeps its own door).
REGISTER = sys.argv[sys.argv.index('--register') + 1] if '--register' in sys.argv else 'live'
K_OWN, K_THEIRS, BAR = 5, 3, 0.0
STOP = set('the a an and of to in on it its is your their you they this that with for at as be by or from which can now here move moves'.split())
SQ = re.compile(r'[a-h][1-8]')


def toks(s):
    return {w for w in re.findall(r"[a-z0-9\-\+#=]+", s.lower().replace('…', '')) if w not in STOP and len(w) > 1}


def load():
    rows = {}
    for l in open(FACTS):
        r = json.loads(l)
        rows[r['id']] = r
    gold = collections.defaultdict(list)
    for v in sorted({r['video'] for r in rows.values()}):
        for i in json.load(open(GOLD % v))['ideas']:
            gold[i['noteId']].append(i)
    notes = []
    for k, r in sorted(rows.items()):
        for j, f in enumerate(r['facts']):
            f['_i'] = j
            f['his'] = 0
        ideas = []
        for gi in gold.get(k, []):
            if not gi['computedBy'] or gi.get('register', 'live') != REGISTER:
                continue
            cands = [f for f in r['facts'] if f['computer'] in gi['computedBy']]
            if not cands:
                continue
            it = toks(gi['idea'])
            sc = [len(it & toks(f['text'])) / (1 + len(toks(f['text'])) ** .5) for f in cands]
            best = [f['_i'] for f, s in zip(cands, sc) if s >= max(sc) - 1e-9]
            for i in best:
                r['facts'][i]['his'] = 1
            ideas.append(best)
        r['_ideas'] = ideas
        vid, n = k.rsplit('-', 1)
        r['_prev'] = rows.get(f'{vid}-{int(n) - 1}')
        kept = [x['text'] for x in r['composer']['kept']]
        r['_kept'] = {f['_i'] for f in r['facts'] for t in kept
                      if t == f['text'] or t == f['alsoText'] or (len(t) > 20 and (t in f['text'] or f['text'] in t or t in f['alsoText'] or f['alsoText'] in t))}
        notes.append(r)
    for r in notes:
        b = chess.Board(r['fenBefore'])
        m = b.parse_san(r['san'])
        ms = {chess.square_name(m.from_square), chess.square_name(m.to_square)}
        mv = [f for f in r['facts'] if f['group'] == 'move']
        y = sum(f['step'] == 'yours' for f in mv)
        t = sum(f['step'] == 'theirs' for f in mv)
        r['_own'] = 1 if (y > 0 and y >= t) else 0
        prev = None if r['_prev'] is None else {g['computer'] + '|' + g['idea'] for g in r['_prev']['facts']}
        for f in r['facts']:
            f['_sel'] = features(f, ms, r['_own'], prev)
    return notes


def features(f, ms, own, prev):
    """MUST mirror danyaSelect.selectorFeatures."""
    sq = set(f['squares']) | set(SQ.findall(f['text']))
    about = 1 if sq & ms else 0
    novel = 0 if (prev is not None and f['computer'] + '|' + f['idea'] in prev) else 1
    o = str(own)
    return [f"c:{f['computer']}", f"i:{f['idea']}", f"s:{f['step']}", f"src:{f['source']}", f"o:{o}", f"a:{about}", f"n:{novel}",
            f"co:{f['computer']}|{o}", f"io:{f['idea']}|{o}", f"ca:{f['computer']}|{about}", f"ia:{f['idea']}|{about}",
            f"cn:{f['computer']}|{novel}"]


def fit(rows):
    dv = DictVectorizer()
    X = dv.fit_transform([{k: 1 for k in fs} for fs, _ in rows])
    m = LogisticRegression(C=C, max_iter=5000).fit(X, [y for _, y in rows])
    w = {n: round(float(c), 5) for n, c in zip(dv.get_feature_names_out(), m.coef_[0]) if abs(c) > 1e-5}
    return {'bias': round(float(m.intercept_[0]), 5), 'w': w, 'bar': BAR, 'kOwn': K_OWN, 'kTheirs': K_THEIRS}


def score(t, fs):
    z = t['bias'] + sum(t['w'].get(k, 0) for k in fs)
    return 1 / (1 + math.exp(-z))


def pick(r, bar, ko, kt):
    k = ko if r['_own'] else kt
    s = sorted(r['facts'], key=lambda f: (-f['_p'], f['_i']))
    return {f['_i'] for f in s[:k] if f['_p'] >= bar and f['text'].strip()}


def evaluate(notes, sel):
    pk = his = cov = tot = 0
    for r in notes:
        s = sel(r)
        pk += len(s)
        his += sum(r['facts'][i]['his'] for i in s)
        for best in r['_ideas']:
            tot += 1
            cov += int(any(i in s for i in best))
    return his / max(pk, 1), cov / max(tot, 1), pk / len(notes)


def main():
    notes = load()
    vids = sorted({r['video'] for r in notes})
    heldout = sys.argv[sys.argv.index('--heldout') + 1] if '--heldout' in sys.argv else None
    for v in vids:
        t = fit([(f['_sel'], f['his']) for r in notes if r['video'] != v for f in r['facts']])
        for r in notes:
            if r['video'] == v:
                for f in r['facts']:
                    f['_p'] = score(t, f['_sel'])
        if heldout:
            json.dump(t, open(f'{heldout}/select-{v}.json', 'w'))
    print(f"{len(notes)} moves, {sum(len(r['facts']) for r in notes)} facts, {sum(len(r['_ideas']) for r in notes)} of his ideas a computer carries")
    print('today composer   P=%.3f R=%.3f lines/move=%.1f' % evaluate(notes, lambda r: r['_kept']))
    for ko, kt in [(1, 1), (2, 1), (3, 1), (3, 2), (4, 2), (5, 3), (6, 3)]:
        print('selector k%d/%d   P=%.3f R=%.3f lines/move=%.1f' % ((ko, kt) + evaluate(notes, lambda r: pick(r, 0, ko, kt))))
    if '--write' in sys.argv:
        t = fit([(f['_sel'], f['his']) for r in notes for f in r['facts']])
        json.dump(t, open(OUT, 'w'), indent=0, sort_keys=True)
        print('wrote', OUT, len(t['w']), 'weights')


if __name__ == '__main__':
    main()
