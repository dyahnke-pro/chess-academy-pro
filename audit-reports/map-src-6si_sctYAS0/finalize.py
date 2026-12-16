import json,collections,datetime
m=json.load(open('/home/claude/mapwork3/map.json'))
recs=m['records']
c=collections.Counter(r['status'] for r in recs)
sa=collections.Counter(r['why'].split(' (')[0] for r in recs if r['status']=='set-aside')
bk=collections.Counter(r['board']['kind'] for r in recs if r['status']=='mapped')
conf=sum(1 for r in recs if r['status']=='mapped' and r.get('screenConfirmed'))
out={'video':'6si_sctYAS0','title':'Strong Moves, Tricky Lines! | French Defense, Adv. Nimzowitsch (theory speedrun)','seat':'white',
'game':'FrankfurtAirport (White, 1256) - nubpiyu (1134), 15+10, chess.com 64218791327: 1-0, mate on ply 39',
'ideas':m['ideas'],'records_total':len(recs),
'generatedAt':'2026-12-16 '+datetime.datetime.utcnow().strftime('%H:%M')+' UTC',
'counts':{'mapped':c['mapped'],'set-aside':c['set-aside'],'unmapped':c['unmapped'],'mappedByBoard':dict(bk),'setAsideBy':dict(sa),
 'hasWhyFalse':sum(1 for r in recs if r['status']=='mapped' and not r['hasWhy']),'screenConfirmedMapped':conf,
 'added':[r['id'] for r in recs if r.get('added')]},
'how':{
 'ids':'0-161 are the gold ideas (data/danya-gold-transcript/6si_sctYAS0.json) in its order; 162+ are ideas in the transcript the gold lacks (added, tEstimated)',
 'fen':'board.fen is the position BEFORE board.move when a move is given, otherwise the position the idea describes; board.then are the moves he goes on to name after board.move; board.from + board.line replay to board.fen',
 'kinds':'game = a game position (a try from it is move/then); line = a position off the game, reached by board.line from a game position; general = a general idea tied to the board he says it on; none = set aside with no board',
 'evidenceKind':{
  'screen+words':'the idea board (before or after the named move) equals a board read off the video frames within 30 s of the idea (screenConfirmed gives the second, the gap and the source: the bank timeline, a gold frame read screenFen, or a gold frame check match)',
  'words+game-order':'live game, no frame read of this exact board within 30 s: the board is fixed by the moves he names, in game order (the live bank does not lag in this video: every bank board is the game position at its second)',
  'words+replay':'post-game review, no frame read of this board: rebuilt from the moves he names and replayed; moves he implies but does not name are listed in inferredMoves'},
 'checks':'tokens verified by code: wNf3 piece on square before the move; pwNf3 after the move; -f4 empty; N:x legal for the side not to move after move/then (a threat); V:a,b variation legal after the line/move/then; U:a,b legal from the idea board; X:w:h3:2 side attacks square at least n times after move/then; Z:w:h3:0 exactly n times',
 'engine':'engine notes and checkerFlag use local Stockfish, depth 18, multipv 3, on the record board; scores are from White\'s side',
 'selfCheck':'audit-reports/map-src-6si_sctYAS0/selfcheck.py replays every record from the game record alone and verifies every screenConfirmed claim; qg.py is the six-word guard against his captions'},
'records':recs}
json.dump(out,open('/home/claude/wt-map3/audit-reports/map--6si_sctYAS0.json','w'),indent=1,ensure_ascii=False)
with open('/home/claude/wt-map3/audit-reports/human-lines-map--6si_sctYAS0.jsonl','w') as f:
    for r in recs:
        if r.get('humanLine'):
            h=r['humanLine']; f.write(json.dumps({'id':f"6si_sctYAS0#{r['id']}",'t':r['t'],'kind':h['kind'],'moment':h['moment'],'gist':h['gist'],'setAside' if r['status']=='set-aside' else 'mapped':r.get('why','mapped')},ensure_ascii=False)+'\n')
print(out['counts'])
