"""Mark the gold ideas that are OPENING THEORY (David 2026-12-07: "If they are opening
theory that is another category to be saved for the theory tab"): the board he says it
over (the analysis board when there is one, else the idea's board) is a position of the
opening database (src/data/openings-lichess.json, every position along every named line).
Sets surface: 'theory' beside the register: the idea ALSO goes to the Theory tab and stays in Learn/Review (David: repeats between Theory and Learn are fine)."""
import json, glob, chess, re, collections
db = json.load(open('src/data/openings-lichess.json'))
book = set()
for e in db:
    b = chess.Board()
    for tok in re.sub(r'\d+\.(\.\.)?', ' ', e['pgn']).split():
        try: b.push_san(tok)
        except Exception: break
        book.add(' '.join(b.fen().split()[:2]))
key = lambda f: ' '.join(f.split()[:2])
c = collections.Counter()
for f in sorted(glob.glob('data/danya-gold-transcript/*.json')):
    d = json.load(open(f))
    for i in d['ideas']:
        if i.get('dropped'): continue
        on = i.get('screenFen') or i.get('fen')
        theory = bool(on) and key(on) in book
        if theory: i['surface'] = 'theory'
        else: i.pop('surface', None)
        c[(i['register'], 'theory' if theory else '-')] += 1
    json.dump(d, open(f, 'w'), indent=2, ensure_ascii=False); open(f, 'a').write('\n')
print(len(book), dict(c))
