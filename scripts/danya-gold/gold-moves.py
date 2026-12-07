#!/usr/bin/env python3
"""Tie every transcript-gold idea to the game move it is about, with the
engine reads of the boards around it, for the composer's gold measure
(src/services/composerGold.measure.test.ts).

Inputs: data/danya-gold-transcript/<video>.json, the bank moments
(/tmp/tgold/input/<video>.json: {ply, fen, line}), and the bank's engine reads
(/tmp/bankreads/reads.jsonl, fen-keyed, depth 14, MultiPV 5).
Output: <out>/moves.json — one row per move any idea is about:
  {key, video, k (index in the game file order), fenBefore, san, history, ahead, own, before, after}
and <out>/ideas.json — every idea with the key of its move (or null + why).

  python3 scripts/danya-gold/gold-moves.py /tmp/c2
"""
import json, sys, collections
import chess

VIDEOS = ['1671V8LrEwk', '26ZXZEiudhA', '2Mys0GRUgM4', '475QvJRimkI', '6si_sctYAS0', 'lLkqjBOGgek', 'Y-a6cV08zDM', 'KNwKz9Ssi8c']
SEATS = json.load(open('scripts/danya-gold/book-spec.json'))['seats']
SEATS.setdefault('KNwKz9Ssi8c', 'w')  # the Alapin player (his side in the theory tree)
OUT = sys.argv[1]


def key(fen):
    return ' '.join(fen.split()[:4])


def load_reads():
    r = {}
    for l in open('/tmp/bankreads/reads.jsonl'):
        try:
            x = json.loads(l)
        except Exception:
            continue
        r[key(x['fen'])] = x['lines']
    return r


def to_read(lines):
    out = []
    for ln in lines or []:
        if not ln.get('uci'):
            continue
        out.append({'uci': ln['uci'][0], 'cp': ln.get('cp'), 'mate': ln.get('mate'), 'pv': ln['uci']})
    return out


def paths(video):
    import os
    f = f'/tmp/tgold/input/{video}.json'
    ms = json.load(open(f))['moments'] if os.path.exists(f) else json.load(open(f'/tmp/bank/{video}.json'))['moves']
    start = chess.Board()
    path = [(key(start.fen()), None)]  # path[i] = board after i plies
    hist = {key(start.fen()): []}
    best = []
    for m in ms:
        line = m['line'] or []
        base_ply = m['ply'] - len(line)
        if base_ply < 0 or base_ply >= len(path) + 0 and base_ply > len(path) - 1:
            continue
        b = chess.Board()
        sans = [s for _, s in path[1:base_ply + 1]]
        try:
            for s in sans:
                b.push_san(s)
            seq = list(sans)
            for s in line:
                mv = b.parse_san(s)
                seq.append(b.san(mv))
                b.push(mv)
        except Exception:
            continue
        if key(b.fen()) != key(m['fen']):
            continue
        path = [(key(chess.Board().fen()), None)]
        bb = chess.Board()
        for s in seq:
            bb.push_san(s)
            path.append((key(bb.fen()), s))
            hist.setdefault(key(bb.fen()), list(seq[:len(path) - 1]))
        if len(seq) >= len(best):
            best = list(seq)
    main = best
    return main, hist


