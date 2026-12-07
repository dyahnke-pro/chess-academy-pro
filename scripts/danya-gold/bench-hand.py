#!/usr/bin/env python3
"""THE DANYA BENCHMARK without a model (2026-12-07): the same verdicts as
bench-judge.py, but the "same claim" judgement is stored per idea BY TEXT
(data/danya-build-benchmark/hand-verdicts.json), so a new facts run keeps every
judgement already made and only the NEW fact texts are read again.

  seed   <old bench-judge output json>      the model's earlier verdicts (judged boards)
  batch  <facts.jsonl> <n> [k] [video,...]  print the next n ideas with their k best unseen facts
  apply  <facts.jsonl> <answers.txt>        lines "<id> <same nums or -> [! <wrong nums>]"; shown facts become seen
  report <facts.jsonl> [--out file]         the benchmark report (bench-judge's verdict + report)

Candidates are ranked by a plain overlap of moves, squares and words with the
idea; a fact never shown for an idea is not judged (the report says how many).
"""
import json, os, sys, re, hashlib
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
DIR = os.path.join(ROOT, 'data', 'danya-build-benchmark')
VER = os.path.join(DIR, 'hand-verdicts.json')
STOP = set("a an the to of and or in on at for is it its this that with by be as from but not no so if then their his your you they them move moves here now after before which into can would will has have was were are up out also just only more one two".split())
SAN = re.compile(r'(?:\.\.\.|…)?([KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|O-O-O|O-O)[+#]?')
SQ = re.compile(r'\b([a-h][1-8])\b')
SYN = {'knights': 'knight', 'bishops': 'bishop', 'rooks': 'rook', 'queens': 'queen', 'pawns': 'pawn', 'kings': 'king', 'attacks': 'attack', 'attacking': 'attack',
       'threatens': 'threat', 'threatening': 'threat', 'threats': 'threat', 'wins': 'win', 'winning': 'win', 'won': 'win', 'pins': 'pin', 'pinned': 'pin',
       'forks': 'fork', 'trades': 'trade', 'trading': 'trade', 'exchange': 'trade', 'develops': 'develop', 'development': 'develop', 'developing': 'develop',
       'castles': 'castle', 'castling': 'castle', 'castled': 'castle', 'advantage': 'better', 'equal': 'level', 'equality': 'level', 'losing': 'lose',
       'loses': 'lose', 'lost': 'lose', 'checks': 'check', 'checkmate': 'mate', 'mates': 'mate', 'weakness': 'weak', 'weakens': 'weak', 'weakened': 'weak',
       'hits': 'attack', 'hitting': 'attack', 'defends': 'defend', 'defended': 'defend', 'guards': 'defend', 'guarded': 'defend', 'protects': 'defend',
       'pushes': 'push', 'breaks': 'break', 'passed': 'passer', 'sacrifice': 'sac', 'sacrifices': 'sac', 'gambit': 'sac',
       'standard': 'main', 'usual': 'main', 'common': 'main', 'popular': 'main', 'theory': 'main', 'book': 'main', 'normal': 'main', 'typical': 'main', 'mainline': 'main',
       'takes': 'take', 'captures': 'take', 'capture': 'take', 'grab': 'take', 'grabs': 'take', 'grabbing': 'take', 'recapture': 'take', 'taking': 'take',
       'equalize': 'level', 'equalized': 'level', 'equalizes': 'level', 'solid': 'level', 'comfortable': 'level', 'balanced': 'level',
       'excellent': 'good', 'strong': 'good', 'fine': 'good', 'viable': 'good', 'playable': 'good', 'decisive': 'win', 'crushing': 'win',
       'weakening': 'weak', 'weakens': 'weak', 'trap': 'trap', 'trapped': 'trap', 'traps': 'trap', 'centre': 'center', 'central': 'center', 'centralize': 'center',
       'develop': 'develop', 'develops': 'develop', 'undeveloped': 'develop', 'mistakes': 'mistake', 'error': 'mistake', 'inaccuracy': 'mistake', 'blunders': 'blunder'}


def toks(t):
    t = t.replace('…', '')
    sans = set(m.group(1).replace('x', '') for m in SAN.finditer(t) if len(m.group(1)) >= 2)
    words = set()
    for w in re.findall(r"[A-Za-z][a-z']+", t):
        w = w.lower()
        if w in STOP or len(w) < 3:
            continue
        w = SYN.get(w, w)
        if w.endswith('s') and len(w) > 4:
            w = w[:-1]
        words.add(w)
    return sans, set(SQ.findall(t)), words


