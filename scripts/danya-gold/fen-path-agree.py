#!/usr/bin/env python3
"""ROOT CAUSE of 475#184 (David 2026-12-08: "identify the root cause of that one getting through").
The gold record for "Black chose …Rde8 over …Be7" carries path …O-O-O Nc4 Rde8 and san Rde8
(ply 28, where his words fit), but its `fen` was overwritten by the screen read at boardT
(ply 25, three plies earlier: he talks ahead of his clicks in review). Nothing checked that a
record's fen equals its own path replayed, so a record that contradicts itself passed as "ok".

This script: for every gold idea whose path replays to a different board than its fen, let HIS
WORDS decide (the moves he names): words fit the path board and not the fen -> the fen takes the
path board (boardCheck 'path-agree', fenWas kept); words fit the fen -> path/san are re-derived
from the real game to the fen if the game reaches it, else marked; neither -> 'misfit' (held out
with the reason). Prints every decision.   --write to apply.
"""
import json, glob, os, sys, chess, importlib.util
spec = importlib.util.spec_from_file_location('w', os.path.join(os.path.dirname(__file__), 'words-fit-board.py'))
w = importlib.util.module_from_spec(spec); spec.loader.exec_module(w)
k = lambda f: ' '.join(f.split()[:4])
write = '--write' in sys.argv
tot = {}
for f in sorted(glob.glob('data/danya-gold-r1/*.json')):
    v = os.path.basename(f)[:-5]; doc = json.load(open(f))
    games = json.load(open(f'/tmp/bank-boards/{v}.json'))['games']
    for n, i in enumerate(doc['ideas']):
        p = i.get('path')
        if not isinstance(p, list) or not i.get('fen'):
            continue
        base = None
        pf_ = str(i.get('pathFrom') or '')
        import re as _re
        mm = _re.search(r'ply (\d+)', pf_)
        if mm:  # a path relative to a game board (an analysis line from the screen)
            gp = {m['ply']: m['fen'] for g in games for m in g['moves'] if (not i.get('boardGame') or g['gameId'] == i.get('boardGame'))}
            base = gp.get(int(mm.group(1)))
            if base is None:
                continue
        b = chess.Board(base) if base else chess.Board()
        try:
            for s in p: b.push_san(s)
        except Exception:
            continue
        if k(b.fen()) == k(i['fen']):
            continue
        ns = w.named(i['idea'])
        pf = b.fen(); last = p[-1] if p else None
        on_path = bool(ns) and w.fits(pf, last, p, ns[0])
        on_fen = bool(ns) and w.fits(i['fen'], None, None, ns[0])
        if on_path and not on_fen: dec = 'path-agree'
        elif on_fen and not on_path: dec = 'fen-keep'
        elif not ns: dec = 'no-move-named'
        elif on_fen and on_path: dec = 'both-fit'
        else: dec = 'misfit'
        tot[dec] = tot.get(dec, 0) + 1
        print(f'{v}#{n:<4} {dec:13} {i.get("boardCheck"):9} named={ns[:2]} | {i["idea"][:60]}')
        if write:
            i['pathFenCheck'] = dec
            if dec == 'path-agree':
                i.setdefault('fenWas', i['fen']); i['fen'] = pf; i['san'] = last; i['boardCheck'] = 'path-agree'
            elif dec == 'misfit':
                i['boardCheck'] = 'misfit'; i['misfitWhy'] = f'{ns[0]} fits neither its board nor its own path'
            elif dec in ('fen-keep', 'both-fit', 'no-move-named'):  # the screen read stands; the record must not contradict it
                i['pathWas'] = p; i.pop('path', None); i['sanWas'] = i.get('san')
                hit = [m for g in games for m in g['moves'] if k(m['fen']) == k(i['fen'])]
                i['san'] = hit[0].get('san') if hit else None
    if write:
        json.dump(doc, open(f, 'w'), ensure_ascii=False, indent=1)
print(tot)