def main():
    reads = load_reads()
    moves = {}
    ideas = []
    why = collections.Counter()
    mains = {}
    for v in VIDEOS:
        main_line, hist = paths(v)
        mains[v] = main_line
        seat = SEATS[v]
        g = json.load(open(f'data/danya-gold-transcript/{v}.json'))['ideas']
        for k, i in enumerate(g):
            row = {'video': v, 'k': k, 'idea': i['idea'], 'kind': i['kind'], 'about': i['about'], 'register': i.get('register'), 'surface': i.get('surface'), 'san': i.get('san'), 'checkerFlag': i.get('checkerFlag'), 'move': None}
            ideas.append(row)
            if i.get('dropped'):
                row['why'] = 'dropped'; why['dropped'] += 1; continue
            board = i.get('screenFen') or i.get('fen')
            if not board:
                row['why'] = 'no-board'; why['no-board'] += 1; continue
            fk = key(board)
            h = None; san = i.get('san')
            if fk in hist and hist[fk] and san and hist[fk][-1] == san:
                h = hist[fk][:-1]
            elif fk in hist and san:
                b = chess.Board(board)
                try:
                    mv = b.parse_san(san); s2 = b.san(mv); b.push(mv)
                    h = hist[fk]; san = s2
                except Exception:
                    h = None
            if h is None and fk in hist and hist[fk]:
                h = hist[fk][:-1]; san = hist[fk][-1]; row['sanFix'] = 'move-into-board'
            if h is None:
                # an analysis board off the game's path: the move is composed
                # from that board alone (no history), when it is legal there
                try:
                    b = chess.Board(board); mv = b.parse_san(san or ''); san2 = b.san(mv)
                except Exception:
                    row['why'] = 'board-off-game'; why['board-off-game'] += 1; continue
                fb = b.fen(); mover = 'w' if b.turn else 'b'; b.push(mv)
                mk = f'{v}:x{fk.replace(" ", "_").replace("/", ".")}:{san2}'
                if mk not in moves:
                    rb, ra = reads.get(key(fb)), reads.get(key(b.fen()))
                    moves[mk] = {'key': mk, 'video': v, 'fenBefore': fb, 'fenAfter': b.fen(), 'san': san2, 'history': [], 'startFen': fb, 'ahead': [],
                                 'own': mover == seat, 'student': seat, 'before': to_read(rb), 'after': to_read(ra),
                                 'readsMissing': [x for x, r in (('before', rb), ('after', ra)) if r is None]}
                row['move'] = mk; why['off-game-board'] += 1
                continue
            b = chess.Board()
            for s in h:
                b.push_san(s)
            fb = b.fen()
            mover = 'w' if b.turn else 'b'
            mv = b.parse_san(san); san = b.san(mv); b.push(mv)
            fa = b.fen()
            mk = f'{v}:{len(h)}:{san}'
            if mk not in moves:
                ahead = main_line[len(h) + 1:] if main_line[:len(h) + 1] == h + [san] else []
                rb, ra = reads.get(key(fb)), reads.get(key(fa))
                moves[mk] = {'key': mk, 'video': v, 'fenBefore': fb, 'fenAfter': fa, 'san': san, 'history': h, 'ahead': ahead,
                             'own': mover == seat, 'student': seat, 'before': to_read(rb), 'after': to_read(ra),
                             'readsMissing': [x for x, r in (('before', rb), ('after', ra)) if r is None]}
            row['move'] = mk
    notes = []
    for v in VIDEOS:
        ml = mains[v]
        for n in range(len(ml)):
            notes.append({'id': f'{v}:{n}:{ml[n]}', 'lineSan': ml[:n + 1], 'main': True})
    for m in moves.values():
        if m.get('startFen'):
            notes.append({'id': m['key'], 'lineSan': [m['san']], 'startFen': m['startFen'], 'goldKey': m['key'], 'main': False})
        elif mains[m['video']][:len(m['history']) + 1] != m['history'] + [m['san']]:
            notes.append({'id': m['key'] + ':o', 'lineSan': m['history'] + [m['san']], 'main': False})
    json.dump({'notes': notes}, open(f'{OUT}/read-notes.json', 'w'))
    print(len(notes), 'read notes')
    json.dump(sorted(moves.values(), key=lambda m: (m['video'], len(m['history']), m['san'])), open(f'{OUT}/moves.json', 'w'))
    json.dump(ideas, open(f'{OUT}/ideas.json', 'w'))
    print(len(ideas), 'ideas;', sum(1 for i in ideas if i['move']), 'tied to', len(moves), 'moves;', dict(why))
    print('reads missing on', sum(1 for m in moves.values() if m['readsMissing']), 'moves')
    for v in VIDEOS:
        print(v, sum(1 for i in ideas if i['video'] == v and i['move']), '/', sum(1 for i in ideas if i['video'] == v))


main()