def score(idea, fact):
    a, b = toks(idea), toks(fact)
    return min(len(a[0] & b[0]), 2) + 0.4 * min(len(a[1] & b[1]), 3) + 2.5 * len(a[2] & b[2]) / max(1, len(a[2]))


def load(facts):
    items = {i['id']: i for i in json.load(open(os.path.join(DIR, 'items.json')))}
    rows = {}
    for l in open(facts):
        if l.strip():
            r = json.loads(l)
            rows[r['id']] = r
    return items, rows


def texts_of(row):
    out = []
    for mv in row['moves']:
        for reg in ('live', 'review'):
            for f in (mv.get(reg) or {}).get('facts', []):
                t = f['text'].strip()
                if t and t not in out:
                    out.append(t)
    return out


def H(t):
    return hashlib.sha1(t.encode()).hexdigest()[:12]


KIND_WORDS = {
    'evaluation': 'win better level equal mistake blunder inaccuracy step choice decided lose over good practical engine worse up down ahead',
    'decision-weight': 'choice equally good about hardly decision matter both hold better step',
    'tactic-found': 'fork pin mate skewer win trap discover threat check double guard loose',
    'tactic-missed': 'fork pin mate skewer win trap discover threat check slip',
    'threat-made': 'threat attack hit win fork mate',
    'threat-answered': 'stop guard defend threat save meet answer',
    'why-not-move': 'fail doesn work run walk lose mistake slip tempting looks but instead prefer',
    'plan': 'plan then next heads route break push aim',
    'king-safety': 'king castle safe attack shelter luft',
    'trade': 'trade exchange swap',
    'opening-name': 'variation defense defence gambit attack opening main line theory',
    'weakness': 'weak isolated backward doubled hole target loose',
    'piece-square': 'square outpost post route heads knight bishop',
}
STEM = re.compile(r"(?:\.\.\.|…)?[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?|O-O-O|O-O|\d+")


def rank(it, row):
    q = it['idea'] + ' ' + (it.get('san') or '')
    kw = set(KIND_WORDS.get(it['kind'], '').split())
    def sc(t):
        w = toks(t)[2]
        return score(q, t) + 0.5 * min(2, len(kw & w))
    out, tmpl = [], set()
    only = re.compile(os.environ['HAND_ONLY']) if os.environ.get('HAND_ONLY') else None  # one computer's lines (a filtered pass)
    for t in sorted(texts_of(row), key=lambda t: -sc(t)):
        if only and not only.search(t):
            continue
        tp = STEM.sub('#', t)[:45]
        if tp in tmpl:
            continue
        tmpl.add(tp)
        out.append(t)
    return out


def lead_rank(it, row):
    # facts that lead with the idea's own move (what the move does / how good it is)
    san = (it.get('san') or '').replace('…', '').replace('+', '').replace('#', '')
    if not san:
        return []
    out, tmpl = [], set()
    for t in rank(it, row):
        head = t[:32].replace('…', '')
        if san not in head:
            continue
        tp = STEM.sub('#', t)[:45]
        if tp in tmpl:
            continue
        tmpl.add(tp)
        out.append(t)
    return out


def top_unseen(it, row, seen, k):
    if os.environ.get('HAND_LEAD') == '1':
        return [t for t in lead_rank(it, row)[:k] if H(t) not in seen]
    # the k best facts for the idea (one per template), of those not judged yet (a judged top-k is done)
    return [t for t in rank(it, row)[:k] if H(t) not in seen]


def vload():
    return json.load(open(VER)) if os.path.exists(VER) else {}


def vsave(v):
    json.dump(v, open(VER, 'w'), indent=0, sort_keys=True)


