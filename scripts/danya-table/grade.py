"""Grade the tagger against the hand gold (7 videos).

For each tagged moment i, one judge call sees: his words (i-1..i+1), the gold ideas filed at
moments i-1..i+1, and the tagger's ideas at i. It marks each tagger idea as the same claim as a
gold idea, real-but-not-in-gold (he does say it), or not real. Recall: a gold idea counts found
if any tagger idea in its window matches it. Gold ideas with no moment in the bank (no t, no fen
on a bank board) are reported separately: no tagger working on the bank can see them.

usage: DEEPSEEK_KEY=... python3 -I scripts/danya-table/grade.py --tags /tmp/danya-table/gold-tags \
        --gold data/danya-gold-transcript --bank /tmp/bank [--out /tmp/danya-table/grade.json]
"""
import argparse
import bisect
import collections
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

JUDGE_P = """You grade an automatic tagger of a chess teacher's commentary.
You get his words around one moment, the board, nearby GOLD ideas (hand-made), and the TAGGER ideas for this moment.
For each tagger idea decide:
 - "gold": it correctly states (or contains) the same chess claim as one or more gold ideas (same move/square/plan/point, same side; wording and kind may differ). List all gold ids it covers.
 - "real": no gold idea matches, but he genuinely expresses this idea in these words (not invented or distorted).
 - "false": he does not say it, or it distorts what he says (wrong side, wrong move, wrong claim).
Return JSON {"verdicts":[{"c":"C1","v":"gold","g":["G2","G5"]} | {"c":"C2","v":"real"} | {"c":"C3","v":"false","why":"..."}]}. One verdict per tagger idea."""

JUDGE_R = """You check recall of an automatic tagger of a chess teacher's commentary against a hand-made GOLD list.
You get his words around one moment, the board, the GOLD ideas filed at this moment, and the TAGGER ideas from this and nearby moments.
For each gold idea decide:
 - "found": some tagger idea states the core of the same chess claim, correctly (same move/square/plan/point, same side; it may be worded differently, be part of a longer tagger idea, or use another kind). A tagger idea with the wrong side, wrong move, or only a loosely related point does NOT count. Give the tagger id.
 - "missed": no tagger idea states it, and he does say it in these words.
 - "unsupported": his words here do not express this gold idea at all (the gold itself looks wrong or misplaced). Say why briefly.
Return JSON {"verdicts":[{"g":"G1","v":"found","c":"C4"} | {"g":"G2","v":"missed"} | {"g":"G3","v":"unsupported","why":"..."}]}. One verdict per gold idea."""

W = 2  # gold timing is fuzzy: look two moments each side
TW = float(os.environ.get('DANYA_GRADE_SECONDS', 30))  # ...and 30 s each side: in a fast
# stretch two moments are a few seconds, and one sentence spans several boards (2026-12-07:
# 'On b3 the knight stays out of the bishops' way' tagged 11 s after the gold time)


def near(i, moves):
    t = moves[i]['t']
    return [j for j in range(len(moves)) if abs(j - i) <= W or abs(moves[j]['t'] - t) <= TW]


def gold_index(gold, moves):
    # A gold idea sits on the moment on screen when he says it (the latest moment at or
    # before its time); the board only places an idea with no time.
    ts = [m['t'] for m in moves]
    f2i = {}
    for i, m in enumerate(moves):
        f2i.setdefault(m['fen'], i)
    by, orphan = collections.defaultdict(list), []
    for gi, g in enumerate(gold):
        i = None
        if g.get('t') is not None:
            i = max(bisect.bisect_right(ts, g['t']) - 1, 0)
        if i is None:
            i = f2i.get(g.get('fen'))
        (by[i].append(gi) if i is not None else orphan.append(gi))
    return by, orphan


def ctx(moves, i, w=1):
    return '\n'.join(f"[t={moves[j]['t']}{' THIS' if j == i else ''}] {moves[j].get('said', '')}"
                     for j in range(i - w, i + w + 1) if 0 <= j < len(moves))


SIDE = {'v': 'unknown'}
JUDGE_MODEL = os.environ.get('DANYA_JUDGE_MODEL')  # None = the tagger's model; deepseek-reasoner reads boards better


def head(moves, i):
    side = common.side_at(moves[i].get('t'), SIDE.get('spans'), SIDE['v'])
    who = (f"The streamer plays {side.capitalize()}: in his words 'we/I/our/my' is {side.capitalize()} and 'he/she/his/her/my opponent' is the other side, also in his post-game review. "
           if side in ('white', 'black') else '')
    stm = 'White' if moves[i]['fen'].split()[1] == 'w' else 'Black'
    return (f"{who}{stm} is to move on this board. Check every chess claim against the board before calling it false: a claim that is true on the board and matches what he means is not false.\n"
            f"Moves just played: {' '.join(moves[i].get('line') or [])}\nBoard: {common.board_text(moves[i]['fen'])}\n\nHis words:\n{ctx(moves, i)}\n\n")


