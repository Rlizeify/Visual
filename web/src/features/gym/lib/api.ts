// The gym_* SQL functions: calls and the shapes they return. All are
// owner-gated in SQL (coach_012); the page shows what they return, and no
// coaching math lives here. Loading and caching: useGym.tsx.

import { supabase } from '../../../lib/supabase'
import type { PrMap, RanksData } from './ranks'

export type Role = 'owner' | 'viewer'

/** Everyone but the owner gets `role: 'viewer'` and nothing else; TabFrame
 *  handles that, so the shapes below describe the owner's answer. */
export interface Base { role: Role; today: string; updated_at: string }

/** What each function returns. */
export interface Payloads {
  gym_today: TodayData
  gym_day: DayData
  gym_skills: SkillsData
  gym_ranks: RanksData
  gym_body: BodyData
  gym_training: TrainingData
}

/** A failed gym_* call; `code` is the Postgres SQLSTATE when there is one. */
class RpcError extends Error {
  code: string | null
  constructor(message: string, code: string | null) { super(message); this.code = code }
}

export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw new RpcError(error.message || 'Request failed', error.code || null)
  return data as T
}

// ---- Shapes returned by the gym_* functions ---------------------------

export type CallKind = 'up' | 'same' | 'drop' | 'start' | 'no_history' | 'other_gym' | 'pain' | 'skip'

export interface Lift {
  exercise_id: number
  sort_order: number
  exercise: string
  muscle: string
  slot_position: string | null
  sets: number | null
  rep_low: number | null
  rep_high: number | null
  /** Last time's working-set reps, e.g. "10 / 9". */
  top_reps: string | null
  keeper: boolean
  /** Which rule set the target. Switch on this, never on the text of `call`. */
  call_kind: CallKind
  /** The coach's line, and the part of it after the rule's own words. */
  call: string
  call_note: string | null
  cues: string | null
  target_lb: number | null
  last_date: string | null
  last_sets: string | null
  last_setting: string | null
  /** Done more recently at another gym: shown, not used for the target. */
  other_date: string | null
  other_gym: string | null
  other_sets: string | null
  earned_up: boolean
  marked_up: boolean
  pain_last_time: boolean
  light_headed_before: boolean
  plateaued: boolean | null
  days_since_pr: number | null
  all_time_best: number | null
  /** True when this date's slot shows a swap, not the planned lift. */
  swapped: boolean
  /** The lift the plan has in this slot (equals exercise when not swapped). */
  default_exercise: string | null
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
export function withSession<T extends { brief: Brief }>(d: T, date: string, session: Lift[]): T {
  return d.brief.date === date ? { ...d, brief: { ...d.brief, session } } : d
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
  /** PR milestones by exercise name (coach_025). */
  pr?: PrMap
  alerts: { area: string; message: string }[]
  training_alert: { systemic_stall: boolean; plateaued_lifts: number; plateaued_exercises: string[] | null } | null
  recent_pain_21d: { exercise: string; performed_on: string; pain_location: string | null }[]
  last_workout_on: string | null
  weight: { metric_date: string; weight_lb: number | null; avg7_lb: number | null; weigh_ins_7d: number } | null
  targets: Targets | null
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
  /** Steps of other tracks this one needs (node ids). */
  requires: number[] | null
}

export interface SkillTrack {
  id: number
  name: string
  area: SkillArea
  description: string | null
  cues: string | null
  days: string[] | null
  /** Every step's requirements together, with their names. */
  requires: { node_id: number; track: string; exercise: string; goal: string | null; mastered: boolean }[] | null
  nodes: SkillNode[]
}

/** gym_skills(), and what gym_skill_mark returns. */
export interface SkillsData extends Base { tracks: SkillTrack[] }

/** "I can already do this" (true, also marks earlier steps) or Undo
 *  (false, also clears later marked steps). Returns the full payload. */
export function markSkill(node: number, mastered: boolean): Promise<SkillsData> {
  return rpc<SkillsData>('gym_skill_mark', { p_node: node, p_mastered: mastered })
}

/** status 'lift' + note 'moved' = a session moved here, 'auto' = the plan
 *  as it was, kept on record; other 'lift' = extra lift day; 'skip' = rest. */
export interface Override { status: 'skip' | 'lift'; note: string | null }

/** gym_day(p_date): one day's brief, read-only (coach_015). */
export interface DayData extends Base {
  date: string
  brief: Brief
  override: Override | null
}

/** gym_today().schedule / gym_swap_day: the next 14 days. */
export interface ScheduleDay { on_date: string; dow: string; label: string; kind: string; override: string | null; note: string | null }

export interface TodayData extends Base {
  rep_floor: number
  brief: Brief
  override: Override | null
  weighed_today: { weight_lb: number; weighed_at: string | null } | null
  schedule: ScheduleDay[]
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
  trend: { d: string; w: number | null; avg7: number | null }[]
  this_week: WeekReview | null
  measurements: Measurements
  targets: Targets | null
  /** Weekly change this phase aims for, in %; negative on a cut. */
  band: { low_pct: number; high_pct: number } | null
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

export interface Session { exercise_id: number; d: string; e1rm: number | null; score: number | null; best_set: string | null; sets: number; volume_lb: number | null
  /** false: another gym's machine, so not for progress checks. */
  comparable: boolean }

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
  filters: { muscles: string[]; positions: string[] }
  board: { muscle: string; region: string | null; rotates: boolean; exercises: BoardExercise[] }[]
  sessions: Session[]
  pain: { d: string; exercise: string; location: string | null; note: string | null }[]
  workouts: Workout[]
}
