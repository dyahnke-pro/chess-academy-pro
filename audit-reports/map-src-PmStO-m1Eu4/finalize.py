import json,collections,datetime,sys
m=json.load(open('/home/claude/mapP/map.json')); recs=m['records']
HL={132:('practical-advice','weighing a pawn grab','A pawn is not worth putting the whole game at risk.'),
    137:('practical-advice','opponent short of time','Give a time-pressed opponent hard problems to calculate.'),
    209:('practical-advice','after spotting a mate idea','Seeing a pretty mate should not blind you to simpler wins.'),
    348:('practical-advice','phase change','The first move of a new phase is where autopilot mistakes happen.')}
for r in recs:
    if r['id'] in HL: k,mo,g=HL[r['id']]; r['humanLine']={'kind':k,'moment':mo,'gist':g}
NORM={'off-board: clock':('off-board','clock'),'off-board: people':('off-board','people'),'off-board: other game':('other game',None),'judgement':('opinion',None)}
for r in recs:
    if r['status']=='set-aside' and r['why'] in NORM:
        cat,det=NORM[r['why']]
        if det: r['whyDetail']=det
        r['why']=cat
c=collections.Counter(r['status'] for r in recs)
sa=collections.Counter(r['why'] for r in recs if r['status']=='set-aside')
bk=collections.Counter(r['board']['kind'] for r in recs if r['status']=='mapped')
conf=sum(1 for r in recs if r['status']=='mapped' and r.get('screenConfirmed'))
out={'video':'PmStO-m1Eu4','title':'Unveiling the Power of the Exchange | Sicilian Defense | theory speedrun','seat':'black',
'game':'timo224 (White) - FrankfurtAirport (Black, his account), 15+10, chess.com 82021884419, 0-1, White resigned after 39...Ne2+ (78 plies); clocks.json index 0, bench data/danya-build-benchmark-r8; live t about 19-2190 s, review t about 2198-3630 s',
'ideas':len(recs),'records_total':len(recs),
'generatedAt':'2026-12-16 '+datetime.datetime.utcnow().strftime('%H:%M')+' UTC',
'counts':{'mapped':c['mapped'],'set-aside':c['set-aside'],'unmapped':c['unmapped'],'mappedByBoard':dict(bk),'setAsideBy':dict(sa),
 'hasWhyFalse':sum(1 for r in recs if r['status']=='mapped' and not r['hasWhy']),'screenConfirmedMapped':conf,
 'whatif':[r['id'] for r in recs if r['board'].get('kind')=='whatif'],'checkerFlags':sum(1 for r in recs if r.get('checkerFlag'))},
'how':{
 'setAside':'six categories: opinion (a verdict that cannot be checked on a board), remark (personal, popularity, history, study advice, questions), not-chess (stream notes), off-board (people, clock, opponent tendency; detail in whyDetail), other game, garbled (move names not fixed by his words); a board verdict that can be checked is mapped (ruling 2026-12-16)',
 'ids':'0-390 are the gold ideas (data/danya-gold-r8/PmStO-m1Eu4.json) in its order',
 'fen':'board.fen is the position BEFORE board.move when a move is given, otherwise the position the idea describes; board.then are the moves he goes on to name after board.move; board.from + board.line replay to board.fen',
 'game':'one game: board.game and board.from.game are 0 (clocks.json index 0); the student plays Black',
 'kinds':'game = a game position (a try from it is move/then); line = a position off the game, reached by board.line from a game position (most review lines are engine lines he plays on the screen); general = a general idea tied to the board he says it on; whatif = a hypothetical board: the real game board from.fen with the change in whatifChange, checked legal by code; none = set aside with no board',
 'evidenceKind':{'screen+words':'the idea board (before or after the named move) equals a frame read within 30 s (the 20 bank boards not marked recovered, t 19-554 s)',
  'words+game-order':'live game, no frame read of this board within 30 s: the board is fixed by the moves he names, matched to the game order (the bank times after about 550 s are recovered and lag the game by up to 15 plies, so the screen ply is not used)',
  'words+replay':'post-game review: rebuilt from the moves he names and replayed; moves he implies are in inferredMoves'},
 'sources':'his words are read from the transcript chunks in haiku/in/PmStO-m1Eu4 (reference only); a few stretches (about 905-949 s) are missing there and were read with the gold list',
 'checks':'tokens verified by code: wNf3 piece on square before the move; pwNf3 after; -f4 empty; N:x legal for the side not to move after move/then; V:a,b legal after the line/move/then; U:a,b legal from the idea board; X:w:h3:2 attacked at least n times after move/then; Z exactly n',
 'engine':'every mapped record has a local Stockfish depth-18 multipv-3 note (eng18.jsonl); checkerFlag where it disagrees with him; scores from White\'s side',
 'selfCheck':'audit-reports/map-src-PmStO-m1Eu4/selfcheck.py replays every record from the game record alone, verifies every screenConfirmed claim and what-if change, and runs the six-word guard'},
'records':recs}
D='/home/claude/wt-map6/audit-reports/'
json.dump(out,open(D+'map--PmStO-m1Eu4.json','w'),indent=1,ensure_ascii=False)
with open(D+'human-lines-map--PmStO-m1Eu4.jsonl','w') as f:
    for r in recs:
        if r.get('humanLine'):
            h=r['humanLine']; f.write(json.dumps({'id':f"PmStO-m1Eu4#{r['id']}",'t':r['t'],'kind':h['kind'],'moment':h['moment'],'gist':h['gist'],('setAside' if r['status']=='set-aside' else 'mapped'):r.get('why','mapped')},ensure_ascii=False)+'\n')
print(json.dumps(out['counts']))

# add play/review sections (2026-12-16)
import subprocess
subprocess.run(['python3','/home/claude/wt-map6/audit-reports/map-sections/sections.py','PmStO-m1Eu4',D+'map--PmStO-m1Eu4.json'],check=True)
