-- 0530 (sprint S1, 29/11) : les 4 vues signalées en ERROR par le conseiller Supabase (« security definer view »)
-- passent en mode invocateur, sans rien changer à ce qu'elles montrent.
--   itv_parts_terrain, itv_settings_terrain, itv_visit_parts_terrain (0374 : prix cachés au technicien) ;
--   v_hr_annuaire (0290 : annuaire, champs professionnels seulement).
-- Pourquoi : ces vues tournaient avec les droits de leur propriétaire (postgres, qui passe outre les règles
-- d'accès) ET le rôle authenticated avait retrouvé INSERT, UPDATE, DELETE sur elles (0374 et 0290 n'accordaient
-- que SELECT). Les trois vues des interventions étant modifiables, un compte qui a seulement « Voir les missions »
-- pouvait, par l'API, modifier le catalogue des pièces, les réglages du module (taux de TVA) ou les pièces d'une
-- visite sans passer par les règles des tables. Le code de l'application ne fait que lire ces vues.
-- Remède : la lecture filtrée passe dans une fonction « security definer » du schéma app (non exposé par l'API,
-- search_path vide), avec exactement les mêmes colonnes et les mêmes conditions de droits qu'avant ; la vue lit
-- cette fonction en mode invocateur ; seule la lecture est accordée à authenticated, rien à anon.
-- Retour arrière : supabase/rollback/0530_vues_terrain_invoker_retour.sql
-- Essai : supabase/tests/vues_terrain_0530.sql (transaction annulée)
begin;

-- 1. Fonctions de lecture (mêmes colonnes, mêmes conditions que les vues de 0374 et 0290)
create or replace function app.itv_parts_terrain_lignes()
returns table (id uuid, name text, unit text, type_id uuid, is_active boolean, created_at timestamptz)
language sql stable security definer set search_path = '' as $f$
  select p.id, p.name, p.unit, p.type_id, p.is_active, p.created_at
    from public.itv_parts p
   where (select app.module_on('interventions'))
     and ((select app.a_le_droit('interventions.missions.voir')) or (select app.a_le_droit('interventions.referentiel.voir')))
$f$;

create or replace function app.itv_settings_terrain_lignes()
returns table (id integer, label_prefix text, label_next integer, tva_rate numeric, report_title text,
               report_intro text, report_mentions text, site_observations jsonb, operation_labels jsonb,
               planning_start time, updated_at timestamptz)
language sql stable security definer set search_path = '' as $f$
  select s.id, s.label_prefix, s.label_next, s.tva_rate, s.report_title, s.report_intro, s.report_mentions,
         s.site_observations, s.operation_labels, s.planning_start, s.updated_at
    from public.itv_settings s
   where (select app.module_on('interventions'))
     and ((select app.a_le_droit('interventions.missions.voir')) or (select app.a_le_droit('interventions.referentiel.voir')))
$f$;

-- Même priorité des opérateurs qu'en 0374 : « visites.voir » OU (« missions.voir » ET visite de son périmètre)
create or replace function app.itv_visit_parts_terrain_lignes()
returns table (id uuid, visit_id uuid, part_id uuid, label text, quantity numeric, created_at timestamptz)
language sql stable security definer set search_path = '' as $f$
  select vp.id, vp.visit_id, vp.part_id, vp.label, vp.quantity, vp.created_at
    from public.itv_visit_parts vp
   where (select app.module_on('interventions'))
     and ((select app.a_le_droit('interventions.visites.voir'))
          or ((select app.a_le_droit('interventions.missions.voir'))
              and vp.visit_id in (select app.tech_scope_visit_ids())))
$f$;

create or replace function app.hr_annuaire_lignes()
returns table (id uuid, company_id uuid, first_name text, last_name text, usage_name text, work_phone text,
               work_email text, photo_url text, job_title text, contract_type text, start_on date, end_on date,
               team_id uuid, team text, establishment text, statut text)
language sql stable security definer set search_path = '' as $f$
  select p.id, p.company_id, p.first_name, p.last_name, p.usage_name, p.work_phone, p.work_email, p.photo_url,
         e.job_title, e.contract_type, e.start_on, e.end_on, t.id, t.name, ce.name,
         case
           when e.id is null then 'sans_contrat'
           when e.start_on > current_date then 'a_venir'
           when e.end_on is not null and e.end_on < current_date then 'termine'
           else 'actif'
         end
    from public.hr_people p
    left join lateral (
      select x.id, x.job_title, x.contract_type, x.start_on, x.end_on, x.team_id, x.establishment_id
        from public.hr_employments x
       where x.person_id = p.id
       order by (x.end_on is null or x.end_on >= current_date) desc, x.start_on desc
       limit 1) e on true
    left join public.hr_teams t on t.id = e.team_id
    left join public.company_establishments ce on ce.id = e.establishment_id
   where p.archived_at is null
     and p.company_id in (select app.societes_avec_droit('rh.personnel.voir'))
$f$;

revoke all on function app.itv_parts_terrain_lignes(), app.itv_settings_terrain_lignes(),
  app.itv_visit_parts_terrain_lignes(), app.hr_annuaire_lignes() from public, anon;
grant execute on function app.itv_parts_terrain_lignes(), app.itv_settings_terrain_lignes(),
  app.itv_visit_parts_terrain_lignes(), app.hr_annuaire_lignes() to authenticated, service_role;

-- 2. Les vues lisent les fonctions, en mode invocateur (mêmes noms, mêmes colonnes, même ordre)
create or replace view public.itv_parts_terrain with (security_invoker = true, security_barrier = true) as
  select * from app.itv_parts_terrain_lignes();
create or replace view public.itv_settings_terrain with (security_invoker = true, security_barrier = true) as
  select * from app.itv_settings_terrain_lignes();
create or replace view public.itv_visit_parts_terrain with (security_invoker = true, security_barrier = true) as
  select * from app.itv_visit_parts_terrain_lignes();
create or replace view public.v_hr_annuaire with (security_invoker = true) as
  select * from app.hr_annuaire_lignes();
alter view public.itv_parts_terrain set (security_invoker = true);
alter view public.itv_settings_terrain set (security_invoker = true);
alter view public.itv_visit_parts_terrain set (security_invoker = true);
alter view public.v_hr_annuaire set (security_invoker = true);

comment on view public.itv_parts_terrain is 'Catalogue des pièces sans prix (technicien) : jamais de colonne de prix. Lecture seule (0530)';
comment on view public.itv_settings_terrain is 'Réglages du module Interventions sans le forfait de visite (technicien). Lecture seule (0530)';
comment on view public.itv_visit_parts_terrain is 'Pièces fournies des visites sans prix unitaire (technicien : visites de ses clients). Lecture seule (0530)';
comment on view public.v_hr_annuaire is 'Annuaire du personnel : champs professionnels seulement (droit « Voir le personnel »). Lecture seule (0530)';

-- 3. Lecture seule : plus aucune écriture par ces vues
revoke all on public.itv_parts_terrain, public.itv_settings_terrain, public.itv_visit_parts_terrain,
  public.v_hr_annuaire from public, anon, authenticated;
grant select on public.itv_parts_terrain, public.itv_settings_terrain, public.itv_visit_parts_terrain,
  public.v_hr_annuaire to authenticated, service_role;

insert into public.schema_migrations (version) values ('0530_vues_terrain_invoker') on conflict (version) do nothing;
commit;
