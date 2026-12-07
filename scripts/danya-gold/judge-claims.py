#!/usr/bin/env python3
"""Offline: which of the composer's facts on a move state the SAME CLAIM as
each of his gold ideas at that move. One DeepSeek call per gold move; the
answers are cached (<dir>/claims.json) so the fit never asks twice.
The app never calls a model; this only grades.

  DEEPSEEK_KEY=… python3 -I scripts/danya-gold/judge-claims.py /tmp/c2 <facts.jsonl>
"""
import json, sys, os, collections, concurrent.futures as cf
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'danya-table'))
import common

DIR, FACTS = sys.argv[1], sys.argv[2]
CACHE = f'{DIR}/claims.json'

SYS = """You grade a chess coach app against a grandmaster's teaching.
You get a board (FEN), the move played on it, the grandmaster's IDEAS about that
moment (in our words), and the app's FACTS (sentences its computers produced for
that move). For each idea, list the facts that state the SAME CLAIM: the same
chess point about the same pieces/squares/moves (same plan, same threat, same
reason, same evaluation direction, same tactic, same opening name...). A fact
that only mentions the same piece or square but makes a different point is NOT
the same claim. A fact that states the idea's core point, even with more or
fewer details or different words, IS the same claim. A general idea (a habit,
a principle) matches a fact that states that principle for this move.
Be strict: when unsure, leave it out.
Reply JSON: {"ideas": [{"i": <idea number>, "facts": [<fact numbers>]}]} with an
entry for every idea (empty list when no fact carries it)."""


def main():
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    rows = {}
    for l in open(FACTS):
        if l.strip():
            r = json.loads(l)
            if r.get('goldKey'):
                rows[r['goldKey']] = r
    ideas = json.load(open(f'{DIR}/ideas.json'))
    by = collections.defaultdict(list)
    for i in ideas:
        if i['move']:
            by[i['move']].append(i)
    jobs = []
    for mk, its in by.items():
        r = rows.get(mk)
        if not r:
            continue
        texts = []
        for reg in ('live', 'review'):
            for f in (r.get(reg) or {}).get('facts', []):
                if f['text'].strip() and f['text'] not in texts:
                    texts.append(f['text'])
        sig = json.dumps([[x['idea'] for x in its], texts])
        if cache.get(mk, {}).get('sig') == sig:
            continue
        jobs.append((mk, r, its, texts, sig))
    print(len(jobs), 'moves to judge', flush=True)

    def run(job):
        mk, r, its, texts, sig = job
        u = f"BOARD (before the move): {r['fenBefore']}\nMOVE: {r['san']}\n\nIDEAS:\n" + '\n'.join(f"{k}. {x['idea']}" for k, x in enumerate(its)) + \
            "\n\nFACTS:\n" + ('\n'.join(f"{k}. {t}" for k, t in enumerate(texts)) or '(none)')
        if not texts:
            return mk, {'sig': sig, 'texts': texts, 'ideas': [x['k'] for x in its], 'match': {str(x['k']): [] for x in its}}
        out = common.chat(SYS, u, max_tokens=3000)
        d = out if isinstance(out, dict) else json.loads(out)
        m = {}
        for e in d.get('ideas', []):
            try:
                k = int(e['i'])
            except Exception:
                continue
            if 0 <= k < len(its):
                m[str(its[k]['k'])] = [texts[j] for j in e.get('facts', []) if isinstance(j, int) and 0 <= j < len(texts)]
        return mk, {'sig': sig, 'texts': texts, 'ideas': [x['k'] for x in its], 'match': m}

    with cf.ThreadPoolExecutor(6) as ex:
        for n, (mk, res) in enumerate(ex.map(run, jobs)):
            cache[mk] = res
            if n % 20 == 0:
                json.dump(cache, open(CACHE, 'w'))
                print(n, flush=True)
    json.dump(cache, open(CACHE, 'w'))
    print('done', common.USAGE)


main()
