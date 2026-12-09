import {Chess} from 'chess.js';
const c=new Chess('r4rk1/p1p4p/2p2p2/3p1RpQ/3q4/2NB4/PPP3PP/R6K w - - 0 19');
console.log(c.ascii()); console.log(c.moves().filter(m=>/x|\+/.test(m)).join(' '));
