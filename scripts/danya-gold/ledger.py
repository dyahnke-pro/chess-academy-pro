#!/usr/bin/env python3
"""THE NOTHING-LEFT-BEHIND LEDGER (David 2026-12-09). Over every round: each idea must end
BUILT (a fire row), or with a STATUS row (board-doubt / excluded / depth-dependent / not-built + why),
or be graded covered (exact/match), or be a labelled remark. Everything else is OPEN.
  board ideas: open when graded missing/partial-less (missing) and no row
  lesson ideas: open when labelled 'none' (or not yet labelled) and no row
python3 -I scripts/danya-gold/ledger.py  -> audit-reports/danya-ledger.json"""
import json, glob, os, collections
ROOT = __file__.rsplit('/scripts/', 1)[0]
LESSON = {'practical', 'principle', 'habit'}
rows = collections.defaultdict(list)
for f in glob.glob(f'{ROOT}/scripts/danya-gold/fires-*.json'):
    for r in json.load(open(f)): rows[r['id']].append(r.get('status') or 'fire')
# PROOF OF BUILT (David 2026-12-09): a fire row is BUILT only when (1) the fires check saw it fire
# (audit-reports/danya-fires-proof.jsonl holds what the computer actually said) AND (2) a labeller read
# that text against his idea and said it is the whole idea (audit-reports/danya-verify-*.json, label
# 'full') and (3) the Review composer SAYS it on that board (proof spokenReview, David 2026-12-09:
# "In the position the computer was made from, it needs to be 100% said"). A word-grader 'match' is never proof (it is fully right only 30-74% of the time).
proof = {}
pp = f'{ROOT}/audit-reports/danya-fires-proof.jsonl'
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
for rp in glob.glob(f'{ROOT}/audit-reports/danya-reboard-[ab].json'):
    for e in json.load(open(rp)): reboard[e['id']] = e['verdict']
# A STATUS ROW IS CHECKED TOO (the builder-done stop): an excluded / depth-dependent row the engine
# checker found wrong or could not confirm reopens.
stcheck = {}
for sp in glob.glob(f'{ROOT}/audit-reports/danya-status-*checked.json'):
    for e in json.load(open(sp)): stcheck[e['id']] = e['verdict']
out = {}; tot = collections.Counter()
for jp in sorted(glob.glob(f'{ROOT}/audit-reports/danya-grade-jobs-r*.json')):
    rn = jp.split('-')[-1][:-5]
    gp = f'{ROOT}/audit-reports/danya-grade-final-{rn}.json'
    if not os.path.exists(gp): gp = f'{ROOT}/audit-reports/danya-grade-{rn}.json'
    # A round with no grade file is NOT skipped: every idea in it is open until graded.
    grades = {x['id']: x for x in json.load(open(gp))} if os.path.exists(gp) else {}
    labels = {}
    lp = f'{ROOT}/audit-reports/danya-labels-{rn}.json'
    if os.path.exists(lp): labels = {e['id']: e['label'] for e in json.load(open(lp))}
    blabels = {}
    for bp in glob.glob(f'{ROOT}/audit-reports/danya-board-labels-{rn}*.json'):
        blabels.update({e['id']: e['label'] for e in json.load(open(bp))})
    for mp in glob.glob(f'{ROOT}/audit-reports/danya-board-labels-match*.json'):
        blabels.update({e['id']: e['label'] for e in json.load(open(mp)) if e.get('round') == rn})
    c = collections.Counter(); opn = []
    for j in json.load(open(jp)):
        i = j['id']; k = j.get('kind'); g = grades.get(i, {}).get('grade')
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
                st = 'closed (re-boarded: claim false / not a board idea)' if v in ('false', 'not-on-board') else 'OPEN (re-boarded: build on his board)' if v == 'reboarded' else 'OPEN (wrong board, not yet resolved)'
            elif rows[i][0] in ('excluded', 'depth-dependent') and stcheck.get(i) in ('wrong', 'unclear'):
                st = f'OPEN ({rows[i][0]} row {stcheck[i]} on the engine check)'
            else: st = 'status:' + rows[i][0]
            if st == 'status:not-built': st = 'OPEN (row says not built)'
            if st.startswith('OPEN'): opn.append(i)
            c[st] += 1; continue
        if k in LESSON:
            lab = labels.get(i)
            if lab == 'remark': c['remark'] += 1
            elif lab and lab != 'none': c['said'] += 1
            elif lab == 'none': c['OPEN lesson'] += 1; opn.append(i)
            else: c['OPEN lesson (unlabelled)'] += 1; opn.append(i)
        elif k in ('history', 'other-game', 'other'): c['not a board idea'] += 1
        elif i in blabels:
            lab = blabels[i]
            if lab == 'none': c['OPEN board'] += 1; opn.append(i)
            elif lab.startswith('partial:'): c['OPEN board (partly said: strengthen)'] += 1; opn.append(i)
            elif lab == 'board-doubt':
                v = reboard.get(i)
                if v in ('false', 'not-on-board'): c['closed (re-boarded: claim false / not a board idea)'] += 1
                else: c['OPEN (wrong board, not yet resolved)' if v != 'reboarded' else 'OPEN (re-boarded: build on his board)'] += 1; opn.append(i)
            elif lab == 'not-chess': c['label:' + lab] += 1
            else: c['said (labelled)'] += 1
        elif g in ('exact', 'match'): c['OPEN (word-graded ' + g + ', not labelled)'] += 1; opn.append(i)
        elif g == 'partial': c['OPEN board (partial, unlabelled)'] += 1; opn.append(i)
        elif g is None: c['OPEN (not graded)'] += 1; opn.append(i)
        else: c['OPEN board'] += 1; opn.append(i)
    out[rn] = {'counts': dict(c), 'open': opn, 'grade': os.path.basename(gp)}
    tot.update(c)
    print(rn, os.path.basename(gp), dict(sorted(c.items())))
print('ALL OPEN:', sum(v for k, v in tot.items() if k.startswith('OPEN')))
json.dump(out, open(f'{ROOT}/audit-reports/danya-ledger.json', 'w'), indent=1)
