"""Merge two tagger runs of the same videos (union per moment). An idea of run B is
dropped when run A already has an idea at that moment with the same moves and a similar
text (word overlap >= 0.5); the rest are kept. Usage: merge-tags.py <dirA> <dirB> <out>"""
import sys, os, json, re
a_dir, b_dir, out = sys.argv[1:4]
os.makedirs(out, exist_ok=True)
words = lambda s: set(re.findall(r"[a-z0-9]+", s.lower()))
added = kept = 0
for f in sorted(os.listdir(a_dir)):
    if not f.endswith('.json') or not os.path.exists(os.path.join(b_dir, f)): continue
    A = json.load(open(os.path.join(a_dir, f))); B = json.load(open(os.path.join(b_dir, f)))
    bt = {(m['t'], m['fen']): m['ideas'] for m in B['moments']}
    for m in A['moments']:
        have = m['ideas']
        for x in bt.get((m['t'], m['fen']), []):
            wx = words(x['text'])
            dup = any(len(wx & words(y['text'])) / max(1, min(len(wx), len(words(y['text'])))) >= 0.5 for y in have)
            if not dup:
                have.append(dict(x, mergedFrom='B')); added += 1
            else:
                kept += 1
    A['merged'] = [a_dir, b_dir]
    json.dump(A, open(os.path.join(out, f), 'w'))
print('added', added, 'duplicates skipped', kept)
