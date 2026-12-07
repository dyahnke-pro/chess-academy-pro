"""Offline tagger: every moment of every Danya video -> list of ideas
{kind, about, squares, pieces, moves, text in our words, ~12 words on average}.

usage: DEEPSEEK_KEY=... python3 -I scripts/danya-table/tag.py --bank /tmp/bank --out /tmp/danya-table/tags \
        [--videos id1,id2] [--workers 6] [--progress /tmp/danya-table/progress.log]
Resumable: a video whose output exists is skipped. Outputs stay in /tmp (they paraphrase him).
"""
import argparse
import json
import os
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402

WINDOW = int(os.environ.get('DANYA_TABLE_WINDOW', '6'))
WINDOW_WORDS = 240
VERIFY_MODEL = os.environ.get('DANYA_VERIFY_MODEL', 'deepseek-reasoner')
SEG_WORDS = 100
PROMPT_REV = 'v11'

SYSTEM = """You tag a chess teacher's spoken commentary from a speedrun video, one moment (one move on screen) at a time.
For each TARGET moment, list EVERY distinct idea he expresses in his words AT THAT MOMENT. Context moments are only for understanding; never tag them.

An idea is one teaching claim: what a move does, a threat, a tactic seen or missed, why a move was not played, a plan, an evaluation, a habit, a principle, practical advice, the opening name, a story about another game, etc. Be thorough: he often packs 2-5 ideas into one moment, including side remarks, rejected moves, and general lessons. Skip pure filler (greetings, chat, music, reading viewer names) unless it teaches something.
Split ideas that are separate claims; do not merge a move's purpose with a rejected alternative.
Checklist, do not skip any of these when he says them:
 - every move he explains, recommends, plays, or rejects (even a one-line 'there's also X but it does nothing');
 - every concrete tactic, threat, fork, pin, trap, or forcing line, including the answer to a question he asks aloud ('what's the move here? ... the fork on g5');
 - every general lesson: when he ties a lesson to a move, output TWO ideas - the move idea, and the lesson alone as principle/habit/practical;
 - remarks on the opponent's thinking or clock, the rating level, books, other games/players, history or popularity of a line;
 - his evaluation of the position or of a move, and how much a choice matters;
 - in a line he walks (review or a side line), EVERY step's consequence: "if X then Y", "after X, Y wins", "X loses at once, Y lasts longer" - one idea per consequence;
 - every comparison of moves: "X is not best but the simplest", "X is slightly better than Y because...", "X instead of Y was also winning";
 - a general lesson said in passing (timing, castling, development, technique) even when it is half a sentence.
Faithfulness (most important): state ONLY what he says or clearly means. Never add your own chess explanation, purpose, or evaluation; if he only names a move with no point, do not invent one. Keep sides right: "we/I/our/my" is the streamer's side (given below); "he/she/they/my opponent" is the other side. Write sides as White/Black, never "we". NEVER write "they/them/he" for the streamer's own side or his own view: write "White"/"Black" for his side's moves and plans, and "he" ONLY for the streamer's own opinions ("he would play Nf6"), never for his opponent (write "the opponent" or the colour). A "they" that could be read as the opponent is a side error.
Keep the sign: "I don't think X is not easy" means X IS easy; read double negatives carefully.
His words are an auto-transcript: 'knight e5' means Ne5, 'takes' means x, 'rook ad' may be Rad8; use the piece lists to name the real move; 'age file' is the h-file, 'queenie five' Qe5. Correct a garbled square only when the board makes it certain.
The board shown is NOT always the board he talks about: in a long stretch of talk, a post-game review, or a line far ahead, he may describe a later or earlier position or a side example. Then write the moves exactly as he says them and set about to "try"; NEVER change a move he names so it fits the board shown (he says Qb6, you write Qb6, not Qxc7).
Sides in review: after the game he still speaks as his own side ("we/our" = the streamer's side, "he/she/his/her" = his opponent), also when he walks through a line from the opponent's point of view; "his king is unsafe" is the opponent's king.
Never add a reason, a defender, a recapture, or a follow-up move he does not name; if he says "the knight is defended" without saying by what, do not name the defender.

kind (pick one):
 opening-name: names the opening/variation or says a move is the main line/theory.
 move-purpose: what a move just played or about to be played does / why it is played.
 threat-made: a move creates a threat or attacks something.
 threat-answered: a move parries, defends, or a threat is not a real worry.
 tactic-found: a concrete tactic/forcing line (fork, pin, discovery, sac, mate, winning material line).
 tactic-missed: a tactic someone missed or that does not work / was overlooked.
 why-not-move: a move that is rejected, inaccurate, or why not to play it.
 plan: what to do next / candidate moves / the next steps.
 plan-change: the plan or priorities change because of something that happened.
 weakness: a weak square/pawn/piece, a drawback created.
 piece-square: where a piece belongs, how good a piece is on a square, routes.
 trade: trading pieces, which trades favour whom.
 pawn-break: a pawn break or pawn lever.
 king-safety: castling, luft, king exposure.
 decision-weight: how much a choice matters, which option is easier/recommended, comparing options.
 evaluation: who is better, is something sound/risky, how the position or a move is judged.
 endgame-technique: endgame method (passed pawns, king activity, luft in endgames, how to convert).
 principle: a general chess principle stated as a rule.
 habit: a thinking habit / checklist for the player (what to check before moving, mindset).
 practical: practical advice (clock, level-appropriate choices, books, studying, how to play opponents).
 history: history or popularity of a line or idea.
 other-game: a reference to another specific game or player.
 other: a real teaching idea that fits nothing above.
about: "board" (about the position on screen or the move just played), "try" (about a hypothetical move/line that is not played, or a future possibility), "general" (a rule, habit, story not tied to this board).

For each idea give:
 text: our own paraphrase, about 12 words on AVERAGE (no hard limit: a short idea in a few words, a complex one as long as it needs to be complete), NEVER copying 6 or more of his words in a row. Name moves in SAN and squares.
 moves: SAN moves the idea names (e.g. ["Nf6","d4"]); empty if none.
 squares: squares the idea names.
 pieces: pieces the idea names with their CURRENT square, as {"piece":"N","color":"w","square":"f3"}; use only pieces that really stand there (see the piece lists).
Return strict JSON: {"moments":[{"i":<target index>,"ideas":[{"kind":..,"about":..,"text":..,"moves":[..],"squares":[..],"pieces":[..]}]}]}. Include every target index, with "ideas":[] when he teaches nothing there."""


