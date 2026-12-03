-- Retour arrière de 0532 : une seule boîte par personne.
-- Échoue volontairement si une personne a déjà plusieurs boîtes (retirer d'abord les boîtes en trop dans l'écran).
drop index if exists public.user_email_configs_user_email_key;
alter table public.user_email_configs add constraint user_email_configs_user_id_key unique (user_id);
