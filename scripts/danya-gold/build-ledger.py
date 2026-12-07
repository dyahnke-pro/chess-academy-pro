"""Word-by-word ledger for a gold video (David 2026-12-07: "line by line, move by move,
word by word ... Make sure NOTHING is left out").

Cuts his full original-caption transcript into numbered pieces of ~30 words, each with
its time and the board on screen (from the bank). Every piece must end up ACCOUNTED FOR
in the ledger: the gold ideas it carries (by index into the gold file), or a written
reason it teaches nothing. `check` fails on any piece left unaccounted for.

  build: python3 -I build-ledger.py build <id> <vtt> <bank.json> <gold.json> <out.json>
  check: python3 -I build-ledger.py check <ledger.json> <gold.json>
The ledger holds his words, so it lives in /tmp and is never committed.
"""
import bisect
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'danya-table'))
from fullbank import timed_words  # noqa: E402

PIECE = 30
NONE_REASONS = ('greeting/sign-off', 'chat/viewer names', 'music/ads', 'clock-only noise', 'repeat of the piece before', 'unintelligible', 'thinking aloud with no claim')


def build(vid, vtt, bank_path, gold_path, out):
    words = timed_words(vtt)
    moves = json.load(open(bank_path))['moves']
    ts = [m['t'] for m in moves]
    gold = json.load(open(gold_path))['ideas']
    pieces = []
    for k in range(0, len(words), PIECE):
        chunk = words[k:k + PIECE]
        t0, t1 = chunk[0][0], chunk[-1][0]
        i = max(0, bisect.bisect_right(ts, t0) - 1)
        near = [gi for gi, g in enumerate(gold) if g.get('t') is not None and t0 - 20 <= g['t'] <= t1 + 20]
        pieces.append({'n': len(pieces), 't0': round(t0, 1), 't1': round(t1, 1), 'board': moves[i]['fen'] if moves else None,
                       'boardPly': moves[i].get('ply') if moves else None, 'words': ' '.join(w for _, w in chunk),
                       'goldNear': near, 'gold': None, 'none': None})
    json.dump({'video': vid, 'pieceWords': PIECE, 'noneReasons': NONE_REASONS, 'pieces': pieces}, open(out, 'w'), indent=1, ensure_ascii=False)
    print(f'{vid}: {len(words)} words, {len(pieces)} pieces')


def check(ledger_path, gold_path):
    L = json.load(open(ledger_path)); gold = json.load(open(gold_path))['ideas']
    open_, bad, used = [], [], set()
    for p in L['pieces']:
        g, n = p.get('gold'), p.get('none')
        if not g and not n:
            open_.append(p['n'])
        if n and n not in NONE_REASONS:
            bad.append((p['n'], n))
        for gi in g or []:
            if isinstance(gi, str) and gi.startswith('add:'):
                continue  # a new idea the ledger adds (its <id>.adds.json)
            if not isinstance(gi, int) or not (0 <= gi < len(gold)):
                bad.append((p['n'], f'gold index {gi} out of range'))
            used.add(gi)
    orphan = [gi for gi in range(len(gold)) if gi not in used and gold[gi].get('t') is not None]
    none_n = sum(1 for p in L['pieces'] if p.get('none'))
    print(f"{L['video']}: {len(L['pieces'])} pieces, {len(open_)} unaccounted, {none_n} marked no-teaching, {len(bad)} bad, {len(orphan)} gold ideas tied to no piece")
    return not open_ and not bad


if __name__ == '__main__':
    if sys.argv[1] == 'build':
        build(*sys.argv[2:7])
    else:
        sys.exit(0 if check(*sys.argv[2:4]) else 1)
