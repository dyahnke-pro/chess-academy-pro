# Builder b1 (r6): add a fire row to fires-b1r6.json. Args: id computer claim [san] [readFen] [note]
import json, sys, os
p = 'scripts/danya-gold/fires-b1r6.json'
rows = json.load(open(p)) if os.path.exists(p) else []
w = {i['id']: i for i in json.load(open('scripts/danya-gold/work-b1r6.json'))}
seats = json.load(open('data/danya-build-benchmark-r6/seats.json'))
i = w[sys.argv[1]]
a = sys.argv[1:] + [''] * 6
r = {'video': i['id'].split('#')[0], 'id': i['id'], 'idea': i['idea'], 'fen': i['fen'], 'san': a[3] or i['moves'][0], 'student': seats[i['id'].split('#')[0]], 'computer': a[1], 'claim': a[2]}
if a[4]: r['readFen'] = a[4]
if a[5]: r['note'] = a[5]
rows = [x for x in rows if x['id'] != r['id']] + [r]
json.dump(rows, open(p, 'w'), indent=2, ensure_ascii=False)
print('rows', len(rows))