def moment_block(i, m, target):
    tag = 'TARGET' if target else 'context'
    return (f"[{tag} i={i} t={m['t']}] moves just played: {common.line_by_side(m['fen'], m.get('line'))}\n"
            f"FEN: {m['fen']}\nBoard: {common.board_text(m['fen'])}\nLegal now: {common.legal_sans(m['fen'])}\n"
            f"He says: \"{(m.get('said') or '').strip()}\"")


SIDE = """A chess streamer comments on his own online game. From the opening moves and his words, decide which colour HE plays.
Careful: 'we got a 1188 with black' usually names the OPPONENT's rating and colour; the moves he announces before they appear ('I'm going to play d4', 'we play') are his.
Return JSON {"streamer":"white"|"black"|"unknown","why":"..."}"""


def streamer_side(moves, title):
    txt = '\n'.join(f"ply {m.get('ply')} moves {' '.join(m.get('line') or [])}: {m.get('said', '')}" for m in moves[:14])
    try:
        out = common.chat(SIDE, f"Video: {title}\n{txt}", max_tokens=300)
        s = out.get('streamer')
        return s if s in ('white', 'black') else 'unknown'
    except Exception:
        return 'unknown'


VERIFY = """You check a list of ideas extracted from a chess streamer's spoken commentary, moment by moment.
For each TARGET moment you get the board, his words, and the extracted ideas. Return the corrected list for each target moment:
 - KEEP an idea only if he really says or clearly means it at that moment (or it is the lesson he draws there).
 - FIX an idea whose side (White/Black), move, square, or piece is wrong, or which overstates/adds a purpose he never gives: rewrite it to say exactly what he means. Use the board to read garbled notation.
 - DROP an idea he does not express, or that is pure filler.
 - ADD any teaching idea he expresses at that moment that the list misses (a move's point, a rejected move, a tactic, an evaluation, a general lesson, a practical remark, a story about another game or player, history of a line).
Keep ideas split: one claim each. Each idea: kind, about, text (our words, ~12 words on average, no hard limit, never 6+ of his words in a row), moves, squares, pieces (current squares only), same schema and kinds as given.
Return strict JSON {"moments":[{"i":<index>,"ideas":[...]}]} with every target index."""