def judge_precision(i, moves, tags, gold, by):
    ideas = tags[i]['ideas']
    if not ideas:
        return []
    gids = [gi for j in near(i, moves) for gi in by.get(j, [])]
    g_txt = '\n'.join(f"G{gi}: ({gold[gi]['kind']}) {gold[gi]['idea']}" for gi in gids) or '(none)'
    c_txt = '\n'.join(f"C{k}: ({x['kind']}) {x['text']}" for k, x in enumerate(ideas))
    out = common.chat(JUDGE_P, head(moves, i) + f"GOLD:\n{g_txt}\n\nTAGGER:\n{c_txt}", max_tokens=32000 if JUDGE_MODEL else 3000, model=JUDGE_MODEL)
    res = []
    for v in out.get('verdicts', []):
        try:
            k = int(str(v.get('c', '')).lstrip('C'))
        except ValueError:
            continue
        if k >= len(ideas):
            continue
        verdict = v.get('v') if v.get('v') in ('gold', 'real', 'false') else 'false'
        res.append({'i': i, 'k': k, 'v': verdict, 'text': ideas[k]['text'], 'why': v.get('why')})
    return res


def judge_recall(i, moves, tags, gold, by):
    gids = by.get(i, [])
    if not gids:
        return []
    cands = [(j, k, x) for j in near(i, moves) if j < len(tags) for k, x in enumerate(tags[j]['ideas'])]
    c_txt = '\n'.join(f"C{n}: ({x['kind']}) {x['text']}" for n, (j, k, x) in enumerate(cands)) or '(none)'
    g_txt = '\n'.join(f"G{gi}: ({gold[gi]['kind']}) {gold[gi]['idea']}" for gi in gids)
    out = common.chat(JUDGE_R, head(moves, i) + f"GOLD:\n{g_txt}\n\nTAGGER:\n{c_txt}", max_tokens=32000 if JUDGE_MODEL else 3000, model=JUDGE_MODEL)
    res = {}
    for v in out.get('verdicts', []):
        try:
            gi = int(str(v.get('g', '')).lstrip('G'))
        except ValueError:
            continue
        if gi not in gids:
            continue
        verdict = v.get('v') if v.get('v') in ('found', 'missed', 'unsupported') else 'missed'
        kind = ctext = cj = None
        if verdict == 'found':
            try:
                n = int(str(v.get('c', '')).lstrip('C'))
                kind, ctext = cands[n][2]['kind'], cands[n][2]['text']
                cj = cands[n][0]
            except (ValueError, IndexError):
                verdict = 'missed'
        res[gi] = {'v': verdict, 'why': v.get('why'), 'kind': kind, 'ctext': ctext,
                   'dt': None if cj is None else round(moves[cj]['t'] - moves[i]['t'], 1),
                   'dply': None if cj is None else abs((moves[cj].get('ply') or 0) - (moves[i].get('ply') or 0)),
                   'sameBoard': None if cj is None else moves[cj]['fen'] == moves[i]['fen']}
    return [dict(g=gi, **r) for gi, r in res.items()]


FAILED = []


