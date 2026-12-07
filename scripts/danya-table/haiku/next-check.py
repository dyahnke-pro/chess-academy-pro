import json, os
taken = set(open('/home/claude/haiku/ctaken.txt').read().split()) if os.path.exists('/home/claude/haiku/ctaken.txt') else set()
for v in sorted(os.listdir('/home/claude/haiku/out')):
    ins = sorted(f[:-4] for f in os.listdir(f'/home/claude/haiku/in/{v}') if f.startswith('c'))
    outs = [c for c in ins if os.path.exists(f'/home/claude/haiku/out/{v}/{c}.json')]
    if len(outs) != len(ins): continue  # check only finished videos
    for a in range(0, len(ins), 30):
        k = f'{v}:{a}'
        if k in taken: continue
        if all(os.path.exists(f'/home/claude/haiku/out/{v}/{c}.check.json') for c in ins[a:a + 30]): continue
        open('/home/claude/haiku/ctaken.txt', 'a').write(k + '\n')
        print(v, a, min(len(ins), a + 30) - 1); raise SystemExit
print('NONE')
