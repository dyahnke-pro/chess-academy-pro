// One move's Review walk with the idea-less fact printed (DANYA_IDEA_DEBUG).
import { spokenOn } from '../../src/test/danyaFactsOn';
const [fen, san, student, video] = process.argv.slice(2);
const r = spokenOn(fen, san, student as 'w' | 'b', { video });
console.log('review lines', r.review.length);
