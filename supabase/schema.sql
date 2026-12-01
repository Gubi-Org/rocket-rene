-- =====================================================================
-- Rocket Rene - Spielerkonten (Supabase)
--
-- Wofuer: Tabellen, Trigger, Funktion und Zugriffsrechte fuer Spielerkonten
-- (Profil, Fortschritt, Statistik). Anmeldung laeuft ueber Supabase Auth mit
-- Pseudo-E-Mail  name@spieler.rocketrene.gubicraft.de  (Name in Kleinbuchstaben).
--
-- Ausfuehren: Supabase Dashboard -> SQL Editor -> Datei einfuegen -> Run.
-- Die Datei ist MEHRFACH AUSFUEHRBAR (if not exists, create or replace,
-- drop ... if exists). Bestehende Daten bleiben erhalten.
--
-- WICHTIG: Authentication -> Providers -> Email -> "Confirm email" muss AUS sein,
-- sonst koennen sich Spieler mit Pseudo-E-Mail nie anmelden.
--
-- Sicherheit: RLS ist auf allen Tabellen an. Clients (anon/authenticated) duerfen
-- nur eigene Zeilen lesen und nur Fortschritt/Statistik-Spalten aendern. Profile
-- und neue Zeilen legt ausschliesslich der Trigger an. Die automatische
-- Rechtevergabe des Projekts ist AUS, deshalb stehen alle GRANTs unten explizit.
-- Hinweis: Statistik-Werte kommen vom Client und sind nicht manipulationssicher.
--
-- Pruef-Checkliste nach dem Ausfuehren (im SQL Editor):
--   1) RLS aktiv (relrowsecurity muss ueberall true sein):
--      select relname, relrowsecurity from pg_class
--       where relname in ('profiles','progress','stats');
--   2) Policies vorhanden (je Tabelle nur select/update fuer authenticated):
--      select tablename, policyname, cmd, roles from pg_policies
--       where schemaname = 'public' order by tablename, cmd;
--   3) anon hat keinen Tabellenzugriff (Ergebnis muss leer sein):
--      select * from information_schema.role_table_grants
--       where table_schema = 'public' and grantee = 'anon'
--         and table_name in ('profiles','progress','stats');
--   4) Namenspruefung: select public.username_available('TestName');  -- true/false
--   5) Trigger da: select tgname from pg_trigger
--       where tgname in ('on_auth_user_created','progress_set_updated_at','stats_set_updated_at');
--   6) delete_own_account: nur angemeldete Nutzer (anon darf nicht, Ergebnis leer):
--      select grantee from information_schema.routine_privileges
--       where routine_schema = 'public' and routine_name = 'delete_own_account'
--         and grantee in ('anon','public');
--   7) privacy_ack: Registrierung ohne JSON-Boolean true bricht mit
--      'privacy_ack_missing' ab (im Spiel testen oder mit der Auth-API ohne privacy_ack).
--      Funktionstext pruefen: select prosrc from pg_proc where proname = 'handle_new_user';
--   9) Markierung codeUsedAt: Trigger da und Funktion ohne Client-Rechte (Ergebnis des zweiten leer):
--      select tgname from pg_trigger where tgname = 'progress_keep_code_used';
--      select grantee from information_schema.routine_privileges
--       where routine_schema = 'public' and routine_name = 'keep_code_used_mark'
--         and grantee in ('anon','authenticated','public');
--      Test (SQL Editor, mit eigener user_id): update public.progress set data = '{"codeUsedAt":1}' ...,
--      danach data = '{}' setzen: codeUsedAt muss weiter in data stehen.
--   8) Registrierung am Spiel vorbei: Trigger bricht ab mit 'email_mismatch' (E-Mail passt
--      nicht zum Namen) bzw. 'metadata_invalid' (fremde Schluessel, > 1024 Byte, falsche Typen).
--      profiles hat privacy_ack_at/privacy_ack_version, nur select fuer authenticated:
--      select privilege_type, column_name from information_schema.column_privileges
--       where table_name = 'profiles' and grantee = 'authenticated';  -- nur SELECT
-- =====================================================================

-- ---------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  username   text not null
             constraint profiles_username_check
             check (char_length(username) between 3 and 16 and username ~ '^[A-Za-z0-9_-]+$'),
  created_at timestamptz not null default now(),
  privacy_ack_at      timestamptz,
  privacy_ack_version integer
);

