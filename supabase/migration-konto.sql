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
--   select tgname from pg_trigger where tgname = 'on_auth_user_created';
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

-- Legt beim Registrieren Profil, Fortschritt und Statistik an.
-- Der Name kommt aus den Metadaten der Registrierung (options.data.username).
-- Die Zustimmung zu den Datenschutzhinweisen muss als JSON-Boolean true in
-- options.data.privacy_ack stehen (der String "true" zaehlt nicht). Sie bleibt
-- samt privacy_ack_version und privacy_ack_at in raw_user_meta_data gespeichert.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  uname text;
begin
  uname := new.raw_user_meta_data ->> 'username';

  if uname is null
     or char_length(uname) not between 3 and 16
     or uname !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'username_invalid';
  end if;

  if (new.raw_user_meta_data -> 'privacy_ack') is distinct from 'true'::jsonb then
    raise exception 'privacy_ack_missing';
  end if;

  if exists (select 1 from public.profiles p where lower(p.username) = lower(uname)) then
    raise exception 'username_taken';
  end if;

  insert into public.profiles (id, username) values (new.id, uname);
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
