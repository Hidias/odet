-- Retour arrière de 0529 : retire la correspondance objectifs ↔ compétences (les objectifs déjà validés restent).
begin;
alter table public.courses drop constraint if exists courses_objective_competences_check;
alter table public.courses drop column if exists objective_competences;
delete from public.schema_migrations where version = '0529_objectifs_competences';
commit;
