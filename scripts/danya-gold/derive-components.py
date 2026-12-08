#!/usr/bin/env python3
"""Tag every Haiku-merged idea with the play component it belongs to (2026-12-08, David:
"check through components of game play to see if we need to tag any other ideas" ->
"start tagging these"). Everything here is COMPUTED from the board, the real game and the
books - no model reads anything.

Per idea (in /home/claude/haiku/merged/<video>/cNNN.json), adds `comp`:
  board     the moment's FEN (from the tagger input in/<video>/cNNN.txt)
  t         the moment's video time
  register  live | review | unknown - live while the real game is still being played
            (the moment's time is not past the last move's fitted video time + 10 s),
            review after it; unknown with no recovered game
  inBook    the board is a masters-book position (public/data/openings-masters-db.json)
  seat      his | theirs | both | none - whose move the idea's FIRST named move is, against
            Danya's colour in the real game (his account in the game's players)
  tryDepth  for about=try: how many of the idea's named moves play legally in sequence from
            the board (0 = the line does not start on this board)
  phase     opening | middlegame | endgame - filled by derive-phase.ts (the app's own rule)

  python3 -I scripts/danya-gold/derive-components.py [video ...]
"""
import json, os, re, sys, glob
import chess

HAIKU = '/home/claude/haiku'
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
ACCOUNTS = {'senseidanya', 'senseidanya2', 'senseidanya3', 'danyaspeedrun', 'ohmylands',
            'frankfurtairport', 'hebeccararis', 'danielnaroditsky'}
TARGET = re.compile(r'\[(?:TARGET|context) i=(\d+) t=([\d.]+)\]')


def key(fen):
    return ' '.join(fen.split()[:4])


def moments(v):
    out = {}
    for f in sorted(glob.glob(f'{HAIKU}/in/{v}/c*.txt')):
        txt = open(f).read()
        for m in TARGET.finditer(txt):
            i, t = int(m.group(1)), float(m.group(2))
            seg = txt[m.end():m.end() + 1200]
            fm = re.search(r'FEN: (\S+ [wb] \S+ \S+ \d+ \d+)', seg)
            if fm and i not in out:
                out[i] = (t, fm.group(1))
    return out


def game_info(v):
    p = f'/tmp/bank-boards/{v}.json'
    if not os.path.exists(p):
        return None
    gs = json.load(open(p)).get('games', [])
    if not gs:
        return None
    end = max((m.get('t') or 0) for g in gs for m in g.get('moves', []))
    colour = None
    for g in gs:
        if (g.get('white') or '').lower() in ACCOUNTS: colour = 'w'
        elif (g.get('black') or '').lower() in ACCOUNTS: colour = 'b'
        if colour: break
    return {'end': end, 'colour': colour}


def seat_of(fen, sans, colour):
    if not sans or not colour:
        return 'none'
    b = chess.Board(fen)
    for side in (b.turn, not b.turn):
        bb = b.copy(); bb.turn = side; bb.ep_square = None
        try:
            bb.parse_san(sans[0].lstrip('.…'))
        except Exception:
            continue
        mover = 'w' if side == chess.WHITE else 'b'
        return 'his' if mover == colour else 'theirs'
    return 'none'


def try_depth(fen, sans):
    b = chess.Board(fen); n = 0
    for s in sans:
        try:
            b.push_san(s.lstrip('.…'))
            n += 1
        except Exception:
            # a line may start with the other side to move (he names their reply first)
            if n == 0:
                b2 = b.copy(); b2.turn = not b2.turn; b2.ep_square = None
                try:
                    b2.push_san(s.lstrip('.…')); b = b2; n = 1; continue
                except Exception:
                    pass
            break
    return n


def main(vids):
    book = set(json.load(open(os.path.join(ROOT, 'public/data/openings-masters-db.json')))['positions'])
    vids = vids or sorted(os.path.basename(d) for d in glob.glob(f'{HAIKU}/merged/*') if os.path.isdir(d))
    tot = {'ideas': 0, 'live': 0, 'review': 0, 'unknown': 0, 'inBook': 0, 'noBoard': 0}
    for v in vids:
        M = moments(v); G = game_info(v)
        for f in sorted(glob.glob(f'{HAIKU}/merged/{v}/c*.json')):
            d = json.load(open(f))
            for m in d.get('moments', []):
                tf = M.get(m['i'])
                for i in m.get('ideas', []):
                    tot['ideas'] += 1
                    c = {}
                    if not tf:
                        c['register'] = 'unknown'; tot['noBoard'] += 1; tot['unknown'] += 1
                        i['comp'] = c; continue
                    t, fen = tf
                    c['board'] = fen; c['t'] = t
                    c['register'] = 'unknown' if not G else ('live' if t <= G['end'] + 10 else 'review')
                    tot[c['register']] += 1
                    c['inBook'] = key(fen) in book or key(fen) + ' ' in book
                    tot['inBook'] += c['inBook']
                    sans = [s for s in (i.get('moves') or []) if isinstance(s, str)]
                    c['seat'] = seat_of(fen, sans, G and G['colour'])
                    if i.get('about') == 'try':
                        c['tryDepth'] = try_depth(fen, sans)
                    i['comp'] = c
            json.dump(d, open(f, 'w'), ensure_ascii=False, indent=1)
    print(json.dumps(tot))


if __name__ == '__main__':
    main(sys.argv[1:])
