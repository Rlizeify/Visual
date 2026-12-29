-- coach_025 — PR milestones, strength ranks and badges for /gym.
--
-- Milestones: hit work_lb for sets x reps, tap "Ready for a PR?", and the
-- next session with that lift is a PR attempt at pr_lb.
-- Ranks: best set per lift against strengthlevel.com standards at the
-- owner's current body weight (their levels are the 5/20/50/80/95th
-- percentiles of lifters who log there).
-- Additive. The one change to an existing object: v_last_exercise_session
-- skips PR-attempt days, so a heavy single never drops the working weight.
-- fn_morning_brief gains a 'pr' key (read by gym_today and gym_day).

create table coach.pr_milestones (
  exercise_id bigint not null references coach.exercises(id),
  step smallint not null,
  work_lb numeric not null, sets smallint not null default 3, reps smallint not null default 6,
  pr_lb numeric not null,
  achieved_on date,
  primary key (exercise_id, step)
);
create table coach.pr_attempts (
  id bigint generated always as identity primary key,
  exercise_id bigint not null, step smallint not null,
  unlocked_on date not null,
  status text not null default 'unlocked' check (status in ('unlocked', 'hit', 'missed')),
  resolved_on date,
  created_at timestamptz not null default now(),
  foreign key (exercise_id, step) references coach.pr_milestones (exercise_id, step),
  check ((status = 'unlocked') = (resolved_on is null))
);
create unique index pr_attempts_one_open on coach.pr_attempts (exercise_id) where status = 'unlocked';
create table coach.strength_standards (
  exercise_id bigint not null references coach.exercises(id),
  bodyweight_lb numeric not null,
  p5 numeric not null, p20 numeric not null, p50 numeric not null, p80 numeric not null, p95 numeric not null,
  primary key (exercise_id, bodyweight_lb)
);
create table coach.rank_lifts (
  exercise_id bigint primary key references coach.exercises(id),
  grp text not null, grp_order smallint not null,
  short_name text not null, is_main boolean not null default false, sort_order smallint not null
);
alter table coach.pr_milestones enable row level security;
alter table coach.pr_attempts enable row level security;
alter table coach.strength_standards enable row level security;
alter table coach.rank_lifts enable row level security;

insert into coach.pr_milestones (exercise_id, step, work_lb, pr_lb)
select e.id, v.step, v.work_lb, v.pr_lb
from (values
  ('Deadlift', 1, 245, 285), ('Deadlift', 2, 265, 300), ('Deadlift', 3, 275, 315),
  ('Barbell bench press', 1, 135, 165), ('Barbell bench press', 2, 155, 185), ('Barbell bench press', 3, 175, 205),
  ('Barbell bench press', 4, 190, 225), ('Barbell bench press', 5, 215, 250), ('Barbell bench press', 6, 235, 275),
  ('Barbell bench press', 7, 255, 295), ('Barbell bench press', 8, 270, 315),
  ('Back squat', 1, 115, 140), ('Back squat', 2, 135, 160), ('Back squat', 3, 155, 185),
  ('Back squat', 4, 175, 205), ('Back squat', 5, 195, 225), ('Back squat', 6, 215, 250),
  ('Back squat', 7, 235, 275), ('Back squat', 8, 255, 295), ('Back squat', 9, 275, 315)
) v(name, step, work_lb, pr_lb) join coach.exercises e on e.name = v.name;

insert into coach.rank_lifts (exercise_id, grp, grp_order, short_name, is_main, sort_order)
select e.id, v.grp, v.go, v.short, v.main, v.so
from (values
  ('Deadlift', 'Back and hamstrings', 5, 'Deadlift', true, 1),
  ('Barbell bench press', 'Chest', 1, 'Bench', true, 2),
  ('Back squat', 'Quads and glutes', 4, 'Squat', true, 3),
  ('Dumbbell flat bench press', 'Chest', 1, 'Dumbbell bench', false, 4),
  ('Dumbbell shoulder press', 'Shoulders', 2, 'Dumbbell press', false, 5),
  ('Standard dumbbell curl', 'Arms', 3, 'Dumbbell curl', false, 6),
  ('Hammer curl', 'Arms', 3, 'Hammer curl', false, 7),
  ('Romanian deadlift', 'Back and hamstrings', 5, 'Romanian deadlift', false, 8)
) v(name, grp, go, short, main, so) join coach.exercises e on e.name = v.name;

