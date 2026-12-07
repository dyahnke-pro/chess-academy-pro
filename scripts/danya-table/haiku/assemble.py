"""Haiku chunk outputs -> the tagger's per-video file (same shape as tag.py), through
tag.clean (board-truth validation of moves/pieces, no 6-word quotes)."""
import sys, os, json
sys.path.insert(0, '/home/claude/chess-academy-pro/scripts/danya-table')
import common, tag
import chess, re
DB = json.load(open('/home/claude/chess-academy-pro/src/data/openings-lichess.json'))
BOOK = set()
for e in DB:
    b = chess.Board()
    for tok in re.sub(r'\d+\.(\.\.)?', ' ', e['pgn']).split():
        try: b.push_san(tok)
        except Exception: break
        BOOK.add(' '.join(b.fen().split()[:2]))
SRC = os.environ.get('SRC', '/mnt/user-data/uploads/danya-speedrun/dtpack/bank-full')
for vid in sys.argv[1:]:
    v = json.load(open(os.path.join(SRC, vid + '.json')))
    moves = [m for m in v.get('moves') or [] if m.get('fen')]
    idx = json.load(open('/home/claude/haiku/in/%s/index.json' % vid))
    units = idx['units']; n = len(idx['windows'])
    got = {}; missing = []
    for c, (lo, hi) in enumerate(idx['windows']):
        p = '/home/claude/haiku/out/%s/c%03d.json' % (vid, c)
        if not os.path.exists(p): missing.append(c); continue
        try: out = json.load(open(p))
        except Exception: missing.append(c); continue
        for mo in out.get('moments', []):
            try: i = int(mo.get('i'))
            except Exception: continue
            if lo <= i < hi:
                got.setdefault(units[i]['mi'], []).extend(mo.get('ideas') or [])
    spans = common.game_spans(v); moments = []; st = {'claimsDropped': 0, 'quoteDropped': 0, 'malformed': 0}
    for i, m in enumerate(moves):
        ideas, d, q, b = tag.clean(got.get(i, []), m, moves[i - 1] if i else None, keep_quotes=True)
        st['claimsDropped'] += d; st['quoteDropped'] += q; st['malformed'] += b
        # opening theory goes to the Theory tab (same rule as the gold: the board is a book position)
        if ' '.join(m['fen'].split()[:2]) in BOOK:
            for x in ideas: x['surface'] = 'theory'
        moments.append({'ply': m.get('ply'), 't': m.get('t'), 'register': common.register_of(m.get('t'), spans), 'fen': m['fen'], 'ideas': ideas})
    os.makedirs('/home/claude/haiku/tags', exist_ok=True)
    json.dump({'video': vid, 'gameSpans': spans, 'model': 'claude-haiku (agent)', 'moments': moments, 'stats': st, 'missingChunks': missing},
              open('/home/claude/haiku/tags/%s.json' % vid, 'w'))
    print(vid, 'chunks', n - len(missing), '/', n, 'ideas', sum(len(m['ideas']) for m in moments), st)
