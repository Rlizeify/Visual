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
  /** Calisthenics for the evening at home (not at the gym). */
  skills?: SkillItem[]
  alerts: { area: string; message: string }[]
  training_alert: { systemic_stall: boolean; plateaued_lifts: number; plateaued_exercises: string[] | null } | null
  recent_pain_21d: { exercise: string; performed_on: string; pain_location: string | null }[]
  last_workout_on: string | null
  weight: { metric_date: string; weight_lb: number | null; avg7_lb: number | null; weigh_ins_7d: number } | null
  targets: Targets | null
  meals_today: { slot: string; meal: string | null; kcal: number | null; protein_g: number | null }[]
  use_up_today: { name: string; how: string | null; on_hand: number; base_unit: string } | null
}

/** brief.skills[]: one calisthenics item for that day. */
export interface SkillItem {
  kind: 'skill'
  track: string
  node_id: number
  exercise: string
  /** e.g. "3×15", "3×30 s", "3×5/side". */
  goal: string | null
  step: number
  steps: number
  status: string | null
  call: string | null
  last_date: string | null
  last_sets: string | null
  cues: string | null
}

export type SkillArea = 'pull' | 'push' | 'balance' | 'legs' | 'core'
export type NodeStatus = 'mastered' | 'current' | 'locked'

export interface SkillNode {
  id: number
  step: number
  exercise: string
  goal: string | null
  status: NodeStatus
  mastered_on: string | null
  mastered_by: 'logged' | 'marked' | 'implied' | null
  last_date: string | null
  last_sets: string | null
  best_sets: string | null
  cues: string | null
}

export interface SkillTrack {
  id: number
  name: string
  area: SkillArea
  description: string | null
  cues: string | null
  days: string[] | null
  requires: { node_id: number; track: string; exercise: string; goal: string | null; mastered: boolean }[] | null
  nodes: SkillNode[]
}

/** gym_skills(), and what gym_skill_mark returns. */
export interface SkillsData extends Base { tracks?: SkillTrack[] }

/** "I can already do this" (true, also marks earlier steps) or Undo
 *  (false, also clears later marked steps). Returns the full payload. */
export function markSkill(node: number, mastered: boolean): Promise<SkillsData> {
  return rpc<SkillsData>('gym_skill_mark', { p_node: node, p_mastered: mastered })
}

/** status 'lift' + note 'moved' = a session moved here; 'lift' alone =
 *  extra lift day; 'skip' = rest. */
export interface Override { status: 'skip' | 'lift'; note: string | null }

/** gym_day(p_date): one day's brief, read-only (coach_015). */
export interface DayData extends Base {
  date?: string
  brief?: Brief
  override?: Override | null
}

/** gym_today().schedule / gym_swap_day: the next 14 days. */
export interface ScheduleDay { on_date: string; dow: string; label: string; kind: string; override: string | null; note: string | null }

export interface TodayData extends Base {
  rep_floor?: number
  brief?: Brief
  override?: Override | null
  weighed_today?: { weight_lb: number; weighed_at: string | null } | null
  schedule?: ScheduleDay[]
}

export interface MeasureSite { site: string; sided: boolean; flexed?: boolean }

export interface LatestMeasure {
  site: string
  side: 'L' | 'R' | null
  flexed: boolean
  inches: number
  measured_on: string
  first_inches: number | null
  first_on: string | null
  change_since_first: number | null
  prev_inches: number | null
  prev_on: string | null
  change_since_prev: number | null
}

export interface Measurements {
  sites: MeasureSite[]
  latest: LatestMeasure[]
  history: { d: string; site: string; side: 'L' | 'R' | null; flexed: boolean; inches: number }[]
  body_fat: { body_fat_pct: number; navel_in: number; neck_in: number; height_in: number; measured_on: string } | null
}

export interface MeasureEntry { site: string; side: 'L' | 'R' | null; flexed: boolean; inches: number | null }

/** inches null deletes that entry. Returns the new measurements object. */
export function logMeasurements(date: string, entries: MeasureEntry[]): Promise<Measurements> {
  return rpc<Measurements>('gym_log_measurements', { p_date: date, p_entries: entries })
}

export interface BodyData extends Base {
  trend?: { d: string; w: number | null; avg7: number | null }[]
  /** Now just this week's row; use this_week. */
  weekly?: WeekReview[]
  this_week?: WeekReview | null
  measurements?: Measurements
  targets?: Targets | null
  band?: { low_pct: number; high_pct: number }
}

export interface BoardExercise {
  id: number
  name: string
  position: string | null
  /** lengthened | neutral | shortened | none (filter key). */
  position_key?: string | null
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

export interface LoggedSet { n: number; lb: number | null; reps: number | null; sec?: number | null; fail: boolean | null; partials: number | null; warmup: boolean | null; pain: boolean | null; pain_location: string | null }

export interface Workout {
  id: number
  d: string
  label: string | null
  gym: string | null
  notes: string | null
  exercises: { exercise_id: number; name: string; setting: string | null; notes: string | null; comparable: boolean | null; is_skill?: boolean | null; alt_machine: boolean | null; increase_next: boolean | null; sets: LoggedSet[] }[]
}

export interface TrainingData extends Base {
  filters?: { muscles: string[]; positions: string[] }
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
