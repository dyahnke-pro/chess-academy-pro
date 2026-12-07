#!/usr/bin/env python3
"""Recover the boards the Danya video bank lost.

The bank (/tmp/bank/data/video-narration/<id>.json) read the board off the video's
pixels; when tracking was lost the boards stop. This script finds the real game on
chess.com for each video, writes the full game (every FEN, python-chess validated) and
estimates a video time for every ply past the bank's last tracked ply from the game's
[%clk] clock, fitted against the tracked plies.

  python3 -I scripts/danya-table/recover-boards.py fetch [--accounts a,b]
        chess.com archives -> /tmp/chesscom-cache (resumable, >=1.1 s between calls)
  python3 -I scripts/danya-table/recover-boards.py match [--hints <csv dir>]
        -> /tmp/bank-boards/<id>.json + /tmp/bank-boards/_report.json

How a game is matched to a video:
  * every bank moment's position (pieces + side to move) is looked up in every game of
    the accounts; a game is ACCEPTED for a video when >=2 of the video's moments land on
    positions that occur in at most 3 games of the whole corpus (a shared opening
    position proves nothing), or when a hint names it and >=1 moment agrees;
  * --hints: a third-party video->game map (CSV rows "youtube url?t=<start>,chess.com
    game url"). A hint is never trusted alone: a hinted game the bank never tracked is
    written as `hintOnly` with how many of the bank's moments sit on its positions, so a
    reader can see what it rests on. Every game itself comes from the chess.com API.
  * a video none of whose moments leave the opening and no hint names: `noGame`
    (theory explanation / OTB / another site); otherwise `unmatched`.

Timing (per game): first sighting of each game ply in the video, monotone in time. Live
play never runs ahead of the clock (edits only cut), so a jump of more than a minute past
the clock ends the live part (later sightings are his review). From the last live
sighting, video t advances at the Theil-Sen slope of video time on elapsed game time
(both clocks, increments included), clamped to [0.3, 1]; fewer than 3 live points: slope
1. Hint-only games: t = hint start + elapsed. Every fit carries a simulated-loss check
(`horizon`: tracking cut at half, later tracked plies predicted).

Data never enters the repo. Raw captions are only read for the spot check.
"""
import argparse, csv, glob, io, json, os, pickle, re, statistics, time, urllib.request
from multiprocessing import Pool
import chess, chess.pgn

CACHE = '/tmp/chesscom-cache'
PARSED = os.path.join(CACHE, 'parsed')
BANK = '/tmp/bank/data/video-narration'
OUT = '/tmp/bank-boards'
CAPTION_DIRS = [('/tmp/orig', '.en-orig.vtt'), ('/tmp/orig-spot', '.en.vtt')]
UA = 'chess-research-script/1.0 (offline position matching)'
ACCOUNTS = ['senseidanya', 'senseidanya2', 'senseidanya3', 'danyaspeedrun', 'ohmylands',
            'frankfurtairport', 'hebeccararis', 'danielnaroditsky']
MIN_INTERVAL = 1.1
UNIQUE = 3          # a position in <= this many games of the corpus is evidence
MAIN = 'danielnaroditsky'   # his own account; every other in ACCOUNTS is a speedrun account
_last = [0.0]


def get(url):
    wait = MIN_INTERVAL - (time.time() - _last[0])
    if wait > 0:
        time.sleep(wait)
    _last[0] = time.time()
    req = urllib.request.Request(url, headers={'User-Agent': UA})
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode())
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                return None
            time.sleep((30 if e.code == 429 else 5) * (attempt + 1))
        except Exception:
            time.sleep(5 * (attempt + 1))
    raise RuntimeError('failed ' + url)


