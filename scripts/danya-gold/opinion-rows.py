"""Hand classification of mapped ideas under the opinion test (docs/danya-build/OPINION-TEST.md),
David 2026-12-16 "Drop the opinions from the percentages."  Rows not listed are BOARD (kept as judged).
O = opinion (dropped from counts). M = mixed: (new_verdict, opinion half dropped, reason).
Writes audit-reports/mirror/opinion-<video>.json.  usage: python3 scripts/danya-gold/opinion-rows.py"""
import json, os, subprocess
ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
MIR = os.path.join(ROOT, 'audit-reports', 'mirror')
JUDGE = {'FRuDd_oXz4': ['mirror--FRuDd_oXz4.json'], '6si_sctYAS0': ['judge-6si-v3.json'],
         '1671V8LrEwk': ['judge-1671-v2.json'], 'PmStO-m1Eu4': ['judge-PmStO-m1Eu4-v1.json'],
         '26ZXZEiudhA': ['judge-v4-a.json', 'judge-v4-b.json']}
def load(name):
    p = os.path.join(MIR, name)
    if os.path.exists(p): return json.load(open(p))
    return json.loads(subprocess.check_output(['git', '-C', ROOT, 'show', 'origin/danya-v4:audit-reports/mirror/' + name]))

O = {}  # video -> {id: reason}
M = {}  # video -> {id: (new_verdict, half_dropped, reason)}

O['1671V8LrEwk'] = {}
M['1671V8LrEwk'] = {
 '2': ('whole', 'risky for a beginner who does not know the theory', 'Ng5 hitting f7 twice is said'),
 '15': ('whole', 'looks risky', 'the grab is sound is said'),
 '21': ('whole', 'saves needless calculation', 'castling now, the pawn can wait, is said with the engine read'),
 '36': ('whole', 'not every piece needs a grand role', 'e6 guards d5 and f7 is said'),
 '43': ('whole', 'asks for calculation', 'Rxb7 takes the pawn back, so …Qxc3 wins nothing, is said'),
 '54': ('whole', 'annoying', 'c6 kicks the queen is said'),
 '55': ('whole', 'no need to calculate …Qxc3 lines (keep-it-simple advice)', 'the judge missed only the keep-it-simple tie; two pawns up and the sound …c6 are said'),
 '60': ('no-why', 'in a slower game he would take the e-file first', 'the checkable half (…h6 is also fine) is still not read'),
}

O['6si_sctYAS0'] = {
 '155': 'why he chose to analyse it (club-level interest); no board claim of its own',
}
M['6si_sctYAS0'] = {
 '14': ('whole', 'the likeliest plan for Black', 'Bd3 has the Greek gift ready against short castling is said'),
 '46': ('whole', 'he likes castling first', 'castling rules out checks on b4 is said'),
 '59': ('corrected', 'juicy', 'the mate claim is corrected with the engine line'),
 '61': ('whole', 'the more controlled move', 'the queen stays home guarding d4 is said'),
 '68': ('whole', 'it is not over, it needs technique', 'the queenside pieces have not developed is said'),
 '71': ('whole', 'tempting', 'the king escapes to f7 and g8 is said'),
 '105': ('whole', 'strong players know', '…f6 to remove e5 is said'),
 '110': ('whole', 'risky', 'with exact play Black holds is said'),
 '126': ('whole', 'the simplest choice', 'exf6 is not the strongest is said'),
 '129': ('whole', 'the complications after …Nxd4 that he avoided', 'Qe2 was also fine is said'),
 '139': ('whole', 'the line has real substance', 'several ways to stay close to level is said'),
 '150': ('whole', 'he was unsure', 'the queen was the only attacking piece is said'),
}

