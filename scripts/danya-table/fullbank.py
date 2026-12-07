"""Rebuild the video bank from his FULL YouTube transcript.

The bank kept only ~43% of his words (283 videos measured 2026-12-07): talk with no
new board was dropped, so most review talk was lost. Here every word of the transcript
(word-level timestamps from the auto-captions) is attached to the board that was on
screen when he said it: the bank moment with the largest t at or before the word.
Words before the first board go to the first board; words after the last board (the
post-game review) stay with the last board. Boards, lines and t are unchanged; only
`said` is replaced, and `saidSource` records it.

Usage: python3 -I fullbank.py --bank <bank dir> --vtt <dir with <id>.en.vtt> [--vtt <dir> ...] --out <dir>
The raw transcript never leaves the machine and is never committed.
"""
import argparse
import bisect
import json
import os
import re

TS = re.compile(r'<(\d+):(\d+):(\d+)\.(\d+)>')
CUE = re.compile(r'(\d+):(\d+):(\d+)\.(\d+) -->')


def secs(h, m, s, ms):
    return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000


def timed_words(path):
    """[(t, word)] from a YouTube auto-caption VTT. Only the lines carrying <c> word
    timestamps are new speech; the rest repeat the previous line."""
    out, cue_t = [], None
    for line in open(path, encoding='utf-8'):
        line = line.rstrip('\n')
        m = CUE.match(line)
        if m:
            cue_t = secs(*m.groups())
            continue
        if '<c>' not in line or cue_t is None:
            continue
        # first word carries the cue start; each later word its own <time>
        parts = re.split(r'(<\d+:\d+:\d+\.\d+>)', line)
        t = cue_t
        for p in parts:
            mt = TS.fullmatch(p)
            if mt:
                t = secs(*mt.groups())
                continue
            for w in re.sub(r'</?c>', '', p).split():
                out.append((t, w))
    return out


def add_recovered(bank, boards):
    """Moments for the real game's plies the pixel tracker lost (recover-boards.py):
    each recovered ply with an estimated time becomes a board on screen from that time.
    Marked boardSource 'recovered' (the time is estimated, the board is the real game)."""
    moves = bank.get('moves') or []
    spans = []
    for g in boards.get('games') or []:
        sans = []
        fit = g.get('fit') or {}
        # A game with no map hint and a clock fit far from real time (slope off 1, or
        # seconds of error) is a game he only REVIEWS in this video (e.g. an old game of
        # his shown as an example): its ply times are invented, so it adds no boards and
        # no live span (46 of 622 games, 2026-12-07).
        if not (g.get('hinted') or (fit.get('slope') and abs(fit['slope'] - 1) < 0.15
                                    and (fit.get('slope1MedianErr') or 99) < 3)):
            continue
        times = []
        # When the clock fit anchored on his REVIEW (he steps through the same moves after
        # the game) the map's start time disagrees by minutes: then the live game is timed
        # by its start plus the game's own clock, every ply (31 of 622 games, 2026-12-07).
        by_clock = g.get('hintStartT') is not None and abs(fit.get('hintStartMinusFitted') or 0) > 60
        for r in g.get('moves') or []:
            if r.get('san'):
                sans.append(r['san'])
            if by_clock:
                if r.get('elapsed') is None:
                    continue
                t = g['hintStartT'] + r['elapsed']
            else:
                t = r.get('tEstimated')
                if t is None or r.get('tTracked') is not None:
                    continue
            times.append(t)
            moves.append({'ply': r['ply'], 't': t, 'fen': r['fen'], 'line': list(sans), 'said': '',
                          'boardSource': 'recovered', 'gameId': g.get('gameId')})
        if times:
            acct = (g.get('account') or '').lower()
            side = 'white' if (g.get('white') or '').lower() == acct else 'black' if (g.get('black') or '').lower() == acct else 'unknown'
            spans.append([g.get('hintStartT') if g.get('hintStartT') is not None else min(times), max(times), side])
    moves.sort(key=lambda m: m['t'])
    if spans:
        bank['spans'] = sorted(spans)
    bank['moves'] = moves
    return bank


def rebuild(bank, words):
    moves = bank.get('moves') or []
    ts = [m['t'] for m in moves]
    buckets = [[] for _ in moves]
    for t, w in words:
        i = bisect.bisect_right(ts, t) - 1
        buckets[max(i, 0)].append(w)
    for m, b in zip(moves, buckets):
        m['said'] = ' '.join(b)
        m['saidSource'] = 'full-transcript'
    return bank


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--bank', required=True)
    ap.add_argument('--vtt', action='append', required=True)
    ap.add_argument('--out', required=True)
    ap.add_argument('--boards', help='recover-boards.py output dir (<id>.json); adds the lost boards')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    done = missing = 0
    kept_old = kept_new = 0
    for f in sorted(os.listdir(a.bank)):
        if not f.endswith('.json'):
            continue
        vid = f[:-5]
        vtt = next((os.path.join(d, vid + '.en.vtt') for d in a.vtt if os.path.exists(os.path.join(d, vid + '.en.vtt'))), None)
        if not vtt:
            missing += 1
            continue
        bank = json.load(open(os.path.join(a.bank, f)))
        if not bank.get('moves'):
            continue
        kept_old += sum(len((m.get('said') or '').split()) for m in bank['moves'])
        if a.boards and os.path.exists(os.path.join(a.boards, f)):
            add_recovered(bank, json.load(open(os.path.join(a.boards, f))))
        words = timed_words(vtt)
        rebuild(bank, words)
        kept_new += len(words)
        json.dump(bank, open(os.path.join(a.out, f), 'w'), ensure_ascii=False)
        done += 1
    print(f'rebuilt {done} videos, {missing} without a transcript; words {kept_old} -> {kept_new}')


if __name__ == '__main__':
    main()