def fetch(accounts):
    os.makedirs(CACHE, exist_ok=True)
    for u in accounts:
        u = u.lower()
        idx = os.path.join(CACHE, f'{u}__archives.json')
        if os.path.exists(idx):
            arch = json.load(open(idx))
        else:
            arch = get(f'https://api.chess.com/pub/player/{u}/games/archives') or {'archives': []}
            json.dump(arch, open(idx, 'w'))
        urls = arch.get('archives', [])
        print(f'[fetch] {u}: {len(urls)} archives', flush=True)
        for url in urls:
            ym = '-'.join(url.rstrip('/').split('/')[-2:])
            path = os.path.join(CACHE, f'{u}__{ym}.json')
            if os.path.exists(path):
                continue
            d = get(url)
            tmp = path + '.tmp'
            json.dump(d or {'games': []}, open(tmp, 'w'))
            os.replace(tmp, path)
            print(f'[fetch] {u} {ym}: {len((d or {}).get("games", []))} games', flush=True)


# ---------------------------------------------------------------- parsing (cached)

def key_of(fen):
    p = fen.split()
    return p[0] + ' ' + p[1]


def clock_of(comment):
    m = re.search(r'\[%clk (\d+):(\d+):(\d+(?:\.\d+)?)\]', comment or '')
    return None if not m else int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))


def parse_game(g):
    pgn = g.get('pgn')
    if not pgn or g.get('rules', 'chess') != 'chess':
        return None
    game = chess.pgn.read_game(io.StringIO(pgn))
    if game is None or game.headers.get('SetUp') == '1':
        return None
    board = game.board()
    sans, ucis, clocks, keys = [], [], [], [key_of(board.fen())]
    for node in game.mainline():
        mv = node.move
        if mv not in board.legal_moves:
            return None
        sans.append(board.san(mv))
        ucis.append(mv.uci())
        board.push(mv)
        keys.append(key_of(board.fen()))
        clocks.append(clock_of(' '.join(getattr(node, 'comments', None) or [getattr(node, 'comment', '')])))
    tc = g.get('time_control', '')
    inc, base = 0.0, None
    try:
        if '/' not in tc:
            base = float(tc.split('+')[0])
            inc = float(tc.split('+')[1]) if '+' in tc else 0.0
    except ValueError:
        pass
    elapsed = None
    if base is not None and clocks and all(c is not None for c in clocks):
        elapsed, prev = [0.0], {0: base, 1: base}
        for i, c in enumerate(clocks):
            spent = max(0.0, prev[i % 2] - c + inc)
            prev[i % 2] = c
            elapsed.append(elapsed[-1] + spent)
    h = game.headers
    return {
        'url': g.get('url'), 'white': h.get('White'), 'black': h.get('Black'),
        'result': h.get('Result'), 'date': h.get('UTCDate') or h.get('Date'),
        'startTime': h.get('StartTime'), 'endTime': g.get('end_time'),
        'timeControl': tc, 'eco': (h.get('ECOUrl') or '').split('/')[-1] or h.get('ECO'),
        'sans': sans, 'ucis': ucis, 'clocks': clocks, 'elapsed': elapsed, 'keys': keys,
    }


def parse_archive(path):
    os.makedirs(PARSED, exist_ok=True)
    out = os.path.join(PARSED, os.path.basename(path) + '.pkl')
    if os.path.exists(out) and os.path.getmtime(out) >= os.path.getmtime(path):
        return out
    acct = os.path.basename(path).split('__')[0]
    games = []
    for g in json.load(open(path)).get('games', []):
        gid = (g.get('url') or '').rstrip('/').split('/')[-1]
        try:
            pg = parse_game(g)
        except Exception:
            pg = None
        if pg and gid:
            pg['account'], pg['gameId'] = acct, gid
            games.append(pg)
    tmp = out + '.tmp'
    pickle.dump(games, open(tmp, 'wb'))
    os.replace(tmp, out)
    return out


