/* Supabase-Projekt für die optionalen Spielerkonten (Anmeldung, Fortschritt in der Cloud).
   Der Publishable key ist ausdrücklich für den Einsatz im Browser gedacht und darf öffentlich sein; welche Daten jemand sehen
   oder ändern darf, regeln die Zeilen-Sicherheitsregeln (RLS) in der Datenbank.
   Ein Secret key gehört NIE ins Repo oder in den Browser. */
export const SUPABASE_URL='https://ybhwaumfqbliahdtsiob.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY='sb_publishable_glRlFX4z1k0DIXA_Za2Npw_yPru95RO';
export const SUPABASE_PROJECT_REF='ybhwaumfqbliahdtsiob';
/* Anmeldung nur mit Name + Passwort: intern wird daraus eine Pseudo-E-Mail (Name in Kleinbuchstaben @ diese Domain). Es wird nie eine Mail verschickt. */
/* Version der Datenschutzhinweise, der beim Registrieren zugestimmt wird (wandert als privacy_ack_version ins Konto). Bei Textänderung erhöhen. */
export const PRIVACY_VERSION=1;
export const PSEUDO_MAIL_DOMAIN='spieler.rocketrene.gubicraft.de';
