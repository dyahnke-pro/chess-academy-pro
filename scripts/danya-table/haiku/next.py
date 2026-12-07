import json, os, sys
jobs = json.load(open('/home/claude/haiku/jobs50.json'))
taken = set(open('/home/claude/haiku/taken.txt').read().split()) if os.path.exists('/home/claude/haiku/taken.txt') else set()
for v, a, b in jobs:
    k = f'{v}:{a}'
    if k in taken: continue
    done = all(os.path.exists(f'/home/claude/haiku/out/{v}/c{c:03d}.json') for c in range(a, b))
    if done: continue
    open('/home/claude/haiku/taken.txt', 'a').write(k + '\n')
    print(v, a, b - 1); break
else:
    print('NONE')
