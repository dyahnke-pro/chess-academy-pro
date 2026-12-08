#!/usr/bin/env python3
"""Every game of the streaming SESSION a video shows, not only the one recover-boards matched.

The picker (screen-track.py pick) may only pick boards that exist. A video often shows two or
three of his live games, but recover-boards matched only the games the tracker had seen, so
the other games were read as `other-game` and excluded as if they were database samples
(-FRuDd_oXz4: a second game at 23:00). His games of one session are consecutive on one account,
so the candidates are every game of the matched games' accounts that ended between two hours
before the first matched game began and three hours after the last one ended. A video with no
matched game gets its session from the upload date (`--date YYYY-MM-DD`): every game of every
account that day and the next.

  session-games.py <bank-boards dir> <out dir> <video>... [--date VIDEO=YYYY-MM-DD ...]

Writes <out dir>/<video>.json in the bank-boards shape ({games:[{gameId, account, moves:[{ply,
fen, san}]}]}); the matched games first, then the session's others (`match: 'session'`).
Reads the chess.com cache that recover-boards.py fetch wrote (/tmp/chesscom-cache).
"""
import sys, os, json, glob, pickle, datetime, importlib.util
import chess

here = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('rb', os.path.join(here, 'recover-boards.py'))
rb = importlib.util.module_from_spec(spec); spec.loader.exec_module(rb)

BEFORE, AFTER = 2 * 3600, 3 * 3600


def start_ts(g):
    try:
        d = datetime.datetime.strptime((g.get('date') or '') + ' ' + (g.get('startTime') or '00:00:00'),
                                       '%Y.%m.%d %H:%M:%S')
        return d.replace(tzinfo=datetime.timezone.utc).timestamp()
    except ValueError:
        return None


def all_games(months=None):
    """Every parsed game, only from the (account, YYYY-MM) archives asked for (parsing a whole
    account's history takes half an hour; a session needs a month or two)."""
    out = {}
    for path in sorted(glob.glob(os.path.join(rb.CACHE, '*__*-*.json'))):
        acct, ym = os.path.basename(path)[:-5].split('__')
        if months is not None and (acct, ym) not in months:
            continue
        for g in pickle.load(open(rb.parse_archive(path), 'rb')):
            out.setdefault(g['gameId'], g)
    return out


def months_for(base, date):
    """The (account, YYYY-MM) archives a video's session can sit in: the matched games' months
    (and the next, a session can cross midnight UTC), or every account around the date."""
    out = set()
    days = []
    for g in base.get('games') or []:
        if g.get('date') and g.get('account'):
            days.append((g['account'], datetime.datetime.strptime(g['date'], '%Y.%m.%d')))
    if not days and date:
        d = datetime.datetime.strptime(date, '%Y-%m-%d')
        days = [(a, d) for a in rb.ACCOUNTS]
    for acct, d in days:
        for dd in (d - datetime.timedelta(days=1), d, d + datetime.timedelta(days=1)):
            out.add((acct.lower(), dd.strftime('%Y-%m')))
    return out


def moves_of(g):
    b = chess.Board(); mv = [{'ply': 0, 'fen': b.fen()}]
    for i, (san, uci) in enumerate(zip(g['sans'], g['ucis'])):
        b.push_uci(uci); mv.append({'ply': i + 1, 'fen': b.fen(), 'san': san})
    return mv


def main(argv):
    bb_dir, out_dir = argv[0], argv[1]
    vids = [a for a in argv[2:] if not a.startswith('--') and '=' not in a]
    dates = dict(a.split('=') for a in argv[2:] if '=' in a)
    os.makedirs(out_dir, exist_ok=True)
    bases = {}
    for v in vids:
        p = os.path.join(bb_dir, v + '.json')
        bases[v] = json.load(open(p)) if os.path.exists(p) else {'videoId': v, 'games': []}
    months = set()
    for v in vids:
        months |= months_for(bases[v], dates.get(v))
    games = all_games(months)
    print(len(games), 'games from', len(months), 'archives', flush=True)
    for v in vids:
        base = bases[v]
        mine = [g for g in base.get('games') or [] if g.get('gameId') in games]
        if mine:
            accts = {games[g['gameId']]['account'] for g in mine}
            lo = min(start_ts(games[g['gameId']]) or 1e12 for g in mine) - BEFORE
            hi = max(games[g['gameId']].get('endTime') or 0 for g in mine) + AFTER
        elif v in dates:
            accts = set(rb.ACCOUNTS)
            d0 = datetime.datetime.strptime(dates[v], '%Y-%m-%d').replace(tzinfo=datetime.timezone.utc).timestamp()
            lo, hi = d0 - 86400, d0 + 86400
        else:
            print(v, 'no matched game and no date: skipped'); continue
        have = {g.get('gameId') for g in base.get('games') or []}
        extra = []
        for gid, g in games.items():
            if gid in have or g['account'] not in accts:
                continue
            end = g.get('endTime') or 0
            if lo <= end <= hi:
                extra.append({'gameId': gid, 'url': g.get('url'), 'account': g['account'], 'match': 'session',
                              'white': g.get('white'), 'black': g.get('black'), 'date': g.get('date'),
                              'startTime': g.get('startTime'), 'plies': len(g['sans']), 'moves': moves_of(g)})
        base['games'] = (base.get('games') or []) + sorted(extra, key=lambda x: (x['date'] or '', x['startTime'] or ''))
        base['sessionWindow'] = [lo, hi]
        json.dump(base, open(os.path.join(out_dir, v + '.json'), 'w'))
        print(v, len(have), 'matched +', len(extra), 'session games', sorted(accts))


if __name__ == '__main__':
    main(sys.argv[1:])