O['PmStO-m1Eu4'] = {
 '1': 'his motive: to show grandmaster-level preparation',
 '9': 'unimpressed by a4, "very positional": a style judgement (the engine has a4 near best)',
 '14': 'Black wants d4: a structure preference, not a read',
 '24': 'maxim: the threat can be worth more than the move',
 '56': 'maxim: small details matter most when they add up',
 '57': 'maxim: quiet positions are won by seeing more details',
 '62': 'the c-pawn "changes the character": no checkable content beyond #61',
 '67': 'his personal experience (he has seen Nd2 many times)',
 '75': 'his instinct prefers …Bb7 for livelier chances: taste',
 '77': 'maxim: more space does not protect from being overrun',
 '78': 'character: Black\'s initiative appears out of nowhere',
 '82': 'a messy fight he does not like: taste',
 '100': 'conceding d5 makes the game sharper: sharpness, no read',
 '112': 'maxim: in a Sicilian there is usually some trick',
 '123': 'character: dry QGD versus the Sicilian always holding a trick',
 '130': 'playing with fire: risk',
 '173': 'playing to win: ambition',
 '182': 'he likes central routes since you never know: taste',
 '211': 'maxim: you never know what job a piece will have',
 '226': 'the c-pawn "changes the whole position": no checkable content beyond #227',
 '232': 'his own choice as White (castles instead of a4): a preference',
 '293': 'a retreat is not a bad sign even if it feels like one: psychology',
 '348': 'psychology: mistakes come on autopilot after a phase change',
 '365': 'maxim: never trading minor pieces is not a rule',
 '370': 'the defence gets harder and harder: difficulty, no read',
 '375': 'meta remark (something concrete to apply), no claim',
 '386': 'in blitz he would choose it, easier to play: practicality',
 '387': 'White\'s play is simple and low-risk: practicality',
 '389': 'what he thinks his opponent missed: the opponent\'s mind',
}
M['PmStO-m1Eu4'] = {
 '0': ('missing', 'entry-level for beginners; he plays the line he knows best', 'naming …Nc6/…g6 as the Accelerated Dragon is still not said'),
 '3': ('missing', 'which he knows less well', 'naming …Nc6 Bb5 as the Rossolimo is still not said'),
 '5': ('whole', 'the one with the most reward', '…Nc6 is the least sound block (below …Bd7) is said'),
 '6': ('whole', 'dry, drawish play', '…Bd7 is a top move and the game stays level is said'),
 '7': ('whole', 'balances sharp play (balance of risk)', '…Nd7 as good as …Bd7 is said'),
 '8': ('whole', 'the choice of players who want to win', '…Nd7 is a respected master line, not dubious, is said'),
 '12': ('whole', 'the structure suits Black', 'd4 gives the open-Sicilian structure (majorities named) is said'),
 '16': ('whole', 'Black is waiting for d4', 'White can keep the centre closed (d4, Bc4, O-O, a5 all fine) is said'),
 '17': ('whole', 'quieter', 'd3 is playable is said'),
 '20': ('missing', 'ambitious; he tried it and did not like it', 'most players push d4 here (club statistics) is still not said'),
 '21': ('whole', 'the structure Black wants', 'd4 a top move with a small White plus, the Scheveningen structure, is said'),
 '22': ('whole', 'kept in reserve for when it matters most', '…a6 now is worse than …cxd4 (it can wait) is said'),
 '29': ('whole', 'only when really wanted', '…a6 is not forced (…Qc7 as good) is said'),
 '64': ('whole', 'White struggles to find a plan', 'level, and White\'s pieces keep retreating, is said'),
 '87': ('whole', 'hard to spot', 'the strong idea against Nxd6 is said'),
 '93': ('whole', 'looks like a concession', '…e5 leaves a hole on d5 is said'),
 '96': ('whole', 'decides many games, not the whole picture', 'the d5 hole is real is said'),
 '113': ('whole', 'keeps the game complicated', 'giving up d6 with …Nd7, still about the best, is said'),
 '120': ('whole', 'neat', 'the a6 bishop and d6 knight both hang is said'),
 '131': ('whole', 'too scary with a safe option', 'the queen can be trapped after Rdc1 is said'),
 '132': ('whole', 'poor risk for the reward', '…Qxc2 is a clear step down is said'),
 '143': ('whole', 'in practice White is unlikely to find it', '…Bxb4 could lose is said'),
 '147': ('no-why', 'the simplest', 'the Qxe5 tactics after …g6 are still not tied to it'),
 '148': ('whole', 'quieter', 'Qg3 with one threat on g7 is said'),
 '186': ('whole', 'sharp and messy', 'the king escapes via f6 and it may not be needed is said'),
 '189': ('whole', 'a trade he does not want (no reason given)', '…Bc6 allows Na7 and the trade, Black stays better, is said'),
 '197': ('whole', 'a good try for activity', 'Nd6 threatens the b7 bishop is said'),
 '208': ('whole', 'easy', 'Black is winning is said'),
 '212': ('whole', 'easy to overlook when fixed on mate', 'the …Ne2+ …Nxc3 fork is said'),
 '241': ('whole', 'stay flexible', 'a4 expands on the queenside is said'),
 '265': ('whole', 'wild', 'the engine idea Bxd7 then Bf4 is said'),
 '274': ('whole', 'unpleasant in practice', 'still about equal after …Bb7 is said'),
 '277': ('whole', 'made in a panic', '…e5 was a big mistake is said'),
 '279': ('whole', 'natural', '…Nc5 was better is said'),
 '291': ('missing', 'a lower-rated player might reject it', 'that f4 does not refute …Ne5 is still not said'),
 '299': ('missing', 'no grandmaster would play it, even in blitz', 'f4 is still not graded'),
 '301': ('whole', 'sharp', '…Rad8 was best is said'),
 '311': ('whole', 'looks tempting', 'Na7 comes at once is said'),
 '313': ('missing', 'he had not seen Na7', 'that White played the stretch perfectly is still not said'),
 '331': ('missing', 'extraordinary', 'the bishop\'s route b5-a6-c8-f5 is still not said'),
 '333': ('whole', 'inhuman', '…Qg6 lets White equalise is said'),
 '335': ('whole', 'no one finds that in a rapid game', '…Qf6 kept a bigger edge is said'),
 '338': ('whole', 'it looks like it only guards e4', 'Re1 is the decisive mistake and it guards e4 are said'),
 '366': ('whole', 'the general maxim (trade when you gain something concrete)', 'trading off the guard of c3 to win it is said on the board'),
 '380': ('no-why', 'do not lock onto (the pet-plan habit)', 'kept as method; …e5 is worse than …Nc5 is said, the habit is not'),
 '382': ('whole', 'very holdable', '…Nc5 keeps the position level is said'),
 '383': ('whole', 'remarkable', 'the Nbd6/Qg5 combination is said'),
 '384': ('whole', 'avoids risk and keeps it simple (his reason)', 'Nc4 is a playable alternative to Bxa6 is said'),
 '388': ('whole', 'very risky', 'Bxa6 was correct is said'),
 '35': ('no-why', 'the King\'s Indian analogy', 'the checkable half (solid despite less space) still lacks the space count'),
 '44': ('no-why', 'simple', 'the checkable half (…Qc7 develops) is still not said as development'),
}

