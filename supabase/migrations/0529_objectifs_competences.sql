-- 0529 (B127 b) : correspondance entre les objectifs d'une formation et les compétences du suivi formatif.
-- courses.objective_competences : tableau aligné sur les objectifs (une ligne de courses.objectives = un objectif),
-- chaque case est la liste des codes de compétence (« C1 », « C2 »…) des séquences ; « certifie » renvoie à la
-- case « candidat certifié » de la fiche SST. Null : pas de correspondance, validation des objectifs à la main.
-- La correspondance sert seulement à PROPOSER la validation dans l'onglet Objectifs : le formateur confirme
-- (décision de H du 28/11). Rien n'est coché par la base.
-- Valeurs posées (validées par H le 28/11) : IGPS-2H 1 = C1, 2 = C2, 3 = C3 ; SST-FI 1 = C1 à C5, 2 = C6 à C8,
-- 3 = candidat certifié.
-- Retour arrière : supabase/rollback/0529_objectifs_competences_retour.sql
begin;

alter table public.courses add column if not exists objective_competences jsonb;

alter table public.courses drop constraint if exists courses_objective_competences_check;
alter table public.courses add constraint courses_objective_competences_check
  check (objective_competences is null or jsonb_typeof(objective_competences) = 'array');

comment on column public.courses.objective_competences is
  'Objectif n (index) -> codes de compétence du suivi formatif (ou « certifie »). Sert à proposer la validation des objectifs, jamais à la faire seule.';

update public.courses set objective_competences = '[["C1"],["C2"],["C3"]]'::jsonb
 where id = '8b87fb0a-660d-44a2-9e54-36862ee41126' and code = 'IGPS-2H';

update public.courses set objective_competences = '[["C1","C2","C3","C4","C5"],["C6","C7","C8"],["certifie"]]'::jsonb
 where id = 'eb5d0ae2-2104-45a0-b6c6-2813495a20ce' and code = 'SST-FI';

insert into public.schema_migrations (version) values ('0529_objectifs_competences') on conflict (version) do nothing;
commit;
