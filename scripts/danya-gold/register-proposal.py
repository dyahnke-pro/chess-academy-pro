"""Propose `register` (live | review | unknown) for gold ideas from their own board timing.

A game far (by chess.com id) from the video's played game is an old game he only shows.
Per game (boardKind=game, boardGame=id) the ideas are walked in time order. The game is
LIVE while its board advances; it ends at the last idea on its final ply before the board
first jumps back (he rewinds to review). Spans feed common.register_of (the rule the bank
uses: intro + in-game live, after a game ends review until the next game starts).
A game gives no span when it never gets past ply 10 on screen or its plies go backwards for
most of its run; its ideas are then placed by time against the other games' spans.
Output: audit-reports/danya-register-proposal.json. Never edits the gold."""
import json, glob, os, sys, collections
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'danya-table'))
from common import register_of  # noqa

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
BACK = 6        # plies back from the top that count as "he went back to review"
NEAR_END = 30
MIN_REACHED = 10  # a board that never leaves the opening cannot show an end
GAP = 600         # a long silence on the final ply = he came back to review it
SAME_SESSION = 5e7
COARSE = 60  # median seconds between moments above this: times too coarse to split a game's end  # chess.com ids this close to the video's main game were played in it   # an idea this close after a game's end is fuzzy -> unknown


def f(x):
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


def game_span(ideas, final_ply):
    ideas = sorted(ideas, key=lambda i: f(i['t']))
    plies = [int(i['boardPly']) for i in ideas]
    top = max(plies) if final_ply is None else final_ply
    reached = max(plies)
    # did the board advance? share of forward steps
    fwd = sum(1 for a, b in zip(plies, plies[1:]) if b >= a)
    if len(plies) > 4 and fwd / (len(plies) - 1) < 0.5:
        return None, 'review-only (board mostly goes back)'
    if reached < MIN_REACHED:
        return None, 'never past ply %d on screen (no end to read)' % reached
    first_top = next(k for k, p in enumerate(plies) if p == reached)
    end = f(ideas[first_top]['t'])
    for i in ideas[first_top + 1:]:
        if int(i['boardPly']) < reached - BACK or f(i['t']) - end > GAP:
            break
        end = f(i['t'])
    note = 'ends at ply %d of %s' % (reached, top if final_ply is not None else '?')
    if final_ply is not None and reached < final_ply - 4:
        note += ' (final plies never on screen: end may be late)'
    return [f(ideas[0]['t']), end], note


def propose(gold, clocks):
    v = gold['video']
    ideas = gold['ideas']
    finals = {g['gameId']: len(g['moves']) - 1 for g in clocks.get(v, [])}
    by = collections.defaultdict(list)
    for i in ideas:
        if i.get('boardKind') == 'game' and i.get('boardGame') and f(i.get('t')) is not None \
                and str(i.get('boardPly', '')).isdigit():
            by[i['boardGame']].append(i)
    spans, notes = [], {}
    anchor = next(iter(finals), None) or (max(by, key=lambda g: len(by[g])) if by else None)
    for g, L in by.items():
        if anchor and g.isdigit() and anchor.isdigit() and abs(int(g) - int(anchor)) > SAME_SESSION:
            notes[g] = 'review-only (game id far from the played game %s)' % anchor
            continue
        if len(L) < 2:
            notes[g] = 'too few ideas (%d)' % len(L)
            continue
        s, note = game_span(L, finals.get(g))
        notes[g] = note
        if s:
            spans.append(s)
    spans.sort()
    ts = sorted(set(f(i.get('t')) for i in ideas if f(i.get('t')) is not None))
    gaps = sorted(b - a for a, b in zip(ts, ts[1:]))
    coarse = bool(gaps) and gaps[len(gaps) // 2] > COARSE
    out, counts = {}, collections.Counter()
    for k, i in enumerate(ideas):
        t = f(i.get('t'))
        if t is None or not spans:
            r = 'unknown'
        else:
            r = register_of(t, spans)
            # fuzzy zone right after a game's end, on a board that is not clearly behind
            for s0, s1 in spans:
                if 0 < t - s1 <= NEAR_END and r == 'review':
                    bp = i.get('boardPly')
                    if not (str(bp).isdigit() and i.get('boardKind') == 'game'):
                        r = 'unknown'
        if coarse and r != 'unknown' and t is not None:
            # one moment spans a whole stretch of a bullet game: only talk strictly inside
            # a game (before its end moment) can be called live
            if not any(s0 - 1 <= t < s1 for s0, s1 in spans):
                r = 'unknown'
        out['%s#%d' % (v, k)] = r
        counts[r] += 1
    method = ('COARSE TIMES (one moment ~%.0f s): only talk inside a game before its end '
              'moment is live, the rest unknown; ' % gaps[len(gaps) // 2] if coarse else '') + 'idea board timing: per-game spans (board advancing to its last ply until the ' \
             'first rewind) through common.register_of; games: ' + \
             '; '.join('%s %s' % (g, n) for g, n in notes.items())
    return {'gameEndsAt': spans[0][1] if spans else None,
            'spans': spans, 'method': method,
            'counts': {x: counts.get(x, 0) for x in ('live', 'review', 'unknown')},
            'ideas': out}


def main():
    res = {}
    agree = collections.Counter()
    for fn in sorted(glob.glob(os.path.join(ROOT, 'data/danya-gold-r*/*.json'))):
        gold = json.load(open(fn))
        rnd = fn.split('danya-gold-')[1].split('/')[0]
        clocks = json.load(open(os.path.join(ROOT, 'data/danya-build-benchmark-%s/clocks.json' % rnd)))
        p = propose(gold, clocks)
        v = gold['video']
        if gold.get('gameEndsAt') is not None:
            a = n = 0
            for k, i in enumerate(gold['ideas']):
                have = i.get('register')
                if have:
                    n += 1
                    a += p['ideas']['%s#%d' % (v, k)] == have
            agree[v] = (a, n, gold['gameEndsAt'], p['gameEndsAt'])
            continue
        res[v] = p
    json.dump(res, open(os.path.join(ROOT, 'audit-reports/danya-register-proposal.json'), 'w'), indent=1)
    A = N = 0
    for v, (a, n, ge, pe) in agree.items():
        A += a; N += n
        print('CHECK %s %d/%d (%.1f%%) gameEndsAt gold %s ours %s' % (v, a, n, 100 * a / n, ge, pe))
    print('CHECK all %d/%d (%.1f%%)' % (A, N, 100 * A / max(N, 1)))
    for v, p in res.items():
        print(v, p['counts'], 'end', p['gameEndsAt'], '|', p['method'].split('games: ')[1])


if __name__ == '__main__':
    main()
