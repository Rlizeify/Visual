-- coach_026 + 027 (applied 2026-12-29 as coach_026_pain_auto_swap,
-- coach_026b_pain_swap_two_weeks, coach_027_other_gym_history; end state here).
-- 1. Pain: a lift that itself hurt, in a muscle with two painful sessions
--    within 14 days of each other, is replaced for 14 days. Lifts that did
--    not hurt stay. Undo stores the planned lift as that day's choice.
-- 2. A lift only ever logged at another gym (comparable = false) shows that
--    session as a starting point instead of "no history".

create or replace view coach.v_last_exercise_session as
 WITH last AS (
         SELECT DISTINCT ON (ws.exercise_id) ws.exercise_id,
            w.id AS workout_id,
            w.performed_on
           FROM coach.workout_sets ws
             JOIN coach.workouts w ON w.id = ws.workout_id
             LEFT JOIN coach.workout_exercises we ON we.workout_id = ws.workout_id AND we.exercise_id = ws.exercise_id
          WHERE NOT ws.is_warmup AND (COALESCE(we.comparable, true) OR we.review_decision IS DISTINCT FROM 'exclude'::text) AND NOT (EXISTS ( SELECT 1
                   FROM coach.pr_attempts pa
                  WHERE pa.exercise_id = ws.exercise_id AND pa.resolved_on = w.performed_on))
          ORDER BY ws.exercise_id, (COALESCE(we.comparable, true)) DESC, w.performed_on DESC, w.id DESC
        ), sets AS (
         SELECT l.exercise_id,
            l.workout_id,
            l.performed_on,
            ws.set_no,
            ws.weight_lb,
            ws.reps,
            ws.partial_reps,
            ws.to_failure,
            ws.pain,
            ws.pain_location,
            max(ws.weight_lb) FILTER (WHERE ws.reps > 0) OVER (PARTITION BY l.exercise_id) AS top_w
           FROM last l
             JOIN coach.workout_sets ws ON ws.workout_id = l.workout_id AND ws.exercise_id = l.exercise_id AND NOT ws.is_warmup
        )
 SELECT s.exercise_id,
    s.workout_id,
    s.performed_on,
    string_agg(((((
        CASE
            WHEN s.weight_lb = 0::numeric THEN 'BW'::text
            ELSE trim_scale(s.weight_lb)::text
        END || 'x'::text) || s.reps) ||
        CASE
            WHEN s.partial_reps > 0 THEN '+'::text || s.partial_reps
            ELSE ''::text
        END) ||
        CASE
            WHEN s.to_failure THEN 'f'::text
            ELSE ''::text
        END) ||
        CASE
            WHEN s.pain THEN ' P'::text || COALESCE(('('::text || s.pain_location) || ')'::text, ''::text)
            ELSE ''::text
        END, ', '::text ORDER BY s.set_no) AS sets_text,
    max(s.top_w) AS top_weight,
    count(*) AS working_sets,
    count(*) FILTER (WHERE s.weight_lb = s.top_w AND s.reps > 0) > 0 AND count(*) FILTER (WHERE s.weight_lb = s.top_w AND s.reps > 0 AND s.reps < COALESCE(e.rep_high, st.rep_floor)) = 0 AS earned_up,
    bool_or(s.pain) AS any_pain,
    e.rep_low,
    e.rep_high,
    (array_agg(s.reps ORDER BY s.set_no) FILTER (WHERE s.weight_lb = s.top_w AND s.reps > 0))[1] AS first_top_reps,
    string_agg(s.reps::text, ' / '::text ORDER BY s.set_no) FILTER (WHERE s.weight_lb = s.top_w AND s.reps > 0) AS top_reps_text
   FROM sets s
     JOIN coach.exercises e ON e.id = s.exercise_id
     CROSS JOIN coach.coach_settings st
  GROUP BY s.exercise_id, s.workout_id, s.performed_on, st.rep_floor, e.rep_low, e.rep_high;

CREATE OR REPLACE FUNCTION coach.fn_workout_for(p_date date DEFAULT NULL::date)
 RETURNS TABLE(sort_order smallint, day_label text, muscle text, slot_position text, exercise text, keeper boolean, sets smallint, last_date date, last_sets text, last_setting text, marked_up boolean, earned_up boolean, pain_last_time boolean, target_lb numeric, call text, rep_low smallint, rep_high smallint, top_reps text, swapped boolean, default_exercise text)
 LANGUAGE sql
 STABLE
 SET search_path TO 'coach'