def load_games(bank_keys, want_ids):
    """Games touching a bank position (+ any wanted id), and the index restricted to the bank."""
    paths = sorted(glob.glob(os.path.join(CACHE, '*__*-*.json')))
    with Pool(max(1, os.cpu_count() or 1)) as pool:
        pkls = pool.map(parse_archive, paths, chunksize=1)
    games, index, total = {}, {}, 0
    for pkl in pkls:
        for g in pickle.load(open(pkl, 'rb')):
            total += 1
            if g['gameId'] in games:
                continue
            hits = [(ply, k) for ply, k in enumerate(g['keys']) if k in bank_keys]
            if not hits and g['gameId'] not in want_ids:
                continue
            games[g['gameId']] = g
            for ply, k in hits:
                index.setdefault(k, []).append((g['gameId'], ply))
    return games, index, total


def load_hints(d):
    hints = {}
    if not d:
        return hints
    for path in glob.glob(os.path.join(d, '*.csv')):
        for row in csv.reader(open(path)):
            if len(row) < 2 or 'youtu' not in row[0]:
                continue
            vid = re.search(r'youtu\.be/([A-Za-z0-9_-]{11})', row[0])
            gid = re.search(r'/game/live/(\d+)', row[1])
            t = re.search(r'[?&]t=(\d+)', row[0])
            if vid and gid:
                hints.setdefault(vid.group(1), {})[gid.group(1)] = int(t.group(1)) if t else None
    return hints


# ---------------------------------------------------------------- per-video matching

def match_video(v, games, index, hinted):
    moves = v['moves']
    hits, strong, anyhit = [], {}, {}
    for m in moves:
        cand = index.get(key_of(m['fen']), [])
        ngames = len({g for g, _ in cand})
        h = {}
        for gid, ply in cand:
            if gid not in h or abs(ply - m['ply']) < abs(h[gid] - m['ply']):
                h[gid] = ply
        hits.append(h)
        for gid in h:
            anyhit[gid] = anyhit.get(gid, 0) + 1
            if ngames <= UNIQUE:
                strong[gid] = strong.get(gid, 0) + 1
    accepted = {g for g, n in strong.items() if n >= 2} | {g for g in hinted if anyhit.get(g, 0) >= 1}
    # His main account has ~140k blitz games, so a theory position the bank shows in a
    # speedrun video is often also in one or two of them: on the 2026-12-07 run 101
    # main-account "matches" landed in speedrun videos beside the real speedrun game.
    # A video played on a speedrun account (a hint, or a speedrun-account game the bank
    # proves) takes no main-account game; a main-account-only video needs 3 strong hits.
    speedrun = bool(hinted) or any(games[g]['account'] != MAIN for g in accepted)
    accepted = {g for g in accepted
                if games[g]['account'] != MAIN or (not speedrun and strong.get(g, 0) >= 3)}
    def assign(acc):
        order = sorted(acc, key=lambda g: (-strong.get(g, 0), -anyhit.get(g, 0)))
        chosen = {}
        for i, h in enumerate(hits):
            for g in order:
                if g in h:
                    chosen.setdefault(g, []).append(i)
                    break
        return chosen

    chosen = assign(accepted)
    rejected = {}
    for g, mine in chosen.items():
        first, pts = first_sightings(v, mine, hits, g)
        fit = fit_quality([(games[g]['elapsed'][p], t) for p, t in pts]) if games[g]['elapsed'] else None
        err = fit['slope1MedianErr'] if fit else None
        # A main-account game in a main-account video (blitz matches, Titled Tuesday,
        # lessons) is real when the bank tracks it far (>=8 near-unique positions past
        # ply 20) or when the video keeps pace with its clock (<=10 s); his blitz games
        # that merely share a theory line with an analysis do neither.
        if games[g]['account'] == MAIN and not (
                (strong.get(g, 0) >= 8 and max(first) >= 20) or (fit and fit['n'] >= 4 and err <= 10)):
            rejected[g] = 'main-account-weak'
    accepted -= set(rejected)
    chosen = assign(accepted)
    # a weakly proven, unhinted game whose moments sit inside a better-proven game's time
    # span is that game's analysis passing through a shared position, not a game played
    spans = {g: (min(v['moves'][i]['t'] for i in m), max(v['moves'][i]['t'] for i in m))
             for g, m in chosen.items()}
    for g, (a, b) in spans.items():
        if g in hinted or strong.get(g, 0) >= 4:
            continue
        for o, (c, d) in spans.items():
            if o != g and strong.get(o, 0) > strong.get(g, 0) and min(b, d) - max(a, c) >= 0.5 * (b - a):
                rejected[g] = 'inside-' + o
                break
    accepted -= set(rejected)
    chosen = assign(accepted)
    return chosen, hits, strong, anyhit, rejected


