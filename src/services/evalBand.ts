/**
 * evalBand — WHO IS BETTER, AND BY HOW MUCH, in one ladder (census
 * 2026-10-10; David approved the bands: "1 eval wording is fine").
 *
 * Seven ladders held seven sets of thresholds (30/100/250, 50/150, 50/150/300,
 * 50/150/400, 60/150/280/500, 80/250, 0.5/1.5 pawns), so +1.2 read "clearly
 * better" on one screen and "slightly better" on another. The BAND is decided
 * here once; each surface keeps its own wording (tense, seat, register) but
 * reads the band from this function, so no two can disagree about the
 * position.
 *
 *   |eval| < 0.5  level
 *   0.5 – 1.5     slightly better / worse
 *   1.5 – 3.0     clearly better / worse
 *   ≥ 3.0         winning / losing
 */
export type EvalBand = 'level' | 'slightly' | 'clearly' | 'decisive';

const EVAL_BAND_CP = { slightly: 50, clearly: 150, decisive: 300 } as const;

/** The band of an eval, by its size alone (the sign says for whom). */
export function evalBand(cp: number): EvalBand {
  const m = Math.abs(cp);
  if (m < EVAL_BAND_CP.slightly) return 'level';
  if (m < EVAL_BAND_CP.clearly) return 'slightly';
  if (m < EVAL_BAND_CP.decisive) return 'clearly';
  return 'decisive';
}

/** The plain words for a band, from the side it favours ('better') or the
 *  side it does not ('worse'). */
export function evalBandWords(band: EvalBand, side: 'better' | 'worse'): string {
  if (band === 'level') return 'level';
  if (band === 'decisive') return side === 'better' ? 'winning' : 'losing';
  return `${band} ${side}`;
}

/** How the engine rates a move that costs `costCp` beside its best: 'best'
 *  within ten centipawns, else 'about level with the best' — the one wording,
 *  read by every renderer that says it. */
export function nearBestWords(costCp: number | null): string {
  return costCp != null && costCp <= 10 ? 'best' : 'about level with the best';
}

/** The standing a line leaves the side `seat` in (the renderer's words read
 *  this one table). */
export type TryStanding = 'mate-for' | 'mate-against' | 'level' | 'little' | 'clearly' | 'winning';
const STANDING_OF_BAND: Record<EvalBand, TryStanding> = { level: 'level', slightly: 'little', clearly: 'clearly', decisive: 'winning' };
export function tryStandingOf(cp: number | null, mate: number | null, seat: 'w' | 'b'): { band: TryStanding; ahead: boolean } | null {
  if (mate !== null) return { band: (mate > 0) === (seat === 'w') ? 'mate-for' : 'mate-against', ahead: (mate > 0) === (seat === 'w') };
  if (cp === null) return null;
  const mine = seat === 'w' ? cp : -cp;
  // The band is the one eval ladder's (`evalBand`); only its names are this table's.
  return { band: STANDING_OF_BAND[evalBand(mine)], ahead: mine > 0 };
}
