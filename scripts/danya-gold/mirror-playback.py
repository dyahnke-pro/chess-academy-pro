#!/usr/bin/env python3
"""THE KEYED PLAYBACK: the locked game with ONLY the keyed sentences spoken, in his order
(the order of his ideas in the video). One line per sentence, said once. This is what the
coach says on a mirrored video; everything else is silent. usage: mirror-playback.py <video>"""
import json, sys
vid = sys.argv[1]; D = 'audit-reports/mirror'
key = json.load(open(f'{D}/mirror-{vid}.json'))['ideas']
m = json.load(open(f'{D}/map-{vid}.json')); m = m['records'] if isinstance(m, dict) and 'records' in m else m
m = {r['id']: r for r in (m if isinstance(m, list) else m.values())}
out = [f'# Keyed playback {vid}', '', 'Only the sentences that carry his ideas, in his order. A sentence is said once.', '']
seen = set(); n = 0; silent = 0
for i in sorted(m, key=lambda i: m[i]['t']):
    v = key.get(str(i))
    if not v or v['verdict'] == 'set-aside': continue
    t = int(m[i]['t']); stamp = f'{t // 60}:{t % 60:02d}'
    c = (v.get('coach') or {}).get('text')
    if v['verdict'] in ('whole', 'corrected') and c and not c.startswith('(same'):
        B = m[i].get('board') or {}
        line = v['coach'].get('line') or (B.get('line') if B.get('kind') == 'line' else None)
        # A sentence about a board INSIDE one of his lines is said with its line, or it reads as a claim about the game board.
        if line and not any(s.replace('…', '') in c for s in line[:1]):
            who = B.get('from', {}).get('fen', ' w ').split(' ')[1] if B.get('from') else 'w'
            say = ' '.join(('…' if (k % 2 == 0) == (who == 'b') else '') + s.replace('…', '') for k, s in enumerate(line))
            c = f'After {say}: {c[0].lower() + c[1:] if c[:2] in ("Yo", "Th") else c}'
        if c in seen: continue
        seen.add(c); n += 1
        out.append(f'**{stamp}**{" (corrected)" if v["verdict"] == "corrected" else ""} {c}'); out.append('')
    elif v['verdict'] not in ('whole', 'corrected'):
        silent += 1; out.append(f'*{stamp} — not yet: #{i} ({v["verdict"]})*'); out.append('')
open(f'{D}/playback-{vid}.md', 'w').write('\n'.join(out))
print(n, 'sentences spoken,', silent, 'ideas not yet said →', f'{D}/playback-{vid}.md')
