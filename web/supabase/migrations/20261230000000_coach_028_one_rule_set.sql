-- coach_028a-d, applied 2026-12-29 in four steps.
-- a. One rule set for the day's lifts. fn_session_lifts picks them (swap, neck,
--    pain), fn_last_session is the one "last time", fn_workout_for only turns
--    those into targets and says which rule did (call_kind), so nothing has to
--    read the sentence. Going up needs up_sets full sets (or all planned, if
--    fewer). Logging today no longer moves today's targets.
-- b. Scores, plateaus, session review, brief, PR hold and the week's calorie
--    call on the same helpers. The weight band belongs to the phase (targets).
-- c. fn_last_session: one scan instead of one per lift.
-- d. The skipped-neck wording is a setting.
-- The owner's own rows and wording are left out: this repo is public. The end
-- state of every function is in ../coach_schema.sql.

-- ---- coach_028a_workout_rules ------------------------------------

alter table coach.coach_settings add column if not exists pain_days smallint not null default 14;
comment on column coach.coach_settings.pain_days is 'How long a painful set matters: pain swaps and PR holds.';
comment on column coach.coach_settings.up_sets is 'Working sets at the top of the rep range needed to go up (or all planned sets, if fewer).';

create or replace function coach.fn_e1rm(p_lb numeric, p_reps integer, p_max_reps integer default null)
returns numeric language sql immutable set search_path to 'coach'
as $$ select case when p_reps = 1 then p_lb else p_lb * (1 + least(p_reps, coalesce(p_max_reps, p_reps)) / 30.0) end $$;
comment on function coach.fn_e1rm is 'Epley estimated max; a single is itself. p_max_reps caps the reps counted (ranks: 12, where the formula stops being reliable).';

create or replace view coach.v_slot_plan with (security_invoker = true) as
select ps.weekday, ps.sort_order, ps.muscle_id, ps.position, ps.sets, ps.active_from, ps.active_until,
       ps.exercise_id is not null as pinned,
       coalesce(ps.exercise_id, (select x.id from coach.exercises x
                                 where x.muscle_id = ps.muscle_id and x.position = ps.position and x.is_current)) as planned_id
from coach.program_slots ps;

create or replace function coach.fn_alternatives(p_exercise_id bigint)
returns table(exercise_id bigint, same_position boolean, rnk integer, next_up boolean)
language sql stable set search_path to 'coach'
as $$
  select x.id, x.same, (row_number() over w)::int,
         x.same and x.rotation_order is not null and row_number() over w = 1
  from (select e.*, cur.position is null or e.position is not distinct from cur.position as same, cur.rotation_order as from_order
        from exercises cur join exercises e on e.muscle_id = cur.muscle_id and e.id <> cur.id
        where cur.id = p_exercise_id and e.is_active and not e.is_skill) x
  window w as (order by not x.same, x.rotation_order is null, x.rotation_order <= coalesce(x.from_order, 0),
                        x.rotation_order, x.keeper desc, x.name)
$$;
comment on function coach.fn_alternatives is 'Lifts for the same muscle, best first: same position, then next in rotation, then keepers.';

create or replace function coach.fn_last_session(p_before date)
returns table(exercise_id bigint, workout_id bigint, performed_on date, gym text, comparable boolean, sets_text text,
              top_weight numeric, working_sets bigint, full_sets bigint, short_sets bigint, first_top_reps smallint, top_reps_text text,
              pain_on date, other_on date, other_gym text, other_sets text)
