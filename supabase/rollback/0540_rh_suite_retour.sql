-- Retour arrière de 0540 : tâche des fériés retirée, déclencheur de l'accueil supprimé retiré, fonctions remises à leur
-- texte d'avant (remplacements inverses), modèles de proposition encore en projet retirés, colonnes retirées.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'odet_feries_annuel';
  end if;
end $$;

drop trigger if exists hr_safety_inductions_retire on public.hr_safety_inductions;
drop function if exists app.hr_accueil_retire();

do $$
declare
  v_def text := pg_get_functiondef('public.hr_proposition_suivi(uuid,text,date,text)'::regprocedure);
begin
  v_def := replace(v_def,
    $a$      insert into public.hr_people (company_id, first_name, last_name, personal_address, personal_email, personal_phone, notes)
      values (p.company_id, btrim(a.first_name), btrim(a.last_name), nullif(btrim(coalesce(p.candidate_address, '')), ''), nullif(btrim(coalesce(a.email, '')), ''),$a$,
    $a$      insert into public.hr_people (company_id, first_name, last_name, personal_email, personal_phone, notes)
      values (p.company_id, btrim(a.first_name), btrim(a.last_name), nullif(btrim(coalesce(a.email, '')), ''),$a$);
  v_def := replace(v_def,
    $a$    insert into public.hr_employments (company_id, person_id, contract_type, start_on, end_on, job_id, job_title, qualification, weekly_hours, work_places)
    values (p.company_id, v_person, p.contract_type, p.start_on, p.end_on, p.job_id, p.job_title, p.qualification, p.weekly_hours, p.work_place)$a$,
    $a$    insert into public.hr_employments (company_id, person_id, contract_type, start_on, end_on, job_id, job_title, weekly_hours, work_places)
    values (p.company_id, v_person, p.contract_type, p.start_on, p.end_on, p.job_id, p.job_title, p.weekly_hours, p.work_place)$a$);
  execute v_def;
  v_def := replace(pg_get_functiondef('public.hr_modeles_contrat_poser(uuid)'::regprocedure),
    E'  perform app.hr_modeles_proposition_depart(p_company);\n', '');
  execute v_def;
end $$;
drop function if exists app.hr_modeles_proposition_depart(uuid);

-- Modèles validés gardés tels quels : la contrainte élargie reste alors (aucun écart de données perdu)
delete from public.hr_contract_models where kind in ('offre_embauche', 'promesse_embauche') and status = 'projet';
do $$
begin
  if not exists (select 1 from public.hr_contract_models where kind in ('offre_embauche', 'promesse_embauche')) then
    alter table public.hr_contract_models drop constraint if exists hr_contract_models_kind_check;
    alter table public.hr_contract_models add constraint hr_contract_models_kind_check check (kind in ('cdi', 'cdd', 'avenant'));
  end if;
end $$;

alter table public.hr_hiring_proposals drop constraint if exists hr_hiring_proposals_mentions;
alter table public.hr_hiring_proposals drop column if exists notice_period;
alter table public.hr_hiring_proposals drop column if exists candidate_address;
alter table public.hr_hiring_proposals drop column if exists qualification;
