import { Chess } from 'chess.js';
const fen = 'r1bqrnk1/1p2bpp1/p1pp1n1p/4p3/P3P3/2NPBN1P/BPPQ1PP1/R4RK1 w - - 4 12';
const c = new Chess(fen);
console.log(c.moves({verbose:true}).filter(x=>x.piece==='p').map(x=>x.san+':'+x.from+x.to).join(' '));
