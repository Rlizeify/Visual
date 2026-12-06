-- coach_013_gym_today_rep_floor — gym_today() also returns the rep floor
-- (coach_settings.rep_floor) so the Today tab can show "105 lb, 8+ reps".
-- Replaces only public.gym_today() from coach_012; same signature, grants kept.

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
    'rep_floor', (select rep_floor from coach.coach_settings where id = 1),
    'brief', coach.fn_morning_brief(v_today),
    'override', (select jsonb_build_object('status', status, 'note', note)
                   from coach.schedule_overrides where on_date = v_today),
    'weighed_today', (select jsonb_build_object('weight_lb', weight_lb, 'weighed_at', weighed_at)
                        from coach.daily_metrics where metric_date = v_today and weight_lb is not null),
    'schedule', coalesce((select jsonb_agg(to_jsonb(s) order by s.on_date)
                            from coach.fn_schedule(v_today, 7) s), '[]'::jsonb)
  );
end $$;
