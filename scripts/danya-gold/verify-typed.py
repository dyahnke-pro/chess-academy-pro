"""Check every board assigned to a gold idea against the PIECES on its frame (piece-reader):
prints how many squares agree (piece and colour) for the board on screen (screenFen if set,
else fen), per screenCheck kind.  Writes typed-check.json {video#n: score}."""
import sys, os, json, glob, importlib.util, collections, chess
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('pr', os.path.join(here, 'piece-reader.py'))
pr = importlib.util.module_from_spec(spec); spec.loader.exec_module(pr)
gold_dir, frame_dir, out = sys.argv[1:4]
T = pr.load(os.environ.get('TEMPLATES', 'piece-templates.npz'))
res, c, cache = {}, collections.defaultdict(collections.Counter), {}
for f in sorted(glob.glob(os.path.join(gold_dir, '*.json'))):
    d = json.load(open(f)); v = d['video']
    for n, i in enumerate(d['ideas']):
        sc = i.get('screenCheck')
        if sc not in ('match', 'set from screen', 'analysis line', 'before named move'): continue
        fr = os.path.join(frame_dir, '%s_%s.jpg' % (v, round(i['t'], 1)))
        if not os.path.exists(fr): continue
        if fr not in cache: cache[fr] = pr.read_pieces(fr, T)
        g = cache[fr]; fen = i.get('screenFen') or i['fen']
        s = max(pr.score(g, fen, fl) for fl in (False, True))
        res['%s#%d' % (v, n)] = s
        c[sc]['64' if s == 64 else '62-63' if s >= 62 else '58-61' if s >= 58 else '<58'] += 1
json.dump(res, open(out, 'w'))
for k, v in c.items(): print(k, dict(v))
