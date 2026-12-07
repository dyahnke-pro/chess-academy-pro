import { describe, expect, it, afterEach } from 'vitest';
import { factKind, handOver, passRate, setDanyaPassTableForTests, tryOnItsFace, type PassTable, type PassableFact } from './danyaPass';

const TABLE: PassTable = {
  base: 0.05,
  m: 5,
  tau: 0.03,
  computers: { moveJob: [100, 30], computeMoveFundamentals: [100, 10], tryLines: [1000, 20], boardPlanFacts: [190, 0] },
  kinds: { 'tryLines:try:#:hits': [100, 8], 'tryLines:try:#:plan': [500, 2] },
};

const fact = (p: Partial<PassableFact>): PassableFact => ({ id: 'moveJob:x', computer: 'moveJob', idea: 'guard', group: 'move', squares: ['e5'], text: 'a line', ...p });

afterEach(() => setDanyaPassTableForTests(null, 'lesson'));

describe('the handover (danyaPass)', () => {
  it('a fact kind is its id with squares, moves and numbers blanked', () => {
    expect(factKind('tryLines:try:e2e4:hits:f7')).toBe('tryLines:try:#:hits');
    expect(factKind('tryLines:try:e7e8q:plan:d4,e5')).toBe('tryLines:try:#:plan');
    expect(factKind('evalWords:standing~eval~120~3~~standing:level')).toBe('evalWords:standing~eval~N~N~~standing:level');
  });

  it('a computer his talk never matched passes nothing; a kind he names passes above one he rarely does', () => {
    setDanyaPassTableForTests(TABLE, 'lesson');
    expect(passRate(fact({ computer: 'boardPlanFacts', id: 'boardPlanFacts:p' }), 'lesson')).toBe(0);
    const hits = passRate(fact({ computer: 'tryLines', id: 'tryLines:try:e2e4:hits:f7' }), 'lesson');
    const plan = passRate(fact({ computer: 'tryLines', id: 'tryLines:try:e2e4:plan:d4' }), 'lesson');
    expect(hits).toBeGreaterThan(0.03);
    expect(plan).toBeLessThan(0.03);
    const plain = fact({ computer: 'boardPlanFacts', id: 'boardPlanFacts:p', group: 'plan' });
    const { passed, held } = handOver([plain], 'lesson', new Set());
    expect(passed).toEqual([]);
    expect(held).toEqual([plain]);
  });

  it('a try that is not the move played and drops material at a glance is held; the move played is not', () => {
    const face = fact({ computer: 'tryLines', id: 'tryLines:try:e2e4:hits:f7', group: 'choices', tryEye: { p: 0.2, faceLoss: 3, played: false } });
    const played = { ...face, tryEye: { p: 0.2, faceLoss: 3, played: true } };
    expect(tryOnItsFace(face)).toBe(true);
    expect(tryOnItsFace(played)).toBe(false);
    setDanyaPassTableForTests(TABLE, 'lesson');
    expect(handOver([face, played], 'lesson', new Set()).passed).toEqual([played]);
  });

  it('one claim, one owner: two computers on one idea and square keep the kind he says more; other squares are other claims', () => {
    setDanyaPassTableForTests(TABLE, 'lesson');
    const job = fact({ computer: 'moveJob', id: 'moveJob:g' });
    const fund = fact({ computer: 'computeMoveFundamentals', id: 'fund:g' });
    const elsewhere = fact({ computer: 'computeMoveFundamentals', id: 'fund:h', squares: ['h4'] });
    const { passed, held } = handOver([fund, job, elsewhere], 'lesson', new Set());
    expect(passed).toEqual([job, elsewhere]);
    expect(held).toEqual([fund]);
  });

  it('an exempt fact always passes and owns nothing', () => {
    setDanyaPassTableForTests(TABLE, 'lesson');
    const named = fact({ computer: 'boardPlanFacts', id: 'boardPlanFacts:name', group: 'name' });
    expect(handOver([named], 'lesson', new Set([named])).passed).toEqual([named]);
  });
});
