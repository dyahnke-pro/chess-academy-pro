"""Put each gold idea on the board on screen (screen-boards.json from screen-boards.py).
Keeps the idea's own board when it matches the screen, or when it is the position just
before the move the idea names and the screen is 1-4 plies later (the gold convention)."""
import json, glob, sys, chess, collections
R = json.load(open(sys.argv[1])); bank_dir = sys.argv[2]
c = collections.Counter()
for f in sorted(glob.glob('data/danya-gold-transcript/*.json')):
    d = json.load(open(f)); v = d['video']
    mv = json.load(open('%s/%s.json' % (bank_dir, v)))['moves']; idx = {chess.STARTING_FEN: -1}
    for j, m in enumerate(mv): idx.setdefault(m['fen'], j)
    for n, i in enumerate(d['ideas']):
        r = R.get('%s#%d' % (v, n))
        if i.get('dropped') or i['about'] not in ('board', 'try'): continue
        if not r: c['no frame'] += 1; continue
        if r['pieces'] < 4: i['screenCheck'] = 'no board on screen'; c['no board on screen'] += 1; continue
        matched = r['top'] >= 63 or (r['top'] >= 62 and (r['second'] is None or r['top'] > r['second']))
        own = r['own']
        if own is not None and own >= 62: i['screenCheck'] = 'match'; c['own matches screen'] += 1; continue
        if not matched: i['screenCheck'] = 'screen not in bank'; c['screen not in bank'] += 1; continue
        if own is not None:
            a, b = idx.get(i['fen']), idx.get(r['fen'])
            san = (i.get('san') or '').lstrip('.')
            if a is not None and b is not None and 1 <= b - a <= 4 and san:
                try:
                    chess.Board(i['fen']).parse_san(san)
                    i['screenCheck'] = 'before named move'; c['kept: board before the named move'] += 1; continue
                except Exception: pass
            i['fenWas'] = i['fen']
        i['fen'] = r['fen']; i['fenSource'] = 'screen'; i['screenCheck'] = 'set from screen'
        c['set from screen (was %s)' % ('none' if own is None else 'wrong')] += 1
    json.dump(d, open(f, 'w'), indent=2, ensure_ascii=False); open(f, 'a').write('\n')
for k, v in sorted(c.items()): print(v, k)