def first_sightings(v, mine, hits, gid):
    first = {}
    for i in sorted(mine, key=lambda i: v['moves'][i]['t']):
        first.setdefault(hits[i][gid], v['moves'][i]['t'])
    pts, last_t = [], -1
    for ply in sorted(first):
        if first[ply] >= last_t:
            pts.append((ply, first[ply]))
            last_t = first[ply]
    return first, pts


def med(xs):
    return statistics.median(xs) if xs else None


def slope_of(points):
    """Theil-Sen slope of video time on game time, clamped to [0.3, 1]: edits cut the
    video (slope < 1); live play never runs faster than the clock."""
    sl = [(t2 - t1) / (e2 - e1) for i, (e1, t1) in enumerate(points) for e2, t2 in points[i + 1:]
          if e2 - e1 > 5]
    return min(1.0, max(0.3, med(sl))) if sl else 1.0


def predict(points, e):
    """Video time at game time e, past the tracked points: anchored on the last tracked
    ply, advancing at the fitted slope. Measured on the bank (tracking cut at half, every
    later tracked ply predicted, 374 games): median error 1.0 s within 60 s of game time,
    2.5 s at 1-3 min, 5.4 s at 3-7 min, 24 s beyond, against 1.3 / 3.0 / 7.4 / 48 s for a
    slope-1 offset."""
    e0, t0 = points[-1]
    return t0 + slope_of(points) * (e - e0)


def fit_quality(points):
    """points: [(elapsed, t)] in ply order -> slope, in-sample and simulated-loss errors (s)."""
    if len(points) < 3:
        return None
    r = {'n': len(points), 'slope': round(slope_of(points), 3), 'anchor': list(points[-1])}
    og = med([t - e for e, t in points])
    r['slope1MedianErr'] = round(med([abs(og + e - t) for e, t in points]), 2)
    if len(points) >= 8:
        loo = [abs(predict(points[:k], points[k][0]) - points[k][1]) for k in range(5, len(points))]
        r['nextPlyErr'] = round(med(loo), 2)
        # simulated tracking loss halfway: [game seconds past the cut, error]
        h = len(points) // 2
        r['horizon'] = [[round(e - points[h - 1][0]), round(abs(predict(points[:h], e) - t), 1)]
                        for e, t in points[h:]]
    return r


# ---------------------------------------------------------------- spot check (captions)

def caption_cues(vid):
    for d, ext in CAPTION_DIRS:
        path = os.path.join(d, vid + ext)
        if os.path.exists(path):
            break
    else:
        return []
    cues, t = [], None
    for line in open(path, encoding='utf-8', errors='ignore'):
        m = re.match(r'(\d+):(\d+):(\d+\.\d+) -->', line)
        if m:
            t = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3))
            continue
        line = re.sub(r'<[^>]+>', '', line).strip()
        if t is not None and line and '-->' not in line:
            if not cues or cues[-1][1] != line.lower():
                cues.append((t, line.lower()))
    return cues


PIECE_WORD = {'N': r'(?:knight|night)', 'B': 'bishop', 'R': 'rook', 'Q': 'queen', 'K': 'king'}


def spoken_forms(san):
    s = san.rstrip('+#')
    if s.startswith('O-O'):
        return [r'castl']
    sq = re.findall(r'[a-h][1-8]', s)
    if not sq:
        return []
    f, r = sq[-1]
    if s[0] in PIECE_WORD:
        return [PIECE_WORD[s[0]] + r'\w*\s(?:\w+\s){0,2}' + rf'{f}\s?{r}\b']
    return [rf'\b{f}\s?{r}\b']


