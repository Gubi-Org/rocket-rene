/* Cloudflare Turnstile (CAPTCHA) für die Konten: Schutz vor Bots beim Registrieren, Anmelden, Passwort-Ändern und Konto-Löschen.
   Der Site key ist öffentlich und darf im Repo stehen. Der Secret key gehört NUR ins Supabase-Dashboard (Authentication > Bot and Abuse Protection),
   nie ins Repo und nie in den Browser. Das Skript von Cloudflare wird erst geladen, wenn im Konto-Dialog ein Formular benutzt wird (js/account/captcha.js). */
export const TURNSTILE_SITE_KEY='0x4AAAAAAAGbkOjJ7gO8jKP3W';
export const TURNSTILE_SRC='https://challenges.cloudflare.com/turnstile/v0/api.js';