-- strengthlevel.com, male, one-rep max in lb (dumbbells: one dumbbell), read 2026-12-29
insert into coach.strength_standards
select e.id, v.bw, v.p5, v.p20, v.p50, v.p80, v.p95
from (values
  ('Deadlift',160,174,236,312,398,490),('Deadlift',170,188,252,330,419,513),('Deadlift',180,201,268,348,438,535),('Deadlift',190,214,283,365,458,556),('Deadlift',200,227,297,382,476,576),('Deadlift',210,239,312,398,494,596),
  ('Barbell bench press',160,108,148,196,250,308),('Barbell bench press',170,118,158,208,264,324),('Barbell bench press',180,127,169,220,277,339),('Barbell bench press',190,136,179,231,290,353),('Barbell bench press',200,144,189,243,303,367),('Barbell bench press',210,153,199,254,315,380),
  ('Back squat',160,145,199,265,340,421),('Back squat',170,157,213,282,359,442),('Back squat',180,169,228,298,377,462),('Back squat',190,182,242,314,395,482),('Back squat',200,193,255,329,413,501),('Back squat',210,205,269,344,430,520),
  ('Dumbbell flat bench press',160,37,56,80,109,140),('Dumbbell flat bench press',170,40,60,85,114,146),('Dumbbell flat bench press',180,43,64,89,119,152),('Dumbbell flat bench press',190,46,67,94,124,158),('Dumbbell flat bench press',200,49,71,98,129,163),('Dumbbell flat bench press',210,52,75,102,134,169),
  ('Dumbbell shoulder press',160,29,44,63,85,110),('Dumbbell shoulder press',170,31,47,67,90,115),('Dumbbell shoulder press',180,34,50,71,94,120),('Dumbbell shoulder press',190,37,53,74,99,125),('Dumbbell shoulder press',200,39,57,78,103,130),('Dumbbell shoulder press',210,42,60,82,107,134),
  ('Standard dumbbell curl',160,16,28,45,66,89),('Standard dumbbell curl',170,17,30,47,68,92),('Standard dumbbell curl',180,19,32,49,71,95),('Standard dumbbell curl',190,20,33,51,73,97),('Standard dumbbell curl',200,21,35,53,75,100),('Standard dumbbell curl',210,22,36,55,78,103),
  ('Hammer curl',160,20,32,48,67,87),('Hammer curl',170,22,35,51,70,91),('Hammer curl',180,24,37,54,73,95),('Hammer curl',190,26,39,56,77,99),('Hammer curl',200,28,42,59,80,102),('Hammer curl',210,29,44,62,82,105),
  ('Romanian deadlift',160,126,181,250,330,417),('Romanian deadlift',170,137,194,265,348,437),('Romanian deadlift',180,147,207,280,364,455),('Romanian deadlift',190,158,219,294,381,473),('Romanian deadlift',200,168,231,308,396,491),('Romanian deadlift',210,178,243,321,411,508)
) v(name,bw,p5,p20,p50,p80,p95) join coach.exercises e on e.name = v.name;

do $$ begin
  if (select count(*) from coach.pr_milestones) <> 20 or (select count(*) from coach.rank_lifts) <> 8
     or (select count(*) from coach.strength_standards) <> 48 then raise exception 'seed rows missing (exercise renamed?)'; end if;
end $$;

-- ---- PR attempt days don't set the next working weight ------------------
do $do$
declare d text := pg_get_viewdef('coach.v_last_exercise_session'::regclass); n text;
begin
  n := replace(d, 'WHERE ((NOT ws.is_warmup) AND COALESCE(we.comparable, true))',
    'WHERE ((NOT ws.is_warmup) AND COALESCE(we.comparable, true) AND (NOT EXISTS (SELECT 1 FROM coach.pr_attempts pa WHERE pa.exercise_id = ws.exercise_id AND pa.resolved_on = w.performed_on)))');
  if n = d then raise exception 'v_last_exercise_session: patch did not apply'; end if;
  execute 'create or replace view coach.v_last_exercise_session as ' || n;
end $do$;

