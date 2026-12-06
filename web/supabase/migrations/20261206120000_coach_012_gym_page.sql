-- coach_012_gym_page — /gym dashboard read + quick-input functions.
--
-- Additive only. Nothing in coach is renamed, dropped or re-signed; the
-- 4:08 AM brief and the claude.ai chat keep calling the same functions.
--
-- Access model (decided 2026-12-06):
--   * The page is a normal feature tab: grant key 'gym' in Admin → Users.
--   * The coach data is ONE person's (Stone's). It belongs to
--     coach.coach_settings.owner_user_id. A user with the 'gym' grant who
--     is not that owner gets role 'viewer' and no coach data at all.
--   * No grant (or signed out) → every gym_* function raises.
--   * coach stays locked: no RLS policies, not exposed to the Data API,
--     no grants to anon/authenticated. Only these SECURITY DEFINER
--     functions in public reach it, each with a fixed search_path.

-- 1. Owner of the coach data -----------------------------------------------
alter table coach.coach_settings
  add column if not exists owner_user_id uuid references auth.users(id);

update coach.coach_settings s
   set owner_user_id = p.id
  from public.profiles p
 where s.id = 1 and p.username = 'stone' and p.is_admin
   and s.owner_user_id is null;

do $$ begin
  if (select owner_user_id from coach.coach_settings where id = 1) is null then
    raise exception 'coach_012: owner not set';
  end if;
end $$;

-- 2. Grant the 'gym' feature to the owner ----------------------------------
insert into public.feature_access (user_id, feature)
select owner_user_id, 'gym' from coach.coach_settings where id = 1
on conflict do nothing;

-- 3. Access helper ---------------------------------------------------------
-- 'owner' | 'viewer'; raises for anyone without the grant.
create or replace function coach.gym_role()
returns text
language plpgsql stable
set search_path = coach, pg_temp
as $$
begin
  if auth.uid() is null or not public.has_feature('gym') then
    raise exception 'not found' using errcode = '42501';
  end if;
  if auth.uid() = (select owner_user_id from coach.coach_settings where id = 1) then
    return 'owner';
  end if;
  return 'viewer';
end $$;

revoke all on function coach.gym_role() from public, anon, authenticated;

create or replace function coach.gym_require_owner()
returns void
language plpgsql stable
set search_path = coach, pg_temp
as $$
begin
  if coach.gym_role() <> 'owner' then
    raise exception 'not found' using errcode = '42501';
  end if;
end $$;

revoke all on function coach.gym_require_owner() from public, anon, authenticated;

-- 4. Read functions --------------------------------------------------------

-- Today: the morning brief for today + the next 7 days of schedule.
create or replace function public.gym_today()
returns jsonb
language plpgsql stable security definer
set search_path = coach, pg_temp
as $$
declare v_role text := coach.gym_role(); v_today date := coach.today_local();
begin
  if v_role <> 'owner' then return jsonb_build_object('role', v_role); end if;
  return jsonb_build_object(
    'role', v_role,
    'today', v_today,
    'updated_at', now(),
    'brief', coach.fn_morning_brief(v_today),
    'override', (select jsonb_build_object('status', status, 'note', note)
                   from coach.schedule_overrides where on_date = v_today),
    'weighed_today', (select jsonb_build_object('weight_lb', weight_lb, 'weighed_at', weighed_at)
                        from coach.daily_metrics where metric_date = v_today and weight_lb is not null),
    'schedule', coalesce((select jsonb_agg(to_jsonb(s) order by s.on_date)
                            from coach.fn_schedule(v_today, 7) s), '[]'::jsonb)
  );
end $$;

-- Body: full weight trend (charts pick a range), weekly review, targets.
create or replace function public.gym_body()
returns jsonb
language plpgsql stable security definer
set search_path = coach, pg_temp
as $$
declare v_role text := coach.gym_role();
begin
  if v_role <> 'owner' then return jsonb_build_object('role', v_role); end if;
  return jsonb_build_object(
    'role', v_role,
    'today', coach.today_local(),
    'updated_at', now(),
    'trend', coalesce((select jsonb_agg(jsonb_build_object(
                 'd', metric_date, 'w', weight_lb, 'avg7', round(avg7_lb, 2))
               order by metric_date) from coach.v_weight_trend), '[]'::jsonb),
    'weekly', coalesce((select jsonb_agg(to_jsonb(w) order by w.week_of desc)
                          from coach.v_weekly_review w), '[]'::jsonb),
    'targets', (select to_jsonb(t) from coach.targets t
                 where effective_from <= coach.today_local()
                 order by effective_from desc limit 1),
    'band', (select jsonb_build_object('low_pct', gain_pct_low, 'high_pct', gain_pct_high)
               from coach.coach_settings where id = 1)
  );