SWEEP = """You do a last sweep over a chess teacher's spoken commentary, moment by moment, for teaching ideas a first pass MISSED.
For each TARGET moment you get the board, his words, and the ideas already extracted. Return ONLY ideas he really expresses at that moment that are NOT already in the list (not even reworded).
Look hardest for the short ones that get skipped inside long talk: a general lesson or rule, a thinking habit, practical advice (clock, level, books, how to play this opponent), how much a choice matters, an evaluation, a trade judgement, a one-line rejected move or its refutation, a concrete short claim ("...f5 does not stop the threat").
Faithfulness first: never invent, never add a reason he does not give, keep sides right ("we/our" = the streamer), write moves as he says them. If nothing is missing, return an empty list for that moment.
Each idea: kind, about, text (our words, ~12 words on average, no hard limit, never 6+ of his words in a row), moves, squares, pieces (current squares only), same schema and kinds as given.
Return strict JSON {"moments":[{"i":<index>,"ideas":[...]}]} with every target index."""


def sweep_window(moves, lo, hi, title, side, tagged):
    """A second look that only ADDS what the first pass skipped (David: nothing is cut
    as small talk). Returns the extra ideas per moment."""
    blocks = []
    for i in range(max(0, lo - 1), min(len(moves), hi + 1)):
        b = moment_block(i, moves[i], lo <= i < hi)
        if lo <= i < hi:
            b += '\nAlready extracted: ' + json.dumps([x.get('text') for x in tagged.get(i, []) if isinstance(x, dict)], ensure_ascii=False)
        blocks.append(b)
    who = {'white': 'The streamer (we/I) plays White.', 'black': 'The streamer (we/I) plays Black.'}.get(side, 'Decide from context which side the streamer plays.')
    kinds = 'Kinds: ' + ', '.join(common.KINDS) + '. about: board | try | general.'
    out = common.chat(SWEEP, f"Video: {title}\n{who}\n{kinds}\n\n" + '\n\n'.join(blocks), max_tokens=32000, model=VERIFY_MODEL)
    res = {}
    for mo in out.get('moments', []):
        try:
            i = int(mo.get('i'))
        except Exception:
            continue
        if lo <= i < hi and isinstance(mo.get('ideas'), list):
            res[i] = [x for x in mo['ideas'] if isinstance(x, dict)]
    return res


def verify_window(moves, lo, hi, title, side, tagged):
    blocks = []
    for i in range(max(0, lo - 1), min(len(moves), hi + 1)):
        b = moment_block(i, moves[i], lo <= i < hi)
        if lo <= i < hi:
            b += '\nExtracted ideas: ' + json.dumps(tagged.get(i, []), ensure_ascii=False)
        blocks.append(b)
    who = {'white': 'The streamer (we/I) plays White.', 'black': 'The streamer (we/I) plays Black.'}.get(side, 'Decide from context which side the streamer plays.')
    kinds = 'Kinds: ' + ', '.join(common.KINDS) + '. about: board | try | general.'
    out = common.chat(VERIFY, f"Video: {title}\n{who}\n{kinds}\n\n" + '\n\n'.join(blocks), max_tokens=32000, model=VERIFY_MODEL)
    res = dict(tagged)
    for mo in out.get('moments', []):
        try:
            i = int(mo.get('i'))
        except Exception:
            continue
        if lo <= i < hi and isinstance(mo.get('ideas'), list):
            res[i] = mo['ideas']
    return res