O['FRuDd_oXz4'] = {
 '225': 'he is glad the opponent did not play …f5: his feeling (the board claim is #215-216)',
 '241': 'his own past belief that …Nh8 was forced',
 '334': 'what he sees first when he looks at a move: personal (the claim is #333)',
 '361': 'principle: what counts is which side\'s plan is easier (difficulty)',
 '362': 'the side with the easier plan was Black (difficulty)',
 '366': 'maxim: being able to change plans on the spot matters',
}
M['FRuDd_oXz4'] = {
 '2': ('whole', 'to test how it holds at this level', 'the Four Knights Scotch with Nf3 is said'),
 '22': ('whole', 'the opponent knows what he is doing', '…Ng6 is the right setup is said'),
 '40': ('whole', 'nasty', '…Nh5 heading for f4, and Kh2 preparing the reply, is said'),
 '82': ('whole', 'what he likes about h4', 'h5 knocks the g6 knight to h8 is said'),
 '88': ('whole', 'start with it and think afterwards', 'h5 can hardly hurt is said'),
 '91': ('whole', 'he admits he missed it', 'the …Nf4 line is said'),
 '110': ('whole', 'does not look that scary', 'White simply takes the pawn is said'),
 '111': ('whole', 'very nasty', 'Qh3 allows the queen check on g5 is said'),
 '114': ('corrected', 'he likes trading the bishops', 'Rae1 is corrected (far worse)'),
 '115': ('whole', 'things get scary', 'fewer pieces weaken the attack, the trade lets the rook in, are said'),
 '130': ('whole', 'interesting', 'Re4 is met by …g5 is said'),
 '131': ('whole', 'chosen because short of time', 'Kf1 is a safe move is said'),
 '138': ('whole', 'purely on intuition', 'White is close to mate is said'),
 '140': ('whole', 'very promising', 'no forced mate but White attacks is said'),
 '169': ('whole', 'he is not sure', 'd5 is well regarded is said'),
 '176': ('whole', 'far less scary than it looks', 'the queen takes g7 and holds is said'),
 '197': ('whole', 'a pleasant version', 'White a little better with the castling plan is said'),
 '210': ('whole', 'very nasty', 'early …f5 allows Ng5 and Ne6 is said'),
 '216': ('whole', 'it should be obvious', 'the exchange sac on f3 is the only way to save material is said'),
 '240': ('whole', 'he gives full credit', '…Nf4 was best is said'),
 '325': ('whole', 'lovely', 'Nxf4 against …g5 is said'),
 '330': ('whole', 'really nice', 'Re6 uses indirect defence is said'),
 '331': ('whole', 'when a threat makes you panic', 'the attacked piece need not be defended or moved (indirect defence) is said'),
 '352': ('whole', 'converted in a rather boring way', '…Ke8 would have resisted longer is said'),
}

