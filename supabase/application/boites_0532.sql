-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (boites_0532) : ne pas modifier à la main.
-- APPLICATION RÉELLE sur l'instance : 0532_plusieurs_boites_par_personne.sql. Une seule transaction : si une instruction échoue,
-- rien n'est appliqué. Retour arrière : supabase/rollback/0532_plusieurs_boites_par_personne_retour.sql
select set_config('lock_timeout', '5s', true), set_config('statement_timeout', '300s', true);

-- ===== supabase/migrations/0532_plusieurs_boites_par_personne.sql =====
-- 0532 (03/12) : une personne peut avoir plusieurs boîtes d'envoi (sa boîte et des boîtes communes : contact@, factures@...).
-- La contrainte d'origine (une seule boîte par personne) refusait l'ajout de contact@ dans « Ma boîte d'envoi » de H
-- (« duplicate key value violates unique constraint user_email_configs_user_id_key »).
-- Reste interdit : la même adresse deux fois pour la même personne (casse ignorée).
alter table public.user_email_configs drop constraint if exists user_email_configs_user_id_key;
create unique index if not exists user_email_configs_user_email_key
  on public.user_email_configs (user_id, lower(email));
