import json,glob,os,collections
os.chdir('.')
vid2r={}
for d in glob.glob('data/danya-gold-r[0-9]'):
  for f in os.listdir(d): vid2r[f.split('.')[0][:11]]=d.split('-')[-1]
byr=collections.defaultdict(set)
for f in sorted([g for g in glob.glob('scripts/danya-gold/fires-*.json')]):
  for x in json.load(open(f)):
    v=(x.get('video') or x.get('id','')).split('#')[0][:11]; byr[vid2r.get(v,'r1')].add(os.path.basename(f))
json.dump({k:sorted(v) for k,v in byr.items()},open('scripts/danya-gold/round-map-fires.json','w'),indent=0)
