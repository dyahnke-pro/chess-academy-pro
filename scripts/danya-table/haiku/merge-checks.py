"""Apply the checker's verdicts to a video's tagged ideas (the lead's rules, 2026-12-07):
- FALSE with a fix: the fix replaces the idea's text ('we/us/our/I' -> 'the streamer'); FALSE
  without a fix: the idea is dropped (logged).
- MISSED: added, except remarks that teach no chess (clock talk, rating guesses, emotions,
  scheduling, stream/viewer talk) - every filtered one is logged for the lead's read.
Writes merged/<video>/cNNN.json and merged/<video>.log."""
import json, os, re, sys
FILLER = re.compile(r"\b(clock|rating|rated|freaking|nervous|messag|chat|viewers?|pause|stream|subscrib|donat|bits|armageddon|ludwig|spending a long time|thinking for)\b", re.I)
def norm(t):
    for a, b in ((r"\b[Ww]e are\b|\b[Ww]e're\b", "the streamer is"), (r"\b[Ww]e have\b|\b[Ww]e've\b", "the streamer has"),
                 (r"\b[Ww]e do not\b|\b[Ww]e don't\b", "the streamer does not"), (r"\b[Ww]e were\b", "the streamer was"),
                 (r"\bthe streamer do not\b", "the streamer does not"), (r"\bthe streamer are\b", "the streamer is"),
                 (r"\bthe streamer have\b", "the streamer has")):
        t = re.sub(a, b, t)
    t = re.sub(r",? ?\bI think,? ?", " ", t); t = re.sub(r"\bI'm\b|\bI am\b", "the streamer is", t); t = re.sub(r"\bI was\b", "the streamer was", t)
    t = re.sub(r"\b[Ww]e\b|\bI\b", "the streamer", t)
    t = re.sub(r"\b(us|me)\b", "the streamer", t); t = re.sub(r"\b(our|my)\b", "the streamer's", t)
    for a, b in ((r"\bthe streamer do not\b", "the streamer does not"), (r"\bthe streamer are\b", "the streamer is"),
                 (r"\bthe streamer have\b", "the streamer has"), (r"\bthe streamer think\b", "the streamer thinks"),
                 (r"\bthe streamer need\b", "the streamer needs"), (r"\bthe streamer want\b", "the streamer wants")):
        t = re.sub(a, b, t)
    return t
