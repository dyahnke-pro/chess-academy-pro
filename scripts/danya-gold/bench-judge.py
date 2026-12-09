#!/usr/bin/env python3
"""THE DANYA BENCHMARK, step 3 (WO-DANYA-COMPUTERS, 2026-12-07): per gold idea,
is the same claim CALCULATED (some fact our lesson pool computed on its board)
and is it SAID (a matched fact the composer kept, in the idea's register)? For
every NO, the reason:
  no-computer   — no fact makes the claim, none addresses it
  wrong-answer  — a fact addresses the same point and says something else
  decider-drops — calculated; the composer held it (not his idea / not led / …)
  gate-holds    — calculated; a say-once or gate held it
  nothing-reads — calculated only in the other register's pool, never on this one

Offline only: one DeepSeek call per board (the ideas sharing that board's fact
pool go together), cached in data/danya-build-benchmark/judge-cache.json. The
app never calls a model.

  set -a; . ~/.wtc-deepseek.env; set +a
  python3 -I scripts/danya-gold/bench-judge.py [facts.jsonl] [--out audit-reports/danya-benchmark.json]
"""
import json, os, sys, hashlib, collections, concurrent.futures as cf
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'danya-table'))
import common

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
DIR = os.path.join(ROOT, os.environ.get('BENCH_DIR', 'data/danya-build-benchmark'))
FACTS = next((a for a in sys.argv[1:] if a.endswith('.jsonl')), os.path.join(ROOT, 'audit-reports', 'danya-benchmark-facts.jsonl'))
OUTP = sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else os.path.join(ROOT, 'audit-reports', 'danya-benchmark.json')
CACHE = os.path.join(DIR, 'judge-cache.json')
MODEL = os.environ.get('BENCH_JUDGE_MODEL')

SYS = """You grade a chess coach app against a grandmaster's teaching.
You get a board (FEN, side to move), the moves the app read there, the
grandmaster's IDEAS about that board (in our words), and the app's FACTS
(sentences its computers produced). For each idea decide:
- "same": the facts that state the SAME CLAIM — the same chess point about the
  same pieces/squares/moves (same plan, threat, reason, evaluation direction,
  tactic, opening name, principle applied here). Different wording or more or
  fewer details is fine; a fact that only mentions the same piece or square but
  makes another point is NOT the same claim. A general idea (a principle, a
  habit, practical advice) matches a fact that states that principle for this
  board. Be strict: when unsure, leave it out.
- "wrong": facts that address the SAME point and say something different or
  opposite (another verdict on the same move, another reason for the same move,
  another evaluation). Empty when no fact addresses the point.
An idea about a "try" (a move that was not played, or fails) is the claim about
that move's consequence: a fact saying what happens IF that move is played.
Reply JSON: {"ideas": [{"i": <idea number>, "same": [<fact numbers>], "wrong": [<fact numbers>]}]}
with an entry for every idea."""

KIND_OF = {}


def load():
    items = {i['id']: i for i in json.load(open(os.path.join(DIR, 'items.json')))}
    rows = {}
    for l in open(FACTS):
        if l.strip():
            r = json.loads(l)
            rows[r['id']] = r
    return items, rows


def pool_of(row):
    """Unique fact texts across the board's moves and both registers, with where each was kept."""
    texts = []
    meta = {}
    for mv in row['moves']:
        for reg in ('live', 'review'):
            for f in (mv.get(reg) or {}).get('facts', []):
                t = f['text'].strip()
                if not t:
                    continue
                if t not in meta:
                    texts.append(t)
                    meta[t] = {'computer': f.get('computer'), 'kind': f.get('kind'), 'pool': set(), 'kept': set(), 'held': {}, 'roles': set()}
                m = meta[t]
                m['roles'].add(mv['role'])
                if mv['role'] == 'named':
                    continue  # a move only a question would read: counts for "on ask" alone
                m['pool'].add(reg)
                if f.get('kept'):
                    m['kept'].add(reg)
                elif f.get('held'):
                    m['held'].setdefault(reg, f['held'])
    return texts, meta


