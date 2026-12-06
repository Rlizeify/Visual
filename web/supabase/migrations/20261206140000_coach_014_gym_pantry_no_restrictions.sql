-- coach_014_gym_pantry_no_restrictions — the Pantry tab no longer shows
-- allergies/preferences (owner: Claude handles them in chat), so
-- gym_pantry() stops returning them. Same signature; grants kept.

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
