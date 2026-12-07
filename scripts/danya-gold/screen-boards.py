"""For every gold idea: read the board on screen at its time (frames/<video>_<t>.jpg)
and find the bank position it matches (64 squares: white / black / empty, either
orientation).  Writes screen-boards.json: per idea the best match, its score, the
runner-up, and how the idea's own FEN scores against the screen."""
import sys, os, json, glob, importlib.util, chess
here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('fb', os.path.join(here, 'frame-board.py'))
fb = importlib.util.module_from_spec(spec); spec.loader.exec_module(fb)
gold_dir, bank_dir, frame_dir, out = sys.argv[1:5]
res = {}
for f in sorted(glob.glob(os.path.join(gold_dir, '*.json'))):
    d = json.load(open(f)); v = d['video']
    mv = json.load(open(os.path.join(bank_dir, v + '.json')))['moves']
    fens = list(dict.fromkeys([chess.STARTING_FEN] + [m['fen'] for m in mv]))
    first_t = {}
    first_t[chess.STARTING_FEN] = [0]
    for m in mv: first_t.setdefault(m['fen'], []).append(round(m['t'], 1))
    cache = {}
    for n, i in enumerate(d['ideas']):
        if i.get('dropped'): continue
        t = round(i['t'], 1); fr = os.path.join(frame_dir, '%s_%s.jpg' % (v, t))
        if not os.path.exists(fr): continue
        if fr not in cache:
            g = fb.read_squares(fr)
            b = fb.best(g, fens)
            cache[fr] = (g, b[0], next((x for x in b[1:] if x[1] != b[0][1]), None))
        g, top, second = cache[fr]
        own = max(fb.score(g, i['fen'], fl) for fl in (False, True)) if i.get('fen') else None
        res['%s#%d' % (v, n)] = {'t': t, 'top': top[0], 'fen': top[1], 'flip': top[2], 'bankT': first_t[top[1]][:4],
                                 'second': second[0] if second else None, 'own': own,
                                 'pieces': sum(c != '.' for r in g for c in r)}
json.dump(res, open(out, 'w'), indent=1)
print(len(res))
