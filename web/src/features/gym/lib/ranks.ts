// PR milestones and strength ranks. All the math is SQL (coach_025:
// fn_pr_state, fn_ranks); this is types, calls and the words and art for
// each tier. Art: public/gym — s<tier> scene, t<tier><division> emblem,
// b* badges.

import { rpc, type Base } from './api'

/** climb → ready (tap when the sets are done) → unlocked → attempt (next
 *  session with that lift) → hit | missed. goal = every milestone done. */
export type PrPhase = 'climb' | 'ready' | 'unlocked' | 'attempt' | 'hit' | 'missed' | 'goal'

export interface PrStep { step: number; work_lb: number; pr_lb: number; achieved_on: string | null }

export interface PrState {
  phase: PrPhase
  /** Pain logged on this lift in the last 14 days: unlocks wait. */
  held: boolean
  best_lb: number | null
  work_lb: number | null
  sets: number | null
  reps: number | null
  pr_lb: number | null
  warmups: { lb: number; reps: number }[] | null
  road: PrStep[]
}

/** brief.pr: exercise name → state. */
export type PrMap = Record<string, PrState>

export interface Rank {
  tier: number
  div: '' | 'I' | 'II' | 'III'
  name: string
  pct: number
  /** Progress through this division, 0–100. */
  fill: number
  next_name: string | null
}

export interface RankedLift {
  exercise: string
  label: string
  weight_lb: number
  reps: number
  on: string
  max_lb: number
  tested: boolean
  rank: Rank
  next_lb: number | null
  us_men_pct: number | null
}

export interface Badge { key: string; name: string; earned_on: string | null; note: string | null }

export interface RanksData extends Base {
  bodyweight_lb?: number
  overall?: Rank
  group_count?: number
  lifts?: RankedLift[]
  groups?: (RankedLift & { group: string })[]
  badges?: Badge[]
}

export type PrAction = 'unlock' | 'hit' | 'missed' | 'undo'
export interface PrResult { pr: PrMap; before: RankedLift | null; after: RankedLift | null }

export function prAction(exercise: string, action: PrAction, date: string): Promise<PrResult> {
  return rpc<PrResult>('gym_pr', { p_exercise: exercise, p_action: action, p_date: date })
}

export interface Tier { name: string; line: string; from: number }

/** Mirrors fn_rank's tiers; `from` is the percentile it starts at. */
export const TIERS: readonly Tier[] = [
  { name: 'Copper', line: 'The weight has you.', from: 0 },
  { name: 'Bronze', line: 'You stop fighting and breathe.', from: 5 },
  { name: 'Silver', line: 'You look up.', from: 20 },
  { name: 'Gold', line: 'You pick it up.', from: 35 },
  { name: 'Platinum', line: 'You learn to carry it.', from: 50 },
  { name: 'Emerald', line: 'It breaks you open.', from: 65 },
  { name: 'Diamond', line: 'You lift it over your head.', from: 80 },
  { name: 'Champion', line: 'You outgrew the weight.', from: 95 },
]

export const sceneSrc = (tier: number) => `/gym/s${tier}.webp`
export const emblemSrc = (tier: number, div = '') => `/gym/t${tier}${div}.webp`
export const badgeSrc = (key: string) => `/gym/${key}.webp`

export function lifterLine(pct: number): string {
  return pct < 5 ? 'Under 5% of lifters' : `Stronger than ${Math.round(pct)}% of lifters`
}

/** "245 × 6 × 3" */
export function milestoneText(p: Pick<PrState, 'work_lb' | 'reps' | 'sets'>): string {
  return `${p.work_lb} × ${p.reps} × ${p.sets}`
}
