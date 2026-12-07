"""The screen board check for the table (the gold standard: the board on SCREEN, read
piece by piece, 99.6% of squares on held-out gold).  Two steps:

  times:  screen-table.py times <haiku_dir> <bank_dir> <out_dir> <video>...
          For every merged idea, its time: the moment's time plus its share of the
          moment's talk (long talk is split in parts; part k of n is said k/n of the way
          to the next moment).  Writes <out_dir>/frames.txt ("<video> <t>") and
          <out_dir>/ideas.json (per idea: video, chunk, i, k, t, the moment's fen).
  check:  screen-table.py check <out_dir> <frame_dir> <templates.npz> <bank_dir>
          Reads each frame's pieces and writes <out_dir>/screen.json: per idea the
          screen's score against its own board, the best game board on screen, and a
          verdict: match (own board, >=63/64) | set from screen (a game board, >=63/64,
          clear of the runner-up) | screen not in bank (an analysis or another game's
          board) | no board on screen (< 4 pieces read).
Tracked moments double as the reader's own test: their board came from the pixels, so
the share of them read 63+/64 is printed per video (a layout the reader was not taught
shows up there at once)."""
import sys, os, json, glob, importlib.util, collections

here = os.path.dirname(os.path.abspath(__file__))


def times(hdir, bank_dir, out, videos):
    os.makedirs(out, exist_ok=True)
    rows, frames = [], set()
    for v in videos:
        idx = json.load(open(os.path.join(hdir, 'in', v, 'index.json')))
        units = idx['units']
        moves = [m for m in json.load(open(os.path.join(bank_dir, v + '.json')))['moves'] if m.get('fen')]
        parts = collections.defaultdict(list)
        for u, x in enumerate(units):
            parts[x['mi']].append(u)
        for f in sorted(glob.glob(os.path.join(hdir, 'merged', v, 'c*.json'))):
            for m in json.load(open(f))['moments']:
                u = int(m['i'])
                if u >= len(units):
                    continue
                mi = units[u]['mi']; group = parts[mi]
                t0 = moves[mi]['t']; t1 = moves[mi + 1]['t'] if mi + 1 < len(moves) else t0 + 20 * len(group)
                k = group.index(u); n = len(group)
                t = round((t0 + (t1 - t0) * (k + 0.5) / n) * 2) / 2
                for j, idea in enumerate(m.get('ideas') or []):
                    rows.append({'video': v, 'chunk': os.path.basename(f)[:-5], 'i': u, 'k': j, 't': t,
                                 'fen': moves[mi]['fen'], 'tracked': moves[mi].get('boardSource') != 'recovered' and k == 0,
                                 'about': idea.get('about'), 'text': idea.get('text')})
                    frames.add((v, t))
    json.dump(rows, open(os.path.join(out, 'ideas.json'), 'w'))
    open(os.path.join(out, 'frames.txt'), 'w').write(''.join(f'{v} {t}\n' for v, t in sorted(frames)))
    print(len(rows), 'ideas', len(frames), 'frames')


def check(out, frame_dir, templates, bank_dir):
    import chess
    spec = importlib.util.spec_from_file_location('pr', next(p for p in (os.path.join(here, '..', 'danya-gold', 'piece-reader.py'), os.path.join(here, '..', 'piece-reader.py'), os.path.join(here, 'piece-reader.py')) if os.path.exists(p)))
    pr = importlib.util.module_from_spec(spec); spec.loader.exec_module(pr)
    T = pr.load(templates)
    rows = json.load(open(os.path.join(out, 'ideas.json')))
    fens = {}
    cache, res, test = {}, [], collections.defaultdict(lambda: [0, 0])
    for r in rows:
        v = r['video']
        if v not in fens:
            mv = json.load(open(os.path.join(bank_dir, v + '.json')))['moves']
            fens[v] = list(dict.fromkeys([chess.STARTING_FEN] + [m['fen'] for m in mv if m.get('fen')]))
        fr = os.path.join(frame_dir, '%s_%s.jpg' % (v, r['t']))
        if not os.path.exists(fr):
            res.append(dict(r, verdict='no frame')); continue
        if fr not in cache:
            g = pr.read_pieces(fr, T)
            pieces = sum(c != '.' for row in g for c in row)
            ranked = sorted(((max(pr.score(g, f, fl) for fl in (False, True)), f) for f in fens[v]), reverse=True)
            cache[fr] = (g, pieces, ranked[:2])
        g, pieces, ranked = cache[fr]
        own = max(pr.score(g, r['fen'], fl) for fl in (False, True))
        top, best = ranked[0]
        second = ranked[1][0] if len(ranked) > 1 else 0
        if pieces < 4:
            verdict = 'no board on screen'
        elif own >= 63:
            verdict = 'match'
        elif top >= 63 and top > second:
            verdict = 'set from screen'
        else:
            verdict = 'screen not in bank'
        if r['tracked'] and pieces >= 4:
            test[v][1] += 1; test[v][0] += own >= 63
        res.append(dict(r, own=own, top=top, screenFen=best if verdict == 'set from screen' else None,
                        pieces=pieces, verdict=verdict))
    json.dump(res, open(os.path.join(out, 'screen.json'), 'w'))
    c = collections.Counter(x['verdict'] for x in res)
    print(dict(c))
    for v, (a, n) in sorted(test.items()):
        print('reader test %s: %d/%d tracked moments read 63+/64' % (v, a, n))


if __name__ == '__main__':
    if sys.argv[1] == 'times':
        times(sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5:])
    else:
        check(*sys.argv[2:6])