def spot_check(cues, sans, times, from_ply, window=30):
    """Is each estimated move named in the captions within +-30 s of its estimate?"""
    if not cues or not times:
        return None
    rows, deltas = 0, []
    for ply in sorted(times):
        if ply <= from_ply:
            continue
        forms = spoken_forms(sans[ply - 1])
        if not forms:
            continue
        rows += 1
        best = None
        for ct, text in cues:
            d = ct - times[ply]
            if abs(d) <= window and any(re.search(f, text) for f in forms):
                if best is None or abs(d) < abs(best):
                    best = d
        if best is not None:
            deltas.append(best)
    return {'checked': rows, 'saidWithin30s': len(deltas),
            'medianDelta': round(med(deltas), 1) if deltas else None,
            'medianAbsDelta': round(med([abs(d) for d in deltas]), 1) if deltas else None}


# ---------------------------------------------------------------- main

def game_out(g, first, times, kind, extra):
    plies, board = [], chess.Board()
    for ply in range(len(g['sans']) + 1):
        if ply:
            board.push_uci(g['ucis'][ply - 1])
        row = {'ply': ply, 'fen': board.fen()}
        if ply:
            row.update(san=g['sans'][ply - 1], uci=g['ucis'][ply - 1], clock=g['clocks'][ply - 1])
            if g['elapsed']:
                row['elapsed'] = round(g['elapsed'][ply], 1)
        if ply in first:
            row['tTracked'] = first[ply]
        if ply in times:
            row['tEstimated'] = times[ply]
        plies.append(row)
    d = {'gameId': g['gameId'], 'url': g['url'], 'account': g['account'], 'match': kind,
         'white': g['white'], 'black': g['black'], 'result': g['result'], 'date': g['date'],
         'startTime': g['startTime'], 'timeControl': g['timeControl'], 'eco': g['eco'],
         'plies': len(g['sans'])}
    d.update(extra)
    d['moves'] = plies
    return d


REPORT_KEYS = ('gameId', 'account', 'match', 'moments', 'strongMoments', 'bankMomentsAgreeing',
               'lastTrackedPly', 'liveTrackedPly', 'estimatedPlies', 'plies', 'recoveredPlies', 'hinted', 'hintStartT', 'fit', 'spotCheck')


