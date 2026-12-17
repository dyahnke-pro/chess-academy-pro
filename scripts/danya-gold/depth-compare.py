#!/usr/bin/env python3
"""OLD READS vs THE APP'S DEPTH, per video and surface (danya-depth, 2026-12-17).

Two walks of one video (walk-dump.ts): `old` on the bench's base reads (mostly
depth 12), `new` with DANYA_SURFACE_READS=1 (Learn 14; Review 16 + the depth-20
cost read). For every judged idea with a coach sentence (the mirror file for a
keyed video, else the judge file), is that sentence said on each surface in each
walk? An idea said at the old reads and not at the app's depth (or the reverse)
is listed: those are the honest misses (and gains).
Also the raw sentence diff per surface: sentences said in one walk and not the other.

usage: python3 scripts/danya-gold/depth-compare.py <video> <old.jsonl> <new.jsonl> [judge.json ...]
"""
import json, os, re, sys, collections, subprocess
SAN = r'…?(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?'
PRICE = r'\bthe engine rates (\S+) (?:(?:about|close to|nearly|roughly|far|much|more than|a little|slightly) )?(?:(?:a|half a|one|two|three|four|five|six|seven|eight|nine|ten|\d+(?:\.\d+)?) (?:pawns?|points?)(?: and a half)? )?(worse|lower|better)\b'


def one(s):
    s = re.sub(r', and (?:the game stays|you stay|they stay) [^.]*\.$', '.', s)
    s = re.sub(PRICE, r'the engine rates \1 ~ \2', s)
    a = re.match(r'^(You|They) (?:play|played|go|went|went for|chose|choose) (' + SAN + r')(?: —|,|:)? (?:which|it) ', s)
    if a: return f"{a[1]}|{a[2]}|" + s[a.end():]
    b = re.match(r'^(Your|Their) (' + SAN + r') ', s)
    if b: return ('You' if b[1] == 'Your' else 'They') + f"|{b[2]}|" + s[b.end():]
    return s


def sents(t):
    return [one(x) for x in re.split(r'(?<=[.!?])\s+', re.sub(r'\s+', ' ', t).strip()) if x]


ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
MIR = os.path.join(ROOT, 'audit-reports', 'mirror')


def load(name):
    p = os.path.join(MIR, name)
    if os.path.exists(p): return json.load(open(p))
    return json.loads(subprocess.check_output(['git', '-C', ROOT, 'show', 'origin/danya-v4:audit-reports/mirror/' + name]))


video, oldf, newf, *judges = sys.argv[1:]
v = video.lstrip('-')
ideas = {}
for j in (judges or [f'mirror--{v}.json']):
    d = load(j)
    ideas.update(d.get('ideas', d))
coach = {}  # id -> (verdict, sentences)
for k, x in ideas.items():
    t = (x.get('coach') or {}).get('text')
    if x.get('verdict') in ('whole', 'corrected', 'no-why') and t:
        coach[k] = (x['verdict'], x.get('section', 'play'), sents(t), t)


def said(path):
    out = {'review': collections.Counter(), 'learn': collections.Counter()}
    for l in open(path):
        r = json.loads(l)
        for surf, field in (('review', 'said'), ('learn', 'saidLive')):
            for x in r.get(field, []):
                for s in sents(x['text']):
                    out[surf][(r['game'], r['ply'], s)] += 1
    return out


O, N = said(oldf), said(newf)
plies = {}
for path in (oldf, newf):
    for l in open(path):
        r = json.loads(l); plies.setdefault((r['game'], r['ply']), r['san'])


def flat(c): return {s for (_, _, s) in c}


print(f'== {video}: {len(coach)} judged ideas with a coach sentence; {len(plies)} plies walked')
for surf in ('review', 'learn'):
    fo, fn = flat(O[surf]), flat(N[surf])
    so = {k for k, (_, _, ss, _) in coach.items() if all(s in fo for s in ss)}
    sn = {k for k, (_, _, ss, _) in coach.items() if all(s in fn for s in ss)}
    print(f'  {surf:6} judged ideas said: old {len(so)}  new {len(sn)}   | sentences said: old {sum(O[surf].values())}  new {sum(N[surf].values())}')
    for k in sorted(so - sn, key=lambda k: (ideas[k].get('ply') or 0)):
        print(f'    LOST  #{k} ply {ideas[k].get("ply")} [{coach[k][0]}/{coach[k][1]}] {coach[k][3][:150]}')
    for k in sorted(sn - so, key=lambda k: (ideas[k].get('ply') or 0)):
        print(f'    GAINED #{k} ply {ideas[k].get("ply")} [{coach[k][0]}/{coach[k][1]}] {coach[k][3][:150]}')
    # raw sentence diff, by ply
    ko, kn = set(O[surf]), set(N[surf])
    gone, came = ko - kn, kn - ko
    print(f'    raw: {len(gone)} sentence(s) only at old reads, {len(came)} only at app depth')
    for tag, ss in (('old-only', gone), ('new-only', came)):
        for (g, p, s) in sorted(ss)[:int(os.environ.get('SHOW', '12'))]:
            print(f'      {tag} g{g} ply {p} {plies.get((g, p))}: {s[:140]}')