language sql stable set search_path to 'coach'
as $$
  with log as (
    select ws.exercise_id, ws.workout_id, ws.set_no, ws.weight_lb, ws.reps, ws.partial_reps, ws.to_failure, ws.is_warmup, ws.pain, ws.pain_location,
           w.performed_on, w.gym, coalesce(we.comparable, true) as cmp, we.review_decision
    from workout_sets ws join workouts w on w.id = ws.workout_id
    left join workout_exercises we on we.workout_id = ws.workout_id and we.exercise_id = ws.exercise_id
    where w.performed_on < p_before
  ), usable as (
    -- Not sessions Stone excluded, and not PR days (singles aren't a baseline).
    select distinct l.exercise_id, l.workout_id, l.performed_on, l.gym, l.cmp from log l
    where not l.is_warmup and (l.cmp or l.review_decision is distinct from 'exclude')
      and not exists (select 1 from pr_attempts pa where pa.exercise_id = l.exercise_id and pa.resolved_on = l.performed_on)
  ), pick as (
    -- The same gym's machines first; another gym's only if that is all there is.
    select distinct on (u.exercise_id) u.* from usable u order by u.exercise_id, u.cmp desc, u.performed_on desc, u.workout_id desc
  ), other as (
    -- Done more recently elsewhere: shown next to it, not used for the target.
    select distinct on (u.exercise_id) u.* from usable u join pick p on p.exercise_id = u.exercise_id
    where u.performed_on > p.performed_on order by u.exercise_id, u.performed_on desc, u.workout_id desc
  ), top as (
    select l.exercise_id, l.workout_id, max(l.weight_lb) filter (where l.reps > 0) as lb from log l where not l.is_warmup group by 1, 2
  ), txt as (
    select l.exercise_id, l.workout_id, t.lb,
           string_agg(case when l.weight_lb = 0 then 'BW' else trim_scale(l.weight_lb)::text end || 'x' || l.reps
             || case when l.partial_reps > 0 then '+' || l.partial_reps else '' end || case when l.to_failure then 'f' else '' end
             || case when l.pain then ' P' || coalesce('(' || l.pain_location || ')', '') else '' end, ', ' order by l.set_no) as sets,
           count(*) as n,
           count(*) filter (where l.weight_lb = t.lb and l.reps >= coalesce(e.rep_high, st.rep_floor)) as full_sets,
           count(*) filter (where l.weight_lb = t.lb and l.reps > 0 and l.reps < coalesce(e.rep_high, st.rep_floor)) as short_sets,
           (array_agg(l.reps order by l.set_no) filter (where l.weight_lb = t.lb and l.reps > 0))[1] as first_reps,
           string_agg(l.reps::text, ' / ' order by l.set_no) filter (where l.weight_lb = t.lb and l.reps > 0) as top_reps
    from log l join top t using (exercise_id, workout_id) join exercises e on e.id = l.exercise_id cross join coach_settings st
    where not l.is_warmup group by 1, 2, 3
  )
  select x.exercise_id, p.workout_id, p.performed_on, p.gym, p.cmp, pt.sets, pt.lb, pt.n, pt.full_sets, pt.short_sets, pt.first_reps, pt.top_reps,
         -- Any painful set since then counts: warm-ups, other gyms and excluded days too.
         (select max(l.performed_on) from log l where l.exercise_id = x.exercise_id and l.pain and l.performed_on >= coalesce(p.performed_on, '-infinity')),
         o.performed_on, o.gym, ot.sets
  from (select distinct l.exercise_id from log l) x
  left join pick p on p.exercise_id = x.exercise_id
  left join txt pt on pt.exercise_id = p.exercise_id and pt.workout_id = p.workout_id
  left join other o on o.exercise_id = x.exercise_id
  left join txt ot on ot.exercise_id = o.exercise_id and ot.workout_id = o.workout_id
$$;
comment on function coach.fn_last_session is 'Last time for every lift, before a date (so logging today does not move today''s targets).';

create or replace view coach.v_last_exercise_session with (security_invoker = true) as
select l.exercise_id, l.workout_id, l.performed_on, l.sets_text, l.top_weight, l.working_sets,
       l.full_sets > 0 and l.short_sets = 0 as earned_up,
       l.pain_on is not null as any_pain, e.rep_low, e.rep_high, l.first_top_reps, l.top_reps_text
from coach.fn_last_session(coach.today_local() + 1) l join coach.exercises e on e.id = l.exercise_id
where l.workout_id is not null;

create or replace function coach.fn_hurt_on(p_exercise_id bigint, p_date date)
returns date language sql stable set search_path to 'coach'
as $$
  with pained as (
    select distinct ws.exercise_id, w.id as workout_id, w.performed_on
    from workout_sets ws join workouts w on w.id = ws.workout_id join exercises e on e.id = ws.exercise_id
    where ws.pain and w.performed_on < p_date and e.muscle_id = (select muscle_id from exercises where id = p_exercise_id)
  )
  select max(x.performed_on) from pained x cross join coach_settings st
  where x.exercise_id = p_exercise_id and x.performed_on >= p_date - st.pain_days
    and exists (select 1 from pained y where y.workout_id <> x.workout_id and abs(y.performed_on - x.performed_on) <= st.pain_days)
$$;
comment on function coach.fn_hurt_on is 'When this lift last hurt, if it should sit out: within pain_days, and the muscle also hurt in another session around then.';

create or replace function coach.fn_session_lifts(p_date date)
returns table(sort_order smallint, day_label text, muscle_id smallint, sets smallint, planned_id bigint, exercise_id bigint,
              reason text, hurt_on date, instead_of bigint)
language plpgsql stable set search_path to 'coach'
as $function$
#variable_conflict use_column
declare
  v_day smallint := fn_program_day(p_date);
  v_guard boolean := extract(isodow from p_date) in (4, 5);  -- Thu/Fri: …
  v_used bigint[];  -- a stand-in must be new to the day
  v_alt bigint;
  s record;
begin
  select array_agg(x.id) into v_used from (
    select sp.planned_id as id from v_slot_plan sp where sp.weekday = v_day
      and (sp.active_from is null or p_date >= sp.active_from) and (sp.active_until is null or p_date <= sp.active_until)
    union select sw.exercise_id from exercise_swaps sw where sw.on_date = p_date and sw.weekday = v_day) x;
  for s in
    select sp.*, pd.label, sw.exercise_id as swap_id, e.neck_load, e.neck_alt_id
    from v_slot_plan sp join program_days pd on pd.weekday = sp.weekday
    left join exercises e on e.id = sp.planned_id
    left join exercise_swaps sw on sw.on_date = p_date and sw.weekday = sp.weekday and sw.sort_order = sp.sort_order
    where sp.weekday = v_day and (sp.active_from is null or p_date >= sp.active_from) and (sp.active_until is null or p_date <= sp.active_until)
    order by sp.sort_order
  loop
    sort_order := s.sort_order; day_label := s.label; muscle_id := s.muscle_id; sets := s.sets; planned_id := s.planned_id;
    exercise_id := coalesce(s.swap_id, s.planned_id); reason := null; hurt_on := null; instead_of := null;
    if s.swap_id is not null then           -- his choice for the day beats every rule
      if s.swap_id is distinct from s.planned_id then reason := 'swap'; end if;
      return next; continue;
    end if;
    if v_guard and s.neck_load then
      if s.neck_alt_id is null or s.neck_alt_id = any (v_used) then reason := 'skip_neck'; return next; continue; end if;
      exercise_id := s.neck_alt_id; reason := 'neck'; v_used := v_used || s.neck_alt_id;
    end if;
    hurt_on := fn_hurt_on(exercise_id, p_date);
    if hurt_on is not null then
      select a.exercise_id into v_alt from fn_alternatives(exercise_id) a join exercises e on e.id = a.exercise_id
      where a.exercise_id <> all (v_used) and not (v_guard and e.neck_load)
        and not exists (select 1 from workout_sets ws join workouts w on w.id = ws.workout_id cross join coach_settings st
                        where ws.exercise_id = a.exercise_id and ws.pain and w.performed_on < p_date and w.performed_on >= p_date - st.pain_days)
      order by a.rnk limit 1;
      if v_alt is null then reason := 'skip_pain';
      else instead_of := exercise_id; exercise_id := v_alt; reason := 'pain'; v_used := v_used || v_alt; end if;
    end if;
    return next;
  end loop;
end $function$;
comment on function coach.fn_session_lifts is 'The day''s lifts. reason: swap, neck, pain (instead_of hurt on hurt_on), skip_neck, skip_pain, or null for as planned.';

drop function coach.fn_workout_for(date);
create function coach.fn_workout_for(p_date date default null)
returns table(sort_order smallint, day_label text, muscle text, slot_position text, exercise text, keeper boolean, sets smallint,
              last_date date, last_sets text, last_setting text, marked_up boolean, earned_up boolean, pain_last_time boolean,
              target_lb numeric, call text, rep_low smallint, rep_high smallint, top_reps text, swapped boolean, default_exercise text,
              exercise_id bigint, call_kind text, call_note text, other_date date, other_gym text, other_sets text)
language sql stable set search_path to 'coach'
as $function$
  with d as (select coalesce(p_date, today_local()) as dt),
  j as (
    select s.*, m.name as muscle, e.name as exercise, e.position, e.keeper, e.effort, l.performed_on, l.gym, l.comparable, l.sets_text,
           l.top_weight, l.first_top_reps, l.top_reps_text, l.pain_on, l.other_on, l.other_gym, l.other_sets,
           we.machine_setting, coalesce(we.increase_next, false) as marked,
           l.short_sets = 0 and l.full_sets >= least(st.up_sets, s.sets) as earned,
           coalesce(we.increase_by_lb, e.load_step_lb) as step,
           coalesce(e.rep_low, st.rep_floor) as lo, coalesce(e.rep_high, st.rep_floor) as hi,
           case when e.start_from is not null and (l.performed_on is null or l.performed_on < e.start_from) then e.start_lb end as start_lb,
           case when e.load_cap_until is null or d.dt <= e.load_cap_until then e.load_cap_lb end as cap,
           (select x.name from exercises x where x.id = s.planned_id) as planned,
           (select x.name from exercises x where x.id = s.instead_of) as hurt_name
    from d cross join lateral fn_session_lifts(d.dt) s
    join muscles m on m.id = s.muscle_id
    join exercises e on e.id = s.exercise_id
    cross join coach_settings st
    left join fn_last_session((select dt from d)) l on l.exercise_id = s.exercise_id
    left join workout_exercises we on we.workout_id = l.workout_id and we.exercise_id = s.exercise_id
  ), k as (
    select j.*, case
        when reason like 'skip%' then 'skip'
        when start_lb is not null then 'start'
        when top_weight is null then case when pain_on is not null then 'pain' else 'no_history' end
        when pain_on is not null then 'pain'
        when not comparable then 'other_gym'
        when marked or earned then 'up'
        when first_top_reps < lo and step is not null and top_weight - step > 0 then 'drop'
        else 'same' end as kind
    from j
  ), t as (
    select k.*, case
        when kind = 'skip' or (kind <> 'start' and coalesce(top_weight, 0) = 0) then null
        when kind = 'start' then start_lb
        when kind = 'up' then top_weight + coalesce(step, 0)
        when kind = 'drop' then top_weight - step
        else top_weight end as aim
    from k
  ), c as (
    select t.*,
      case kind
        when 'skip' then case when reason = 'skip_neck' then 'skip today: …'
                              else 'skip today: this hurt ' || to_char(hurt_on, 'Mon FMDD') || ' and there is no other ' || muscle || ' lift to swap in' end
        when 'start' then 'start here'
        when 'no_history' then 'no history: pick a weight that reaches ' || lo || '-' || hi || ' with 1-2 reps left'
        when 'pain' then 'this hurt ' || to_char(pain_on, 'Mon FMDD') || ': same weight, stop if it comes back'
        when 'other_gym' then 'only logged at ' || coalesce(gym, 'another gym') || ' so far: '
                              || case when top_weight = 0 then 'beat those reps' else 'start at ' || trim_scale(top_weight) || ', adjust if this machine feels different' end
        when 'up' then case when step is null or top_weight = 0 then 'add reps' else 'go up' end
        when 'drop' then 'drop back'
        else 'same weight, beat reps' end as base,
      nullif(concat_ws(' · ',
        case when aim > cap then 'capped at ' || trim_scale(cap) || ' lb' end,
        case when kind <> 'skip' then effort end,
        case when reason = 'pain' then hurt_name || ' hurt ' || to_char(hurt_on, 'Mon FMDD') || ', so this is in for it' end), '') as note
    from t
  )
  select sort_order, day_label, muscle, position, exercise, keeper, sets, performed_on, sets_text, machine_setting, marked, coalesce(earned, false),
         pain_on is not null, least(aim, cap), concat_ws(' · ', base, note), lo::smallint, hi::smallint, top_reps_text,
         exercise_id is distinct from planned_id, planned, exercise_id, kind, note, other_on, other_gym, other_sets
  from c order by sort_order
$function$;
comment on function coach.fn_workout_for is 'The day''s lifts with targets. call_kind: skip, start, no_history, pain, other_gym, up, drop, same. call = its wording + call_note.';

create or replace function coach.fn_swap_exercise(p_date date, p_sort_order smallint, p_exercise_id bigint, p_keep boolean default false)
returns text language plpgsql set search_path to 'coach'
as $function$
declare v_wd smallint := fn_program_day(p_date); s record; e exercises;
begin
  select sp.* into s from v_slot_plan sp join program_days pd on pd.weekday = sp.weekday and pd.kind = 'lift'
  where sp.weekday = v_wd and sp.sort_order = p_sort_order;
  if not found then raise exception 'no such slot that day' using errcode = '22023'; end if;
  if p_exercise_id is not null and p_exercise_id is distinct from s.planned_id then
    select * into e from exercises where id = p_exercise_id;
    if not found or e.muscle_id <> s.muscle_id then raise exception 'pick a lift for the same muscle' using errcode = '22023'; end if;
  end if;
  delete from exercise_swaps where on_date = p_date and weekday = v_wd and sort_order = p_sort_order;
  if e.id is null then
    -- A rule (pain, neck) may still replace it: then the planned lift is stored as his choice.
    if s.planned_id is null or exists (select 1 from fn_session_lifts(p_date) x where x.sort_order = p_sort_order and x.exercise_id = s.planned_id and x.reason is null) then
      return 'cleared';
    end if;
    insert into exercise_swaps (on_date, weekday, sort_order, exercise_id) values (p_date, v_wd, p_sort_order, s.planned_id);
    return 'kept the planned lift';
  end if;
  if not p_keep then
    insert into exercise_swaps (on_date, weekday, sort_order, exercise_id) values (p_date, v_wd, p_sort_order, e.id);
    return 'swapped for the day';
  end if;
  if not s.pinned and e.position is not distinct from s.position then
    update exercises set is_current = false, current_since = null where muscle_id = s.muscle_id and position = s.position and is_current;
    update exercises set is_current = true, current_since = p_date, is_active = true where id = e.id;
    return 'now current in rotation';
  end if;
  update program_slots set exercise_id = e.id where weekday = v_wd and sort_order = p_sort_order;
  update exercises set is_active = true where id = e.id and not is_active;
  return 'pinned to slot';
end $function$;

create or replace function coach.fn_swap_options(p_date date, p_sort_order smallint)
returns table(exercise text, slot_position text, same_position boolean, rank integer, is_default boolean, is_showing boolean, next_up boolean,
              keeper boolean, equipment text, rep_low smallint, rep_high smallint, cues text, last_date date, last_sets text, plateaued boolean, days_since_pr integer)
language sql stable set search_path to 'coach'
as $function$
  with day as (select * from fn_session_lifts(p_date)),
  slot as (select * from day where sort_order = p_sort_order),
  c as (
    select planned_id as id, true as same, 0 as rnk, true as dflt, false as nxt from slot
    union all
    select a.exercise_id, a.same_position, a.rnk, false, a.next_up from slot, fn_alternatives(slot.planned_id) a
    where a.exercise_id not in (select x.exercise_id from day x where x.sort_order <> p_sort_order)
  )
  select e.name, e.position, c.same, (row_number() over (order by c.rnk))::int, c.dflt, c.id = (select exercise_id from slot), c.nxt,
         e.keeper, e.equipment, coalesce(e.rep_low, st.rep_floor)::smallint, coalesce(e.rep_high, st.rep_floor)::smallint, e.cues,
         l.performed_on, l.sets_text, coalesce(p.plateaued, false), p.days_since_pr::int
  from c join exercises e on e.id = c.id
  cross join coach_settings st
  left join fn_last_session(p_date) l on l.exercise_id = c.id
  left join v_plateau_status p on p.exercise = e.name
  order by c.rnk
$function$;

create or replace function coach.fn_rotate(p_muscle text, p_position text, p_reason text default 'plateau')
returns text language plpgsql set search_path to 'coach'
as $function$
declare v_cur exercises%rowtype; v_next bigint; v_name text;
begin
  select e.* into v_cur from exercises e join muscles m on m.id = e.muscle_id
  where lower(m.name) = lower(p_muscle) and e.position = p_position and e.is_current;
  if not found then raise exception 'No current lift in % / %', p_muscle, p_position; end if;
  select a.exercise_id into v_next from fn_alternatives(v_cur.id) a where a.next_up;
  if v_next is null then raise exception 'No other exercise in % / %', p_muscle, p_position; end if;
  update exercises set is_current = false, current_since = null where id = v_cur.id;
  update exercises set is_current = true, current_since = today_local() where id = v_next returning name into v_name;
  insert into coach_log (area, action, details, note)
  values ('training', 'rotate_exercise', jsonb_build_object('muscle', p_muscle, 'position', p_position, 'from', v_cur.name, 'to', v_name), p_reason);
  return v_name;
end $function$;

-- ---- coach_028b_scores_brief_band --------------------------------

do $mig$
declare f text; a text; r text;
begin
  -- Pain: "hurt the last time he did it", wherever and however that was logged.
  f := pg_get_functiondef('coach.fn_last_session(date)'::regprocedure);
  a := substring(f from E' *-- Any painful set since then counts.*?''-infinity''\\)\\),\n');
  if a is null then raise exception 'pain anchor'; end if;
  r := E'         -- Hurt the last time it was done: warm-ups, other gyms and excluded days count too.
         (select z.on_ from (select max(l.performed_on) as on_ from log l where l.exercise_id = x.exercise_id) z
           where exists (select 1 from log l where l.exercise_id = x.exercise_id and l.performed_on = z.on_ and l.pain)),\n';
  execute replace(f, a, r);
end $mig$;


create or replace view coach.v_exercise_sessions with (security_invoker = true) as
with s as (
  select w.performed_on, ws.exercise_id, ws.weight_lb, ws.reps, coalesce(we.comparable, true) as comparable,
         ws.weight_lb + case when e.load_includes_bodyweight then coalesce(w.bodyweight_lb, bw.weight_lb, 0) else 0 end as load_lb
  from coach.workout_sets ws
  join coach.workouts w on w.id = ws.workout_id
  join coach.exercises e on e.id = ws.exercise_id
  left join coach.workout_exercises we on we.workout_id = ws.workout_id and we.exercise_id = ws.exercise_id
  left join lateral (select dm.weight_lb from coach.daily_metrics dm where dm.metric_date <= w.performed_on and dm.weight_lb is not null
                     order by dm.metric_date desc limit 1) bw on true
  where not ws.is_warmup and ws.reps > 0 and (coalesce(we.comparable, true) or we.review_decision is distinct from 'exclude')
), x as (
  select s.*, case when load_lb > 0 then coach.fn_e1rm(load_lb, reps) end as e1rm from s
)
select exercise_id, performed_on, count(*) as working_sets, round(max(e1rm), 1) as best_e1rm,
       round(max(coalesce(e1rm, reps::numeric)), 1) as perf_score,
       (array_agg((weight_lb || 'x') || reps order by coalesce(e1rm, reps::numeric) desc))[1] as best_set,
       round(sum(load_lb * reps), 0) as volume_lb,
       bool_and(comparable) as comparable
from x group by exercise_id, performed_on;
comment on view coach.v_exercise_sessions is 'One row per lift and day, excluded sessions left out. comparable = false: another gym''s machine, not for progress checks.';

create or replace view coach.v_rank_best with (security_invoker = true) as
select distinct on (exercise_id) exercise_id, performed_on, weight_lb, reps, e1rm
from (
  select ws.exercise_id, w.performed_on, ws.weight_lb, ws.reps, coach.fn_e1rm(ws.weight_lb, ws.reps, 12) as e1rm
  from coach.workout_sets ws join coach.workouts w on w.id = ws.workout_id join coach.rank_lifts r on r.exercise_id = ws.exercise_id
  where not ws.is_warmup and ws.reps > 0 and ws.weight_lb > 0
  union all
  select a.exercise_id, a.resolved_on, m.pr_lb, 1, m.pr_lb
  from coach.pr_attempts a join coach.pr_milestones m using (exercise_id, step) where a.status = 'hit'
) x order by exercise_id, e1rm desc, performed_on desc;

do $mig$
declare f text; i int; a text[]; r text[];
begin
  -- Plateau check: also lifts pinned to a slot, over their last 120 days
  -- (they have no "current since").
  f := pg_get_viewdef('coach.v_plateau_status'::regclass, true);
  a := array['GREATEST(e.current_since, e.pr_baseline_from) AS stint_from', 'WHERE e.is_current AND m.rotates', 'JOIN coach.v_exercise_sessions es ON es.exercise_id = c_1.id'];
  r := array['COALESCE(GREATEST(e.current_since, e.pr_baseline_from), CASE WHEN NOT e.is_current THEN coach.today_local() - 120 END) AS stint_from',
             'WHERE (e.is_current AND m.rotates) OR EXISTS (SELECT 1 FROM coach.program_slots ps WHERE ps.exercise_id = e.id AND (ps.active_until IS NULL OR ps.active_until >= coach.today_local()))',
             'JOIN coach.v_exercise_sessions es ON es.exercise_id = c_1.id AND es.comparable'];
  for i in 1..3 loop if strpos(f, a[i]) = 0 then raise exception 'plateau anchor %', i; end if; f := replace(f, a[i], r[i]); end loop;
  f := replace(f, E'FROM coach.v_exercise_sessions\n          GROUP BY', E'FROM coach.v_exercise_sessions\n          WHERE v_exercise_sessions.comparable\n          GROUP BY');
  if strpos(f, 'WHERE v_exercise_sessions.comparable') = 0 then raise exception 'plateau anchor alltime'; end if;
  execute 'create or replace view coach.v_plateau_status with (security_invoker = true) as ' || f;

  f := pg_get_functiondef('coach.fn_session_review(date)'::regprocedure);
  a := array['from cand c join v_exercise_sessions es on es.exercise_id = c.exercise_id and es.performed_on = c.performed_on',
             'from v_exercise_sessions x where x.exercise_id = s.exercise_id and x.performed_on < s.performed_on
              and', 'select x.* from v_exercise_sessions x where x.exercise_id = s.exercise_id and'];
  r := array[a[1] || ' and es.comparable', 'from v_exercise_sessions x where x.exercise_id = s.exercise_id and x.comparable and x.performed_on < s.performed_on
              and', 'select x.* from v_exercise_sessions x where x.exercise_id = s.exercise_id and x.comparable and'];
  for i in 1..3 loop if strpos(f, a[i]) = 0 then raise exception 'review anchor %', i; end if; f := replace(f, a[i], r[i]); end loop;
  execute f;

  -- The brief: join on ids, one pain line per lift and day, any wording of "light headed".
  f := pg_get_functiondef('coach.fn_morning_brief_core(date)'::regprocedure);
  a := array['join exercises e2 on e2.id = ws.exercise_id
                   where e2.name = s.exercise and ws.notes = ''light headed''', 'join exercises e on e.name = s.exercise',
             'select w.performed_on, e.name as exercise, ws.pain_location
    from', 'where ws.pain and w.performed_on >= d.dt - 21'];
  r := array['where ws.exercise_id = s.exercise_id and ws.notes ~* ''light.?head''', 'join exercises e on e.id = s.exercise_id',
             'select w.performed_on, e.name as exercise, string_agg(distinct ws.pain_location, '', '') as pain_location
    from', 'where ws.pain and w.performed_on >= d.dt - 21 and w.performed_on <= d.dt
    group by 1, 2'];
  for i in 1..4 loop if strpos(f, a[i]) = 0 then raise exception 'brief anchor %', i; end if; f := replace(f, a[i], r[i]); end loop;
  execute f;

  f := pg_get_functiondef('coach.fn_pr_state(date)'::regprocedure);
  a := array['between d.dt - 14 and d.dt', 'join workouts w on w.id = ws.workout_id, d
         where ws.exercise_id'];
  r := array['between d.dt - st.pain_days and d.dt', 'join workouts w on w.id = ws.workout_id, d, coach_settings st
         where ws.exercise_id'];
  for i in 1..2 loop if strpos(f, a[i]) = 0 then raise exception 'pr anchor %', i; end if; f := replace(f, a[i], r[i]); end loop;
  execute f;

  f := pg_get_functiondef('public.gym_training()'::regprocedure);
  a := array['ps.position = e.position', '''sets'', s.working_sets, ''volume_lb'', s.volume_lb)'];
  r := array['ps.position is not distinct from e.position', '''sets'', s.working_sets, ''volume_lb'', s.volume_lb, ''comparable'', s.comparable)'];
  for i in 1..2 loop if strpos(f, a[i]) = 0 then raise exception 'training anchor %', i; end if; f := replace(f, a[i], r[i]); end loop;
  execute f;

  -- Each step's own requirements (the page already reads them).
  f := pg_get_functiondef('public.gym_skills()'::regprocedure);
  a := array['''cues'', s.cues) order by s.step)
                           from coach.v_skill_status s where s.track_id = t.id)'];
  r := array['''cues'', s.cues, ''requires'', coalesce((select to_jsonb(n.requires) from coach.skill_nodes n where n.id = s.node_id), ''[]''::jsonb)) order by s.step)
                           from coach.v_skill_status s where s.track_id = t.id)'];
  if strpos(f, a[1]) = 0 then raise exception 'skills anchor'; end if;
  execute replace(f, a[1], r[1]);
end $mig$;

-- The calorie call's band belongs to the phase: it only knew bulking.
alter table coach.targets add column if not exists gain_pct_low numeric, add column if not exists gain_pct_high numeric;
comment on column coach.targets.gain_pct_low is 'Weekly weight change this phase aims for, in % (negative on a cut).';

do $mig$
declare f text; a text; b text;
begin
  f := pg_get_viewdef('coach.v_weekly_review'::regclass, true);
  a := substring(f from E'\\s+CASE\\s+WHEN b\\.weigh_ins < 4.*END AS calorie_call');
  if a is null then raise exception 'weekly anchor'; end if;
  -- Both weeks must sit in the same phase: the first week of a cut is mostly water.
  b := E'\n        CASE
            WHEN b.weigh_ins < 4 THEN ''not enough weigh-ins''
            WHEN b.pct_change IS NULL OR lag(b.pct_change) OVER w IS NULL THEN ''need 3 weeks of data''
            WHEN p.id IS DISTINCT FROM lag(p.id) OVER w THEN ''new phase: wait a week''
            WHEN b.pct_change < p.lo AND lag(b.pct_change) OVER w < p.lo THEN (''add '' || s.kcal_step) || '' kcal''
            WHEN b.pct_change > p.hi AND lag(b.pct_change) OVER w > p.hi THEN (''cut '' || s.kcal_step) || '' kcal''
            ELSE ''hold''
        END AS calorie_call';
  f := replace(f, a, b);
  a := E'CROSS JOIN coach.coach_settings s\n  ORDER BY b.week_of';
  if strpos(f, a) = 0 then raise exception 'weekly from anchor'; end if;
  f := replace(f, a, E'CROSS JOIN coach.coach_settings s
     LEFT JOIN LATERAL ( SELECT t.id, COALESCE(t.gain_pct_low, s.gain_pct_low) AS lo, COALESCE(t.gain_pct_high, s.gain_pct_high) AS hi
                           FROM coach.targets t WHERE t.effective_from <= b.week_of ORDER BY t.effective_from DESC LIMIT 1) p ON true
  WINDOW w AS (ORDER BY b.week_of)
  ORDER BY b.week_of');
  execute 'create or replace view coach.v_weekly_review with (security_invoker = true) as ' || f;

  f := pg_get_functiondef('public.gym_body()'::regprocedure);
  a := '(select jsonb_build_object(''low_pct'', gain_pct_low, ''high_pct'', gain_pct_high)
               from coach.coach_settings where id = 1)';
  if strpos(f, a) = 0 then raise exception 'body anchor'; end if;
  execute replace(f, a, '(select jsonb_build_object(''low_pct'', coalesce(t.gain_pct_low, st.gain_pct_low), ''high_pct'', coalesce(t.gain_pct_high, st.gain_pct_high))
               from coach.coach_settings st left join lateral (select * from coach.targets x where x.effective_from <= coach.today_local()
                 order by x.effective_from desc limit 1) t on true where st.id = 1)');
end $mig$;

-- ---- coach_028c_last_session_speed -------------------------------

do $mig$
declare f text; a text; r text;
begin
  f := pg_get_functiondef('coach.fn_last_session(date)'::regprocedure);
  a := substring(f from E' *\\(select z\\.on_ from .*?and l\\.pain\\)\\),\n');
  if a is null then raise exception 'pain anchor'; end if;
  f := replace(f, a, E'         case when x.hurt then x.last_on end,\n');
  a := 'from (select distinct l.exercise_id from log l) x';
  if strpos(f, a) = 0 then raise exception 'from anchor'; end if;
  f := replace(f, a, 'from (select distinct on (l.exercise_id) l.exercise_id, l.performed_on as last_on, bool_or(l.pain) as hurt
        from log l group by 1, 2 order by 1, 2 desc) x');
  execute f;
end $mig$;

-- ---- coach_028d_neck_wording_is_a_setting ------------------------

alter table coach.coach_settings add column if not exists neck_skip_text text not null default 'easy on the neck before the weekend';
comment on column coach.exercises.neck_load is 'Loads or pulls through the neck and upper traps. Swapped out automatically on Thu and Fri.';
do $mig$
declare f text; a text;
begin
  f := pg_get_functiondef('coach.fn_workout_for(date)'::regprocedure);
  a := $a$'skip today: …'$a$;
  if strpos(f, a) = 0 or strpos(f, 'j.*, case') = 0 then raise exception 'text anchor'; end if;
  f := replace(f, a, $a$'skip today: ' || neck_skip_text$a$);
  a := 'select s.*, m.name as muscle,';
  if strpos(f, a) = 0 then raise exception 'settings anchor'; end if;
  f := replace(f, a, 'select s.*, st.neck_skip_text, m.name as muscle,');
  execute f;
  f := pg_get_functiondef('coach.fn_session_lifts(date)'::regprocedure);
  a := '-- Thu/Fri: …';
  if strpos(f, a) = 0 then raise exception 'comment anchor'; end if;
  execute replace(f, a, '-- Thu and Fri: neck_load lifts sit out');
end $mig$;