-- ---- PR state per lift on a date ---------------------------------------
-- phase: climb   working up to the milestone
--        ready   today's target is at/over the milestone; tap once it's done
--        unlocked  tapped today; the attempt is next session
--        attempt this session is the attempt
--        hit | missed  resolved on this date
--        goal    every milestone done
create function coach.fn_pr_state(p_date date default null) returns jsonb
language sql stable set search_path to 'coach' as $f$
  with d as (select coalesce(p_date, today_local()) dt),
  ses as (select w.exercise, w.target_lb, w.sort_order from d, fn_workout_for(d.dt) w),
  l as (select distinct m.exercise_id, e.name from pr_milestones m join exercises e on e.id = m.exercise_id),
  s as (
    select l.name, ses.target_lb, ses.sort_order,
      (select to_jsonb(x) from (select step, work_lb, sets, reps, pr_lb from pr_milestones m
         where m.exercise_id = l.exercise_id and m.achieved_on is null order by step limit 1) x) as nxt,
      (select to_jsonb(x) from (select a.unlocked_on, m.pr_lb from pr_attempts a join pr_milestones m using (exercise_id, step)
         where a.exercise_id = l.exercise_id and a.status = 'unlocked') x) as opn,
      (select to_jsonb(x) from (select a.status, m.pr_lb from pr_attempts a join pr_milestones m using (exercise_id, step), d
         where a.exercise_id = l.exercise_id and a.resolved_on = d.dt order by a.id desc limit 1) x) as res,
      exists (select 1 from workout_sets ws join workouts w on w.id = ws.workout_id, d
         where ws.exercise_id = l.exercise_id and ws.pain and w.performed_on between d.dt - 14 and d.dt) as held,
      (select max(ws.weight_lb) from workout_sets ws where ws.exercise_id = l.exercise_id and ws.reps > 0) as best_lb,
      (select jsonb_agg(jsonb_build_object('step', m.step, 'work_lb', m.work_lb, 'pr_lb', m.pr_lb, 'achieved_on', m.achieved_on) order by m.step)
         from pr_milestones m where m.exercise_id = l.exercise_id) as road
    from l left join ses on ses.exercise = l.name
  )
  select coalesce(jsonb_object_agg(name, jsonb_build_object(
      'phase', case when res is not null then res->>'status'
                    when opn is not null and (opn->>'unlocked_on')::date >= (select dt from d) then 'unlocked'
                    when opn is not null and sort_order is not null then 'attempt'
                    when opn is not null then 'unlocked'
                    when nxt is null then 'goal'
                    when target_lb >= (nxt->>'work_lb')::numeric then 'ready'
                    else 'climb' end,
      'held', held, 'best_lb', best_lb,
      'work_lb', nxt->'work_lb', 'sets', nxt->'sets', 'reps', nxt->'reps',
      'pr_lb', coalesce(res->'pr_lb', opn->'pr_lb', nxt->'pr_lb'),
      -- 5 / 3 / 1 / 1 on the way up, landing on easy plate loads
      'warmups', (select jsonb_agg(jsonb_build_object('lb', greatest(45, round(coalesce(opn->>'pr_lb', nxt->>'pr_lb')::numeric * k.f / 5) * 5), 'reps', k.r) order by k.f)
                    from (values (0.47, 5), (0.65, 3), (0.79, 1), (0.895, 1)) k(f, r)),
      'road', road)), '{}'::jsonb)
  from s
$f$;

create function coach.fn_pr_action(p_exercise text, p_action text, p_date date) returns void
language plpgsql set search_path to 'coach' as $f$
declare v_id bigint; v_state jsonb; v_a pr_attempts;
begin
  select e.id into v_id from exercises e where e.name = p_exercise and exists (select 1 from pr_milestones m where m.exercise_id = e.id);
  if v_id is null then raise exception 'no milestones for that lift' using errcode = '22023'; end if;
  v_state := fn_pr_state(p_date) -> p_exercise;
  if p_action = 'unlock' then
    if v_state->>'phase' <> 'ready' then raise exception 'not at a milestone' using errcode = '22023'; end if;
    if (v_state->>'held')::boolean then raise exception 'pain logged on this lift in the last 14 days' using errcode = '22023'; end if;
    insert into pr_attempts (exercise_id, step, unlocked_on)
    select v_id, min(step), p_date from pr_milestones where exercise_id = v_id and achieved_on is null;
  elsif p_action in ('hit', 'missed') then
    if v_state->>'phase' <> 'attempt' then raise exception 'no attempt that day' using errcode = '22023'; end if;
    update pr_attempts set status = p_action, resolved_on = p_date where exercise_id = v_id and status = 'unlocked' returning * into v_a;
    if p_action = 'hit' then update pr_milestones set achieved_on = p_date where exercise_id = v_id and step = v_a.step; end if;
  elsif p_action = 'undo' then
    select * into v_a from pr_attempts where exercise_id = v_id and (resolved_on = p_date or (status = 'unlocked' and unlocked_on = p_date)) order by id desc limit 1;
    if not found then raise exception 'nothing to undo' using errcode = '22023'; end if;
    if v_a.status = 'unlocked' then delete from pr_attempts where id = v_a.id;
    else
      update pr_attempts set status = 'unlocked', resolved_on = null where id = v_a.id;
      update pr_milestones set achieved_on = null where exercise_id = v_id and step = v_a.step and achieved_on = p_date;
    end if;
  else raise exception 'bad action' using errcode = '22023'; end if;
