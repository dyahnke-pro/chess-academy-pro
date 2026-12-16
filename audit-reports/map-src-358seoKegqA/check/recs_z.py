# Map check (independent checker) overrides — see audit-reports/mapcheck--358seoKegqA.md
# 1) reasons he gives later, folded in
o(13,gist="White gives a check on b5, which should make sense: it develops the bishop and forces a Black piece onto d7.",why=True,note="Reason taken from the next sentence (chunk c001 i=7), the same as #14")
o(16,why=True,note="+The purpose is in the record (keep the extra pawn); his reason against it is #17/#19")
o(17,gist="Holding on to the extra pawn like this is the wrong approach in many openings: once Black plays …c6, Black gets strong positional compensation in the centre.",why=True,note="Reason from the next sentence (chunk c001 i=8), the same as #19")
o(82,gist="…Nh5 offers to swap the dark-squared bishops. White is not forced to take, but retreating to g3 would hand Black the two bishops and let the e7 bishop come to f6 to fight for d4, so White takes on e7.",why=True,note="+Reason from the following sentences (c008 i=38-40: the Bg3 retreat gives the bishop pair and …Bf6 fights for d4; he concludes that White should capture on e7)")
# 2) lines he names that the map had dropped
o(117,B='34|Qc2||Nd4|Nxd4 cxd4',gist="Qc2 is out because …Nd4 hits the queen with tempo; he names the trade Nxd4 …cxd4 that follows.",facts='bNc6 wQc2',note="Caption c011 i=48 'Queen C2 Knight T4 CD 94' = Qc2 …Nd4 Nxd4 …cxd4; the line was missing")
o(232,B='107|Kc8||Kxc6',gist="After Ra4 he fears the quiet …Kc8: after Kxc6 he thinks he may even be lost. He hopes for the check on d3 instead, which Black gives.",facts='',why=False,
  note="Caption c028 i=124 names Ra4, …Kc8, Kxc6 and says it may be lost: the line Ra4 …Kc8 Kxc6 was missing. Engine d18 after …Kc8 Kxc6: −0.06 (a draw), so his fear was not borne out; reason to be computed",flag="engine d18: after …Kc8 Kxc6 the position is −0.06, a draw, not lost for White")
o(316,gist="He did not see the knight heading for c2, but took on e3 anyway, the right decision: after a king move …Nc2 wins for Black; Rxe6 …Qf8, the rook on a1 falls and the pawn runs.",facts='bNe3 wRa1 wQe1 U:Kg1,Nc2,Rxe6,Qf8,Qf1,Nxa1',
  inf=['the king move out of check (Kg1) is not named; every king move loses: engine d18 Kg1 −3.59, Kh1 −3.85, Kf3 −4.73, against Rxe3 −0.06'],
  note="+His line 'Rook E6 Queen F8' (c041) is Rxe6 …Qf8 after …Nc2 (the e-file is open to White's queen, so Black cannot take the rook); the engine's own line is Kg1 Nc2 Rxe6 Qf8 Qf1 Nxa1")