def ask(job):
    sig, payload = job
    try:
        return sig, common.chat(SYS, payload, max_tokens=3000, model=MODEL)
    except Exception as e:
        return sig, {'error': str(e)}


def main():
    items, rows = load()
    cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
    groups = collections.defaultdict(list)
    pools = {}
    for iid, it in items.items():
        row = rows.get(iid)
        if row is None:
            continue
        texts, meta = pool_of(row)
        pools[iid] = (texts, meta)
        if not texts:
            continue
        gk = hashlib.sha1(json.dumps([it['board'], [m['san'] for m in row['moves']], texts]).encode()).hexdigest()
        groups[gk].append(iid)
    jobs = []
    for gk, ids in groups.items():
        it0 = items[ids[0]]
        texts = pools[ids[0]][0]
        ideas = [{'n': n + 1, 'idea': items[i]['idea'], 'about': items[i]['about'], 'move': items[i].get('san')} for n, i in enumerate(ids)]
        moves = [f"{m['role']}: {m['san']}" for m in rows[ids[0]]['moves']]
        payload = (f"BOARD: {it0['board']} ({'White' if it0['board'].split()[1] == 'w' else 'Black'} to move)\n"
                   f"{common.board_text(it0['board'])}\nMOVES READ: {', '.join(moves)}\n\nIDEAS:\n" +
                   '\n'.join(f"{x['n']}. {x['idea']}" + (f" [a try: {x['move']}]" if x['about'] == 'try' and x['move'] else '') for x in ideas) +
                   '\n\nFACTS:\n' + '\n'.join(f'{k + 1}. {t}' for k, t in enumerate(texts)))
        sig = hashlib.sha1((SYS + payload + (MODEL or '')).encode()).hexdigest()
        if sig not in cache:
            jobs.append((sig, payload))
        groups[gk] = (ids, sig)
    print(f'{len(groups)} boards, {len(jobs)} to judge', flush=True)
    if jobs and os.environ.get('BENCH_NO_LLM') == '1':
        print(f'BENCH_NO_LLM: {len(jobs)} boards left unjudged', flush=True)
    elif jobs:
        with cf.ThreadPoolExecutor(int(os.environ.get('BENCH_JUDGE_THREADS', '8'))) as ex:
            for n, (sig, res) in enumerate(ex.map(ask, jobs)):
                if 'error' not in res:
                    cache[sig] = res
                if n % 20 == 0:
                    json.dump(cache, open(CACHE, 'w'))
                    print(f'judged {n}/{len(jobs)} usage {common.USAGE}', flush=True)
        json.dump(cache, open(CACHE, 'w'))
    out = []
    for gk, (ids, sig) in groups.items():
        res = cache.get(sig, {})
        by = {x.get('i'): x for x in res.get('ideas', []) if isinstance(x, dict)}
        for n, iid in enumerate(ids):
            it = items[iid]
            texts, meta = pools[iid]
            j = by.get(n + 1, {})
            same = [texts[k - 1] for k in j.get('same', []) if isinstance(k, int) and 0 < k <= len(texts)]
            wrong = [texts[k - 1] for k in j.get('wrong', []) if isinstance(k, int) and 0 < k <= len(texts)]
            out.append(verdict(it, same, wrong, meta, judged=bool(res)))
    judged = {o['id'] for o in out}
    for iid, it in items.items():
        if iid not in judged:
            why = it.get('why') or ('no-facts' if iid in pools else 'not-run')
            out.append({'id': iid, 'video': it['video'], 'kind': it['kind'], 'register': it['register'], 'idea': it['idea'], 'board': it['board'],
                        'calculated': False, 'said': False, 'reason': 'no-board' if why in ('no-board', 'bad-board') else 'no-computer', 'judged': False, 'detail': why})
    report(out)


