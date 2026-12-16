import json,re,glob,sys
VID='PmStO-m1Eu4'
I=json.load(open('/home/claude/wt-b1/data/danya-gold-r8/PmStO-m1Eu4.json'))['ideas']
fp={r['id']:r for r in json.load(open('/home/claude/wt-map6/audit-reports/map--PmStO-m1Eu4.first-pass.json'))['records']}
segs=[]
for f in sorted(glob.glob(f'/home/claude/haiku/in/{VID}/c0*.txt')):
    for b in open(f).read().split('\n\n'):
        m=re.match(r'\[(TARGET|context) i=(\d+) t=([\d.]+)\] moves just played: (.*)',b)
        s=re.search(r'He says: "(.*)"',b,re.S)
        if m and m.group(1)=='TARGET': segs.append((float(m.group(3)),m.group(4).split('\n')[0],s.group(1) if s else ''))
segs=sorted(set(segs))
a,b=int(sys.argv[1]),int(sys.argv[2])
shown=set()
for i in range(a,b):
    g=I[i]; r=fp[i]; bd=r['board']
    loc=(bd.get('from',{}).get('ply'),bd.get('line'),bd.get('move'),bd.get('then')) if bd.get('fen') else None
    print(f"#{i} t={g['t']} {g['kind']} | {g['idea']} | gold moves {g.get('moves')} | loc {loc} {r['status']}")
    for s in segs:
        if g['t']-25<=s[0]<=g['t']+10 and s[0] not in shown:
            shown.add(s[0]); print(f"    [{s[0]}] ({s[1]}) {s[2][:900]}")