end $f$;

-- ---- Ranks --------------------------------------------------------------
create function coach.fn_norm_cdf(z numeric) returns numeric language sql immutable set search_path to 'coach' as $f$
  select case when z < 0 then 1 - p else p end from (
    select 1 - 0.3989422804 * exp(-(z * z) / 2) * (0.31938153 * t - 0.356563782 * t ^ 2 + 1.781477937 * t ^ 3 - 1.821255978 * t ^ 4 + 1.330274429 * t ^ 5) as p
    from (select 1 / (1 + 0.2316419 * abs(z)) as t) a) b
$f$;

create function coach.fn_standard(p_exercise_id bigint, p_bw numeric) returns numeric[] language sql stable set search_path to 'coach' as $f$
  with s as (select * from strength_standards where exercise_id = p_exercise_id),
  a as (select * from s where bodyweight_lb <= greatest(p_bw, (select min(bodyweight_lb) from s)) order by bodyweight_lb desc limit 1),
  b as (select * from s where bodyweight_lb >= least(p_bw, (select max(bodyweight_lb) from s)) order by bodyweight_lb limit 1)
  select array[a.p5 + (b.p5 - a.p5) * k, a.p20 + (b.p20 - a.p20) * k, a.p50 + (b.p50 - a.p50) * k, a.p80 + (b.p80 - a.p80) * k, a.p95 + (b.p95 - a.p95) * k]
  from a, b, lateral (select case when b.bodyweight_lb = a.bodyweight_lb then 0 else (p_bw - a.bodyweight_lb) / (b.bodyweight_lb - a.bodyweight_lb) end as k) q
$f$;

-- percentile of lifters, reading between the marks on a normal curve
create function coach.fn_strength_pct(s numeric[], w numeric) returns numeric language sql immutable set search_path to 'coach' as $f$
  select 100 * fn_norm_cdf(z[i] + (w - s[i]) / (s[i + 1] - s[i]) * (z[i + 1] - z[i]))
  from (select array[-1.645, -0.842, 0, 0.842, 1.645]::numeric[] as z,
               case when w <= s[2] then 1 when w <= s[3] then 2 when w <= s[4] then 3 else 4 end as i) q
$f$;

create function coach.fn_strength_lb(s numeric[], p numeric) returns integer language plpgsql immutable set search_path to 'coach' as $f$
declare a numeric := 0; b numeric := s[5] * 2; m numeric;
begin
  for i in 1..24 loop m := (a + b) / 2; if fn_strength_pct(s, m) < p then a := m; else b := m; end if; end loop;
  return ceil(b);
end $f$;

-- eight tiers, three divisions each except the last
create function coach.fn_rank(p numeric) returns jsonb language sql immutable set search_path to 'coach' as $f$
  with t as (select array['Copper','Bronze','Silver','Gold','Platinum','Emerald','Diamond','Champion'] n, array[0,5,20,35,50,65,80,95,100]::numeric[] lo),
  k as (select t.*, (select max(i) from generate_series(1, 8) i where p >= t.lo[i] or i = 1) i from t),
  d as (select k.*, case when i = 8 then 0 else least(2, floor((p - lo[i]) / (lo[i + 1] - lo[i]) * 3))::int end dv from k)
  select jsonb_build_object('tier', i - 1, 'div', case when i = 8 then '' else (array['III','II','I'])[dv + 1] end,
    'name', trim(n[i] || ' ' || case when i = 8 then '' else (array['III','II','I'])[dv + 1] end), 'pct', round(p, 1),
    'fill', case when i = 8 then 100 else round(100 * ((p - lo[i]) / (lo[i + 1] - lo[i]) * 3 - dv)) end,
    'next_pct', case when i < 8 then round(lo[i] + (lo[i + 1] - lo[i]) * (dv + 1) / 3, 3) end,
    'next_name', case when i < 8 then case when dv < 2 then n[i] || ' ' || (array['III','II','I'])[dv + 2] else trim(n[i + 1] || case when i + 1 < 8 then ' III' else '' end) end end)
  from d
