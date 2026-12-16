import json,collections,datetime
m=json.load(open('map.json'))
recs=m['records']
c=collections.Counter(r['status'] for r in recs)
sa=collections.Counter(r['why'].split(' (')[0] for r in recs if r['status']=='set-aside')
bk=collections.Counter(r['board']['kind'] for r in recs if r['status']=='mapped')
out={'video':'358seoKegqA','title':'Settle for a Draw!?! | Scandinavian Defense | GM Naroditsky’s Theory Speed Run','seat':'white','ideas':m['ideas'],
'generatedAt':'2026-12-15 '+datetime.datetime.utcnow().strftime('%H:%M')+' UTC',
'counts':{'mapped':c['mapped'],'set-aside':c['set-aside'],'unmapped':c['unmapped'],'mappedByBoard':dict(bk),'setAsideBy':dict(sa)},
'how':{
 'fen':'board.fen is the position BEFORE board.move when a move is given, otherwise the position the idea describes; board.then are the moves he goes on to name after board.move; board.from + board.line replay to board.fen',
 'evidenceKind':{
  'screen+words':'live game, t <= 484s: the board on screen at each second is read from the chunks (bank boards not marked recovered)',
  'words+game-order':'live game, t >= 484.6s: the source timeline for these boards was recovered from move order, not read off the screen, and it lags the game (by about 16 plies at the end); the board is fixed by the moves he names, matched to the game order',
  'words+replay':'post-game review (t >= 2025s): no screen read exists, the board is rebuilt from the moves he names and replayed; moves he implies but does not name are listed in inferredMoves'},
 'checks':'tokens verified by code on the board: wNf3 piece on square before the move; pwNf3 after the move; -f4 empty; N:x legal for the side not to move (a threat); V:a,b variation legal after the line/move/then; U:a,b variation legal from the idea board; X:w:h3:2 side attacks square at least n times',
 'engine':'engine notes and checkerFlag use Stockfish (local, depth 16-18, multipv 3) on the record board',
 'selfCheck':'audit-reports/map-src-358seoKegqA/selfcheck.py replays every record from the game record alone; qg.py is the six-word guard against his captions'},
'records':recs}
json.dump(out,open('/home/claude/wt-map2/audit-reports/map--358seoKegqA.json','w'),indent=1,ensure_ascii=False)
with open('/home/claude/wt-map2/audit-reports/human-lines-map--358seoKegqA.jsonl','w') as f:
    for r in recs:
        if r.get('humanLine'):
            h=r['humanLine']; f.write(json.dumps({'id':f"358seoKegqA#{r['id']}",'t':r['t'],'kind':h['kind'],'moment':h['moment'],'gist':h['gist'],'setAside' if r['status']=='set-aside' else 'mapped':r.get('why','mapped')},ensure_ascii=False)+'\n')
print(out['counts'])
