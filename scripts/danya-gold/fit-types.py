#!/usr/bin/env python3
"""HIS IDEA TYPES (Danya build, composer chain). Which kinds of computed fact
STATE one of his ideas, on his 5 benchmark games, and how often a fact of that
kind is his idea where it fires.

Labels: the benchmark's hand/model judgement (`audit-reports/danya-benchmark.json`
`after.ideas[].same`: the facts that state the SAME CLAIM as each idea) joined to
the facts those were judged on (the benchmark facts jsonl, per idea, per move,
every fact live + review). A fact is HIS where some idea on its board lists it.

A TYPE is one cell of (computer, kind, idea, seat[, variant][, about]) — never a
whole family: `variant` is the sub-kind a computer writes in its id (a try line's
`plan`/`hits`/`wins`…), `about` whether the fact is about the move played (its
squares touch the move's squares; for a try line, the try IS the move played).
The finest cell with enough of his ideas is kept. The fields are the ones a
`ThoughtFact` carries at runtime, so `danyaTypes.ts` matches the same way.

  python3 -I scripts/danya-gold/fit-types.py <facts.jsonl>... [--bar 0.08] [--min 2] [--loo]
Writes src/data/danya-types.json (without --loo) and prints recall/precision
per register (Learn = live, top 2 per move by type rate; Review = all matched).
"""
import json, sys, re, collections, os
import chess

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
VIDS = ['1671V8LrEwk', '26ZXZEiudhA', '2Mys0GRUgM4', '475QvJRimkI', '6si_sctYAS0']
SQ = re.compile(r'[a-h][1-8]')
VARIANT_AT = {'tryLines': 3, 'planIdeas': 1, 'lineTactics': 2, 'whyNotMove': 1, 'openingStoryAt': 2}
LEARN_K = 2


def variant(f):
    n = VARIANT_AT.get(f['computer'])
    if n is None:
        return None
    segs = f['id'].split(':')
    return segs[n] if len(segs) > n else None


def about(f, mv):
    """'played' (a try that IS the move), '1' (touches the move's squares), '0'."""
    if mv is None:
        return '0'
    frm, to = chess.square_name(mv.from_square), chess.square_name(mv.to_square)
    if f['computer'] in ('tryLines', 'whyNotMove', 'temptingOnBoard'):
        u = f['id'].split(':')[2] if f['id'].count(':') >= 2 else ''
        if u[:4] == frm + to:
            return 'played'
    sq = set(SQ.findall(f['text'])) | set(SQ.findall(f['id'].split(':', 1)[-1]))
    return '1' if (frm in sq or to in sq) else '0'


def load(files):
    bench = {i['id']: i for i in json.load(open(f'{ROOT}/audit-reports/danya-benchmark.json'))['after']['ideas'] if i['video'] in VIDS}
    facts = {}
    for fn in files:
        for l in open(fn):
            r = json.loads(l)
            vid = r['id'].split('#')[0]
            if vid not in VIDS or r['id'] not in bench:
                continue
            same = {(s['computer'], s['text']) for s in bench[r['id']].get('same', [])}
            for m in r['moves']:
                try:
                    mv = chess.Board(m['fenBefore']).parse_san(m['san'])
                except Exception:
                    mv = None
                for reg in ('live', 'review'):
                    for f in (m.get(reg) or {}).get('facts', []):
                        k = (vid, m['fenBefore'], m['san'], reg, f['id'], f['text'])
                        e = facts.get(k)
                        if e is None:
                            e = facts[k] = {'f': f, 'his': set(), 'reg': reg, 'vid': vid,
                                            'move': (vid, m['fenBefore'], m['san']),
                                            'variant': variant(f), 'about': about(f, mv)}
                        if (f['computer'], f['text']) in same:
                            e['his'].add(r['id'])
    return bench, facts


LEVELS = [
    lambda e: (e['f']['computer'], e['f']['kind'], e['f']['idea'], e['f']['seat'], None, None),
    lambda e: (e['f']['computer'], e['f']['kind'], e['f']['idea'], e['f']['seat'], e['variant'], None),
    lambda e: (e['f']['computer'], e['f']['kind'], e['f']['idea'], e['f']['seat'], None, e['about']),
    lambda e: (e['f']['computer'], e['f']['kind'], e['f']['idea'], e['f']['seat'], e['variant'], e['about']),
]


def fit(facts, bar, mn):
    """Per family (computer, kind, idea, seat): the finest split whose cells
    each still hold >= mn of his ideas; keep the cells at or above the bar."""
    fam = collections.defaultdict(list)
    for e in facts.values():
        fam[LEVELS[0](e)].append(e)
    rows = []
    for key, es in fam.items():
        if not any(e['his'] for e in es):
            continue
        best = None
        for lv in LEVELS:
            cells = collections.defaultdict(list)
            for e in es:
                cells[lv(e)].append(e)
            kept = []
            for ck, ce in cells.items():
                his_ideas = set().union(*[e['his'] for e in ce])
                fired, his = len(ce), sum(1 for e in ce if e['his'])
                if len(his_ideas) >= mn and his / fired >= bar:
                    kept.append((ck, fired, his, his_ideas, ce))
            # a finer split is taken when it keeps at least as many of his facts
            # at a higher rate (it never loses his facts to gain precision).
            score = (sum(k[2] for k in kept), sum(k[2] for k in kept) / max(1, sum(k[1] for k in kept)))
            if kept and (best is None or score[0] >= best[0][0] and score[1] > best[0][1]):
                best = (score, kept)
        if best:
            rows += best[1]
    return rows


