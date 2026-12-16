import sys,chess,chess.engine
from lib import at
E=chess.engine.SimpleEngine.popen_uci('/usr/games/stockfish'); E.configure({'Hash':256,'Threads':1})
def pv(ply,line,d=18,mp=3):
    b=at(ply,line.split())
    inf=E.analyse(b,chess.engine.Limit(depth=d),multipv=mp)
    return [(str(i['score'].white()), b.variation_san(i['pv'][:10])) for i in inf]
if __name__=='__main__':
    for arg in sys.argv[1:]:
        p,l=arg.split(':',1); print(arg); [print('   ',x) for x in pv(int(p),l)]
    E.quit()