end $$;

-- Training: rotation board, per-session scores, pain notes, workout log.
create or replace function public.gym_training()
returns jsonb
language plpgsql stable security definer
set search_path = coach, pg_temp
as $$
declare v_role text := coach.gym_role();
begin
  if v_role <> 'owner' then return jsonb_build_object('role', v_role); end if;
  return jsonb_build_object(
    'role', v_role,
    'today', coach.today_local(),
    'updated_at', now(),
    'board', coalesce((
      select jsonb_agg(jsonb_build_object(
               'muscle', m.name, 'region', m.region, 'rotates', m.rotates,
               'exercises', (
                 select coalesce(jsonb_agg(jsonb_build_object(
                          'id', e.id, 'name', e.name, 'position', e.position,
                          'rotation_order', e.rotation_order, 'is_current', e.is_current,
                          'current_since', e.current_since, 'keeper', e.keeper,
                          'equipment', e.equipment,
                          'days_since_pr', ps.days_since_pr, 'plateaued', ps.plateaued,
                          'last_pr_on', ps.last_pr_on, 'pr_score', ps.pr_score,
                          'all_time_best', ps.all_time_best)
                        order by e.position, e.rotation_order), '[]'::jsonb)
                   from coach.exercises e
                   left join coach.v_plateau_status ps
                     on ps.exercise = e.name and ps.muscle = m.name and ps.position = e.position
                  where e.muscle_id = m.id and e.is_active))
             order by m.sort_order)
        from coach.muscles m), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
               'exercise_id', s.exercise_id, 'd', s.performed_on, 'e1rm', s.best_e1rm,
               'score', s.perf_score, 'best_set', s.best_set,
               'sets', s.working_sets, 'volume_lb', s.volume_lb)
             order by s.exercise_id, s.performed_on)
        from coach.v_exercise_sessions s), '[]'::jsonb),
    'pain', coalesce((
      select jsonb_agg(p order by p->>'d' desc) from (
        select jsonb_build_object('d', w.performed_on, 'exercise', e.name,
                 'location', ws.pain_location, 'note', ws.notes) p
          from coach.workout_sets ws
          join coach.workouts w on w.id = ws.workout_id
          join coach.exercises e on e.id = ws.exercise_id
         where ws.pain and w.performed_on >= coach.today_local() - 60
         group by w.performed_on, e.name, ws.pain_location, ws.notes) x), '[]'::jsonb),
    'workouts', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', w.id, 'd', w.performed_on, 'label', w.label, 'gym', w.gym,
               'notes', w.notes,
               'exercises', (
                 select coalesce(jsonb_agg(jsonb_build_object(
                          'exercise_id', we.exercise_id, 'name', e.name,
                          'setting', we.machine_setting, 'notes', we.notes,
                          'comparable', we.comparable, 'alt_machine', we.alt_machine,
                          'increase_next', we.increase_next,
                          'sets', (select coalesce(jsonb_agg(jsonb_build_object(
                                      'n', ws.set_no, 'lb', ws.weight_lb, 'reps', ws.reps,
                                      'fail', ws.to_failure, 'partials', ws.partial_reps,
                                      'warmup', ws.is_warmup, 'pain', ws.pain,
                                      'pain_location', ws.pain_location)
                                    order by ws.set_no), '[]'::jsonb)
                                     from coach.workout_sets ws
                                    where ws.workout_id = w.id and ws.exercise_id = we.exercise_id))
                        order by we.sort_order), '[]'::jsonb)
                   from coach.workout_exercises we
                   join coach.exercises e on e.id = we.exercise_id
                  where we.workout_id = w.id))
             order by w.performed_on desc, w.id desc)
        from coach.workouts w), '[]'::jsonb)
  );
end $$;

-- Food: planned meals by day and slot (grouped by template name), eaten
-- flags from food_log, day totals vs target, plan vs actual.
create or replace function public.gym_food(p_from date default null, p_to date default null)
returns jsonb
language plpgsql stable security definer
set search_path = coach, pg_temp
as $$
declare
  v_role text := coach.gym_role();
  v_from date := coalesce(p_from, coach.today_local());
  v_to   date := coalesce(p_to, coalesce(p_from, coach.today_local()) + 6);
