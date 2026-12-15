// Why the king cannot get out of the checks (mirror -FRuDd_oXz4 #259, #260):
// after gxf4 …Qh4+ Kg2 …exf4 Bxc5, …Qg5+ and …Qh4+ repeat; Kf3 is mated and
// the knight block on h3 stands on a square attacked twice.
import { describe, it, expect } from 'vitest';
import { perpetualInLine, perpetualEscapes } from './repeatingChecks';
import { renderLinePerpetual } from './teachingSentence';

const BEFORE = 'r1b2rk1/p1p2ppp/1p1p4/2nP3P/2P1Pp1q/3BB3/P1P2PK1/R2Q1RN1 w - - 0 19';
const LINE = ['e3c5', 'h4g5', 'g2h2', 'g5h4', 'h2g2', 'h4g5', 'g2h2', 'g5h4'];

describe('the ways out of a perpetual that fail at once', () => {
  it('Kf3 is mated, and the blocks stand on squares attacked twice', () => {
    const r = perpetualInLine(BEFORE, LINE, 0, null);
    expect(r?.p.checks.slice(0, 2)).toEqual(['Qg5+', 'Qh4+']);
    const e = perpetualEscapes(r!.fen, r!.p);
    expect(e).toContainEqual({ san: 'Kf3', black: false, why: 'mate', mate: 'Qg4#' });
    expect(e).toContainEqual({ san: 'Nh3', black: false, why: 'block-hit', square: 'h3', hits: 2 });
    const t = renderLinePerpetual({ mine: false, isTry: true, path: ['Bxc5'], piece: 'queen', squares: ['g5', 'h4'], king: 'g2', forced: false, boardKey: 'k', escapes: e });
    expect(t).toMatch(/The king cannot run: Kf3 is met by …Qg4#\./);
    expect(t).toMatch(/Blocking fails too: .*Nh3 puts a piece on h3, which is attacked twice\./);
  });
  it('no escapes handed over: the sentence is the old one', () => {
    const t = renderLinePerpetual({ mine: false, isTry: true, path: ['Bxc5'], piece: 'queen', squares: ['g5', 'h4'], king: 'g2', forced: false, boardKey: 'k' });
    expect(t).not.toMatch(/cannot run|Blocking/);
  });
  it('a king step that is not mated is not listed', () => {
    const r = perpetualInLine(BEFORE, LINE, 0, null);
    expect(perpetualEscapes(r!.fen, r!.p).some((x) => x.san === 'Kh1')).toBe(false);
  });
});