def main():
    cmd = sys.argv[1]
    if cmd == 'seed':
        old = json.load(open(sys.argv[2]))
        rows = {}
        v = vload()
        for o in old['ideas']:
            if o.get('judged'):
                v.setdefault(o['id'], {'same': [], 'wrong': [], 'seen': [], 'by': 'model'})
                e = v[o['id']]
                e['same'] = sorted(set(e['same']) | {s['text'] for s in o['same']})
                e['wrong'] = sorted(set(e['wrong']) | {s['text'] for s in o['wrong']})
                e['seenAll'] = sys.argv[3] if len(sys.argv) > 3 else 'model-pool'
        vsave(v)
        print(len(v), 'seeded')
        return
    items, rows = load(sys.argv[2])
    v = vload()
    if cmd == 'seen-pool':
        # mark the model-judged ideas' whole pool on THIS facts file's old moves as seen
        old = json.load(open(sys.argv[3]))
        oldrows = {}
        for l in open(sys.argv[3 + 1]) if len(sys.argv) > 4 else []:
            r = json.loads(l); oldrows[r['id']] = r
        for iid, e in v.items():
            if e.get('seenAll') and iid in oldrows:
                e['seen'] = sorted(set(e['seen']) | set(texts_of(oldrows[iid])))
                e.pop('seenAll')
        vsave(v)
        return
    if cmd == 'batch':
        n = int(sys.argv[3]); k = int(sys.argv[4]) if len(sys.argv) > 4 else 6
        vids = set(sys.argv[5].split(',')) if len(sys.argv) > 5 else None
        shown = 0
        for iid, it in items.items():
            if shown >= n:
                break
            if vids and it['video'] not in vids:
                continue
            if os.environ.get('HAND_KINDS') and it['kind'] not in os.environ['HAND_KINDS'].split(','):
                continue
            row = rows.get(iid)
            if not row or not it['board']:
                continue
            e = v.get(iid, {'same': [], 'wrong': [], 'seen': []})
            if e['same'] and it['register'] != 'zzz':
                continue  # already calculated: nothing more to find
            seen = set(e['seen'])
            cand = top_unseen(it, row, seen, k)
            if not cand:
                continue
            shown += 1
            print(f"## {iid} [{it['kind']}/{it['about']}{'/' + it['san'] if it.get('san') else ''}] {it['idea']}")
            for j, t in enumerate(cand):
                print(f"  {j + 1}. {t[:150]}")
        return
    if cmd == 'apply':
        last = {}
        # rebuild the candidate lists exactly as batch shows them
        for line in open(sys.argv[3]):
            line = line.strip()
            if not line or line.startswith('#'):
                continue
            parts = line.split('!')
            head = parts[0].split()
            iid = head[0]
            nums = [] if len(head) < 2 or head[1] == '-' else [int(x) for x in head[1].split(',')]
            wr = [int(x) for x in parts[1].split(',')] if len(parts) > 1 and parts[1].strip() else []
            it = items[iid]; row = rows[iid]
            e = v.setdefault(iid, {'same': [], 'wrong': [], 'seen': [], 'by': 'hand'})
            seen = set(e['seen'])
            cand = top_unseen(it, row, seen, int(os.environ.get('HAND_K', '6')))
            e['same'] = sorted(set(e['same']) | {cand[j - 1] for j in nums if 0 < j <= len(cand)})
            e['wrong'] = sorted(set(e['wrong']) | {cand[j - 1] for j in wr if 0 < j <= len(cand)})
            e['seen'] = sorted(seen | {H(t) for t in cand})
            if e.get('by') == 'model':
                e['by'] = 'model+hand'
        vsave(v)
        return
    if cmd == 'report':
        sys.argv = [sys.argv[0], sys.argv[2]] + sys.argv[3:]
        g = {'__file__': os.path.join(ROOT, 'scripts', 'danya-gold', 'bench-judge.py'), '__name__': 'bj'}
        sys.path.insert(0, os.path.join(ROOT, 'scripts', 'danya-table'))
        src = open(g['__file__']).read().replace('\nmain()\n', '\n')
        exec(compile(src, g['__file__'], 'exec'), g)
        out = []
        unj = 0
        for iid, it in items.items():
            row = rows.get(iid)
            e = v.get(iid)
            if row is None or not it['board']:
                out.append({'id': iid, 'video': it['video'], 'kind': it['kind'], 'register': it['register'], 'idea': it['idea'], 'board': it['board'],
                            'calculated': False, 'said': False, 'reason': 'no-board', 'judged': False})
                continue
            texts, meta = g['pool_of'](row)
            same = [t for t in (e or {}).get('same', []) if t in meta]
            wrong = [t for t in (e or {}).get('wrong', []) if t in meta]
            o = g['verdict'](it, same, wrong, meta, judged=bool(e))
            o['judgedBy'] = (e or {}).get('by')
            if not e:
                unj += 1
            out.append(o)
        print('unjudged ideas:', unj)
        g['report'](out)


main()
