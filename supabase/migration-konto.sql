-- =====================================================================
-- Rocket Rene - Migration: Konto selbst loeschen + Datenschutz-Zustimmung
--
-- Im Supabase SQL Editor einmal ausfuehren (Dashboard -> SQL Editor -> Run).
-- Mehrfach ausfuehrbar (create or replace, drop ... if exists). Daten bleiben.
-- Setzt voraus, dass schema.sql frueher schon lief (Tabellen existieren).
-- Enthaelt dieselben Funktionen wie schema.sql.
--
-- Pruef-Abfragen (nach dem Ausfuehren):
--   select proname, prosecdef from pg_proc
--    where proname in ('delete_own_account','handle_new_user');   -- prosecdef = true
--   select grantee from information_schema.routine_privileges
--    where routine_schema='public' and routine_name='delete_own_account'
--      and grantee in ('anon','public');                          -- muss leer sein
--   select tgname from pg_trigger where tgname in ('on_auth_user_created','progress_keep_code_used');
--   select grantee from information_schema.routine_privileges
--    where routine_schema='public' and routine_name='keep_code_used_mark'
--      and grantee in ('anon','authenticated','public');          -- muss leer sein
-- =====================================================================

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

-- Neue Spalten fuer die Zustimmung (vom Trigger gesetzt, Clients duerfen nur lesen).
alter table public.profiles add column if not exists privacy_ack_at timestamptz;
alter table public.profiles add column if not exists privacy_ack_version integer;

-- Markierung "Uebernahme verbraucht" (progress.data.codeUsedAt) serverseitig festhalten.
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

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.delete_own_account() from public, anon;
grant  execute on function public.delete_own_account() to authenticated, service_role;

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