-- Fuer bestehende Tabellen (Zustimmung setzt der Trigger, Clients duerfen nur lesen)
alter table public.profiles add column if not exists privacy_ack_at timestamptz;
alter table public.profiles add column if not exists privacy_ack_version integer;

-- Name ist ohne Beachtung der Gross-/Kleinschreibung eindeutig.
create unique index if not exists profiles_username_lower_idx
  on public.profiles (lower(username));

create table if not exists public.progress (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  data       jsonb not null default '{}'::jsonb
             constraint progress_data_size check (pg_column_size(data) < 32768),
  updated_at timestamptz not null default now()
);

create table if not exists public.stats (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  games          integer not null default 0 check (games >= 0),
  wins           integer not null default 0 check (wins >= 0),
  goals          integer not null default 0 check (goals >= 0),
  seconds_played integer not null default 0 check (seconds_played >= 0),
  updated_at     timestamptz not null default now()
);

-- Grenzen fuer Fortschritt und Statistik (mehrfach ausfuehrbar: erst droppen, dann anlegen).
-- progress.data nur als JSON-Objekt; Groessenlimit wie zuvor (progress_data_size).
alter table public.progress drop constraint if exists progress_data_object;
alter table public.progress add constraint progress_data_object check (jsonb_typeof(data) = 'object');
alter table public.stats drop constraint if exists stats_games_max;
alter table public.stats add constraint stats_games_max check (games <= 10000000);
alter table public.stats drop constraint if exists stats_wins_max;
alter table public.stats add constraint stats_wins_max check (wins <= 10000000);
alter table public.stats drop constraint if exists stats_goals_max;
alter table public.stats add constraint stats_goals_max check (goals <= 10000000);
alter table public.stats drop constraint if exists stats_seconds_played_max;
alter table public.stats add constraint stats_seconds_played_max check (seconds_played <= 2000000000);

-- ---------------------------------------------------------------------
-- Funktionen und Trigger
-- ---------------------------------------------------------------------

-- Legt beim Registrieren Profil, Fortschritt und Statistik an und prueft serverseitig,
-- dass die Registrierung zum Spiel passt: Pseudo-E-Mail = Name + Domain, nur bekannte
-- Metadaten-Schluessel (klein, typgeprueft), Zustimmung als JSON-Boolean true
-- (der String "true" zaehlt nicht). privacy_ack_at und -version landen in profiles;
-- den Zeitpunkt setzt die Datenbank (now()), nie der Client.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  meta  jsonb;
  uname text;
  ver   integer;
begin
  meta := coalesce(new.raw_user_meta_data, '{}'::jsonb);

  -- Metadaten begrenzen: Objekt, klein, nur bekannte Schluessel.
  -- sub, email, email_verified, phone_verified legt Supabase Auth (GoTrue) bei
  -- E-Mail-Registrierungen selbst in raw_user_meta_data ab; sie sind erlaubt.
  if jsonb_typeof(meta) <> 'object'
     or pg_column_size(meta) > 1024
     or exists (
       select 1 from jsonb_object_keys(meta) as k
        where k <> all (array['username', 'privacy_ack', 'privacy_ack_version',
                              'sub', 'email', 'email_verified', 'phone_verified'])
     ) then
    raise exception 'metadata_invalid';
  end if;

  if jsonb_typeof(meta -> 'username') is distinct from 'string' then
    raise exception 'username_invalid';
  end if;
  uname := meta ->> 'username';

  if char_length(uname) not between 3 and 16
     or uname !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'username_invalid';
  end if;

  -- Pseudo-E-Mail muss genau zum Namen passen (Name in Kleinbuchstaben).
  if new.email is distinct from lower(uname) || '@spieler.rocketrene.gubicraft.de' then
    raise exception 'email_mismatch';
  end if;

  if (meta -> 'privacy_ack') is distinct from 'true'::jsonb then
    raise exception 'privacy_ack_missing';
  end if;

  -- Version der Datenschutzhinweise: Ganzzahl 1..1000
  if jsonb_typeof(meta -> 'privacy_ack_version') is distinct from 'number'
     or (meta ->> 'privacy_ack_version') !~ '^[0-9]{1,4}$' then
    raise exception 'metadata_invalid';
  end if;
  ver := (meta ->> 'privacy_ack_version')::integer;
  if ver not between 1 and 1000 then
    raise exception 'metadata_invalid';
  end if;

  if exists (select 1 from public.profiles p where lower(p.username) = lower(uname)) then
    raise exception 'username_taken';
  end if;

  -- Zeitpunkt der Zustimmung setzt die Datenbank, nicht der Client.
  insert into public.profiles (id, username, privacy_ack_at, privacy_ack_version)
    values (new.id, uname, now(), ver);
  insert into public.progress (user_id) values (new.id);
  insert into public.stats (user_id) values (new.id);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Setzt updated_at bei jedem Update.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists progress_set_updated_at on public.progress;
