-- 0532 (03/12) : une personne peut avoir plusieurs boîtes d'envoi (sa boîte et des boîtes communes : contact@, factures@...).
-- La contrainte d'origine (une seule boîte par personne) refusait l'ajout de contact@ dans « Ma boîte d'envoi » de H
-- (« duplicate key value violates unique constraint user_email_configs_user_id_key »).
-- Reste interdit : la même adresse deux fois pour la même personne (casse ignorée).
alter table public.user_email_configs drop constraint if exists user_email_configs_user_id_key;
create unique index if not exists user_email_configs_user_email_key
  on public.user_email_configs (user_id, lower(email));
