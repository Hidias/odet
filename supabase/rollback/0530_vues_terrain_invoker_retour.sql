-- Retour arrière de 0530 : les 4 vues reprennent leur définition de 0374 et 0290 (droits du propriétaire).
-- Volontairement, l'écriture par les vues n'est PAS rendue : lecture seule pour authenticated, rien pour anon.
begin;

create or replace view public.itv_parts_terrain with (security_barrier = true) as
  select id, name, unit, type_id, is_active, created_at
    from public.itv_parts p
   where (select app.module_on('interventions'))
     and ((select app.a_le_droit('interventions.missions.voir')) or (select app.a_le_droit('interventions.referentiel.voir')));

create or replace view public.itv_settings_terrain with (security_barrier = true) as
  select id, label_prefix, label_next, tva_rate, report_title, report_intro, report_mentions, site_observations,
         operation_labels, planning_start, updated_at
    from public.itv_settings s
   where (select app.module_on('interventions'))
     and ((select app.a_le_droit('interventions.missions.voir')) or (select app.a_le_droit('interventions.referentiel.voir')));

create or replace view public.itv_visit_parts_terrain with (security_barrier = true) as
  select id, visit_id, part_id, label, quantity, created_at
    from public.itv_visit_parts vp
   where (select app.module_on('interventions'))
     and ((select app.a_le_droit('interventions.visites.voir'))
          or (select app.a_le_droit('interventions.missions.voir')) and (visit_id in (select app.tech_scope_visit_ids())));

create or replace view public.v_hr_annuaire as
  select p.id, p.company_id, p.first_name, p.last_name, p.usage_name, p.work_phone, p.work_email, p.photo_url,
         e.job_title, e.contract_type, e.start_on, e.end_on, t.id as team_id, t.name as team,
         ce.name as establishment,
         case
           when e.id is null then 'sans_contrat'::text
           when e.start_on > current_date then 'a_venir'::text
           when e.end_on is not null and e.end_on < current_date then 'termine'::text
           else 'actif'::text
         end as statut
    from public.hr_people p
    left join lateral (select x.* from public.hr_employments x where x.person_id = p.id
                        order by (x.end_on is null or x.end_on >= current_date) desc, x.start_on desc limit 1) e on true
    left join public.hr_teams t on t.id = e.team_id
    left join public.company_establishments ce on ce.id = e.establishment_id
   where p.archived_at is null and p.company_id in (select app.societes_avec_droit('rh.personnel.voir'));

alter view public.itv_parts_terrain reset (security_invoker);
alter view public.itv_settings_terrain reset (security_invoker);
alter view public.itv_visit_parts_terrain reset (security_invoker);
alter view public.v_hr_annuaire reset (security_invoker);

revoke all on public.itv_parts_terrain, public.itv_settings_terrain, public.itv_visit_parts_terrain,
  public.v_hr_annuaire from public, anon, authenticated;
grant select on public.itv_parts_terrain, public.itv_settings_terrain, public.itv_visit_parts_terrain,
  public.v_hr_annuaire to authenticated, service_role;

drop function if exists app.itv_parts_terrain_lignes();
drop function if exists app.itv_settings_terrain_lignes();
drop function if exists app.itv_visit_parts_terrain_lignes();
drop function if exists app.hr_annuaire_lignes();

delete from public.schema_migrations where version = '0530_vues_terrain_invoker';
commit;
