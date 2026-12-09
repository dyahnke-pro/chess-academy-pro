import { factsOn } from '../src/test/danyaFactsOn';
const [fen, san] = process.argv.slice(2);
const f = factsOn(fen, san, 'w', { video: 'Nd2NeAbF3k8' }); console.log(f.length); for (const x of f) if (x.text.length < 230) console.log(`${x.computer}: ${x.text}`);
