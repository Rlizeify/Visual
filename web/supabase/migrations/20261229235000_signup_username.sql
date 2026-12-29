-- The username picked at signup never reached profiles: the page updated the
-- row afterwards, but with email confirmation on nobody is signed in yet, so
-- RLS dropped the write. The signup trigger now copies it. An invalid or
-- taken name is left empty, so it can't block the signup.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp'
as $function$
declare v_username text := lower(new.raw_user_meta_data->>'username');
begin
  if v_username !~ '^[a-z0-9_]{3,20}$' or exists (select 1 from public.profiles where username = v_username) then
    v_username := null;
  end if;
  insert into public.profiles (id, display_name, avatar_url, username)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data->>'avatar_url',
    v_username
  );
  insert into public.feature_access (user_id, feature)
  values (new.id, 'visualizer'), (new.id, 'investing')
  on conflict do nothing;
  return new;
end $function$;

-- Accounts that lost theirs.
update public.profiles p set username = lower(u.raw_user_meta_data->>'username')
from auth.users u
where u.id = p.id and p.username is null
  and lower(u.raw_user_meta_data->>'username') ~ '^[a-z0-9_]{3,20}$'
  and not exists (select 1 from public.profiles x where x.username = lower(u.raw_user_meta_data->>'username'));