BOARD_MISMATCH = r"not on (this|the) board|another (game|position)|not legal|cannot be played|cannot reach|in one move|no (white |black )?\w+ (is )?(on|left on|stands on)|there is no|board mismatch|pieces lists|stands there|not there|on the board shown|no (white|black) piece attacks|is not on|does not attack"
NONCHESS = re.compile(r"\b(standings|paired|pairings?|titled arenas?|arenas?|leaderboard|time control|Chessable|xQc|won the game shortly after|apologi[sz]es?|'car'|the car)\b", re.I)
LEAD = json.load(open('/home/claude/haiku/lead.json')) if os.path.exists('/home/claude/haiku/lead.json') else []
for v in [a for a in sys.argv[1:] if a != '--']:
    os.makedirs(f'merged/{v}', exist_ok=True); log = []
    for f in sorted(os.listdir(f'out/{v}')):
        if not f.endswith('.json') or f.endswith('.check.json'): continue
        c = f[:-5]; out = json.load(open(f'out/{v}/{f}'))
        chk = json.load(open(f'out/{v}/{c}.check.json')) if os.path.exists(f'out/{v}/{c}.check.json') else {'missed': [], 'false': []}
        by = {int(m['i']): m for m in out.get('moments', [])}
        nxt = f'out/{v}/c{int(c[1:]) + 1:03d}.json'
        nchk = nxt[:-5] + '.check.json'
        nfalse = {(int(z['i']), z.get('k')) for z in (json.load(open(nchk)).get('false', []) if os.path.exists(nchk) else [])}
        NEXT_TEXTS = [y['text'] for m in (json.load(open(nxt)).get('moments', []) if os.path.exists(nxt) else [])
                      for k, y in enumerate(m.get('ideas', [])) if (int(m['i']), k) not in nfalse][:12]
        drop = set()
        for x in chk.get('false', []):
            m = by.get(int(x['i'])); k = x.get('k')
            if m is None or not isinstance(k, int) or k >= len(m['ideas']): continue
            if any(L.get('keep') and L['v'] == v and L['c'] == c and int(L['i']) == int(x['i']) and L['pat'] in m['ideas'][k]['text'] for L in LEAD):
                log.append(f"LEAD KEEP {c} i={x['i']}: {m['ideas'][k]['text']}"); continue
            if not x.get('fix') and re.search(r'field error|pieces entry|moves entry|pieces field|moves field|squares field|(pieces|moves|squares) (field|list)', x.get('why', ''), re.I):
                # only a data field is wrong, not his words: keep the idea, flag the field
                log.append(f"KEEP-FIELD {c} i={x['i']}: {m['ideas'][k]['text']} ({x.get('why','')[:80]})")
                m['ideas'][k]['fieldCheck'] = x.get('why', '')[:200]
            elif re.search(BOARD_MISMATCH, x.get('why', ''), re.I):
                # the board may be the stale one (talk pinned to the last tracked board): never
                # bend his moves to fit it; keep his words for the screen rebuild to place
                log.append(f"KEEP-BOARD {c} i={x['i']}: {m['ideas'][k]['text']} ({x.get('why','')[:80]})")
                m['ideas'][k]['boardCheck'] = 'needs-screen'
            elif x.get('fix') and re.match(r"\s*(pieces|moves|squares|about|kind)\b.{0,20}\b(should|field)", x['fix'], re.I):
                # a fix to another field, not the text: the text stands
                log.append(f"FIELD-FIX-IGNORED {c} i={x['i']}: {x['fix'][:80]}")
            elif x.get('fix') and re.search(r'transcript|cut off|breaks off|stops at', x['fix'], re.I):
                log.append(f"DROP-NOTEACH {c} i={x['i']}: {m['ideas'][k]['text']}"); drop.add((int(x['i']), k))
            elif x.get('fix'):
                log.append(f"FIX {c} i={x['i']}: {m['ideas'][k]['text']} -> {norm(x['fix'])}")
                m['ideas'][k]['text'] = norm(x['fix']); m['ideas'][k]['checked'] = 'fixed'
            else:
                log.append(f"DROP {c} i={x['i']}: {m['ideas'][k]['text']} ({x.get('why','')[:80]})"); drop.add((int(x['i']), k))
        for (i, k) in sorted(drop, reverse=True): del by[i]['ideas'][k]
        for x in chk.get('missed', []):
            idea = x.get('idea') or {}
            if isinstance(idea, str): idea = {'text': idea, 'kind': 'unknown', 'about': 'board', 'moves': [], 'squares': [], 'pieces': [], 'fieldCheck': 'missed idea given as text only'}
            t = idea.get('text', '')
            if FILLER.search(t) or re.search(r'transcri|cut off|unclear what', t, re.I): log.append(f"SKIP-FILLER {c} i={x['i']}: {t}"); continue
            # the same idea already tagged at this moment or a neighbour (windows share text)
            toks = lambda z: set(re.findall(r"[a-z0-9]+", z.lower()))
            near = [y['text'] for j in (int(x['i']) - 1, int(x['i']), int(x['i']) + 1) for y in (by.get(j) or {}).get('ideas', [])] + NEXT_TEXTS
            if any(len(toks(t) & toks(y)) / max(1, len(toks(t) | toks(y))) >= 0.5 for y in near):
                log.append(f"SKIP-DUP {c} i={x['i']}: {t}"); continue
            idea['text'] = norm(t); idea['checked'] = 'added-by-checker'
            by.setdefault(int(x['i']), {'i': int(x['i']), 'ideas': []})['ideas'].append(idea)
            log.append(f"ADD {c} i={x['i']}: {idea['text']}")
        for L in LEAD:  # the lead's own third-check edits, kept across re-merges
            if L['v'] != v or L['c'] != c or int(L['i']) not in by: continue
            m = by[int(L['i'])]; keep = []
            for x in m['ideas']:
                if L['pat'] in x['text']:
                    log.append(f"LEAD {'FIX' if L['new'] else 'DROP'} {c} i={L['i']}: {x['text']}")
                    if L['new']: x['text'] = L['new']; x['checked'] = 'lead'; keep.append(x)
                else: keep.append(x)
            m['ideas'] = keep
        for m in by.values():  # tournament / stream talk, not chess teaching (David: cut)
            keep = []
            for x in m['ideas']:
                if NONCHESS.search(x.get('text', '')): log.append(f"DROP-NONCHESS {c} i={m['i']}: {x['text']}")
                else: keep.append(x)
            m['ideas'] = keep
        json.dump({'moments': list(by.values())}, open(f'merged/{v}/{c}.json', 'w'))
    open(f'merged/{v}.log', 'w').write('\n'.join(log) + '\n'); print(v, len(log), 'changes')
