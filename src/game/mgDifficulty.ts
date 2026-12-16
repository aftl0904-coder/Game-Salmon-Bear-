/**
 * fix-play-8 §1: three difficulty phases over a ~120s run.
 * 0–40s easy (baseline), 40–80s mid (+up to 25%), 80s+ hard (+up to 25% from mid = +56% max from base,
 * but each step from previous max +25% of BASE).
 *
 * Mid = base * 1.25, Hard = base * 1.25 * 1.25 = base * 1.5625 — ticket says
 * 「每段每個參數最多 +25%」relative to prior tier / 而家已有參數.
 */
export type MgPhase = 'easy' | 'mid' | 'hard'

export const MG_PHASE_EASY_END_MS = 40_000
export const MG_PHASE_MID_END_MS = 80_000
/** Target run length for timed survival / pacing games. */
export const MG_TARGET_MS = 120_000

export function mgPhase(elapsedMs: number): MgPhase {
  if (elapsedMs < MG_PHASE_EASY_END_MS) return 'easy'
  if (elapsedMs < MG_PHASE_MID_END_MS) return 'mid'
  return 'hard'
}

/** Scale a baseline value by phase (+0% / +25% / +56.25%). */
export function mgScale(base: number, elapsedMs: number): number {
  const p = mgPhase(elapsedMs)
  if (p === 'easy') return base
  if (p === 'mid') return base * 1.25
  return base * 1.25 * 1.25
}

/** Inverse: shrink intervals (spawn gaps) by the same factors. */
export function mgInterval(baseMs: number, elapsedMs: number): number {
  const p = mgPhase(elapsedMs)
  if (p === 'easy') return baseMs
  if (p === 'mid') return baseMs / 1.25
  return baseMs / (1.25 * 1.25)
}

export function mgPhaseLabel(elapsedMs: number): string {
  const p = mgPhase(elapsedMs)
  return p === 'easy' ? '易' : p === 'mid' ? '中' : '難'
}