$f$;

-- best set per ranked lift: a tested single, or Epley from up to 12 reps
create view coach.v_rank_best with (security_invoker = true) as
select distinct on (exercise_id) * from (
  select ws.exercise_id, w.performed_on, ws.weight_lb, ws.reps,
         case when ws.reps = 1 then ws.weight_lb else ws.weight_lb * (1 + least(ws.reps, 12) / 30.0) end as e1rm
  from coach.workout_sets ws join coach.workouts w on w.id = ws.workout_id join coach.rank_lifts r on r.exercise_id = ws.exercise_id
  where not ws.is_warmup and ws.reps > 0 and ws.weight_lb > 0
  union all
  select a.exercise_id, a.resolved_on, m.pr_lb, 1, m.pr_lb from coach.pr_attempts a join coach.pr_milestones m using (exercise_id, step) where a.status = 'hit'
) x order by exercise_id, e1rm desc, performed_on desc;

create function coach.fn_ranks() returns jsonb language sql stable set search_path to 'coach' as $f$
  with bw as (select coalesce((select avg7_lb from v_weight_trend where avg7_lb is not null order by metric_date desc limit 1), 190)::numeric as lb),
  l as (
    select r.*, e.name, b.performed_on, b.weight_lb, b.reps, b.e1rm, fn_standard(r.exercise_id, bw.lb) as std
    from rank_lifts r join exercises e on e.id = r.exercise_id join v_rank_best b on b.exercise_id = r.exercise_id cross join bw
  ), p as (select l.*, fn_strength_pct(std, e1rm) as pct from l),
  j as (
    select p.*, fn_rank(pct) as rk from p
  ), o as (
    select j.*, jsonb_build_object('exercise', name, 'label', short_name, 'weight_lb', weight_lb, 'reps', reps, 'on', performed_on,
      'max_lb', round(e1rm), 'tested', reps = 1, 'rank', rk,
      'next_lb', case when rk->>'next_pct' is not null then fn_strength_lb(std, (rk->>'next_pct')::numeric) end,
      -- rough: 35.2% of US men do strength work twice a week (CDC 2020); assume half lift seriously and nobody else could
      'us_men_pct', case when is_main and pct >= 20 then round(100 - 17.6 * (1 - pct / 100)) end) as js
    from j
  ), g as (select distinct on (grp) grp, grp_order, pct, js from o order by grp, pct desc),
  raw as (   -- weight actually lifted, for badges
    select ws.exercise_id, w.performed_on as d, ws.weight_lb as lb from workout_sets ws join workouts w on w.id = ws.workout_id
      join rank_lifts r on r.exercise_id = ws.exercise_id and r.is_main where ws.reps > 0
    union all select a.exercise_id, a.resolved_on, m.pr_lb from pr_attempts a join pr_milestones m using (exercise_id, step) where a.status = 'hit'
  ), rw as (
    select raw.*, r.short_name as s, lb / coalesce((select dm.weight_lb from daily_metrics dm where dm.weight_lb is not null and dm.metric_date <= raw.d order by dm.metric_date desc limit 1), 190) as xbw
    from raw join rank_lifts r using (exercise_id)
  ), days as (select distinct d from rw),
  run as (select days.d, (select max(lb) from rw where rw.d <= days.d and s = 'Deadlift') dl, (select max(lb) from rw where rw.d <= days.d and s = 'Bench') bn, (select max(lb) from rw where rw.d <= days.d and s = 'Squat') sq from days),
  tot as (select coalesce(max(dl), 0) dl, coalesce(max(bn), 0) bn, coalesce(max(sq), 0) sq from run),
  bd as (
    select 1 as k, i.o, c.key || i.k as key, c.plate || '-plate ' || lower(i.s) as name, (select min(d) from rw where rw.s = i.s and lb >= c.lb) as earned_on, null::text as note, c.ord
    from (values ('b0', 1, 135, 1), ('b2', 2, 225, 3), ('b3', 3, 315, 4)) c(key, plate, lb, ord), (values ('Bench', 'B', 1), ('Squat', 'S', 2), ('Deadlift', 'D', 3)) i(s, k, o)
    union all
    select 1, i.o, 'b1' || i.k, i.nm, (select min(d) from rw where rw.s = i.s and xbw >= i.x), null, 2
    from (values ('Bench', 'B', 1, 1.0, 'Bodyweight bench'), ('Squat', 'S', 2, 1.0, 'Bodyweight squat'), ('Deadlift', 'D', 3, 1.5, '1.5× body deadlift')) i(s, k, o, x, nm)
    union all select 2, 1, 'b4', 'Triple Threat', (select min(d) from run where coalesce(dl, 0) >= 315 and coalesce(bn, 0) >= 315 and coalesce(sq, 0) >= 315), '315 on all three', 5
    union all select 2, 2, 'b5', '1,000 Pound Club', (select min(d) from run where dl + bn + sq >= 1000), (select to_char(dl + bn + sq, 'FM9,999') || ' of 1,000 lb' from tot), 6
  )
  select jsonb_build_object(
    'bodyweight_lb', (select round(lb, 1) from bw),
    'overall', (select fn_rank(avg(pct)) from g), 'group_count', (select count(*) from g),
    'lifts', (select jsonb_agg(js order by sort_order) from o where is_main),
    'groups', (select jsonb_agg(js || jsonb_build_object('group', grp) order by grp_order) from g),
    'badges', (select jsonb_agg(jsonb_build_object('key', key, 'name', name, 'earned_on', earned_on, 'note', note) order by ord, o) from bd))
