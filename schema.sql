-- MachoCards Online: database setup
-- Paste this whole file into Supabase → SQL Editor → New query, then press Run.
-- It is safe to run more than once.

-- 1) Player profiles + leaderboard stats
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  nickname      text not null check (char_length(nickname) between 2 and 20),
  points        integer not null default 0,
  rounds_played integer not null default 0,
  rounds_won    integer not null default 0,
  gba_count     integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create index if not exists profiles_points_idx on public.profiles (points desc);

-- 2) Row Level Security: everyone signed in can read the leaderboard,
--    but each player can only create/rename their OWN profile.
alter table public.profiles enable row level security;

drop policy if exists "profiles are readable by signed-in players" on public.profiles;
create policy "profiles are readable by signed-in players"
  on public.profiles for select to authenticated using (true);

drop policy if exists "players create their own profile" on public.profiles;
create policy "players create their own profile"
  on public.profiles for insert to authenticated with check ((select auth.uid()) = id);

drop policy if exists "players rename their own profile" on public.profiles;
create policy "players rename their own profile"
  on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Players may only write the nickname column directly. Scores change only through record_round().
revoke insert, update on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant insert (id, nickname) on public.profiles to authenticated;
grant update (nickname) on public.profiles to authenticated;

-- 3) Make a profile automatically when someone signs up (nickname or email)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  nick text := left(trim(coalesce(new.raw_user_meta_data ->> 'nickname', split_part(coalesce(new.email, ''), '@', 1), '')), 20);
begin
  if char_length(nick) < 2 then
    nick := 'Player';
  end if;
  insert into public.profiles (id, nickname) values (new.id, nick)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 4) Save one finished round for the signed-in player (called by the game)
create or replace function public.record_round(p_points integer, p_won boolean, p_gba integer default 0)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  update public.profiles
     set points        = points + greatest(-30, least(6, coalesce(p_points, 0))),
         rounds_played = rounds_played + 1,
         rounds_won    = rounds_won + case when p_won then 1 else 0 end,
         gba_count     = gba_count + greatest(0, least(5, coalesce(p_gba, 0))),
         updated_at    = now()
   where id = auth.uid();
end;
$$;

revoke all on function public.record_round(integer, boolean, integer) from public, anon;
grant execute on function public.record_round(integer, boolean, integer) to authenticated;
