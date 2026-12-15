#!/usr/bin/env python3
"""EXTRA ENGINE READS for the r7 bench (Builder b19, round 2, 2026-12-09).

The live app has the engine: every board a computer needs read is read there
on demand (an engine call where the surface makes it — `engineComputers`,
`gameAnalysisService.weighedReads`, the lesson generator). The bench must hold
the same reads, or a computer that is right in the app looks blind here. This
script makes them, in the bench's own line shape.

  reads  — depth 12, MultiPV 5, `{fen, depth, lines:[{uci, cp, mate}]}` (White's
           cp), appended to reads-extra.jsonl (the shape of reads.jsonl).
  tries  — the app's weighing read: `wide` = every legal move at depth 10, `fan`
           = every legal move at depth 12, appended to try-reads-extra.jsonl
           (the shape of try-reads.jsonl).

Which boards (`plan` mode, from the round's graded jobs and a work packet):
  - every pair's board before the move (tries: the moves a player weighs there);
  - every pair's board after the move (reads, when missing);
  - THE SWAPPED ORDER (`moveOrder`): the mover's follow-up played first instead of
    the move — the engine's follow-up (its line's second move) and the mover's
    next move in the video's own game — read with the opponent to move;
  - the try boards one level down (each weighed move played), for the inner
    reads `tryLines` walks.

  python3 -I scripts/danya-gold/extra-reads.py plan <jobs.json> <work.json> [ids...]
  python3 -I scripts/danya-gold/extra-reads.py reads <fens.json>
  python3 -I scripts/danya-gold/extra-reads.py tries <fens.json>
Resumable: a board already in the target file (or in reads.jsonl / try-reads.jsonl)
is skipped. BENCH (default /home/claude/wt-r1/data/danya-build-benchmark-r7).
"""
import json, os, sys, chess, chess.engine

BENCH = os.environ.get('BENCH', '/home/claude/wt-r1/data/danya-build-benchmark-r7')
key = lambda f: ' '.join(f.split()[:4])


def seen(*names):
    out = set()
    for n in names:
        p = os.path.join(BENCH, n)
        if not os.path.exists(p):
            continue
        for l in open(p):
            try: out.add(key(json.loads(l)['fen']))
            except Exception: pass
    return out


def engine():
    e = chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish')
    e.configure({'Threads': 1, 'Hash': 64})
    return e


def lines(eng, b, depth, multipv):
    out = []
    for i in eng.analyse(b, chess.engine.Limit(depth=depth), multipv=multipv):
        if 'pv' not in i or not i['pv']:
            continue
        s = i['score'].white()
        out.append({'uci': [m.uci() for m in i['pv'][:15]], 'cp': s.score(), 'mate': s.mate()})
    return out


def do_reads(fens):
    done = seen('reads.jsonl', 'reads-extra.jsonl')
    eng = engine()
    with open(os.path.join(BENCH, 'reads-extra.jsonl'), 'a') as f:
        for n, fen in enumerate(fens):
            if key(fen) in done: continue
            b = chess.Board(fen)
            if b.is_game_over(): continue
            f.write(json.dumps({'fen': fen, 'depth': 12, 'lines': lines(eng, b, 12, 5)}) + '\n'); f.flush()
            done.add(key(fen))
            print('reads', n + 1, '/', len(fens), flush=True)
    eng.quit()


def do_tries(fens):
    done = seen('try-reads.jsonl', 'try-reads-extra.jsonl')
    eng = engine()
    with open(os.path.join(BENCH, 'try-reads-extra.jsonl'), 'a') as f:
        for n, fen in enumerate(fens):
            # TRY_DEPTH=<n>: a DEEPER re-read of boards already read (a sharp line where depth 12
            # picks the wrong move); the later row wins in the loader.
            deep = int(os.environ.get('TRY_DEPTH', '0'))
            if key(fen) in done and not deep: continue
            b = chess.Board(fen)
            if b.is_game_over() or b.legal_moves.count() < 2: continue
            k = b.legal_moves.count()
            f.write(json.dumps({'fen': fen, 'wide': lines(eng, b, 10, k), 'fan': lines(eng, b, deep or 12, k)}) + '\n'); f.flush()
            done.add(key(fen))
            print('tries', n + 1, '/', len(fens), flush=True)
    eng.quit()


def load_reads():
    R = {}
    for n in ('reads.jsonl', 'reads-extra.jsonl'):
        p = os.path.join(BENCH, n)
        if not os.path.exists(p): continue
        for l in open(p):
            try:
                r = json.loads(l); R[key(r['fen'])] = r['lines']
            except Exception: pass
    return R


def game_next_own(clocks):
    """(video, board key, san) -> the mover's next move in the video's game."""
    out = {}
    for v, games in clocks.items():
        for g in games:
            ms = g['moves']
            for k in range(len(ms) - 3):
                if ms[k + 1]['san'] and ms[k + 3]['san']:
                    out[(v, key(ms[k]['fen']), ms[k + 1]['san'])] = ms[k + 3]['san']
    return out


def plan(jobs_path, work_path, only):
    jobs = {x['id']: x for x in json.load(open(jobs_path))}
    ids = only or [x['id'] for x in json.load(open(work_path))]
    clocks = json.load(open(os.path.join(BENCH, 'clocks.json')))
    nxt = game_next_own(clocks)
    R = load_reads()
    reads, tries = [], []
    for i in ids:
        v = i.split('#')[0]
        for fen, san in jobs[i]['pairs']:
            b = chess.Board(fen)
            try: m = b.parse_san(san)
            except Exception: continue
            tries.append(fen)
            a = b.copy(); a.push(m); reads.append(a.fen())
            # the swapped order: the engine's follow-up, and the game's next own move
            follow = []
            line = (R.get(key(a.fen())) or [{}])[0].get('uci') or []
            if len(line) >= 2: follow.append(chess.Move.from_uci(line[1]))
            g = nxt.get((v, key(fen), san))
            if g:
                try: follow.append(b.parse_san(g))
                except Exception: pass
            for y in follow:
                if y in b.legal_moves and y != m:
                    s = b.copy(); s.push(y); reads.append(s.fen())
    json.dump(sorted(set(reads)), open('/tmp/b19-reads.json', 'w'))
    json.dump(sorted(set(tries)), open('/tmp/b19-tries.json', 'w'))
    print(len(set(reads)), 'reads,', len(set(tries)), 'tries planned', flush=True)


if __name__ == '__main__':
    cmd = sys.argv[1]
    if cmd == 'plan': plan(sys.argv[2], sys.argv[3], sys.argv[4:])
    elif cmd == 'reads': do_reads(json.load(open(sys.argv[2])))
    elif cmd == 'tries': do_tries(json.load(open(sys.argv[2])))
