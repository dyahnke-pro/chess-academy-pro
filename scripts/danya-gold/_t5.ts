import { harmlessAttack } from '../../src/services/harmlessCheck';
console.log(harmlessAttack('rnbqkb1r/4pppp/p2p1n2/1p6/3PP3/2NB1N2/PP3PPP/R1BQK2R b KQkq - 1 7','b4'));
console.log(harmlessAttack('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1','e5'));
console.log(harmlessAttack('r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3','Bb5'));