O['26ZXZEiudhA'] = {
 '76': 'maxim: good moves follow one logic, none should look mysterious',
 '88': 'maxim: in the middlegame one pawn is not worth much',
}
M['26ZXZEiudhA'] = {
 '37': ('whole', 'tempting', 'Nc5 need not be rushed is said'),
 '70': ('whole', 'do not judge moves superficially', 'Ne2 is a good retreat is said'),
 '73': ('whole', 'annoying to face', 'h3 kills …Bg4, Black\'s main idea, is said'),
 '87': ('corrected', 'messy, above all in blitz', 'the checkable half (the grab is not worth a pawn) is corrected: Nxa6 is best and safe'),
 '162': ('corrected', 'above all in blitz', 'the checkable half (Nxa6 not worth it) is corrected'),
 '192': ('missing', 'to annoy him', 'h3 and a4 as one prophylactic thread is still not said'),
}

def main():
    for v, fs in JUDGE.items():
        J = {}
        for f in fs: J.update(load(f)['ideas'])
        out = {}
        for k, j in J.items():
            old = j['verdict']
            if old in ('set-aside', 'wait-map'): continue
            if k in O.get(v, {}):
                out[k] = {'class': 'opinion', 'half_dropped': None, 'old_verdict': old, 'new_verdict': 'opinion', 'reason': O[v][k]}
            elif k in M.get(v, {}):
                nv, half, why = M[v][k]
                out[k] = {'class': 'mixed', 'half_dropped': half, 'old_verdict': old, 'new_verdict': nv, 'reason': why}
            else:
                out[k] = {'class': 'board', 'half_dropped': None, 'old_verdict': old, 'new_verdict': old, 'reason': ''}
        for d in (O.get(v, {}), M.get(v, {})):
            for k in d: assert k in out, (v, k, 'not a counted judged row')
        json.dump(dict(sorted(out.items(), key=lambda x: int(x[0]))),
                  open(os.path.join(MIR, f'opinion-{v}.json'), 'w'), indent=1, ensure_ascii=False)
        print(v, len(out), 'opinion', len(O.get(v, {})), 'mixed', len(M.get(v, {})))
main()