def match(hint_dir):
    os.makedirs(OUT, exist_ok=True)
    bank = {}
    for path in sorted(glob.glob(os.path.join(BANK, '*.json'))):
        v = json.load(open(path))
        bank[v['videoId']] = v
    hints = load_hints(hint_dir)
    want = {g for h in hints.values() for g in h}
    bank_keys = {key_of(m['fen']) for v in bank.values() for m in v.get('moves', [])}
    t0 = time.time()
    games, index, total = load_games(bank_keys, want)
    print(f'[match] {total} games parsed, {len(games)} kept, {len(index)} bank positions indexed '
          f'({time.time() - t0:.0f}s)', flush=True)
    report = {'videos': {}}
    for vid, v in bank.items():
        moves = v.get('moves', [])
        hinted = {g: t for g, t in hints.get(vid, {}).items() if g in games}
        if not moves:
            report['videos'][vid] = {'status': 'empty'}
            continue
        chosen, hits, strong, anyhit, rejected = match_video(v, games, index, set(hinted))
        out_games = []
        for gid, mine in chosen.items():
            g = games[gid]
            first, pts = first_sightings(v, mine, hits, gid)
            last_tracked = max(first)
            epts = [(g['elapsed'][p], t) for p, t in pts] if g['elapsed'] else []
            live_ply = last_tracked
            # Live play never runs ahead of the clock (edits only cut). A jump of more
            # than a minute beyond the clock means the later sightings are his review:
            # the live part ends there, and times are estimated from there on.
            for k in range(1, len(epts)):
                if epts[k][1] - epts[k - 1][1] > epts[k][0] - epts[k - 1][0] + 60:
                    live_ply = pts[k - 1][0]
                    epts = epts[:k]
                    break
            fit = fit_quality(epts) if epts else None
            times, basis = {}, None
            if g['elapsed'] and epts:
                # with fewer than 3 live points the slope is 1 from the last live point
                basis = 'slope' if fit else 'anchor'
                floor = epts[-1][1]
                times = {ply: round(max(predict(epts, g['elapsed'][ply]), floor), 1)
                         for ply in range(live_ply + 1, len(g['sans']) + 1)}
            if fit and hinted.get(gid) is not None:
                fit['hintStartMinusFitted'] = round(hinted[gid] - med([t - e for e, t in epts]), 1)
            out_games.append(game_out(g, first, times, 'bank', {
                'moments': len(mine), 'strongMoments': strong.get(gid, 0),
                'firstTrackedT': min(first.values()), 'lastTrackedPly': last_tracked, 'liveTrackedPly': live_ply,
                'recoveredPlies': len(g['sans']) - last_tracked, 'estimatedPlies': len(times), 'hinted': gid in hinted,
                'hintStartT': hinted.get(gid), 'fit': fit, 'fitBasis': basis,
                'spotCheck': spot_check(caption_cues(vid), g['sans'], times, live_ply)}))
        for gid, hint_t in hinted.items():
            if gid in chosen:
                continue
            g = games[gid]
            agree = sum(1 for m in moves if m['ply'] <= len(g['sans'])
                        and g['keys'][m['ply']] == key_of(m['fen']))
            times = {}
            if g['elapsed'] and hint_t is not None:
                times = {ply: round(hint_t + g['elapsed'][ply], 1) for ply in range(1, len(g['sans']) + 1)}
            out_games.append(game_out(g, {}, times, 'hintOnly', {
                'moments': 0, 'bankMomentsAgreeing': agree, 'lastTrackedPly': 0,
                'recoveredPlies': len(g['sans']), 'hinted': True, 'hintStartT': hint_t,
                'fit': None, 'fitBasis': 'hintStart' if times else None,
                'spotCheck': spot_check(caption_cues(vid), g['sans'], times, 0)}))
        out_games.sort(key=lambda d: d['firstTrackedT'] if d.get('firstTrackedT') is not None
                       else (d.get('hintStartT') or 0))
        maxply = max(m['ply'] for m in moves)
        if out_games:
            status = 'matched' if any(d['match'] == 'bank' for d in out_games) else 'hintOnly'
        else:
            status = 'noGame' if maxply < 12 else 'unmatched'
        assigned = sum(d['moments'] for d in out_games)
        path = os.path.join(OUT, f'{vid}.json')
        if out_games:
            json.dump({'videoId': vid, 'title': v.get('title'), 'games': out_games,
                       'unassignedMoments': len(moves) - assigned}, open(path, 'w'))
        elif os.path.exists(path):
            os.remove(path)
        report['videos'][vid] = {
            'status': status, 'title': v.get('title'), 'moments': len(moves), 'maxPly': maxply,
            'unassignedMoments': len(moves) - assigned, 'rejected': rejected,
            'games': [{k: d.get(k) for k in REPORT_KEYS} for d in out_games],
        }
    st = [r['status'] for r in report['videos'].values()]
    report['totals'] = {s: st.count(s) for s in sorted(set(st))}
    json.dump(report, open(os.path.join(OUT, '_report.json'), 'w'), indent=1)
    print(json.dumps(report['totals']), flush=True)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('cmd', choices=['fetch', 'match'])
    ap.add_argument('--accounts', default=','.join(ACCOUNTS))
    ap.add_argument('--hints', default=None)
    a = ap.parse_args()
    if a.cmd == 'fetch':
        fetch([x for x in a.accounts.split(',') if x])
    else:
        match(a.hints)
