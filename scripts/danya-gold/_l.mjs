import {Chess} from 'chess.js';
const c=new Chess('2rqrnk1/1b3p2/p3p2Q/1p4P1/3P4/P1NB4/1P3PP1/2R1R1K1 b - - 0 22'); c.move('Qxd4'); console.log(c.fen());