begin
  if v_role <> 'owner' then return jsonb_build_object('role', v_role); end if;
  if v_to < v_from or v_to - v_from > 62 then
    raise exception 'bad range' using errcode = '22023';
  end if;
  return jsonb_build_object(
    'role', v_role,
    'today', coach.today_local(),
    'updated_at', now(),
    'from', v_from, 'to', v_to,
    'targets', (select to_jsonb(t) from coach.targets t
                 where effective_from <= v_from order by effective_from desc limit 1),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
               'd', d.day,
               'kcal', (select round(sum(kcal)) from coach.meal_plan where plan_date = d.day),
               'protein_g', (select round(sum(protein_g)) from coach.meal_plan where plan_date = d.day),
               'meals', (
                 select coalesce(jsonb_agg(jsonb_build_object(
                          'slot', g.meal_slot, 'name', g.name, 'kcal', g.kcal,
                          'protein_g', g.protein_g, 'plan_ids', g.plan_ids,
                          'eaten', g.eaten)
                        order by array_position(array['breakfast','lunch','dinner','snack',
                                   'shake','pre_workout','post_workout','other'], g.meal_slot), g.name),
                        '[]'::jsonb)
                   from (
                     select mp.meal_slot,
                            coalesce(mp.notes, mp.description, 'Meal') as name,
                            round(sum(mp.kcal)) kcal, round(sum(mp.protein_g)) protein_g,
                            jsonb_agg(mp.id order by mp.id) plan_ids,
                            bool_and(exists (select 1 from coach.food_log fl where fl.plan_id = mp.id)) eaten
                       from coach.meal_plan mp
                      where mp.plan_date = d.day
                      group by mp.meal_slot, coalesce(mp.notes, mp.description, 'Meal')) g))
             order by d.day)
        from generate_series(v_from, v_to, interval '1 day') as d0(ts)
        cross join lateral (select d0.ts::date as day) d), '[]'::jsonb),
    'actual', coalesce((select jsonb_agg(to_jsonb(v) order by v.day)
                          from coach.v_plan_vs_actual v
                         where v.day between v_from and v_to), '[]'::jsonb),
    'logged', (select count(*) from coach.food_log where eaten_on between v_from and v_to)
  );
end $$;

-- Pantry: restrictions, stock, expiring, use-up queue, shopping list.
create or replace function public.gym_pantry()
returns jsonb
language plpgsql stable security definer
set search_path = coach, pg_temp
as $$
declare v_role text := coach.gym_role(); v_today date := coach.today_local();
begin
  if v_role <> 'owner' then return jsonb_build_object('role', v_role); end if;
  return jsonb_build_object(
    'role', v_role,
    'today', v_today,
    'updated_at', now(),
    'restrictions', coalesce((select jsonb_agg(to_jsonb(r) order by
                       array_position(array['allergy','intolerance','dislike','like'], r.kind), r.term)
                       from coach.food_restrictions r), '[]'::jsonb),
    'on_hand', coalesce((select jsonb_agg(to_jsonb(p) order by p.category, p.name)
                           from coach.v_pantry_on_hand p), '[]'::jsonb),
    'expiring', coalesce((select jsonb_agg(to_jsonb(x) order by x.next_expiry, x.name)
                            from coach.v_expiring x), '[]'::jsonb),
    'use_up', coalesce((select jsonb_agg(to_jsonb(u) || jsonb_build_object(
                          'use_up_rank', f.use_up_rank, 'use_up_how', f.use_up_how)
                          order by f.use_up_rank nulls last, u.next_expiry nulls last, u.name)
                          from coach.v_use_up u join coach.foods f on f.id = u.food_id), '[]'::jsonb),
    'shopping', coalesce((select jsonb_agg(to_jsonb(s) order by s.store, s.category, s.food)
                            from coach.fn_shopping_needs(v_today, v_today + 6) s
                           where s.packages_to_buy > 0), '[]'::jsonb),
    'shopping_from', v_today, 'shopping_to', v_today + 6,
    'foods', coalesce((select jsonb_agg(jsonb_build_object(
                         'id', f.id, 'name', f.name, 'base_unit', f.base_unit, 'category', f.category)
                         order by f.name)
                         from coach.foods f where f.is_active), '[]'::jsonb)
  );
end $$;

-- 5. Quick inputs (stage 2) — owner only, each logged to coach_log -------

-- Today's weight (and weigh-in time, default now in coach timezone).
create or replace function public.gym_log_weight(p_weight_lb numeric, p_weighed_at time default null)
returns void
language plpgsql volatile security definer
set search_path = coach, pg_temp
as $$
declare
  v_today date := coach.today_local();
  v_time time := coalesce(p_weighed_at,
    (now() at time zone (select timezone from coach.coach_settings where id = 1))::time(0));
