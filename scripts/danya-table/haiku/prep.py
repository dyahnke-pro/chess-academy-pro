import sys, os, json
sys.path.insert(0, '/home/claude/chess-academy-pro/scripts/danya-table')
import common, tag
SRC = '/mnt/user-data/uploads/danya-speedrun/dtpack/bank-full'
OUT = '/home/claude/haiku/in'
os.makedirs(OUT, exist_ok=True)
open('/home/claude/haiku/PROMPT.md', 'w').write(tag.SYSTEM)
for f in sorted(os.listdir(SRC)):
    v = json.load(open(os.path.join(SRC, f))); vid = f[:-5]
    moves = [m for m in v.get('moves') or [] if m.get('fen')]
    spans = common.game_spans(v)
    # units and windows exactly as tag.py: long talk split into word chunks
    units = []
    for mi, m in enumerate(moves):
        w = (m.get('said') or '').split()
        parts = [w[k:k + tag.SEG_WORDS] for k in range(0, len(w), tag.SEG_WORDS)] or [[]]
        for n, part in enumerate(parts):
            u = dict(m, said=(f'(part {n + 1}/{len(parts)}) ' if len(parts) > 1 else '') + ' '.join(part)); u['mi'] = mi
            units.append(u)
    windows, lo, words = [], 0, 0
    for k, u in enumerate(units):
        wl = len(u['said'].split())
        if k > lo and (k - lo >= tag.WINDOW or words + wl > tag.WINDOW_WORDS):
            windows.append((lo, k)); lo, words = k, 0
        words += wl
    windows.append((lo, len(units)))
    d = os.path.join(OUT, vid); os.makedirs(d, exist_ok=True)
    json.dump({'video': vid, 'units': [{'mi': u['mi'], 't': u['t']} for u in units], 'windows': windows}, open(os.path.join(d, 'index.json'), 'w'))
    for c, (lo, hi) in enumerate(windows):
        side = common.side_at(units[lo].get('t'), spans, 'unknown')
        who = {'white': 'The streamer (we/I) plays White.', 'black': 'The streamer (we/I) plays Black.'}.get(side, 'Decide from context which side the streamer plays.')
        reg = common.register_of(units[lo].get('t'), spans)
        blocks = []
        for i in range(max(0, lo - 1), min(len(units), hi + 1)):
            m = units[i]; target = lo <= i < hi
            blocks.append(f"[{'TARGET' if target else 'context'} i={i} t={m['t']}] moves just played: {common.line_by_side(m['fen'], m.get('line'))}\nFEN: {m['fen']}\nBoard: {common.board_text(m['fen'])}\nHe says: \"{(m.get('said') or '').strip()}\"")
        open(os.path.join(d, 'c%03d.txt' % c), 'w').write(f"Video: {v.get('title','')}\n{who}\nThis stretch is {'his post-game REVIEW' if reg == 'review' else 'LIVE play'}.\n\n" + '\n\n'.join(blocks))
    print(vid, len(windows), 'chunks', sum(len(u['said'].split()) for u in units), 'words')