def describe(ck, ce):
    c, kind, idea, seat, var, ab = ck
    ex = next((e['f']['text'] for e in ce if e['his']), ce[0]['f']['text'])
    bits = [f'{c} says "{kind}" ({idea}) about the {"student" if seat == "student" else "opponent"}\'s side']
    if var:
        bits.append(f'sub-kind {var}')
    if ab == 'played':
        bits.append('the try is the move played')
    elif ab == '1':
        bits.append('on the move\'s own squares')
    elif ab == '0':
        bits.append('away from the move\'s squares')
    return '; '.join(bits) + f'. E.g. "{ex[:140]}"'


def to_rows(cells):
    out = []
    for ck, fired, his, ideas, ce in sorted(cells, key=lambda x: (-x[2] / x[1], -x[2])):
        c, kind, idea, seat, var, ab = ck
        match = {'computer': c, 'kind': kind, 'idea': idea, 'seat': seat}
        if var is not None:
            match['variant'] = var
        if ab is not None:
            match['about'] = ab
        tid = '-'.join(x for x in [c, kind, idea, seat, var, None if ab is None else f'about{ab}'] if x)
        out.append({'id': tid, 'description': describe(ck, ce), 'computers': [c], 'match': match,
                    'examples': sorted(ideas)[:8], 'fired': fired, 'his': his, 'rate': round(his / fired, 4)})
    return out


def matches(row, e):
    m = row['match']
    f = e['f']
    return (f['computer'] == m['computer'] and f['kind'] == m['kind'] and f['idea'] == m['idea']
            and f['seat'] == m['seat'] and ('variant' not in m or e['variant'] == m['variant'])
            and ('about' not in m or e['about'] == m['about']))


def measure(rows, facts, vids):
    """Recall = his ideas spoken / his ideas computed; precision = spoken facts
    that are his idea there / spoken facts. Learn: top LEARN_K matched a move."""
    res = {}
    for reg in ('live', 'review'):
        es = [e for e in facts.values() if e['reg'] == reg and e['vid'] in vids]
        computed = set().union(*[e['his'] for e in es]) if es else set()
        spoken = []
        by = collections.defaultdict(list)
        for e in es:
            r = next((r for r in rows if matches(r, e)), None)
            if r:
                by[e['move']].append((r['rate'], e))
        for mvk, lst in by.items():
            lst.sort(key=lambda x: -x[0])
            spoken += [e for _, e in (lst[:LEARN_K] if reg == 'live' else lst)]
        said = set().union(*[e['his'] for e in spoken]) if spoken else set()
        res[reg] = {'computed': len(computed), 'spokenHis': len(said & computed), 'spoken': len(spoken),
                    'spokenAreHis': sum(1 for e in spoken if e['his'])}
    return res


def main():
    args = sys.argv[1:]
    bar = float(args[args.index('--bar') + 1]) if '--bar' in args else 0.08
    mn = int(args[args.index('--min') + 1]) if '--min' in args else 2
    files = [a for a in args if a.endswith('.jsonl')]
    _, facts = load(files)
    if '--loo' in args:
        tot = collections.defaultdict(lambda: collections.Counter())
        for v in VIDS:
            train = {k: e for k, e in facts.items() if e['vid'] != v}
            rows = to_rows(fit(train, bar, mn))
            for reg, c in measure(rows, facts, {v}).items():
                tot[reg].update(c)
        for reg, c in tot.items():
            print(f'LOO {reg}: recall {c["spokenHis"]}/{c["computed"]} = {c["spokenHis"]/max(1,c["computed"]):.3f}  '
                  f'precision {c["spokenAreHis"]}/{c["spoken"]} = {c["spokenAreHis"]/max(1,c["spoken"]):.3f}')
        return
    rows = to_rows(fit(facts, bar, mn))
    if '--per-type' in args:
        for reg in ('live', 'review'):
            es = [e for e in facts.values() if e['reg'] == reg]
            comp = set().union(*[e['his'] for e in es])
            print(f'-- {reg}: type  precision(his/fired)  recall(his ideas it carries / {len(comp)})')
            for r in rows:
                m = [e for e in es if matches(r, e)]
                ideas = set().union(*[e['his'] for e in m]) if m else set()
                print(f'  {r["id"]:70s} {sum(1 for e in m if e["his"])}/{len(m)}  {len(ideas)}')
    for reg, c in measure(rows, facts, set(VIDS)).items():
        print(f'IN {reg}: recall {c["spokenHis"]}/{c["computed"]} = {c["spokenHis"]/max(1,c["computed"]):.3f}  '
              f'precision {c["spokenAreHis"]}/{c["spoken"]} = {c["spokenAreHis"]/max(1,c["spoken"]):.3f}')
    allhis = set().union(*[e['his'] for e in facts.values()])
    cov = set().union(*[e['his'] for e in facts.values() if any(matches(r, e) for r in rows)])
    print(f'types {len(rows)}; cover {len(cov)}/{len(allhis)} of his computed ideas')
    if '--dry' not in args:
        json.dump({'about': __doc__.split('\n\n')[0], 'games': VIDS, 'bar': bar, 'minIdeas': mn,
                   'learnK': LEARN_K, 'variantAt': VARIANT_AT, 'types': rows},
                  open(f'{ROOT}/src/data/danya-types.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
