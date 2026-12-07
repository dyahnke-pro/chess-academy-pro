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
        words = timed_words(vtt)
        rebuild(bank, words)
        kept_new += len(words)
        json.dump(bank, open(os.path.join(a.out, f), 'w'), ensure_ascii=False)
        done += 1
    print(f'rebuilt {done} videos, {missing} without a transcript; words {kept_old} -> {kept_new}')


if __name__ == '__main__':
    main()
