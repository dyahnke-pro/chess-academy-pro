import json,collections,datetime,sys
m=json.load(open('/home/claude/mapJ/map.json')); recs=m['records']
HL={55:('practical-advice','a piece up','Once ahead in material, trade pieces to make it count.'),
    150:('practical-advice','after an opening mistake','Give a pawn if it gets your king to safety.'),
    99:('practical-advice','looking for tactics','Run a simple checklist of forcing ideas every move.')}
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
out={'video':'J4WzTSR3hmo','title':'French, Nimzowitsch (…Nc6) | Top Gun speedrun | on the theory playlist','seat':'white',
'game':'FrankfurtAirport (White, his account) - rockyMcmarley (Black), 15+10, chess.com 61454432179, 1-0 by mate 36.Qg4# (71 plies); clocks.json index 0, bench data/danya-build-benchmark-r5; live t about 26-1391 s, review t about 1391-1950 s',
'ideas':len(recs),'records_total':len(recs),
'generatedAt':'2026-12-16 '+datetime.datetime.utcnow().strftime('%H:%M')+' UTC',
'counts':{'mapped':c['mapped'],'set-aside':c['set-aside'],'unmapped':c['unmapped'],'mappedByBoard':dict(bk),'setAsideBy':dict(sa),
 'hasWhyFalse':sum(1 for r in recs if r['status']=='mapped' and not r['hasWhy']),'screenConfirmedMapped':conf,
 'whatif':[r['id'] for r in recs if r['board'].get('kind')=='whatif'],'checkerFlags':sum(1 for r in recs if r.get('checkerFlag'))},
'how':{
 'setAside':'six categories: opinion (a verdict that cannot be checked on a board), remark (personal, popularity, history, study advice, questions), not-chess (stream notes), off-board (people, clock, opponent tendency; detail in whyDetail), other game, garbled (move names not fixed by his words); a board verdict that can be checked is mapped (ruling 2026-12-16)',
 'ids':'0-171 are the gold ideas (data/danya-gold-r5/J4WzTSR3hmo.json) in its order',
 'fen':'board.fen is the position BEFORE board.move when a move is given, otherwise the position the idea describes; board.then are the moves he goes on to name after board.move; board.from + board.line replay to board.fen',
 'game':'one game: board.game and board.from.game are 0 (clocks.json index 0); the student plays White',
 'kinds':'game = a game position (a try from it is move/then); line = a position off the game, reached by board.line from a game position (most review lines are engine lines he plays on the screen); general = a general idea tied to the board he says it on; whatif = a hypothetical board: the real game board from.fen with the change in whatifChange, checked legal by code; none = set aside with no board',
 'evidenceKind':{'screen+words':'the idea board (before or after the named move) equals a frame read within 30 s (the bank boards not marked recovered)',
  'words+game-order':'live game, no frame read of this board within 30 s: the board is fixed by the moves he names, matched to the game order (recovered bank boards are not frame reads)',
  'words+replay':'post-game review: rebuilt from the moves he names and replayed; moves he implies are in inferredMoves'},
 'sources':'his words are read from the video auto-captions (yt-dlp, kept local, reference only) and the transcript chunks in haiku/in/J4WzTSR3hmo',
 'checks':'tokens verified by code: wNf3 piece on square before the move; pwNf3 after; -f4 empty; N:x legal for the side not to move after move/then; V:a,b legal after the line/move/then; U:a,b legal from the idea board; X:w:h3:2 attacked at least n times after move/then; Z exactly n',
 'engine':'every mapped record has a local Stockfish depth-18 multipv-3 note (eng18.jsonl); checkerFlag where it disagrees with him; scores from White\'s side',
 'selfCheck':'audit-reports/map-src-J4WzTSR3hmo/selfcheck.py replays every record from the game record alone, verifies every screenConfirmed claim and what-if change, and runs the six-word guard'},
'records':recs}
D='/home/claude/wt-map6/audit-reports/'
json.dump(out,open(D+'map--J4WzTSR3hmo.json','w'),indent=1,ensure_ascii=False)
with open(D+'human-lines-map--J4WzTSR3hmo.jsonl','w') as f:
    for r in recs:
        if r.get('humanLine'):
            h=r['humanLine']; f.write(json.dumps({'id':f"J4WzTSR3hmo#{r['id']}",'t':r['t'],'kind':h['kind'],'moment':h['moment'],'gist':h['gist'],('setAside' if r['status']=='set-aside' else 'mapped'):r.get('why','mapped')},ensure_ascii=False)+'\n')
print(json.dumps(out['counts']))

# add play/review sections (2026-12-16)
import subprocess
subprocess.run(['python3','/home/claude/wt-map6/audit-reports/map-sections/sections.py','J4WzTSR3hmo',D+'map--J4WzTSR3hmo.json'],check=True)