def tag_window(moves, lo, hi, title, side='unknown'):
    blocks = []
    for i in range(max(0, lo - 1), min(len(moves), hi + 1)):
        blocks.append(moment_block(i, moves[i], lo <= i < hi))
    who = {'white': 'The streamer (we/I) plays White.', 'black': 'The streamer (we/I) plays Black.'}.get(side, 'Decide from context which side the streamer plays.')
    user = f"Video: {title}\n{who}\n\n" + '\n\n'.join(blocks)
    out = common.chat(SYSTEM, user)
    res = {}
    for mo in out.get('moments', []):
        try:
            i = int(mo.get('i'))
        except Exception:
            continue
        if lo <= i < hi:
            res[i] = mo.get('ideas') or []
    return res


def clean(ideas, m, prev, keep_quotes=False):
    kept, dropped_claims, dropped_quote, bad = [], 0, 0, 0
    for idea in ideas:
        if not isinstance(idea, dict):
            bad += 1
            continue
        k = idea.get('kind') if idea.get('kind') in common.KINDS else 'other'
        a = idea.get('about') if idea.get('about') in common.ABOUT else 'board'
        text = ' '.join(str(idea.get('text', '')).split())
        if not text:
            bad += 1
            continue
        quote = common.shares_run(text, m.get('said') or '')
        if quote and not keep_quotes:
            dropped_quote += 1
            continue
        # no hard word cap (David 2026-12-07: "make it an average"): a cut sentence
        # loses the claim's end; length is reported as an average instead
        it = {'kind': k, 'about': a, 'text': text, 'moves': idea.get('moves') or [],
              'squares': idea.get('squares') or [], 'pieces': idea.get('pieces') or []}
        it, d = common.validate(it, m['fen'], prev['fen'] if prev else None, m.get('line'))
        if quote:
            # kept, never shipped as is: a rewrite pass puts it in our words (no idea lost
            # to the quote guard - 9% of ideas were, 2026-12-07)
            it['needsRewrite'] = True
            dropped_quote += 1
        dropped_claims += d
        kept.append(it)
    return kept, dropped_claims, dropped_quote, bad