def safe(fn, i, *a):
    """One moment the judge cannot answer is reported, never a crash that loses the run."""
    try:
        return fn(i, *a)
    except Exception as e:  # noqa: BLE001
        FAILED.append((fn.__name__, i, str(e)[:80]))
        return []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--tags', default='/tmp/danya-table/gold-tags')
    ap.add_argument('--gold', default='data/danya-gold-transcript')
    ap.add_argument('--bank', default='/tmp/bank')
    ap.add_argument('--out', default='/tmp/danya-table/grade.json')
    ap.add_argument('--workers', type=int, default=8)
    a = ap.parse_args()
    rec_k, tot_k, kind_ok, unsup_k = collections.Counter(), collections.Counter(), collections.Counter(), collections.Counter()
    verdicts = collections.Counter()
    orphans = 0
    misses, unsupported, falses, extras, found = [], [], [], [], []
    reg = collections.defaultdict(collections.Counter)
    for f in sorted(os.listdir(a.gold)):
        vid = f[:-5]
        tp = os.path.join(a.tags, f)
        if not os.path.exists(tp):
            continue
        gold = json.load(open(os.path.join(a.gold, f)))['ideas']
        bank_doc = json.load(open(os.path.join(a.bank, f)))
        moves = [m for m in bank_doc['moves'] if m.get('fen')]
        tdoc = json.load(open(tp))
        tags = tdoc['moments']
        SIDE['v'] = tdoc.get('streamer') or 'unknown'
        SIDE['spans'] = common.game_spans(bank_doc)
        by, orphan = gold_index(gold, moves)
        orphans += len(orphan)
        with ThreadPoolExecutor(a.workers) as ex:
            prec = [r for rs in ex.map(lambda i: safe(judge_precision, i, moves, tags, gold, by), range(len(moves))) for r in rs]
            rec = [r for rs in ex.map(lambda i: safe(judge_recall, i, moves, tags, gold, by), range(len(moves))) for r in rs]
        end_t = common.game_spans(bank_doc)
        for r in prec:
            verdicts[r['v']] += 1
            reg[common.register_of(moves[r['i']]['t'], end_t)]['p_' + r['v']] += 1
            if r['v'] == 'false':
                falses.append({'video': vid, 't': moves[r['i']]['t'], 'text': r['text'], 'why': r['why']})
            if r['v'] == 'real':
                extras.append({'video': vid, 't': moves[r['i']]['t'], 'text': r['text']})
        rv = {r['g']: r for r in rec}
        for gi, g in enumerate(gold):
            if gi in orphan:
                continue
            r = rv.get(gi, {'v': 'missed'})
            if r['v'] == 'unsupported':
                unsup_k[g['kind']] += 1
                unsupported.append({'video': vid, 't': g.get('t'), 'kind': g['kind'], 'idea': g['idea'], 'why': r.get('why')})
                continue
            tot_k[g['kind']] += 1
            gr = g.get('register') or common.register_of(g.get('t'), end_t)
            reg[gr]['r_tot'] += 1
            reg[gr]['r_found'] += r['v'] == 'found'
            if r['v'] == 'found':
                rec_k[g['kind']] += 1
                kind_ok[g['kind']] += r.get('kind') == g['kind']
                found.append({'video': vid, 'kind': g['kind'], 'idea': g['idea'], 'tagger': r.get('ctext'), 'register': gr,
                              'dt': r.get('dt'), 'dply': r.get('dply'), 'sameBoard': r.get('sameBoard')})
            else:
                misses.append({'video': vid, 't': g.get('t'), 'kind': g['kind'], 'idea': g['idea']})
    R, T = sum(rec_k.values()), sum(tot_k.values())
    P = verdicts['gold'] + verdicts['real']
    N = sum(verdicts.values())
    if FAILED:
        print(f"JUDGE FAILED on {len(FAILED)} moments (not graded): {FAILED[:5]}")
    print(f"RECALL {R}/{T} = {R / max(T, 1):.1%}   (excluded: {orphans} gold ideas outside the bank, {sum(unsup_k.values())} gold ideas the judge finds unsupported by his words - listed for hand review)")
    print(f"PRECISION {P}/{N} = {P / max(N, 1):.1%}   (gold-matched {verdicts['gold']}, real-not-in-gold {verdicts['real']}, false {verdicts['false']})")
    for rg, c in sorted(reg.items()):
        pn = c['p_gold'] + c['p_real'] + c['p_false']
        print(f"  [{rg}] recall {c['r_found']}/{c['r_tot']} = {c['r_found'] / max(c['r_tot'], 1):.1%}   precision {c['p_gold'] + c['p_real']}/{pn} = {(c['p_gold'] + c['p_real']) / max(pn, 1):.1%}")
    for k in sorted(tot_k, key=lambda k: -tot_k[k]):
        print(f"  {k:18s} recall {rec_k[k]:3d}/{tot_k[k]:3d} = {rec_k[k] / tot_k[k]:.0%}   same-kind {kind_ok[k]}/{rec_k[k]}   unsupported {unsup_k[k]}")
    # placement: the found idea's tagger moment against the gold moment (plies apart)
    for rg in ('live', 'review'):
        fs = [f for f in found if f.get('register') == rg and f.get('dply') is not None]
        if fs:
            same = sum(1 for f in fs if f['sameBoard'])
            within2 = sum(1 for f in fs if f['dply'] <= 2)
            print(f"  [{rg}] placement: same board {same}/{len(fs)} = {same / len(fs):.0%}, within 2 plies {within2}/{len(fs)} = {within2 / len(fs):.0%}")
    print('USAGE', json.dumps(common.USAGE))
    json.dump({'recall': [R, T], 'precision': [P, N], 'verdicts': verdicts, 'byKind': {k: [rec_k[k], tot_k[k]] for k in tot_k},
               'misses': misses, 'unsupported': unsupported, 'false': falses, 'extras': extras, 'found': found}, open(a.out, 'w'), indent=1)


if __name__ == '__main__':
    main()
