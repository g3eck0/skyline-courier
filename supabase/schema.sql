-- Night Shift cloud saves. Paste into the Supabase SQL editor and run once. Running it again is harmless.
-- Browsers can't touch the table. They can only call the two functions, and only with a player's own secret.
create table if not exists public.night_shift_players (
  id uuid primary key,
  secret bytea not null,                -- sha256 of a random 192-bit secret that stays on the player's device
  name text not null check (char_length(name) between 1 and 24),
  save jsonb not null,
  settings jsonb,
  seen bigint not null,                 -- when the save was made, in milliseconds, so an old tab can't undo newer play
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.night_shift_players enable row level security;
revoke all on public.night_shift_players from public, anon, authenticated;

create or replace function public.night_shift_save(p_id uuid, p_secret text, p_name text, p_save jsonb, p_settings jsonb, p_seen bigint)
returns text language plpgsql security definer set search_path = '' as $$
declare
  h bytea := sha256(convert_to(p_secret, 'UTF8'));
  n text := left(btrim(p_name), 24);
  was public.night_shift_players;
begin
  if p_id is null or p_secret !~ '^[0-9a-f]{48}$' or coalesce(n, '') = '' or p_seen is null or jsonb_typeof(p_save) is distinct from 'object'
     or octet_length(p_save::text) > 200000 or octet_length(coalesce(p_settings, '{}')::text) > 2000 then
    return 'refused';
  end if;
  insert into public.night_shift_players (id, secret, name, save, settings, seen) values (p_id, h, n, p_save, p_settings, p_seen) on conflict (id) do nothing;
  if found then return 'ok'; end if;
  select * into was from public.night_shift_players where id = p_id for update;
  if was.secret is distinct from h then return 'refused'; end if;
  if was.seen > p_seen then return 'older'; end if;
  update public.night_shift_players set name = n, save = p_save, settings = p_settings, seen = p_seen, updated_at = now() where id = p_id;
  return 'ok';
end $$;

create or replace function public.night_shift_load(p_id uuid, p_secret text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', name, 'save', save, 'settings', settings, 'seen', seen)
  from public.night_shift_players where id = p_id and secret = sha256(convert_to(p_secret, 'UTF8'));
$$;

revoke all on function public.night_shift_save(uuid, text, text, jsonb, jsonb, bigint) from public;
revoke all on function public.night_shift_load(uuid, text) from public;
grant execute on function public.night_shift_save(uuid, text, text, jsonb, jsonb, bigint) to anon, authenticated;
grant execute on function public.night_shift_load(uuid, text) to anon, authenticated;
