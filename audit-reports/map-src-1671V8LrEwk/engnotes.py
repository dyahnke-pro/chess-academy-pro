# engine notes: local Stockfish d18 multipv 3, scores from White's side (negative = Black better); F = his claim the engine refutes or qualifies (checkerFlag)
E={};F={}
E[2]="d18 on board 5: …Bc5 +0.07, …Nf6 +0.08 (both sound; the risk he means is practical)"
E[9]="d18 on board 11: …Bb4+ 0.00 best; after …Bb6, d5 +1.74: agrees the retreat lets White's centre roll"
E[10]=E[9]
E[14]="d18 on board 13: …Nxe4 -0.20 (the best move), …Bxd2+ 0.00: agrees it holds equality"
E[15]=E[14]; E[74]=E[14]
E[16]="d18 on board 14: Bxb4 -0.05 is best; after Nc3 Black is -1.21 better: agrees Nc3 is poor"
E[17]=E[16]
E[18]="d18 on board 15: …Nxd2 -1.21 best; …Nxc3 -0.42 (bxc3 …d5 and White's bishop stays): agrees, the knight takes the bishop"
E[19]="d18 on board 17: …Nxd4 -1.96, …O-O -1.95: agrees both are fine"
E[20]=E[19]; E[21]=E[19]; E[22]=E[19]
F[23]="After Nf3 …Re8+ d18 gives -1.85, a little less than the quiet …d5 (-2.22): the check is good but no stronger than calm development"
E[23]="d18 after Nf3 (board 18 + Nf3): …d5 -2.22; …Re8+ -1.85"
E[27]="d18 on board 21: …Be7 -2.56, …Bxc3 -2.43; …Bc5 -2.02 (Nde4 the best answer): agrees …Bc5 is slightly inaccurate"
F[28]="After …Bc5 Nde4 …Bb6, d18's best answer is a4 (-1.62); Nd5 gives -2.13, so the knight on d5 is not White's best try"
E[28]="d18 after …Bc5 Nde4 …Bb6: a4 -1.62; after Nd5, -2.13"
E[29]="d18 on board 21: …Bxc3 -2.43, close to the best …Be7 -2.56: agrees"
E[31]="d18 on board 23: …Ne6 -2.54, …Nf5 -2.31, …Nc6 -2.17; …d5 -1.92"
F[31]="…d5 is the least good of the moves he names: cxd4 …dxc4 Nxc4 gives back one of the two extra pawns (-1.92 against -2.54 for …Ne6)"
E[33]="d18 on board 25: …d5 -2.37, the best move: agrees"
E[37]="d18 on board 27: …Qd6 -2.48, …Be6 -2.46, …h6 -2.43; …Bf5 -2.41"
E[36]=E[37]
F[38]="d18 sees almost no difference: …Be6 -2.46, …Bf5 -2.41 (Qf3 then …g6 -2.34)"
E[39]=E[37]
E[40]="d18 on board 29: …h6 -2.70, …Qd6 -2.66, …Qf6 -2.48: fine"
E[43]="d18 after …Qxc3 Rxb7: -2.07 against …b6 -2.65 on board 31: agrees grabbing costs a little"
E[44]="d18 on board 31: …b6 -2.65 is the best move; …Na5 -2.44, …Rab8 -2.37: agrees"
E[48]=E[44]
E[49]="d18 after …d4: Qa4 -1.92 (…Bd5 Nxd4, the pawn falls); Qb5 -3.27 and Qc2 -3.46 are weaker"
F[49]="Of the two queen moves he names, only Qa4 wins the d4 pawn (-1.92); after Qb5 …Bf5 Black keeps it (-3.23)"
E[50]="d18 on board 33: …Rfd8 -2.99, …Na5 -2.85: agrees …Na5 is a good move"
F[53]="d18's best move on board 35 is …Qxc3 (-3.52, …c6 -3.23); after …Qxc3 Rec1 …Qxa3 Rxc7 Black stays clearly winning (-3.91), so Rec1 is not a reason to avoid it"
E[53]="d18 on board 35: …Qxc3 -3.52, …c6 -3.23, …Rfe8 -3.04; after …Qxc3 Rec1: …Qxa3 -3.91"
E[54]=E[53]; E[56]=E[53]
E[57]="d18 on board 37: …Bf5 -5.61, far ahead of …Bg4 -3.86: agrees"
E[59]="d18 after Ng5: …g6 -4.72 is the answer; …Qh3?? allows mate threats and +5.46"
E[60]="d18 on board 43: …Rae8 -5.76, …Rfe8 -5.66, …Qf6 -5.33; …h6 -4.96: both fine"
E[64]="d18 on board 45: …Rxe1 -5.84, the best move: agrees"
E[65]="d18 on board 49: …Qf6 -5.94, …g6 -5.82, …h6 -5.78: all equal"
E[66]=E[65]; E[67]=E[65]; E[84]=E[65]
E[93]="d18 on board 51: …Re1 -6.26 best, …Nc4 -6.04"
F[93]="…Re1 is the engine's best, but Black was already winning (-6.04 for …Nc4): it wins smoothly, it does not change the result at once"
E[68]="d18 on board 53: …Re8 -6.33, …Nc4 -6.26; …h5 -6.21: fine"
E[69]="d18 on board 55: …Nb7 -6.29; …d4 -6.30, …Nb3 -6.03: both win"
E[71]="d18 on board 14: Bxb4 -0.05 (…Nxb4 Bxf7+ …Kxf7 Qb3+): agrees"
E[72]="d18 after …Qe7: Qxe7+ -0.04 best; Qa3 …Nf6+ -0.25"
E[73]="d18 after …Kxe7: +0.01: agrees it is equal"
E[46]="d18: real board (king g8) -2.65; with the king on e8, +5.62 for White (Qxd5, Bb5 or Qa4 against the c6 knight): agrees"
E[96]="d18 with the pawn on c7: …Bf5 -5.05 is best (…Nc4 -3.43); after Qxd5 …Bxb1 -4.94: agrees"
E[55]=E[53]
