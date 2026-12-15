#!/usr/bin/env python3
"""THE NOTHING-LEFT-BEHIND LEDGER (David 2026-12-09). Over every round: each idea must end
BUILT (a fire row), or with a STATUS row (board-doubt / excluded / depth-dependent / not-built + why),
or be graded covered (exact/match), or be a labelled remark. Everything else is OPEN.
  board ideas: open when graded missing/partial-less (missing) and no row
  lesson ideas: open when labelled 'none' (or not yet labelled) and no row
python3 -I scripts/danya-gold/ledger.py  -> audit-reports/danya-ledger.json"""
STATUS = {}
import json, glob, os, collections
ROOT = __file__.rsplit('/scripts/', 1)[0]
LESSON = {'practical', 'principle', 'habit'}
rows = collections.defaultdict(list)
# A LOCKED RULE (README "Locked rules", 2026-12-06): an exclusion is valid only when the claim is false on the board /
# refuted by the engine, the board does not exist, or it is not chess teaching. "Advice", "a judgement", "general",
# "taste", "not a board fact" are NOT valid: such a row stays OPEN (principles, habits and judgements get built).
import re as _re
BANNED = _re.compile(r'\b(taste|judg\w*|advice|general|small talk|off-topic|not a board|recap|style|intuition|praise|maxim|temperament|opinion)\b', _re.I)
ENGINE = _re.compile(r'(\d+\s*cp|[+-]\d+\.\d+|depth|\bd1[0-9]\b|engine)', _re.I)
bannedWhy = set()
for f in glob.glob(f'{ROOT}/scripts/danya-gold/fires-*.json'):
    for r in json.load(open(f)):
        rows[r['id']].append(r.get('status') or 'fire')
        if r.get('status') in ('excluded', 'depth-dependent') and BANNED.search(r.get('why', '')) and not ENGINE.search(r.get('why', '')): bannedWhy.add(r['id'])
# PROOF OF BUILT (David 2026-12-09): a fire row is BUILT only when (1) the fires check saw it fire
# (audit-reports/danya-fires-proof.jsonl holds what the computer actually said) AND (2) a labeller read
# that text against his idea and said it is the whole idea (audit-reports/danya-verify-*.json, label
# 'full') and (3) the Review composer SAYS it on that board (proof spokenReview, David 2026-12-09:
# "In the position the computer was made from, it needs to be 100% said"). A word-grader 'match' is never proof (it is fully right only 30-74% of the time).
proof = {}
for pp in [f'{ROOT}/audit-reports/danya-fires-proof.jsonl'] + sorted(glob.glob(f'{ROOT}/audit-reports/fires5-proof-*.jsonl')) + sorted(glob.glob(f'{ROOT}/audit-reports/fires6-proof-*.jsonl')):
  if os.path.exists(pp):
    for l in open(pp):
        try: x = json.loads(l); proof[x['id']] = x
        except Exception: pass
verify = {}
for vp in glob.glob(f'{ROOT}/audit-reports/danya-verify-*.json'):
    if vp.endswith('-input.json'): continue
    verify.update({e['id']: e['label'] for e in json.load(open(vp))})
# A WRONG BOARD IS NOT CLOSED (David 2026-12-09: "102 wrong boards need to be resolved. I won't accept
# that as a road block"): a board-doubt row or label stays OPEN until the re-boarding found his board
# (then it is a build target, open until built) or proved his claim false on every candidate board /
# not about a board (audit-reports/danya-reboard-*.json).
reboard = {}
for rp in sorted(glob.glob(f'{ROOT}/audit-reports/danya-reboard-[ab].json')) + sorted(glob.glob(f'{ROOT}/audit-reports/danya-reboard-w*.json')):  # w8 (2026-12-15): 'not-found' = replayed, his board could not be fixed (reason in 'check'); stays open under its own name
    for e in json.load(open(rp)): reboard[e['id']] = e['verdict']
# A STATUS ROW IS CHECKED TOO (the builder-done stop): an excluded / depth-dependent row the engine
# checker found wrong or could not confirm reopens.
stcheck = {}
for sp in glob.glob(f'{ROOT}/audit-reports/danya-status-*checked.json'):
    for e in json.load(open(sp)): stcheck[e['id']] = e['verdict']
# THE OFF-BOARD DROP (David 2026-12-10 08:40, "THE BAR, RESET" 1): an open idea that is not on the board -- the clock,
# his remarks about people, opponent tendencies / psychology, a personal choice the engine disagrees with (engine
# numbers in the reason) -- is set aside: not open, not built, not counted. One row per idea, with its reason, in
# audit-reports/offboard-drop.jsonl. An idea with a real board half is never on the list.
offboard = {}
_op = f'{ROOT}/audit-reports/offboard-drop.jsonl'
if os.path.exists(_op):
    for l in open(_op):
        if l.strip(): x = json.loads(l); offboard[x['id']] = x['reason']
# THE WHY IS AN ABSOLUTE MUST (David 2026-12-15 09:16): an idea closed as said reopens when the why-audit read the coach's
# full sentence and found the fact without his reason or consequence (audit-reports/why-audit-*.jsonl, verdict 'fact-without-why').
whyaudit = {}
for wp in sorted(glob.glob(f'{ROOT}/audit-reports/why-audit-*.jsonl')):
    for l in open(wp):
        if l.strip(): x = json.loads(l); whyaudit[x['id']] = x['verdict']