begin
  perform coach.gym_require_owner();
  if p_weight_lb is null or p_weight_lb < 80 or p_weight_lb > 400 then
    raise exception 'weight out of range' using errcode = '22023';
  end if;
  insert into coach.daily_metrics (metric_date, weight_lb, weighed_at, source)
  values (v_today, round(p_weight_lb, 1), v_time, 'gym page')
  on conflict (metric_date) do update
    set weight_lb = excluded.weight_lb, weighed_at = excluded.weighed_at, updated_at = now();
  insert into coach.coach_log (area, action, details, note)
  values ('body', 'gym page: weight',
          jsonb_build_object('weight_lb', round(p_weight_lb, 1), 'weighed_at', v_time), null);
end $$;

-- Skip / lift / clear an override for a date (today by default).
create or replace function public.gym_set_day(p_action text, p_date date default null, p_note text default null)
returns void
language plpgsql volatile security definer
set search_path = coach, pg_temp
as $$
declare v_date date := coalesce(p_date, coach.today_local());
begin
  perform coach.gym_require_owner();
  if v_date < coach.today_local() - 1 or v_date > coach.today_local() + 14 then
    raise exception 'date out of range' using errcode = '22023';
  end if;
  if p_action = 'skip' then
    perform coach.fn_skip_day(v_date, coalesce(p_note, 'skipped from gym page'));
  elsif p_action = 'lift' then
    perform coach.fn_lift_day(v_date, coalesce(p_note, 'lift day from gym page'));
  elsif p_action = 'clear' then
    perform coach.fn_clear_override(v_date);
  else
    raise exception 'bad action' using errcode = '22023';
  end if;
  insert into coach.coach_log (area, action, details, note)
  values ('training', 'gym page: ' || p_action,
          jsonb_build_object('on_date', v_date), p_note);
end $$;

-- Tick / untick a planned meal (all meal_plan rows of one grouped meal).
create or replace function public.gym_meal_eaten(p_plan_ids bigint[], p_eaten boolean)
returns void
language plpgsql volatile security definer
set search_path = coach, pg_temp
as $$
begin
  perform coach.gym_require_owner();
  if p_plan_ids is null or cardinality(p_plan_ids) = 0 or cardinality(p_plan_ids) > 50 then
    raise exception 'bad meal' using errcode = '22023';
  end if;
  if p_eaten then
    insert into coach.food_log (eaten_on, meal_slot, food_id, recipe_id, description,
                                qty, servings, kcal, protein_g, carbs_g, fat_g,
                                source, plan_id, notes)
    select mp.plan_date, mp.meal_slot, mp.food_id, mp.recipe_id, mp.description,
           mp.qty, mp.servings, mp.kcal, mp.protein_g, mp.carbs_g, mp.fat_g,
           'plan', mp.id, mp.notes
      from coach.meal_plan mp
     where mp.id = any(p_plan_ids)
       and not exists (select 1 from coach.food_log fl where fl.plan_id = mp.id);
  else
    -- Only rows this tick created (source 'plan'); inventory_txn cascades.
    delete from coach.food_log where plan_id = any(p_plan_ids) and source = 'plan';
  end if;
  insert into coach.coach_log (area, action, details)
  values ('nutrition', case when p_eaten then 'gym page: meal eaten' else 'gym page: meal un-eaten' end,
          jsonb_build_object('plan_ids', to_jsonb(p_plan_ids)));
end $$;

-- Correct a pantry count (wraps fn_set_stock). Returns the delta.
create or replace function public.gym_set_stock(p_food_id bigint, p_observed numeric)
returns numeric
language plpgsql volatile security definer
set search_path = coach, pg_temp
as $$
declare v_delta numeric;
begin
  perform coach.gym_require_owner();
  if p_observed is null or p_observed < 0 or p_observed > 100000 then
    raise exception 'count out of range' using errcode = '22023';
  end if;
  if not exists (select 1 from coach.foods where id = p_food_id) then
    raise exception 'unknown food' using errcode = '22023';
  end if;
  v_delta := coach.fn_set_stock(p_food_id, p_observed, 'stock check (gym page)');
  insert into coach.coach_log (area, action, details)
  values ('groceries', 'gym page: stock',
          jsonb_build_object('food_id', p_food_id, 'observed', p_observed, 'delta', v_delta));
  return v_delta;
end $$;

-- 6. Grants: authenticated only ---------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'public.gym_today()', 'public.gym_body()', 'public.gym_training()',
    'public.gym_food(date, date)', 'public.gym_pantry()',
    'public.gym_log_weight(numeric, time)', 'public.gym_set_day(text, date, text)',
    'public.gym_meal_eaten(bigint[], boolean)', 'public.gym_set_stock(bigint, numeric)']
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
