#!/usr/bin/env python3
"""THE APP'S DEPTH, PER SURFACE (danya-depth, 2026-12-17; David 2026-12-16:
"the test walks must read exactly what the app reads, per surface").

The bench reads (reads.jsonl / reads-extra.jsonl) are mostly depth 12, with some
boards re-read at 18/20 for BOTH surfaces. The app reads Learn at
COACH_TURN_DEPTH (14) on every move, Review at REVIEW_READ_DEPTH (16) on every
position, plus one COST_REASON_DEPTH (20) read of the boards of a move that cost
a pawn or more (src/services/engineConstants.ts). This makes those reads for
every board a bench already holds, in the bench's own line shape:

  reads  <depth> <out>   every board in reads.jsonl + reads-extra.jsonl, MultiPV
                         max(5, the existing line count) -> <out>
  tries  <depth> <out>   every board in try-reads*.jsonl: `fan` = every legal
                         move at <depth>; `wide` (depth 10 in the app's weighing
                         and in the bench) is carried over from the existing row
  costplan               from reads-review.jsonl: each game move (clocks.json)
                         costing >= 100cp against the best line -> the board
                         before and after, written to cost-boards.json
  cost   <out>           depth 20 on cost-boards.json -> <out>

SHARD=i/n splits the boards; each shard writes <out>.s<i> (resumable: a board
already there or in <out> is skipped); `merge <out>` folds the shards into <out>.
BENCH = the bench dir. Engine: /usr/games/stockfish, 1 thread, 64 MB hash.
"""
import json, os, sys, glob, time, chess, chess.engine

BENCH = os.environ['BENCH']
key = lambda f: ' '.join(f.split()[:4])
SHARD = os.environ.get('SHARD', '0/1')
SI, SN = (int(x) for x in SHARD.split('/'))


def rows(*names):
    for n in names:
        p = os.path.join(BENCH, n)
        if not os.path.exists(p):
            continue
        for l in open(p):
            if l.strip():
                try: yield json.loads(l)
                except Exception: pass


def done_keys(out):
    s = set()
    for p in [os.path.join(BENCH, out)] + glob.glob(os.path.join(BENCH, out + '.s*')):
        if os.path.exists(p):
            for l in open(p):
                try: s.add(key(json.loads(l)['fen']))
                except Exception: pass
    return s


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


def run(jobs, out, fn, tag):
    done = done_keys(out)
    mine = [j for n, j in enumerate(jobs) if n % SN == SI and key(j[0]) not in done]
    eng = engine()
    t0 = time.time()
    with open(os.path.join(BENCH, f'{out}.s{SI}'), 'a') as f:
        for n, (fen, extra) in enumerate(mine):
            b = chess.Board(fen)
            if b.is_game_over():
                continue
            f.write(json.dumps(fn(eng, b, fen, extra)) + '\n'); f.flush()
            if n % 50 == 0:
                print(f'{tag} {os.path.basename(BENCH)} {out} shard {SHARD}: {n + 1}/{len(mine)} ({time.time() - t0:.0f}s)', flush=True)
    eng.quit()
    print(f'{tag} {os.path.basename(BENCH)} {out} shard {SHARD}: done {len(mine)}', flush=True)


def do_reads(depth, out):
    seen, jobs = set(), []
    for r in rows('reads.jsonl', 'reads-extra.jsonl'):
        k = key(r['fen'])
        n = max(5, len(r.get('lines') or []))
        if k in seen:
            continue
        seen.add(k); jobs.append((r['fen'], n))
    run(jobs, out, lambda eng, b, fen, n: {'fen': fen, 'depth': depth, 'lines': lines(eng, b, depth, n)}, 'reads')


def do_tries(depth, out):
    by = {}
    for r in rows('try-reads.jsonl', 'try-reads-extra.jsonl'):
        by[key(r['fen'])] = r  # the later row wins, as in the loader
    jobs = [(r['fen'], r.get('wide') or []) for r in by.values()]

    def fn(eng, b, fen, wide):
        k = b.legal_moves.count()
        if not wide:
            wide = lines(eng, b, 10, k)
        return {'fen': fen, 'wide': wide, 'fan': lines(eng, b, depth, k)}
    run(jobs, out, fn, 'tries')


def mover_cp(line, white_to_move):
    if line.get('mate') is not None:
        m = line['mate']
        v = 100000 - abs(m) if m > 0 else -100000 + abs(m)
    else:
        v = line['cp']
    return v if white_to_move else -v


def do_costplan():
    R = {}
    for r in rows('reads-review.jsonl'):
        R[key(r['fen'])] = r['lines']
    clocks = json.load(open(os.path.join(BENCH, 'clocks.json')))
    boards, costly = [], 0
    for v, games in clocks.items():
        for g in games:
            ms = g['moves']
            for k in range(len(ms) - 1):
                fen, san = ms[k]['fen'], ms[k + 1]['san']
                if not san:
                    continue
                b = chess.Board(fen)
                try: m = b.parse_san(san)
                except Exception: continue
                before = R.get(key(fen))
                if not before:
                    continue
                w = b.turn == chess.WHITE
                best = mover_cp(before[0], w)
                played = next((l for l in before if l['uci'] and l['uci'][0] == m.uci()), None)
                if played is not None:
                    got = mover_cp(played, w)
                else:
                    a = b.copy(); a.push(m)
                    after = R.get(key(a.fen()))
                    if not after:
                        if a.is_checkmate(): got = 100000
                        else: continue
                    else:
                        got = mover_cp(after[0], w)
                if best - got >= 100:
                    costly += 1
                    a = b.copy(); a.push(m)
                    boards += [fen, a.fen()]
    boards = sorted(set(boards))
    json.dump(boards, open(os.path.join(BENCH, 'cost-boards.json'), 'w'))
    print(f'costplan {os.path.basename(BENCH)}: {costly} costly moves, {len(boards)} boards', flush=True)


def do_cost(out):
    boards = json.load(open(os.path.join(BENCH, 'cost-boards.json')))
    run([(f, 5) for f in boards], out, lambda eng, b, fen, n: {'fen': fen, 'depth': 20, 'lines': lines(eng, b, 20, n)}, 'cost')


def merge(out):
    got = {}
    p = os.path.join(BENCH, out)
    for q in ([p] if os.path.exists(p) else []) + sorted(glob.glob(p + '.s*')):
        for l in open(q):
            try: r = json.loads(l); got[key(r['fen'])] = l.rstrip('\n')
            except Exception: pass
    with open(p, 'w') as f:
        for l in got.values():
            f.write(l + '\n')
    for q in glob.glob(p + '.s*'):
        os.remove(q)
    print(f'merge {os.path.basename(BENCH)} {out}: {len(got)} boards', flush=True)


if __name__ == '__main__':
    c = sys.argv[1]
    if c == 'reads': do_reads(int(sys.argv[2]), sys.argv[3])
    elif c == 'tries': do_tries(int(sys.argv[2]), sys.argv[3])
    elif c == 'costplan': do_costplan()
    elif c == 'cost': do_cost(sys.argv[2])
    elif c == 'merge': merge(sys.argv[2])
