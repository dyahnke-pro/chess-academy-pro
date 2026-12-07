#!/usr/bin/env python3
"""Judge a delta measure's NEW facts by hand, per idea (2026-12-07): bench-hand
ranks every fact by word overlap, so a new computer's fact can sit below the
shown top-k forever. This lists, for each idea in <ids>, only the delta facts
not judged yet, and applies "<id> <same nums or -> [! <wrong nums>]" answers
into data/danya-build-benchmark/hand-verdicts.json (same file, same shape).

  show  <delta.jsonl> <ids-file|all> [kinds]   list the unjudged delta facts per idea
  apply <delta.jsonl> <answers.txt>            record verdicts (shown facts become seen)
"""
import json, os, sys, hashlib
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
DIR = os.path.join(ROOT, 'data', 'danya-build-benchmark')
VER = os.path.join(DIR, 'hand-verdicts.json')
H = lambda t: hashlib.sha1(t.encode()).hexdigest()[:12]


def facts(delta):
    out = {}
    for l in open(delta):
        if not l.strip():
            continue
        r = json.loads(l)
        ts = []
        for m in r['moves']:
            for reg in ('live', 'review'):
                for f in (m.get(reg) or {}).get('facts', []):
                    if f['text'] not in ts:
                        ts.append(f['text'])
        out[r['id']] = ts
    return out


def main():
    cmd, delta = sys.argv[1], sys.argv[2]
    items = {i['id']: i for i in json.load(open(os.path.join(DIR, 'items.json')))}
    v = json.load(open(VER))
    fs = facts(delta)
    if cmd == 'show':
        ids = set(open(sys.argv[3]).read().replace(',', '\n').split()) if sys.argv[3] != 'all' else set(fs)
        kinds = set(sys.argv[4].split(',')) if len(sys.argv) > 4 else None
        for iid in sorted(ids & set(fs)):
            it = items[iid]
            if kinds and it['kind'] not in kinds:
                continue
            seen = set(v.get(iid, {}).get('seen', []))
            cand = [t for t in fs[iid] if H(t) not in seen]
            if not cand:
                continue
            print(f"## {iid} [{it['kind']}/{it['about']}{'/' + it['san'] if it.get('san') else ''}] {it['idea']}")
            for j, t in enumerate(cand):
                print(f"  {j + 1}. {t[:220]}")
        return
    if cmd == 'apply':
        for line in open(sys.argv[3]):
            line = line.strip()
            if not line or line.startswith('#'):
                continue
            parts = line.split('!')
            head = parts[0].split()
            iid = head[0]
            nums = [] if len(head) < 2 or head[1] == '-' else [int(x) for x in head[1].split(',')]
            wr = [int(x) for x in parts[1].split(',')] if len(parts) > 1 and parts[1].strip() else []
            e = v.setdefault(iid, {'same': [], 'wrong': [], 'seen': [], 'by': 'hand'})
            seen = set(e['seen'])
            cand = [t for t in fs.get(iid, []) if H(t) not in seen]
            e['same'] = sorted(set(e['same']) | {cand[j - 1] for j in nums if 0 < j <= len(cand)})
            e['wrong'] = sorted(set(e['wrong']) | {cand[j - 1] for j in wr if 0 < j <= len(cand)})
            e['seen'] = sorted(seen | {H(t) for t in cand})
        json.dump(v, open(VER, 'w'), indent=0, sort_keys=True)


main()