AS $function$
  with d as (select coalesce(p_date, today_local()) as dt),
  slots as (
    select ps.*, pd.label
    from program_slots ps join program_days pd on pd.weekday = ps.weekday, d
    where ps.weekday = fn_program_day(d.dt)
      and (ps.active_from is null or d.dt >= ps.active_from)
      and (ps.active_until is null or d.dt <= ps.active_until)
  ), picked as (
    select s.*, sw.exercise_id as swap_id,
           coalesce(s.exercise_id,
             (select x.id from exercises x where x.muscle_id = s.muscle_id and x.position = s.position and x.is_current)) as default_id,
           extract(isodow from d.dt) in (4, 5) as neck_guard
    from slots s cross join d
    left join exercise_swaps sw on sw.on_date = d.dt and sw.weekday = s.weekday and sw.sort_order = s.sort_order
  ), pained as (
    select ws2.exercise_id, e2.muscle_id, w2.id as workout_id, w2.performed_on
    from workout_sets ws2 join workouts w2 on w2.id = ws2.workout_id
    join exercises e2 on e2.id = ws2.exercise_id, d
    where ws2.pain and w2.performed_on >= d.dt - 28 and w2.performed_on < d.dt
  ), based as (
    select p.*,
           case when p.swap_id is null and p.neck_guard and de.neck_load and de.neck_alt_id is not null then de.neck_alt_id
                else coalesce(p.swap_id, p.default_id) end as final_id,
           coalesce(p.swap_id is null and p.neck_guard and de.neck_load and de.neck_alt_id is null, false) as neck_skip
    from picked p left join exercises de on de.id = p.default_id
  ), hurting as (
    select b.*, b.final_id as base_id,
           case when b.swap_id is null and not b.neck_skip
                then (select max(x.performed_on) from pained x, d
                      where x.exercise_id = b.final_id and x.performed_on >= d.dt - 14
                        and exists (select 1 from pained y where y.muscle_id = x.muscle_id and y.workout_id <> x.workout_id
                                      and abs(y.performed_on - x.performed_on) <= 14)) end as hurt_on
    from based b
  ), resolved as (
    select h.sort_order, h.label, h.muscle_id, h.position, h.sets, h.swap_id, h.default_id, h.neck_skip, h.base_id, h.hurt_on,
           alt.id as pain_alt_id, coalesce(alt.id, h.base_id) as final_id
    from hurting h
    left join exercises be on be.id = h.base_id
    left join lateral (
      select c.id from exercises c
      where h.hurt_on is not null and c.muscle_id = h.muscle_id and c.is_active and not c.is_skill
        and not (h.neck_guard and c.neck_load)
        and not exists (select 1 from pained x, d where x.exercise_id = c.id and x.performed_on >= d.dt - 14)
        and not exists (select 1 from based o where c.id in (o.final_id, o.default_id))
      order by (c.position is distinct from be.position), (c.rotation_order is null),
               (c.rotation_order <= coalesce(be.rotation_order, 0)), c.rotation_order, c.keeper desc, c.name
      limit 1) alt on true
  ), j as (
    select p.sort_order, p.label, m.name as muscle, p.position, e.name as exercise, e.keeper, p.sets,
           l.performed_on, l.sets_text, we.machine_setting,
           coalesce(we.increase_next, false) as marked, coalesce(l.earned_up, false) as earned, coalesce(l.any_pain, false) as pain,
           l.top_weight, l.first_top_reps, l.top_reps_text,
           coalesce(we.increase_by_lb, e.load_step_lb) as step,
           coalesce(e.rep_low, st.rep_floor) as lo, coalesce(e.rep_high, st.rep_floor) as hi,
           p.final_id is distinct from p.default_id as swapped,
           (select name from exercises where id = p.default_id) as default_exercise,
           case when we.comparable is false then coalesce((select w3.gym from workouts w3 where w3.id = l.workout_id), 'another gym') end as other_gym,
           p.neck_skip, p.hurt_on, p.pain_alt_id,
           (select name from exercises where id = p.base_id) as base_name,
           e.effort,
           case when e.start_lb is not null and e.start_from is not null and (l.performed_on is null or l.performed_on < e.start_from) then e.start_lb end as start_lb,
           case when e.load_cap_lb is not null and (e.load_cap_until is null or (select dt from d) <= e.load_cap_until) then e.load_cap_lb end as cap,
           p.hurt_on is not null and p.pain_alt_id is null as pain_repeat
    from resolved p
    join muscles m on m.id = p.muscle_id
    join exercises e on e.id = p.final_id
    left join v_last_exercise_session l on l.exercise_id = e.id
    left join workout_exercises we on we.workout_id = l.workout_id and we.exercise_id = e.id
    cross join coach_settings st
  ), t as (
    select j.*,
      case when neck_skip or pain_repeat then null
           when start_lb is not null then start_lb
           when top_weight is null or top_weight = 0 then null
           when pain or other_gym is not null then top_weight
           when (marked or earned) and step is not null then top_weight + step
           when first_top_reps < lo and step is not null and top_weight - step > 0 then top_weight - step
           else top_weight end as raw_target,
      case when neck_skip then 'skip today: saving your neck for Saturday surf'
           when pain_repeat then 'skip today: this hurt ' || to_char(hurt_on, 'Mon FMDD') || ' and there is no other ' || muscle || ' lift to swap in'
           when start_lb is not null then 'start here'
           when top_weight is null then 'no history: pick a weight that reaches ' || lo || '-' || hi || ' with 1-2 reps left'
           when pain then 'pain last time: check before loading'
           when other_gym is not null and top_weight = 0 then 'only logged at ' || other_gym || ' so far: beat those reps'
           when other_gym is not null then 'only logged at ' || other_gym || ' so far: start at ' || trim_scale(top_weight) || ', adjust if this machine feels different'
           when (marked or earned) and (step is null or top_weight = 0) then 'add reps'
           when marked or earned then 'go up'
           when first_top_reps < lo and step is not null and top_weight - step > 0 then 'drop back'
           else 'same weight, beat reps' end as raw_call
    from j
  )
  select sort_order, label, muscle, position, exercise, keeper, sets, performed_on, sets_text, machine_setting, marked, earned, pain,
         case when cap is not null and raw_target is not null then least(raw_target, cap) else raw_target end,
         raw_call
           || case when cap is not null and raw_target is not null and raw_target > cap then ' (capped at ' || trim_scale(cap) || ' lb)' else '' end
           || case when effort is not null and not neck_skip and not pain_repeat then ' · ' || effort else '' end
           || case when pain_alt_id is not null then ' · ' || base_name || ' hurt ' || to_char(hurt_on, 'Mon FMDD') || ', so this is in for it' else '' end,
         lo::smallint, hi::smallint, top_reps_text, swapped, default_exercise
  from t
  order by sort_order