SAID_CLOSED = ('said (labelled)', 'built (said on its board, verified whole)', 'said')
out = {}; tot = collections.Counter()
for jp in sorted(glob.glob(f'{ROOT}/audit-reports/danya-grade-jobs-r*.json')):
    rn = jp.split('-')[-1][:-5]
    gp = f'{ROOT}/audit-reports/danya-grade-final-{rn}.json'
    if not os.path.exists(gp): gp = f'{ROOT}/audit-reports/danya-grade-{rn}.json'
    # A round with no grade file is NOT skipped: every idea in it is open until graded.
    grades = {x['id']: x for x in json.load(open(gp))} if os.path.exists(gp) else {}
    labels = {}
    lp = f'{ROOT}/audit-reports/danya-labels-{rn}.json'
    for lp2 in [lp] + glob.glob(f'{ROOT}/audit-reports/danya-labels-{rn}-*.json'):
        if os.path.exists(lp2): labels.update({e['id']: e['label'] for e in json.load(open(lp2))})
    blabels = {}
    for bp in glob.glob(f'{ROOT}/audit-reports/danya-board-labels-{rn}*.json'):
        blabels.update({e['id']: e['label'] for e in json.load(open(bp))})
    for mp in glob.glob(f'{ROOT}/audit-reports/danya-board-labels-match*.json'):
        blabels.update({e['id']: e['label'] for e in json.load(open(mp)) if e.get('round') == rn})
    c = collections.Counter(); opn = []
    def inc(k):
        # David 2026-12-10 00:42: his judgement calls (kind 'evaluation') are set aside, never open, in this and every audit round
        if k.startswith('OPEN') and kind_of == 'evaluation': k = 'set aside (judgement)'
        if k.startswith('OPEN') and i in offboard: k = 'set aside (off board)'
        if k in SAID_CLOSED and whyaudit.get(i) == 'fact-without-why': k = 'OPEN (said without its why)'; opn.append(i)
        c[k] += 1; STATUS[i] = (rn, k)
    for j in json.load(open(jp)):
        i = j['id']; k = j.get('kind'); kind_of = k; g = grades.get(i, {}).get('grade')
        if rows.get(i):
            if 'fire' in rows[i]:
                if i not in proof: st = 'OPEN (built: never seen firing)'
                elif 'spokenReview' not in proof[i]: st = 'OPEN (built: not yet checked spoken on its board)'
                elif not proof[i]['spokenReview']: st = 'OPEN (built: fires but the composer does not say it)'
                elif verify.get(i) == 'full': st = 'built (said on its board, verified whole)'
                elif verify.get(i, '').startswith('partial'): st = 'OPEN (built: says only part)'
                elif verify.get(i) == 'none': st = 'OPEN (built: says something else)'
                else: st = 'OPEN (built: not yet verified)'
            elif rows[i][0] == 'board-doubt':
                v = reboard.get(i)
                st = 'closed (re-boarded: claim false / not a board idea)' if v in ('false', 'not-on-board') else 'OPEN (re-boarded: build on his board)' if v == 'reboarded' else 'OPEN (wrong board: his board not found)' if v in ('not-found', 'unsure') else 'OPEN (wrong board, not yet resolved)'
            elif rows[i][0] in ('excluded', 'depth-dependent') and i in bannedWhy:
                st = 'OPEN (excluded for a reason the rules do not allow: build it)'
            elif rows[i][0] in ('excluded', 'depth-dependent') and stcheck.get(i) in ('wrong', 'unclear'):
                st = f'OPEN ({rows[i][0]} row {stcheck[i]} on the engine check)'
            else: st = 'status:' + rows[i][0]
            if st == 'status:not-built': st = 'OPEN (row says not built)'
            if st.startswith('OPEN'): opn.append(i)
            inc(st); continue
        if k in LESSON:
            lab = labels.get(i)
            if lab == 'remark': inc('set aside (remark)')
            elif lab == 'unsure': inc('OPEN lesson (labelled unsure)'); opn.append(i)   # w8: a word check found a close sentence, no labeller has read it
            elif lab and lab != 'none': inc('said')
            elif lab == 'none': inc('OPEN lesson'); opn.append(i)
            else: inc('OPEN lesson (unlabelled)'); opn.append(i)
        elif k in ('history', 'other-game', 'other'): inc('not a board idea')
        elif i in blabels:
            lab = blabels[i]
            if lab == 'none': inc('OPEN board'); opn.append(i)
            elif lab == 'unsure': inc('OPEN board (labelled unsure)'); opn.append(i)
            elif lab.startswith('partial:'): inc('OPEN board (partly said: strengthen)'); opn.append(i)
            elif lab == 'board-doubt':
                v = reboard.get(i)
                if v in ('false', 'not-on-board'): inc('closed (re-boarded: claim false / not a board idea)')
                else: inc('OPEN (re-boarded: build on his board)' if v == 'reboarded' else 'OPEN (wrong board: his board not found)' if v in ('not-found', 'unsure') else 'OPEN (wrong board, not yet resolved)'); opn.append(i)
            elif lab == 'not-chess': inc('label:' + lab)
            else: inc('said (labelled)')
        elif g in ('exact', 'match'): inc('OPEN (word-graded ' + g + ', not labelled)'); opn.append(i)
        elif g == 'partial': inc('OPEN board (partial, unlabelled)'); opn.append(i)
        elif g is None: inc('OPEN (not graded)'); opn.append(i)
        else: inc('OPEN board'); opn.append(i)
    out[rn] = {'counts': dict(c), 'open': opn, 'grade': os.path.basename(gp)}
    tot.update(c)
    print(rn, os.path.basename(gp), dict(sorted(c.items())))
json.dump(STATUS, open(f'{ROOT}/audit-reports/danya-ledger-status.json', 'w'))
print('ALL OPEN:', sum(v for k, v in tot.items() if k.startswith('OPEN')))
json.dump(out, open(f'{ROOT}/audit-reports/danya-ledger.json', 'w'), indent=1)
