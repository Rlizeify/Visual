// /gym data: one RPC per tab, all owner-gated in SQL (coach_012).
// The page shows what SQL returns; no coaching math lives here.

import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../../../lib/supabase'

export type Role = 'owner' | 'viewer'

export interface Base { role: Role; today?: string; updated_at?: string }

/** A failed gym_* call; `code` is the Postgres SQLSTATE when there is one. */
export class RpcError extends Error {
  code: string | null
  constructor(message: string, code: string | null) { super(message); this.code = code }
}

export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new RpcError(error.message || 'Request failed', error.code || null)
  return data as T
}

const STALE_MS = 5 * 60_000

/** Loads one gym RPC; reloads on demand and when the phone comes back
 *  to the tab after 5+ minutes (between sets, the morning after). */
export function useGym<T extends Base>(fn: string, args?: Record<string, unknown>) {
  const key = JSON.stringify(args ?? {})
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const loadedAt = useRef(0)
  const seq = useRef(0)

  const load = useCallback(async () => {
    const n = ++seq.current
    setLoading(true)
    try {
      const d = await rpc<T>(fn, JSON.parse(key))
      if (n !== seq.current) return
      setData(d); setError(null); loadedAt.current = Date.now()
    } catch (e) {
      if (n !== seq.current) return
      setError(e instanceof Error ? e.message : 'Request failed')
    } finally {
      if (n === seq.current) setLoading(false)
    }
  }, [fn, key])

  useEffect(() => { void load() }, [load])

  useEffect(() => {
    const onVis = () => {
      if (!document.hidden && Date.now() - loadedAt.current > STALE_MS) void load()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [load])

  /** Patch the loaded data in place (e.g. a swap's returned session). */
  const mutate = useCallback((fn: (d: T) => T) => {
    setData(d => (d ? fn(d) : d))
  }, [])

  return { data, error, loading, reload: load, mutate }
}

// ---- Shapes returned by the gym_* functions ---------------------------

export interface Lift {
  sort_order: number
  exercise: string
  muscle: string
  slot_position: string | null
  sets: number | null
  rep_low?: number | null
  rep_high?: number | null
  /** Last time's working-set reps, e.g. "10 / 9". */
  top_reps?: string | null
  keeper: boolean
  call: string | null
  cues: string | null
  target_lb: number | null
  last_date: string | null
  last_sets: string | null
  last_setting: string | null
  earned_up: boolean
  marked_up: boolean
  pain_last_time: boolean
  light_headed_before: boolean
  plateaued: boolean | null
  days_since_pr: number | null
  all_time_best: number | null
  /** True when this date's slot shows a swap, not the planned lift. */
  swapped?: boolean
  /** The lift the plan has in this slot (equals exercise when not swapped). */
  default_exercise?: string | null
}

/** gym_swap_options(p_date, p_slot): one row per candidate, sorted by rank. */
export interface SwapOption {
  exercise: string
  slot_position: string | null
  same_position: boolean
  rank: number
  is_default: boolean
  is_showing: boolean
  next_up: boolean
  keeper: boolean
  equipment: string | null
  rep_low: number | null
  rep_high: number | null
  cues: string | null
  last_date: string | null
  last_sets: string | null
  plateaued: boolean | null
  days_since_pr: number | null
}

/** gym_swap_exercise: `session` is that date's brief.session, same item shape. */
export interface SwapResult { result: string; session: Lift[] }

/** p_slot is always the session item's sort_order. */
export function swapOptions(date: string, slot: number): Promise<SwapOption[]> {
  return rpc<SwapOption[] | null>('gym_swap_options', { p_date: date, p_slot: slot }).then(r => r ?? [])
}

/** exercise null = undo the day's swap; keep = use it from now on. */
export function swapExercise(date: string, slot: number, exercise: string | null, keep = false): Promise<SwapResult> {
  return rpc<SwapResult>('gym_swap_exercise', { p_date: date, p_slot: slot, p_exercise: exercise, p_keep: keep })
}

/** Put a swap's returned session into gym_today / gym_day data for that date. */
export function withSession<T extends { brief?: Brief }>(d: T, date: string, session: Lift[]): T {
  if (!d.brief || d.brief.date !== date) return d
  return { ...d, brief: { ...d.brief, session } }
}

export interface WeekReview {
  week_of: string
  avg_weight_lb: number | null
  weigh_ins: number
  pct_change: number | null
  avg_kcal: number | null
  avg_target_kcal: number | null
  avg_protein_g: number | null
  days_logged: number | null
  workouts: number | null
  calorie_call: string | null
}

export interface Targets { kcal: number; protein_g: number; carbs_g: number; fat_g: number; effective_from?: string }

export interface Brief {
  date: string
  day: { kind: string; label: string; weekday: number }
  tomorrow: { kind: string; label: string } | null
  session: Lift[]
  alerts: { area: string; message: string }[]
  training_alert: { systemic_stall: boolean; plateaued_lifts: number; plateaued_exercises: string[] | null } | null
  recent_pain_21d: { exercise: string; performed_on: string; pain_location: string | null }[]
  last_workout_on: string | null
  weight: { metric_date: string; weight_lb: number | null; avg7_lb: number | null; weigh_ins_7d: number } | null
  targets: Targets | null
  meals_today: { slot: string; meal: string | null; kcal: number | null; protein_g: number | null }[]
  use_up_today: { name: string; how: string | null; on_hand: number; base_unit: string } | null
}

export interface Override { status: 'skip' | 'lift'; note: string | null; swap_with?: string | null }

/** gym_day(p_date): one day's brief, read-only (coach_015). */
export interface DayData extends Base {
  date?: string
  brief?: Brief
  override?: Override | null
}

export interface ScheduleDay { on_date: string; dow: string; label: string; kind: string; override: string | null; note: string | null }

export interface TodayData extends Base {
  rep_floor?: number
  brief?: Brief
  override?: Override | null
  weighed_today?: { weight_lb: number; weighed_at: string | null } | null
  schedule?: ScheduleDay[]
}

export interface BodyData extends Base {
  trend?: { d: string; w: number | null; avg7: number | null }[]
  weekly?: WeekReview[]
  targets?: Targets | null
  band?: { low_pct: number; high_pct: number }
}

export interface BoardExercise {
  id: number
  name: string
  position: string | null
  rotation_order: number
  is_current: boolean
  current_since: string | null
  keeper: boolean
  equipment: string | null
  days_since_pr: number | null
  plateaued: boolean | null
  last_pr_on: string | null
  all_time_best: number | null
}

export interface Session { exercise_id: number; d: string; e1rm: number | null; score: number | null; best_set: string | null; sets: number; volume_lb: number | null }

export interface LoggedSet { n: number; lb: number | null; reps: number | null; fail: boolean | null; partials: number | null; warmup: boolean | null; pain: boolean | null; pain_location: string | null }

export interface Workout {
  id: number
  d: string
  label: string | null
  gym: string | null
  notes: string | null
  exercises: { exercise_id: number; name: string; setting: string | null; notes: string | null; comparable: boolean | null; alt_machine: boolean | null; increase_next: boolean | null; sets: LoggedSet[] }[]
}

export interface TrainingData extends Base {
  board?: { muscle: string; region: string | null; rotates: boolean; exercises: BoardExercise[] }[]
  sessions?: Session[]
  pain?: { d: string; exercise: string; location: string | null; note: string | null }[]
  workouts?: Workout[]
}

export interface PlannedMeal { slot: string; name: string; kcal: number | null; protein_g: number | null; plan_ids: number[]; eaten: boolean }

export interface FoodData extends Base {
  from?: string
  to?: string
  targets?: Targets | null
  days?: { d: string; kcal: number | null; protein_g: number | null; meals: PlannedMeal[] }[]
  actual?: { day: string; planned_kcal: number | null; actual_kcal: number | null; planned_protein_g: number | null; actual_protein_g: number | null }[]
  logged?: number
}

export interface StockRow { food_id: number; name: string; category: string | null; storage: string | null; base_unit: string; on_hand: number; packages_on_hand: number | null; package_label: string | null; par_qty: number | null; next_expiry: string | null }

export interface PantryData extends Base {
  on_hand?: StockRow[]
  expiring?: StockRow[]
  use_up?: { food_id: number; name: string; category: string | null; on_hand: number; base_unit: string; next_expiry: string | null; use_up_rank: number | null; use_up_how: string | null }[]
  shopping?: { food_id: number; food: string; category: string | null; base_unit: string; needed: number; on_hand: number; shortfall: number; packages_to_buy: number; package_label: string | null; est_cost: number | null; store: string | null }[]
  shopping_from?: string
  shopping_to?: string
}