create trigger progress_set_updated_at
  before update on public.progress
  for each row execute function public.set_updated_at();

drop trigger if exists stats_set_updated_at on public.stats;
create trigger stats_set_updated_at
  before update on public.stats
  for each row execute function public.set_updated_at();

-- Haelt die Markierung "Uebernahme verbraucht" (data.codeUsedAt) fest: ist sie in der alten
-- Zeile gesetzt (Zahl > 0), steht sie in der neuen Zeile mit demselben Wert. Ein Client kann
-- sie also nicht mehr loeschen oder aendern. Keine Client-Rechte auf die Funktion noetig
-- (Trigger-Funktionen werden vom Trigger ausgefuehrt).
create or replace function public.keep_code_used_mark()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if jsonb_typeof(old.data -> 'codeUsedAt') = 'number'
     and (old.data ->> 'codeUsedAt')::numeric > 0 then
    if jsonb_typeof(new.data) is distinct from 'object' then
      new.data := '{}'::jsonb;
    end if;
    new.data := jsonb_set(new.data, '{codeUsedAt}', old.data -> 'codeUsedAt', true);
  end if;
  return new;
end;
$$;

drop trigger if exists progress_keep_code_used on public.progress;
create trigger progress_keep_code_used
  before update on public.progress
  for each row execute function public.keep_code_used_mark();

revoke execute on function public.keep_code_used_mark() from public, anon, authenticated;

-- Ist dieser Name noch frei? Gibt nur true/false fuer genau diesen Namen zurueck.
-- Ungueltige Namen -> false. Es gibt keine Moeglichkeit, Namen aufzulisten.
create or replace function public.username_available(name text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    name is not null
    and char_length(name) between 3 and 16
    and name ~ '^[A-Za-z0-9_-]+$'
    and not exists (select 1 from public.profiles p where lower(p.username) = lower(name));
$$;

-- Loescht das eigene Konto (Aufruf aus dem Spiel: Konto -> Konto loeschen).
-- Profil, Fortschritt und Statistik verschwinden per on delete cascade.
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_authenticated';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.progress enable row level security;
alter table public.stats    enable row level security;

drop policy if exists profiles_select_own on public.profiles;
create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists progress_select_own on public.progress;
create policy progress_select_own on public.progress
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists progress_update_own on public.progress;
create policy progress_update_own on public.progress
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists stats_select_own on public.stats;
create policy stats_select_own on public.stats
  for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists stats_update_own on public.stats;
create policy stats_update_own on public.stats
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------
-- Rechte (GRANT/REVOKE) - bewusst explizit
-- ---------------------------------------------------------------------
revoke all on public.profiles from anon, authenticated;
revoke all on public.progress from anon, authenticated;
revoke all on public.stats    from anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;

grant select on public.profiles to authenticated;
grant select, update (data) on public.progress to authenticated;
grant select, update (games, wins, goals, seconds_played) on public.stats to authenticated;

-- Admin-Skript (service_role umgeht RLS)
grant all on public.profiles to service_role;
grant all on public.progress to service_role;
grant all on public.stats    to service_role;

-- Standard-Rechte fuer kuenftige Objekte sperren: neue Tabellen, Sequenzen und Funktionen
-- bekommen keine automatischen Rechte fuer anon/authenticated (bei Funktionen auch nicht
-- fuer public). Hinweis: alter default privileges gilt nur fuer Objekte der ausfuehrenden
-- Rolle; im SQL Editor ist das postgres. (Kein "for role supabase_admin": das schlaegt dort fehl.)
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from public, anon, authenticated;

-- Vorhandene Funktionen zuerst sperren, danach nur die gewollten Rechte neu setzen.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.username_available(text) to anon, authenticated, service_role;
grant execute on function public.delete_own_account() to authenticated, service_role;

-- Funktionen
revoke execute on function public.username_available(text) from public;
grant  execute on function public.username_available(text) to anon, authenticated, service_role;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.set_updated_at()  from public, anon, authenticated;

revoke execute on function public.delete_own_account() from public, anon;
grant  execute on function public.delete_own_account() to authenticated, service_role;
