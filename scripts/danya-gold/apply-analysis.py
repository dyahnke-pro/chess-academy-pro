"""Tie the ideas he says over an analysis board (a line off the game: a refutation, a line
the game could have taken, a trap) to that board: screenFen = the analysis position on
screen, screenLine = the moves from the game position screenBase that reach it.
Accepted at 64/64 squares, or 63 when a move of the line is in his idea."""
import json, glob, sys, re, collections
A = json.load(open(sys.argv[1]))
c = collections.Counter()
for f in sorted(glob.glob('data/danya-gold-transcript/*.json')):
    d = json.load(open(f)); v = d['video']
    for n, i in enumerate(d['ideas']):
        a = A.get('%s#%d' % (v, n))
        if not a or i.get('screenCheck') != 'screen not in bank':
            continue
        named = any(re.sub(r'[+#x]', '', m) and re.sub(r'[+#]', '', m) in i['idea'] for m in a['line'])
        if a['score'] == 64 or (a['score'] == 63 and named):
            i['screenFen'] = a['fen']; i['screenBase'] = a['base']; i['screenLine'] = a['line']
            i['screenCheck'] = 'analysis line'
            if not i.get('fen'):
                i['fen'] = a['base']; i['fenSource'] = 'screen-base'
            c['analysis line (%d)' % a['score']] += 1
        else:
            c['unreached (%s)' % ('63' if a['score'] == 63 else '<63')] += 1
    json.dump(d, open(f, 'w'), indent=2, ensure_ascii=False); open(f, 'a').write('\n')
for k, n in sorted(c.items()): print(n, k)