$f$;

-- brief: 'pr' for gym_today / gym_day / chat
create or replace function coach.fn_morning_brief(p_date date default null) returns jsonb
language sql stable set search_path to 'coach' as $f$
  select fn_morning_brief_core(coalesce(p_date, today_local()))
         || jsonb_build_object('skills', fn_skills_for(coalesce(p_date, today_local())),
                               'pr', fn_pr_state(coalesce(p_date, today_local())))
$f$;

-- ---- Page API -----------------------------------------------------------
create function public.gym_ranks() returns jsonb
language plpgsql stable security definer set search_path to 'coach', 'pg_temp' as $f$
declare v_role text := coach.gym_role();
begin
  if v_role <> 'owner' then return jsonb_build_object('role', v_role); end if;
  return jsonb_build_object('role', v_role, 'today', coach.today_local(), 'updated_at', now()) || coach.fn_ranks();
end $f$;

create function public.gym_pr(p_exercise text, p_action text, p_date date default null) returns jsonb
language plpgsql security definer set search_path to 'coach', 'pg_temp' as $f$
declare v_date date := coalesce(p_date, coach.today_local()); v_before jsonb; v_after jsonb; v_pr jsonb;
begin
  perform coach.gym_require_owner();
  if v_date < coach.today_local() - 1 or v_date > coach.today_local() then
    raise exception 'date out of range' using errcode = '22023';
  end if;
  select x into v_before from jsonb_array_elements(coach.fn_ranks()->'lifts') x where x->>'exercise' = p_exercise;
  perform coach.fn_pr_action(p_exercise, p_action, v_date);
  select x into v_after from jsonb_array_elements(coach.fn_ranks()->'lifts') x where x->>'exercise' = p_exercise;
  v_pr := coach.fn_pr_state(v_date);
  insert into coach.coach_log (area, action, details)
  values ('training', 'gym page: pr ' || p_action, jsonb_build_object('exercise', p_exercise, 'on_date', v_date, 'pr_lb', v_pr->p_exercise->'pr_lb'));
  return jsonb_build_object('pr', v_pr, 'before', v_before, 'after', v_after);
end $f$;

revoke all on function public.gym_ranks() from public, anon;
revoke all on function public.gym_pr(text, text, date) from public, anon;
grant execute on function public.gym_ranks() to authenticated, service_role;
grant execute on function public.gym_pr(text, text, date) to authenticated, service_role;
