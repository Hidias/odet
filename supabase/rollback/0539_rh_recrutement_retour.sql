-- Retour arrière de 0539 (recrutement) : tables, fonctions, colonnes, droits et règle de purge retirés ; fonctions de
-- purge remises à leur texte d'avant (remplacements inverses contrôlés).

do $$
declare
  r record;
  v_def text;
begin
  for r in select * from (values
    ('app.rgpd_purge_regles_depart(uuid)',
     $a$'supprimer', 12, 1),
    (p_company, 'candidatures', 'Candidatures archivées', 'Candidatures et CV archivés, 5 ans après le poste pourvu, sinon après l''archivage (référentiel CNIL du 02/04/2026, L1134-5)', 'supprimer', 60, 60)
  on conflict (company_id, cle) do nothing$a$,
     $a$'supprimer', 12, 1)
  on conflict (company_id, cle) do nothing$a$),
    ('app.rgpd_purge_candidats(public.rgpd_purge_regles)',
     E'  elsif p_regle.cle = ''candidatures'' then\n    select coalesce(array_agg(id), ''{}'') into v_ids from (\n      select a.id from public.hr_applications a\n      left join public.hr_job_offers o on o.id = a.offer_id\n      where a.company_id = p_regle.company_id and a.archived_at is not null\n        and coalesce(case when o.status = ''pourvue'' then o.closed_at end, a.archived_at) < v_limite\n        and not exists (select 1 from public.hr_hiring_proposals hp where hp.application_id = a.id and hp.status in (''a_valider'', ''validee'', ''envoyee''))\n      limit 5000) x;\n  end if;\n  return coalesce(v_ids, ''{}'');',
     E'  end if;\n  return coalesce(v_ids, ''{}'');'),
    ('public.rgpd_purge_decider(uuid,text,text)',
     E'    elsif r.cle = ''candidatures'' then\n      delete from public.hr_applications where id = any (v_ids);\n    end if;\n    v_n := cardinality(v_ids);',
     E'    end if;\n    v_n := cardinality(v_ids);')
  ) t(fn, avant, apres) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    if position(r.avant in v_def) > 0 then
      execute replace(v_def, r.avant, r.apres);
    end if;
  end loop;
end $$;
delete from public.rgpd_purge_passages where cle = 'candidatures';
delete from public.rgpd_purge_regles where cle = 'candidatures';
alter table public.rgpd_purge_regles drop constraint if exists rgpd_purge_regles_cle_check;
alter table public.rgpd_purge_regles add constraint rgpd_purge_regles_cle_check
  check (cle in ('journal', 'prospects', 'stagiaires', 'handicap'));

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'odet_candidatures_archiver';
  end if;
end $$;
drop function if exists public.hr_candidatures_archiver();
drop function if exists public.public_postuler(uuid, uuid, jsonb, jsonb);
drop function if exists public.public_recrutement();
drop function if exists public.hr_proposition_suivi(uuid, text, date, text);
drop function if exists public.hr_proposition_decider(uuid, text, text);
drop function if exists public.hr_offre_publier(uuid);
drop function if exists public.hr_candidature_fichier(uuid);
drop function if exists public.hr_candidature_deposer_cv(uuid, text, text, text);

drop table if exists public.hr_hiring_proposals;
drop table if exists public.hr_interviews;
drop table if exists public.hr_application_files;
drop table if exists public.hr_applications;
drop table if exists public.hr_job_offers;

drop function if exists app.hr_proposition_garde();
drop function if exists app.hr_entretien_contact();
drop function if exists app.hr_fichier_candidature();
drop function if exists app.hr_candidature_garde();
drop function if exists app.hr_offre_garde();

alter table public.hr_jobs drop constraint if exists hr_jobs_questions_entretien;
alter table public.hr_jobs drop column if exists interview_questions;
alter table public.hr_settings drop constraint if exists hr_settings_recrutement_contact;
alter table public.hr_settings drop column if exists recrutement_contact;
alter table public.hr_settings drop column if exists recrutement_spontane;
alter table public.hr_settings drop column if exists recrutement_public;

delete from public.notifications where type = 'recrutement';
delete from public.company_member_rights where right_code in ('rh.recrutement.suivre', 'rh.recrutement.decider');
delete from public.permission_profile_rights where right_code in ('rh.recrutement.suivre', 'rh.recrutement.decider');
delete from public.permissions where code in ('rh.recrutement.suivre', 'rh.recrutement.decider');

