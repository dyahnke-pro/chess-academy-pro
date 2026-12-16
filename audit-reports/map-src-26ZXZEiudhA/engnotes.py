# engine notes: local Stockfish d18 multipv 3, scores from White's side (positive = White, the student, better); F = his claim the engine refutes or qualifies (checkerFlag)
E={};F={}
E[3]="d18 on board 10 (after …Nc6): Nb5 +0.86, d5 +0.84, a3 +0.60"
E[4]=E[3]
E[5]="d18 after d5: +0.84 (…Ne5 the best answer), about as good as the top move Nb5 +0.86; h3 gives +0.42"
F[5]="d18 sees no trouble holding the pawn after d5 (+0.84, close to the best move); the game's h3 is less (+0.42)"
E[6]="d18 after h3: +0.42 (…Bf5 the best answer); d5 +0.84 and Nb5 +0.86 score higher"
E[73]=E[6]
E[7]="d18 on board 12 (after …a6): a3 +0.75, g3 +0.58; Bc4 +0.35"
E[9]=E[7]; E[10]=E[7]
E[11]="d18 on board 14: O-O +0.64, the best move: agrees"
E[12]="d18 on board 15: …Be7 +0.59, Black's best: agrees"
E[13]="d18 on board 16: Bd3 +0.60, Re1 +0.56, Bg5 +0.51; Be3 +0.32: agrees Bg5 is better than Be3"
E[15]=E[13]
E[16]="d18 on board 18: Re1 +0.60; a4 +0.25 (after a4, …Rd8 is Black's best answer)"
E[18]=E[16]; E[17]=E[16]
E[20]="d18 on board 19 (before …Rd8): …Rd8 +0.36, Black's best; on board 20 White is +0.39 (Qe2), Ne2 +0.24"
E[21]=E[20]; E[22]=E[20]; E[70]=E[20]
E[24]="d18 on board 22 (after …Qb4): b3 +0.81, the best move; Bd3 …Qxb2 +0.53"
E[25]=E[24]; E[27]=E[24]
E[26]="d18 after Bb3 …Na5: Ba2 +0.87; after Ba2 …Qxb2, Bd2 +1.78 for White"
E[72]=E[26]
F[72]="…Qxb2 is no real problem in that line: after Bb3 …Na5 Ba2 …Qxb2, d18 gives Bd2 +1.78 for White. b3 is still the best move (+0.81)"
E[29]="d18 on board 24: Bd2 +0.84, Bc1 +0.70; Bxe7 +0.28"
E[30]=E[29]; E[31]=E[29]
F[30]="Not equal choices for d18: Bd2 +0.84, Bxe7 +0.28"
E[32]="d18 on board 26: Re1 +0.22, the best move: agrees"
E[33]=E[32]
E[34]="d18 on board 28: c3 +0.61, Ng3 +0.55: agrees"
E[35]=E[34]
E[36]="d18 on board 30: Ne4 +0.92, the best move: agrees"
E[37]="d18 on board 32: a5 +0.89, Neg5 +0.88; Nc5 +0.66 (…Bc8 the best answer): agrees there was no rush"
E[38]=E[37]
E[41]="d18 on board 34: Nxa6 +0.85 is the best move; Nxd7 +0.56; Nd3 +0.32 (and after Nd3, …Nc3 would be -0.40)"
F[41]="d18's best move here is Nxa6 (+0.85): after …Bc8, Bxd5 exd5 Nxc7 is +3.26 and after …Rdc8, +1.80. The knight is not stuck"
for k in (161,162,86,183,87): E[k]=E[41]
F[161]=F[41]; F[86]=F[41]
E[183]="d18 after Nxa6 …Bc8: Bxd5 exd5 Nxc7 +3.26 for White: agrees the knight gets out"
E[42]=E[41]; E[84]=E[41]; E[193]=E[41]
F[42]="After Nd3, d18 gives Black …Nc3 (Qc1 …Qxc1) at -0.40; Black played …Nce7 instead"
F[84]=F[42]
E[82]=E[41]; E[83]=E[41]
E[45]="d18 on board 36: Bxd5 +0.57, Nde5 +0.51, Nfe5 +0.41: both knight moves fine"
E[46]=E[45]; E[47]=E[45]
E[85]="d18 after Nfe5 …b5: Bxd5 +3.57 for White"
F[85]="The worry was unfounded: after Nfe5 …b5, Bxd5 is +3.57 for White (d18)"
E[48]="d18 on board 38: a5 +0.53, Bf1 +0.51, Bd3 +0.40: fine"
E[49]="d18 on board 39: Black's best is …Nc6 (+0.42); after …f6, Ng4 +1.23"
E[50]=E[49]; E[51]=E[49]; E[89]=E[49]; E[96]=E[49]
F[89]="…f6 cost about 0.8 (+0.42 to +1.23); the move that lost was …Qf4 (+3.54 against +1.29 for …Qh5)"
E[52]="d18 on board 41: …Qh5 +1.29 for White, …Qf4 +3.54, …Qg6 +5.89: the queen has one decent square"
E[53]="d18 on board 42: Rxe6 +3.31, the best move: agrees"
E[101]="d18 after Re4: …Qd6 -0.28 for White: agrees the queen escapes to d6"
E[71]="d18 after Rxe6 …Bf7: g3 +4.57 (the queen is still trapped)"
E[54]="d18 on board 43: …Nc3 +3.33 is Black's best; after …f5, g3 +5.08"
E[103]="d18 on board 43: after …c5, c4 +4.12; after …c6, c4 +4.69; after …f5, +5.08; Black's best is …Nc3 +3.33"
F[103]="…c5 and …c6 give the queen squares but White stays winning (+4.12/+4.69, d18); the gold's note of a Black resource …fxg4 does not hold"
E[104]="d18 after …c5: c4 +4.12, the best move: agrees"
E[55]="d18 on board 44: g3 +5.24, the best move: agrees"
E[56]=E[55]; E[99]=E[55]; E[100]=E[55]; E[166]=E[55]
E[57]="d18 on board 45: …Nc3 +5.15 (gxf4 …Nxd1 Nge5), …fxg4 +5.23: Black is lost either way"
E[59]=E[57]
E[58]="d18 on board 46: gxf4 +5.04, the best move: agrees"
E[74]=E[58]
E[60]="d18 on board 48: Nge5 +5.14 best; Rxd1 +4.22 (…fxg4)"
E[61]=E[60]; E[75]=E[60]; E[102]=E[60]
E[62]="d18 after …Nd5 Bc4: +6.06"
E[63]="d18 on board 52: Rxc7 +6.44, Ng5 +6.06: both winning"
E[64]="d18 on board 53: White +6 against any reply"
E[65]="d18 on board 54: Bc4 +6.28, the best move: agrees"
E[66]="d18 on board 56: Rd7 +6.42, the best move: agrees"
E[67]="d18 on board 58: Rxg7 +9.15, Rxd5 +8.48, Bxd5 +7.93: all winning"
E[68]="d18 on board 60: Bc6 +8.11, Bxa8 +6.93, Nxd7 +6.57: all winning"
E[0]="d18 on board 1: …e5 +0.39, …c5 +0.42 (…d5 not in the top 3; after exd5 …Qxd5 +0.70)"
E[2]="d18 on board 8: Nf3 +0.77, the best move"
E[14]="d18 on board 16: …e5 is legal for Black next; White +0.5 throughout"
E[23]="d18 on board 28 (the knight now on e2): c3 +0.61, Ng3 +0.55"
E[79]=E[20]; E[80]=E[32]
E[182]="d18 on the start board: Nf3 +0.33, d4 +0.28, e4 +0.27: all equal"
E[192]=E[16]
E[28]=E[24]
E[40]=E[41]; E[43]=E[45]; E[44]="d18 on board 33: …Bc8 +0.73 (best), …b6 +1.07: …b6 was a small concession"
E[39]=E[37]; E[76]=E[65]; E[81]=E[3]; E[88]=E[41]
# second game (6017411483): he plays Black, so negative = the student better
E[144]="d18 on g2 board 11: …Nxe4 +0.10, Black's best move: agrees"
E[107]=E[144]; E[168]=E[144]; E[179]=E[144]; E[105]=E[144]; E[167]=E[144]
E[108]="d18 on g2 board 12: Bxf7+ +0.09 is White's best move; Nxe4 -0.14"
E[169]=E[108]; E[109]=E[108]
F[169]="d18 rates Bxf7+ as White's best move here (+0.09, Nxe4 -0.14): it is not a mistake, just no advantage"
F[108]=F[169]
E[110]="d18 on g2 board 15: …d5 +0.09, …h6 +0.16: both fine"
E[170]=E[110]; E[111]=E[110]; E[180]=E[110]; E[147]=E[110]
E[146]="d18 after …d5 Neg5 …Rf8 Qe2: -0.88 for White (…Qd6), Black is fine"
F[146]="In the line he shows (…d5 Neg5 …Rf8 Qe2) d18 gives Black the better game (-0.88): the knight's trip is not a real danger there"
E[148]="d18 on g2 board 17: …b6 0.00, …Nd7 +0.03; …d5 (game) not in the top 3, all about equal"
E[112]=E[148]; E[113]=E[148]
E[114]="d18 on g2 board 19: …Nc6 +0.51 best; after …b6, Nd3 +0.74: agrees …b6 helps White a little"
E[172]=E[114]; E[115]=E[114]; E[171]=E[114]
E[185]="d18 on g2 board 20: Nd3 +0.53 best; Bf4 drops a piece (after …Rxf4 Black is about -5.7 by move 13)"
E[151]="d18 after Nd3 …Qd6: +0.62 for White (O-O); after Nd3 …g5, +0.56; after Bf4 …Rxf4 Nxf4 …Qxf4, -2.85"
E[152]=E[151]; E[181]=E[151]; E[149]=E[151]; E[153]=E[151]; E[155]=E[151]; E[156]=E[151]
E[150]="d18 after Nd3 (Black to move): +0.42; the h6 pawn covers g5, so Ng5 is answered by …hxg5"
F[150]="On this board the h6 pawn guards g5: Ng5 would lose the knight to …hxg5"
E[117]="d18 on g2 board 25: …b6 -5.65, the best move: agrees"
E[118]=E[117]
E[186]="d18 on g2 board 27: …Bf5 -5.37, the best move: agrees"
E[173]=E[186]
E[119]="d18 on g2 board 28: Qe2 -5.52 best for White; Black clearly winning"
E[120]="d18 on g2 board 29: …Rxf3 -5.83, …a5 -5.73: agrees …a5 is good"
E[122]=E[120]; E[174]=E[120]; E[121]="d18 on g2 board 30: Ne5 -5.51, Qe2 -5.54; Black winning whatever White does"
E[187]="d18 after g4: …Rxf3 -6.67: agrees"
E[124]="d18 on g2 board 31: …Nxe5 -5.52, the best move; after Qxf4 …Nd3+, -7.98"
E[154]=E[124]; E[123]=E[124]; E[175]=E[124]; E[125]=E[124]
E[126]="d18 on g2 board 33: …Bxe5 -5.57, the best move (Qxd5+ …Qxd5 follows)"
E[127]="d18 on g2 board 37: …a4 -5.65, …Bf6 -5.54, …Bd6 -5.47: agrees, both bishop moves fine"
E[188]=E[127]; E[158]=E[127]; E[159]=E[127]; E[128]=E[127]
E[129]="d18 on g2 board 39: …Ra4 -5.58, …Be6 -5.52 (…c5 not in the top 3); after …a4, Nd4 -5.26"
E[176]=E[129]; E[130]=E[129]; E[177]=E[129]; E[131]=E[129]; E[157]=E[129]
E[132]="d18 on g2 board 44: b3 -4.45 is White's best; g4 (game) -4.83"
F[132]="b3 is White's best try by d18 (-4.45 against -4.83 for the game's g4): it does not make the position collapse, Black just stays winning"
E[133]="d18 on g2 board 47: …Bh4 -5.01, …Bc8 -4.97; after …Rb4+ Nb3, -5.48"
E[134]=E[133]
E[135]="d18 on g2 board 49: …Bc8 -5.50, …Rc4 -5.41, …c4 -5.30: agrees …c4 is fine, not the most precise"
E[189]=E[135]
E[136]="d18 on g2 board 53: …Rh4 -5.53, …Rf4 -5.02; …Rc8 -4.43"
E[137]=E[136]
E[190]="d18 on g2 board 55: …Rh4 -5.03, …g5 -4.94: agrees"
E[138]=E[190]
E[139]="d18 on g2 board 61: …g4 -5.73, …h5 -5.70: agrees"
E[140]=E[139]
E[141]="d18 on g2 board 67: …h3 -6.19, the best move"
E[142]="d18 on g2 board 71: …Bxc3 -6.48, …Rxc3+ -6.17: both winning"
E[160]=E[142]; E[178]=E[142]; E[143]=E[142]
E[191]="d18 after Bd3 (g2 board 10 + Bd3): +0.48 (…c5 or …Nc6)"
E[145]="d18 after Bd3 …Nxe4 Nxe4 …d5: +4.11 for White"
F[145]="On this board the trick fails: after Bd3 …Nxe4 Nxe4 …d5 the knight retreats and White keeps the piece (+4.11, d18); his line comes from a Pirc position the game never reached"