def verdict(it, same, wrong, meta, judged):
    reg = 'review' if it['register'] == 'review' else 'live'
    o = {'id': it['id'], 'video': it['video'], 'kind': it['kind'], 'register': it['register'], 'surface': it.get('surface'), 'idea': it['idea'],
         'board': it['board'], 'about': it['about'], 'checkerFlag': it['checkerFlag'], 'judged': judged,
         'same': [{'text': t, 'computer': meta[t]['computer'], 'kept': sorted(meta[t]['kept']), 'held': meta[t]['held']} for t in same],
         'wrong': [{'text': t, 'computer': meta[t]['computer']} for t in wrong]}
    o['calculatedOnAsk'] = bool(same)
    asked = [t for t in same if meta[t]['roles'] == {'named'}]
    same = [t for t in same if meta[t]['roles'] != {'named'}]
    o['onlyOnAsk'] = bool(asked) and not same
    o['calculated'] = bool(same)
    o['said'] = any(reg in meta[t]['kept'] for t in same)
    if o['said']:
        o['reason'] = None
    elif o['onlyOnAsk']:
        o['reason'] = 'only-on-ask'
    elif not same:
        o['reason'] = 'wrong-answer' if wrong else 'no-computer'
    elif not any(reg in meta[t]['pool'] for t in same):
        o['reason'] = 'nothing-reads'
    else:
        whys = [meta[t]['held'].get(reg, '') for t in same if reg in meta[t]['pool']]
        o['heldWhy'] = whys
        o['reason'] = 'gate-holds' if any(('once' in w or 'said' in w or 'told' in w or 'repeat' in w) for w in whys) else 'decider-drops'
    return o


def report(out):
    def tally(key):
        t = collections.defaultdict(collections.Counter)
        for o in out:
            k = key(o)
            t[k]['n'] += 1
            t[k]['calc'] += o['calculated']
            t[k]['said'] += o['said']
            t[k]['ask'] += o.get('calculatedOnAsk', False)
            if o['reason']:
                t[k][o['reason']] += 1
        return t
    by_kind = tally(lambda o: o['kind'])
    by_reg = tally(lambda o: o['register'])
    tot = tally(lambda o: 'all')['all']
    reasons = collections.Counter(o['reason'] for o in out if o['reason'])
    summary = {'total': dict(tot), 'byRegister': {k: dict(v) for k, v in by_reg.items()}, 'byKind': {k: dict(v) for k, v in sorted(by_kind.items(), key=lambda x: -x[1]['n'])},
               'reasons': dict(reasons)}
    json.dump({'summary': summary, 'ideas': sorted(out, key=lambda o: o['id'])}, open(OUTP, 'w'), indent=1)
    pct = lambda a, b: f'{100 * a / b:5.1f}%' if b else '  -  '
    print(f"ALL  n={tot['n']} calculated {tot['calc']} ({pct(tot['calc'], tot['n'])}) said {tot['said']} ({pct(tot['said'], tot['n'])}) calculated-when-asked {tot['ask']} ({pct(tot['ask'], tot['n'])})")
    for k, v in by_reg.items():
        print(f"  {k:8} n={v['n']:4} calc {pct(v['calc'], v['n'])} said {pct(v['said'], v['n'])} on-ask {pct(v['ask'], v['n'])}")
    print('reasons', dict(reasons))
    print(f"{'kind':20} {'n':>4} {'calc':>7} {'said':>7}  reasons")
    for k, v in sorted(by_kind.items(), key=lambda x: -x[1]['n']):
        rs = {r: v[r] for r in ('no-computer', 'wrong-answer', 'only-on-ask', 'decider-drops', 'gate-holds', 'nothing-reads', 'no-board') if v[r]}
        print(f"{str(k):20} {v['n']:4} {pct(v['calc'], v['n'])} {pct(v['said'], v['n'])}  {rs}")


main()