$function$
;

CREATE OR REPLACE FUNCTION coach.fn_swap_exercise(p_date date, p_sort_order smallint, p_exercise_id bigint, p_keep boolean DEFAULT false)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO 'coach'
AS $function$
declare v_wd smallint := fn_program_day(p_date); s program_slots; e exercises; v_default bigint;
begin
  if v_wd is null or not exists (select 1 from program_days where weekday = v_wd and kind = 'lift') then
    raise exception 'not a lift day' using errcode = '22023';
  end if;
  select * into s from program_slots where weekday = v_wd and sort_order = p_sort_order;
  if not found then raise exception 'no such slot' using errcode = '22023'; end if;
  v_default := coalesce(s.exercise_id, (select x.id from exercises x where x.muscle_id = s.muscle_id and x.position = s.position and x.is_current));
  if p_exercise_id is null or p_exercise_id = v_default then
    delete from exercise_swaps where on_date = p_date and weekday = v_wd and sort_order = p_sort_order;
    if v_default is not null and exists (select 1 from fn_workout_for(p_date) w where w.sort_order = p_sort_order and w.swapped) then
      insert into exercise_swaps (on_date, weekday, sort_order, exercise_id) values (p_date, v_wd, p_sort_order, v_default);
      return 'kept the planned lift';
    end if;
    return 'cleared';
  end if;
  select * into e from exercises where id = p_exercise_id;
  if not found or e.muscle_id <> s.muscle_id then raise exception 'pick a lift for the same muscle' using errcode = '22023'; end if;
  if p_keep then
    delete from exercise_swaps where on_date = p_date and weekday = v_wd and sort_order = p_sort_order;
    if s.exercise_id is null and e.position is not distinct from s.position then
      update exercises set is_current = false where muscle_id = s.muscle_id and position = s.position and is_current;
      update exercises set is_current = true, current_since = p_date, is_active = true where id = e.id;
      return 'now current in rotation';
    else
      update program_slots set exercise_id = e.id where weekday = v_wd and sort_order = p_sort_order;
      update exercises set is_active = true where id = e.id and not is_active;
      return 'pinned to slot';
    end if;
  end if;
  insert into exercise_swaps (on_date, weekday, sort_order, exercise_id) values (p_date, v_wd, p_sort_order, e.id)
  on conflict (on_date, weekday, sort_order) do update set exercise_id = excluded.exercise_id, created_at = now();
  return 'swapped for the day';
end $function$
;