# 3) the idea's board is the position after the try, as in video 1 (kind 'line')
o(39,B='12|dxc5 Qa5+ Nc3 Qxc5||Be3',inf=['Nc3 as the block to the check is not named. Settled by the board: he then wants Be3 and Nf3 to finish the minor pieces, so the block cannot stand on d2 (Bd2, Nd2 or Qd2 would block the c1 bishop from e3); Nc3 is the only developing block that leaves the bishop its path'])
o(45,B='14|Nc3 exd5 cxd5|',facts='wPd5 -c2 -c4 -e3 -e4')
o(49,B='14|dxe6 Bxe6||Qxd8+',facts='bQd8 wQd1 -d2 -d7 bBe6')
o(73,B='22|Bf4||Ne4',facts='bRf8 bNf6 -f7 -f5 wBf4')
o(74,B='22|Bf4 Ne4 Nxe4||Rxf4')
o(84,B='26|Bg3||Nxg3|hxg3')
o(94,B='28|Re1 Nf4||Bf1',facts='wBe2 wRe1 bNf4')
o(97,B='30|Nh4||Nf4',note="+Engine d18 after Nh4: …Nf4 −2.31 (agrees: Nh4 is bad)")
o(303,B='30|Nh4||Nf4')
o(100,B='30|Nh4 Nf4||gxf4|Qxh4',facts='wPg3 bNf4 wNh4 bQe7',note="Engine d18: gxf4 −4.02 (agrees: g3 is overloaded)")
o(111,B='32|Qc2||Nd4')
o(129,B='40|Nd5 Qf7||Nf4|e5',note="Engine d18: Nd5 −1.41 against Ne4 −1.12 (agrees that Ne4 is the move); the engine's own Nd5 line is …Qf7 Nf4")
o(131,B='42||h3',facts='bNg4',note="Ne4 and …Bc6 are the game moves 41-42; h3 is his planned next move, not played (the game went Qd2)")
o(172,B='62|Kg2||e3')
o(174,B='62|Kg2||e3')
o(199,B='76|a4||Ra2+',note="Engine d18 after a4: …Ra2+ 0.00; the danger he names is practical, not forced")
o(202,B='76|Rxe4||Qc6',note="+Engine d18 after Rxe4: …Qc6 +0.05 (the pin does not win)")
o(203,B='76|Rxe4||Rxa2+')
o(248,B='124|Ra4||Kc6',note="Engine d18 after Ra4: …Kc6 0.00 (Black can press, but it is a draw)")
o(310,B='43|Ne5 b3||Nf3+')
o(311,B='43|Ne5 b3 Nf3+|')
o(313,B='43|Ne5 Qd1||Nxc4|b3 Ne3',facts='',inf=['the covering move Qd1 is not named. Settled by his words: the cover must leave c4 loose and leave e3 free for the knight; Qe2 and Nd2 also guard c4, Re3 occupies e3, so Qd1 is the cover that fits','b3 before …Ne3 is White kicking the knight, not named'])
o(321,B='84|b4 Ra4||Rf4+|Ke6 bxa5')
o(323,B='83|Rb2||Rb4')
o(324,B='83|Rb2 Rb4||b6|cxb6',facts='')
o(326,B='83|Ra3||Rb4')
o(328,B='93|Rc3 Kd6|')
o(329,B='93|Rc3||Kd6')
o(341,B='85|Ke6 Rd6+ Ke5||Rb6')
# 4) inferred move replaced by the game's own move
o(134,facts='N:Bxe4 V:Qd2,Bxe4,Rxe4,Nxf2',inf=None,note="+The sequence now uses only the game's own moves (Qd2, …Bxe4, Rxe4) before …Nxf2; either recapture on e4 takes the knight's guard off f2")
# 5) wrong gist
o(213,gist="He mentions a wild line starting with White's rook going to d6, and does not finish it.",note="The rook on d4 is White's; the gold and the map had it as Black's")
# 6) engine flags on live claims
o(54,flag="engine d18: …fxe6 +0.31 is the better recapture (…Bxe6 +0.72); he later reverses his view himself (#166, #345)")
o(46,note="Engine d18: dxe6 +0.28 and Nc3 +0.34 are equal for the engine; 'more careful' is his practical judgement (the isolated d5 pawn)")
o(147,note="Engine d18: …Ne5 −1.23 against the game's …Bxe4 −0.09 (agrees)")
o(222,note="Engine d18: …Rb2 −0.25 against …Rc3 −3.04 and …Ke7 −3.11 (agrees it is not good for Black); …Rd2 is a blunder (+7.28)")
o(246,note="Engine d18: Rc1 0.00 and b7 0.00; 'does not work' means it does not win, which the engine agrees with")
o(120,note="+Engine d18 after …Nd4 Nxd4 cxd4: −0.97 (Nd5) / −1.46 (Ne4); Black is the better side there")
# 7) missed idea
r(357,'83||a5',"In the review: he had forgotten that Black can simply stop Rb4 by pushing …a5.",'o',facts='X:b:b4:1',note="Review c043 part 19/29 (he says he forgot Black could stop it with …a5); the same point as #210 in the live game. Engine d18 on the live board: …a5 −0.07, the top move")
RECS[357]['checked']=True
o(208,gist="He plays c5, a tricky move: an inaccurate reply would land Black in trouble. After the game he gives the point: if …Rb2, Rb4 defends b3 and hits b7 at once, and …b6 can be met by cxb6.",why=True,facts='V:Rb2,Rb4',note="Reason from the review (#323-#324, c042 part 18/29). Engine d18: c5 −0.06, level with the best")
# David's ruling (2026-12-15): no reason given -> hasWhy false and 'reason to be computed'
for _i,_R in RECS.items():
    if _R['st']=='m' and not _R['why'] and 'reason to be computed' not in (_R['note'] or ''):
        _R['note']=((_R['note']+'. ') if _R['note'] else '')+'No reason given by him anywhere in the video: reason to be computed from the board'
        _R['checked']=True
