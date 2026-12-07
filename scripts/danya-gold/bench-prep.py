#!/usr/bin/env python3
"""THE BENCHMARK, step 1 (WO-DANYA-COMPUTERS, 2026-12-07): every non-dropped
transcript-gold idea, its board, the route to that board, and the moves our
computers read there — with engine reads of every board involved.

The board an idea is about is its analysis board (`screenFen`) when set, else
its `fen`. The route is the game's own moves to that board (from the video bank
moments, /tmp/tgold/input/<video>.json), or the game moves to `screenBase` plus
`screenLine`; a board we cannot route is still read, with no history.

At each board the lessons read up to three moves (each is a `MoveThoughtInput`):
  into  — the move that made the board (the last move of the route): what it did;
  next  — the idea's own `san` when legal on the board (a try, the move he names),
          else the game's next move from the board, else the engine's best;
  best  — the engine's best move from the board, when it differs from `next`.

Engine reads (Stockfish, depth 12, MultiPV 5) of every fenBefore/fenAfter go to
data/danya-build-benchmark/reads.jsonl (fen-keyed, resumable) — the fixtures the
measure test reads; items go to data/danya-build-benchmark/items.json.

  python3 -I scripts/danya-gold/bench-prep.py [--no-engine]
"""
import json, os, sys, glob, collections
import chess, chess.engine

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'data', 'danya-build-benchmark')
SEATS = json.load(open(os.path.join(ROOT, 'scripts/danya-gold/book-spec.json')))['seats']
SEATS.setdefault('KNwKz9Ssi8c', 'w')
DEPTH = int(os.environ.get('BENCH_DEPTH', '12'))
MPV = 5


def key(fen):
    return ' '.join(fen.split()[:4])


def bank_routes(video):
    """fen-key -> SAN history from the start, over every bank moment's line."""
    p = f'/tmp/tgold/input/{video}.json'
    hist = {key(chess.Board().fen()): []}
    nxt = {}
    if not os.path.exists(p):
        return hist, nxt
    ms = json.load(open(p))['moments']
    main = []
    for m in sorted(ms, key=lambda m: m['ply']):
        line = m.get('line') or []
        base = m['ply'] - len(line)
        if base < 0 or base > len(main):
            continue
        b = chess.Board()
        seq = []
        try:
            for s in main[:base] + line:
                mv = b.parse_san(s)
                seq.append(b.san(mv))
                b.push(mv)
        except Exception:
            continue
        if key(b.fen()) != key(m['fen']):
            continue
        main = seq
    b = chess.Board()
    for k, s in enumerate(main):
        hist.setdefault(key(b.fen()), main[:k])
        nxt.setdefault(key(b.fen()), s)
        b.push_san(s)
    hist.setdefault(key(b.fen()), list(main))
    # every game of the video, recovered from chess.com (danya-build-boards)
    for g in games_of(video):
        b = chess.Board()
        for k, s in enumerate(g):
            hist.setdefault(key(b.fen()), g[:k])
            nxt.setdefault(key(b.fen()), s)
            b.push_san(s)
        hist.setdefault(key(b.fen()), list(g))
    return hist, nxt


def games_of(video):
    """SAN move lists of the video's games: data/danya-build-benchmark/games.json,
    refreshed from /tmp/bank-boards/<video>.json when that is present."""
    gp = os.path.join(OUT, 'games.json')
    store = json.load(open(gp)) if os.path.exists(gp) else {}
    src = f'/tmp/bank-boards/{video}.json'
    if os.path.exists(src):
        gs = []
        for g in json.load(open(src)).get('games', []):
            sans = [m['san'] for m in g.get('moves', []) if m.get('san')]
            if sans:
                gs.append(sans)
        store[video] = gs
        os.makedirs(OUT, exist_ok=True)
        json.dump(store, open(gp, 'w'))
    return store.get(video, [])


def pass_fen(fen):
    """The null move: the side to move passes (none when it is in check)."""
    b = chess.Board(fen)
    if b.is_check() or b.is_game_over():
        return None
    b.push(chess.Move.null())
    return b.fen()


def play(sans, start=None):
    b = chess.Board(start) if start else chess.Board()
    out = []
    for s in sans:
        mv = b.parse_san(s)
        out.append(b.san(mv))
        b.push(mv)
    return b, out


