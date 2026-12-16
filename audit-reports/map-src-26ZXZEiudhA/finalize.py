import json,collections,datetime
m=json.load(open('/home/claude/mapwork5/map.json'))
recs=m['records']
c=collections.Counter(r['status'] for r in recs)
sa=collections.Counter(r['why'].split(' (')[0] for r in recs if r['status']=='set-aside')
bk=collections.Counter(r['board']['kind'] for r in recs if r['status']=='mapped')
conf=sum(1 for r in recs if r['status']=='mapped' and r.get('screenConfirmed'))
out={'video':'26ZXZEiudhA','title':'Grandmaster Naroditsky | Chess Speedrun | 2210','seat':'white',
'game':'SenseiDanya (White, 2216) - CrackrazorATM (Black, 2233), 5+0, chess.com 6017287136: 1-0, Black resigned after 31.Nxd7 (ply 61). Second game (David 2026-12-16: included): MiguelMejiaE (White, 2197) - SenseiDanya (Black, 2224), 5+0, chess.com 6017411483, Modern Defence, 0-1 by mate (88 plies), t about 979-1553 s, reviewed to about 1886 s; stored as game index 1 in data/danya-build-benchmark-r1/clocks.json (source: api.chess.com monthly archive PGN, every move legal; all 88 bank boards of that game agree); the student seat for game 1 is b',
'ideas':m['ideas'],'records_total':len(recs),
'generatedAt':'2026-12-16 '+datetime.datetime.utcnow().strftime('%H:%M')+' UTC',
'counts':{'mapped':c['mapped'],'set-aside':c['set-aside'],'unmapped':c['unmapped'],'mappedByBoard':dict(bk),'setAsideBy':dict(sa),
 'hasWhyFalse':sum(1 for r in recs if r['status']=='mapped' and not r['hasWhy']),'screenConfirmedMapped':conf,
 'added':[r['id'] for r in recs if r.get('added')]},
'how':{
 'ids':'0-191 are the gold ideas (data/danya-gold-transcript/26ZXZEiudhA.json) in its order; 192+ are ideas in the transcript the gold lacks (added, tEstimated)',
 'fen':'board.fen is the position BEFORE board.move when a move is given, otherwise the position the idea describes; board.then are the moves he goes on to name after board.move; board.from + board.line replay to board.fen',
 'game':'board.game and board.from.game: 0 = the benchmark game (clocks.json index 0, he plays White), 1 = the second game (clocks.json index 1, he plays Black); board specs for game 1 start with 2/ in recs_c.py',
 'kinds':'game = a game position (a try from it is move/then); line = a position off the game, reached by board.line from a game position; general = a general idea tied to the board he says it on; whatif = a hypothetical board he asks about: the real game board from.fen with the change in whatifChange (a piece moved, e.g. g8-e8), not reachable by moves, checked legal by code; none = set aside with no board',
 'evidenceKind':{
  'screen+words':'the idea board (before or after the named move) equals a board read off the video frames within 30 s of the idea (screenConfirmed gives the second, the gap and the source: the bank timeline, a gold frame read set from screen, or a gold frame check match)',
  'words+game-order':'live game, no frame read of this exact board within 30 s: the board is fixed by the moves he names, in game order (the bank\'s boards recovered from the game record, with interpolated times, are not counted as frame reads; its frame reads of plies 43-46 carry a wrong side to move, so those boards are words+game-order)',
  'words+replay':'post-game review, no frame read of this board: rebuilt from the moves he names and replayed; moves he implies but does not name are listed in inferredMoves'},
 'checks':'tokens verified by code: wNf3 piece on square before the move; pwNf3 after the move; -f4 empty; N:x legal for the side not to move after move/then (a threat); V:a,b variation legal after the line/move/then; U:a,b legal from the idea board; X:w:h3:2 side attacks square at least n times after move/then; Z:w:h3:0 exactly n times',
 'engine':'engine notes and checkerFlag use local Stockfish, depth 18, multipv 3, on the record board; scores are from White\'s side',
 'selfCheck':'audit-reports/map-src-26ZXZEiudhA/selfcheck.py replays every record from the game record alone and verifies every screenConfirmed claim; qg.py is the six-word guard against his captions'},
'records':recs}
json.dump(out,open('/home/claude/wt-map5/audit-reports/map--26ZXZEiudhA.json','w'),indent=1,ensure_ascii=False)
with open('/home/claude/wt-map5/audit-reports/human-lines-map--26ZXZEiudhA.jsonl','w') as f:
    for r in recs:
        if r.get('humanLine'):
            h=r['humanLine']; f.write(json.dumps({'id':f"26ZXZEiudhA#{r['id']}",'t':r['t'],'kind':h['kind'],'moment':h['moment'],'gist':h['gist'],'setAside' if r['status']=='set-aside' else 'mapped':r.get('why','mapped')},ensure_ascii=False)+'\n')
print(out['counts'])
