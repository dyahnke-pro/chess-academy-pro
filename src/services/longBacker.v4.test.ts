// The bishop that stood waiting (mirror 26ZXZEiudhA #159): …Bf6 (move 19)
// still stands on f6 when …Rxc3+ (move 36) lands, and it covers c3. Control:
// the same capture with the bishop only just arrived is not said.
import { describe, it, expect } from 'vitest';
import { longBackers } from './longBacker';
import { renderLongBacker } from './teachingSentence';

const GAME = 'e4 g6 d4 Bg7 Nf3 d6 h3 Nf6 Nc3 O-O Bc4 Nxe4 Bxf7+ Rxf7 Nxe4 h6 c3 d5 Nc5 Nc6 Bf4 Rxf4 Qd3 Qd6 O-O-O b6 Nb3 Bf5 Qd2 a5 Ne5 Nxe5 dxe5 Bxe5 Qxd5+ Qxd5 Rxd5 Bf6 f3 c5 Re1 a4 Nd2 a3 g4 axb2+ Kxb2 Rb4+ Nb3 c4 gxf5 cxb3 axb3 Rc8 Re3 g5 Rd7 Rh4 Rb7 Rxh3 Rxb6 h5 b4 h4 Kb3 Rh1 Ra6 h3 Ra2 h2 Rb2 Rxc3+ Rxc3 Bxc3 Kxc3 Rc1+ Kd2 h1=Q'.split(' ');

describe('longBackers', () => {
  it('…Rxc3+ works because of the bishop placed on f6 long before', () => {
    const l = longBackers(GAME).find((x) => x.capture === 'Rxc3+');
    expect(l).toMatchObject({ bishop: 'f6', square: 'c3', placed: 'Bf6', placedAt: 37 });
    expect(renderLongBacker(l!, 'b')).toBe('…Rxc3+ works because of your bishop on f6: it has stood there since …Bf6, seventeen moves ago, and it covers c3.');
  });
  it('control: a capture backed by a bishop that has just arrived is not said', () => {
    expect(longBackers('e4 e5 Nf3 Nc6 Bc4 Nd4 Nxd4 exd4 Bxf7+'.split(' ')).length).toBe(0);
  });
});