def main():
    use_engine = '--no-engine' not in sys.argv
    os.makedirs(OUT, exist_ok=True)
    items = []
    why = collections.Counter()
    for f in sorted(glob.glob(os.path.join(ROOT, 'data/danya-gold-transcript/*.json'))):
        video = os.path.basename(f)[:-5]
        hist, nxt = bank_routes(video)
        for k, i in enumerate(json.load(open(f))['ideas']):
            if i.get('dropped'):
                continue
            board = i.get('screenFen') or i.get('fen')
            it = {'id': f'{video}#{k}', 'video': video, 'k': k, 'idea': i['idea'], 'kind': i.get('kind'), 'about': i.get('about'),
                  'register': i.get('register'), 'surface': i.get('surface'), 'checkerFlag': bool(i.get('checkerFlag')),
                  'san': i.get('san'), 'board': board, 'analysis': bool(i.get('screenFen')), 'student': SEATS.get(video, 'w'),
                  'history': None, 'moves': []}
            items.append(it)
            if not board:
                it['why'] = 'no-board'; why['no-board'] += 1
                continue
            try:
                chess.Board(board)
            except Exception:
                it['why'] = 'bad-board'; why['bad-board'] += 1
                continue
            h = hist.get(key(board))
            if h is None and i.get('screenFen') and i.get('screenBase') is not None:
                hb = hist.get(key(i['screenBase']))
                if hb is not None:
                    try:
                        b, line = play(hb + list(i.get('screenLine') or []))
                        if key(b.fen()) == key(board):
                            h = hb + line[len(hb):]
                    except Exception:
                        pass
            if h is None and isinstance(i.get('path'), list) and i.get('pathFrom') == 'start':
                try:
                    b, line = play(i['path'])
                    if key(b.fen()) == key(board):
                        h = line
                except Exception:
                    pass
            it['history'] = h
            why['routed' if h is not None else 'unrouted'] += 1
            bb = chess.Board(board)
            # into: the move that made this board
            if h:
                b0, _ = play(h[:-1])
                it['moves'].append({'role': 'into', 'history': h[:-1], 'fenBefore': b0.fen(), 'san': h[-1]})
            # next: his named move (a try), else the game's next move
            cand = None
            if i.get('san'):
                try:
                    cand = bb.san(bb.parse_san(i['san']))
                except Exception:
                    cand = None
            if cand is None and key(board) in nxt and nxt[key(board)]:
                try:
                    cand = bb.san(bb.parse_san(nxt[key(board)]))
                except Exception:
                    cand = None
            if cand:
                it['moves'].append({'role': 'next', 'history': h, 'fenBefore': board, 'san': cand})
    # engine reads
    fens = set()
    for it in items:
        for m in it['moves']:
            fens.add(m['fenBefore'])
            b = chess.Board(m['fenBefore']); b.push_san(m['san']); m['fenAfter'] = b.fen(); fens.add(b.fen())
            for f2 in (m['fenBefore'], m['fenAfter']):
                pf = pass_fen(f2)
                if pf:
                    fens.add(pf)
        if it['board']:
            try:
                chess.Board(it['board']); fens.add(it['board'])
            except Exception:
                pass
    rp = os.path.join(OUT, 'reads.jsonl')
    have = {}
    if os.path.exists(rp):
        for l in open(rp):
            try:
                x = json.loads(l); have[key(x['fen'])] = x
            except Exception:
                pass
    todo = sorted(f for f in fens if key(f) not in have)
    print(f'{len(items)} ideas; {dict(why)}; {len(fens)} boards, {len(todo)} to read', flush=True)
    if use_engine and todo:
        eng = chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish')
        eng.configure({'Threads': int(os.environ.get('BENCH_THREADS', '2')), 'Hash': 128})
        with open(rp, 'a') as out:
            for n, fen in enumerate(todo):
                b = chess.Board(fen)
                lines = []
                if not b.is_game_over():
                    for info in eng.analyse(b, chess.engine.Limit(depth=DEPTH), multipv=MPV):
                        pv = info.get('pv') or []
                        if not pv:
                            continue
                        sc = info['score'].white()
                        lines.append({'uci': [m.uci() for m in pv], 'cp': sc.score(), 'mate': sc.mate()})
                out.write(json.dumps({'fen': fen, 'depth': DEPTH, 'lines': lines}) + '\n')
                if n % 50 == 0:
                    out.flush(); print(f'read {n}/{len(todo)}', flush=True)
        eng.quit()
        have = {}
        for l in open(rp):
            x = json.loads(l); have[key(x['fen'])] = x
    # best: the engine's first move on the board, when it is not `next`
    for it in items:
        r = have.get(key(it['board'])) if it['board'] else None
        if not r or not r['lines']:
            continue
        b = chess.Board(it['board'])
        try:
            best = b.san(chess.Move.from_uci(r['lines'][0]['uci'][0]))
        except Exception:
            continue
        if any(m['role'] == 'next' and m['san'] == best for m in it['moves']):
            continue
        b2 = chess.Board(it['board']); b2.push_san(best)
        it['moves'].append({'role': 'best', 'history': it['history'], 'fenBefore': it['board'], 'san': best, 'fenAfter': b2.fen()})
        if key(b2.fen()) not in have:
            it['needsRead'] = True
    json.dump(items, open(os.path.join(OUT, 'items.json'), 'w'), indent=0)
    print('moves', collections.Counter(m['role'] for it in items for m in it['moves']), 'needs a second read pass:', sum(1 for it in items if it.get('needsRead')))


main()