def tag_video(path, out_dir, progress, lock):
    vid = os.path.basename(path)[:-5]
    dst = os.path.join(out_dir, vid + '.json')
    if os.path.exists(dst):
        return 'skip'
    t0 = time.time()
    v = json.load(open(path))
    moves = [m for m in v.get('moves') or [] if m.get('fen')]
    moments, stats = [], {'claimsDropped': 0, 'quoteDropped': 0, 'malformed': 0, 'windowsFailed': 0}
    side0 = streamer_side(moves, v.get('title', ''))
    spans = common.game_spans(v)
    # units: a long moment (post-game talk, a long think) is split into word chunks, each tagged
    # on the same board, so no part of what he says is skimmed.
    units = []
    for mi, m in enumerate(moves):
        w = (m.get('said') or '').split()
        parts = [w[k:k + SEG_WORDS] for k in range(0, len(w), SEG_WORDS)] or [[]]
        for n, part in enumerate(parts):
            u = dict(m, said=(f'(part {n + 1}/{len(parts)}) ' if len(parts) > 1 else '') + ' '.join(part))
            u['mi'] = mi
            units.append(u)
    windows, lo, words = [], 0, 0
    for k, u in enumerate(units):
        wl = len(u['said'].split())
        if k > lo and (k - lo >= WINDOW or words + wl > WINDOW_WORDS):
            windows.append((lo, k))
            lo, words = k, 0
        words += wl
    windows.append((lo, len(units)))
    tagged_u = {}
    for lo, hi in windows:
        side = common.side_at(units[lo].get('t'), spans, side0)
        last = None
        for _attempt in range(3):  # a malformed reply is retried before it costs the video
            try:
                first = tag_window(units, lo, hi, v.get('title', ''), side)
                try:
                    tagged_u.update(verify_window(units, lo, hi, v.get('title', ''), side, first))
                except Exception:
                    # a long window can leave the checker no room to answer: check it a
                    # moment at a time rather than lose the window
                    for k in range(lo, hi):
                        if k in first:
                            tagged_u.update(verify_window(units, k, k + 1, v.get('title', ''), side, {k: first[k]}))
                try:
                    extra = sweep_window(units, lo, hi, v.get('title', ''), side, tagged_u)
                    for k, xs in extra.items():
                        tagged_u[k] = list(tagged_u.get(k) or []) + xs
                    stats['swept'] = stats.get('swept', 0) + sum(len(x) for x in extra.values())
                except Exception as e:  # the sweep only adds; a failed sweep loses nothing tagged
                    print(f'{vid} sweep {lo} failed: {e}', file=sys.stderr)
                last = None
                break
            except Exception as e:
                last = e
        if last is not None:  # one failed window must not lose the video
            stats['windowsFailed'] += 1
            print(f'{vid} window {lo} failed: {last}', file=sys.stderr)
    tagged = {}
    for k, ideas in tagged_u.items():
        tagged.setdefault(units[k]['mi'], []).extend(ideas)
    end_t = spans
    side = side0
    for i, m in enumerate(moves):
        ideas, d, q, b = clean(tagged.get(i, []), m, moves[i - 1] if i else None)
        stats['claimsDropped'] += d
        stats['quoteDropped'] += q
        stats['malformed'] += b
        moments.append({'ply': m.get('ply'), 't': m.get('t'), 'register': common.register_of(m.get('t'), end_t),
                        'fen': m['fen'], 'ideas': ideas})
    if stats['windowsFailed']:
        return f'FAILED {stats["windowsFailed"]} windows (not saved, retry later)'
    rec = {'video': vid, 'streamer': side, 'gameSpans': end_t, 'gameEndsAt': end_t[-1][1] if end_t else None, 'promptRev': PROMPT_REV, 'model': common.MODEL, 'verifyModel': VERIFY_MODEL, 'moments': moments, 'stats': stats}
    tmp = dst + '.tmp'
    json.dump(rec, open(tmp, 'w'))
    os.replace(tmp, dst)
    n = sum(len(m['ideas']) for m in moments)
    line = (f"{time.strftime('%H:%M:%S')} {vid} moments={len(moments)} ideas={n} dropped={stats} "
            f"secs={time.time() - t0:.0f} tokens_in={common.USAGE['prompt']} out={common.USAGE['completion']}")
    with lock:
        if progress:
            with open(progress, 'a') as f:
                f.write(line + '\n')
    return line


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--bank', default='/tmp/bank')
    ap.add_argument('--out', default='/tmp/danya-table/tags')
    ap.add_argument('--videos', default='')
    ap.add_argument('--workers', type=int, default=6)
    ap.add_argument('--progress', default='')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    if a.videos:
        paths = [os.path.join(a.bank, v + '.json') for v in a.videos.split(',')]
    else:
        paths = sorted(os.path.join(a.bank, f) for f in os.listdir(a.bank) if f.endswith('.json'))
    lock = threading.Lock()
    with ThreadPoolExecutor(a.workers) as ex:
        for r in ex.map(lambda p: tag_video(p, a.out, a.progress, lock), paths):
            if r != 'skip':
                print(r, flush=True)
    print('USAGE', json.dumps(common.USAGE), flush=True)


if __name__ == '__main__':
    main()
