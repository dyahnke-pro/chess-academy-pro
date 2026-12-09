# Builder b1 (reboard): turn an idea's row into a fire row on its re-board (readFen + san), in its own fires file;
# a "label" idea (no row) goes to fires-b1-reboard.json. Args: id computer claim [note]
# Or: id excluded "<why>" to set status excluded.
import json, sys, os
items = {i['id']: i for i in json.load(open('/home/claude/wt-r1/audit-reports/danya-work-reboarded.json'))}
i = items[sys.argv[1]]
f = 'scripts/danya-gold/' + (i['file'] if i['file'] != 'label' else 'fires-b1-reboard.json')
rows = json.load(open(f)) if os.path.exists(f) else []
r = next((x for x in rows if x['id'] == i['id']), None)
if r is None:
    v = i['id'].split('#')[0]
    seat = 'w'
    sp = f"data/danya-build-benchmark-{i['round']}/seats.json"
    if os.path.exists(sp): seat = json.load(open(sp)).get(v, 'w')
    r = {'video': v, 'id': i['id'], 'idea': i['idea'], 'fen': i['goldFen'], 'student': seat}
    rows.append(r)
note = f"Re-boarded (danya-work-reboarded): {i['check'][:200]}"
if sys.argv[2] == 'excluded':
    r.update({'status': 'excluded', 'why': sys.argv[3], 'readFen': i['readFen'], 'san': i['san']})
    r.setdefault('computer', 'tryLines'); r.setdefault('claim', '-')
else:
    for k in ('status', 'why'): r.pop(k, None)
    r.update({'readFen': i['readFen'], 'san': i['san'], 'computer': sys.argv[2], 'claim': sys.argv[3], 'note': (sys.argv[4] + ' ' if len(sys.argv) > 4 else '') + note})
json.dump(rows, open(f, 'w'), indent=2, ensure_ascii=False)
print(f, r['id'], r.get('status', 'FIRE'))
