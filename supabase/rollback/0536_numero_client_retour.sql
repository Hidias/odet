-- Retour arrière de 0536 : retire l'attribution des numéros clients, le compteur et les deux colonnes. Les numéros
-- donnés sont perdus (l'ancien numéro reste dans la note « N° Henrri » des fiches de la reprise).

drop trigger if exists clients_numero on public.clients;
drop function if exists app.clients_numero();
drop function if exists app.client_numero_donner(uuid, uuid, integer);
drop table if exists public.client_number_sequences;
drop index if exists public.clients_numero_unique;
alter table public.clients drop constraint if exists clients_client_number_check;
alter table public.clients drop column if exists client_number;
alter table public.clients drop column if exists legacy_number;
