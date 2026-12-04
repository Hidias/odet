-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (rh_suite_0540) : ne pas modifier à la main.
-- APPLICATION RÉELLE sur l'instance : 0540_rh_suite.sql. Une seule transaction : si une instruction échoue,
-- rien n'est appliqué. Retour arrière : supabase/rollback/0540_rh_suite_retour.sql
select set_config('lock_timeout', '5s', true), set_config('statement_timeout', '300s', true);

-- ===== supabase/migrations/0540_rh_suite.sql =====
-- 0540 (04/12) : suite du chantier RH (demande de H, 8 h 42 : « continue avec tous les autres chantiers RH »).
--   1. Proposition d'embauche en PDF : deux modèles « projet » (offre de contrat, promesse unilatérale) dans les modèles de
--      contrat de la société, validés par l'expert comme les autres (texte figé ensuite). Mentions reprises de la fiche
--      service-public.gouv.fr F39588 (vérifiée le 12/03/2026, lue le 04/12/2026) : identité et adresse des parties,
--      fonction et qualification, lieu de travail, durée du travail, rémunération, congés payés, période d'essai, délai de
--      préavis ; écrit pour la preuve ; délai de réponse. hr_hiring_proposals : qualification, adresse du candidat,
--      préavis. Aucune clause facultative (non-concurrence, mobilité) avant l'expert.
--   2. Accueil sécurité supprimé (liste unique, défaut RH « mineur ») : la ligne « Accueil sécurité fait » de la liste
--      d'arrivée cochée par cet accueil se décoche s'il ne reste aucun accueil signé pour la personne.
--   3. Jours fériés (liste unique : « poser les années suivantes tout seul avant fin 2028 ») : chaque 1er décembre, la base
--      pose les jours fériés de l'année précédente à deux ans après, pour chaque société (app.hr_feries_depart, 0311).
-- Additive. Idempotente. Retour arrière : supabase/rollback/0540_rh_suite_retour.sql

-- ── 1. Proposition d'embauche ──
alter table public.hr_hiring_proposals add column if not exists qualification text;
alter table public.hr_hiring_proposals add column if not exists candidate_address text;
alter table public.hr_hiring_proposals add column if not exists notice_period text;
alter table public.hr_hiring_proposals drop constraint if exists hr_hiring_proposals_mentions;
alter table public.hr_hiring_proposals add constraint hr_hiring_proposals_mentions check (
  (qualification is null or length(qualification) <= 200)
  and (candidate_address is null or length(candidate_address) <= 300)
  and (notice_period is null or length(notice_period) <= 200));
comment on column public.hr_hiring_proposals.candidate_address is 'Adresse du candidat, mention de la proposition écrite (F39588) ; reprise sur la fiche du personnel à l''embauche';

alter table public.hr_contract_models drop constraint if exists hr_contract_models_kind_check;
alter table public.hr_contract_models add constraint hr_contract_models_kind_check
  check (kind in ('cdi', 'cdd', 'avenant', 'offre_embauche', 'promesse_embauche'));

create or replace function app.hr_modeles_proposition_depart(p_company uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.hr_contract_models (company_id, kind, version, title, articles, status, note)
  select p_company, m.kind, 1, m.title, m.articles, 'projet', 'Base proposée le 04/12/2026 (0540) : mentions de la fiche service-public F39588, à valider par l''expert avant tout envoi'
  from (values
    ('offre_embauche', 'Offre de contrat de travail', $j$[
      {"titre": "Proposition", "texte": "{{employeur_nom}}, {{employeur_forme}}, SIREN {{employeur_siren}}, dont le siège est situé {{employeur_adresse}}, propose à {{candidat_nom}}, demeurant {{candidat_adresse}}, de l'engager aux conditions ci-dessous."},
      {"titre": "Emploi et qualification", "texte": "Emploi : {{poste_intitule}}. Qualification ou catégorie : {{qualification}}."},
      {"titre": "Contrat", "texte": "{{contrat_type}} à compter du {{date_debut}}.", "si": "sans_fin"},
      {"titre": "Contrat", "texte": "{{contrat_type}} du {{date_debut}} au {{date_fin}}.", "si": "avec_fin"},
      {"titre": "Lieu de travail", "texte": "{{lieux_travail}}"},
      {"titre": "Durée du travail", "texte": "{{duree_travail}}"},
      {"titre": "Rémunération", "texte": "Rémunération brute : {{remuneration}}."},
      {"titre": "Congés payés", "texte": "Congés payés prévus par les articles L3141-1 et suivants du Code du travail et par la convention collective applicable."},
      {"titre": "Période d'essai", "texte": "{{essai}}", "si": "essai"},
      {"titre": "Préavis", "texte": "{{preavis}}", "si": "preavis"},
      {"titre": "Réponse", "texte": "Cette offre vous est faite jusqu'au {{reponse_avant}}. Merci de nous faire connaître votre réponse par écrit au plus tard à cette date. Le contrat de travail écrit sera établi à votre arrivée."}
    ]$j$::jsonb),
    ('promesse_embauche', 'Promesse unilatérale de contrat de travail', $j$[
      {"titre": "Engagement", "texte": "{{employeur_nom}}, {{employeur_forme}}, SIREN {{employeur_siren}}, dont le siège est situé {{employeur_adresse}}, s'engage à engager {{candidat_nom}}, demeurant {{candidat_adresse}}, aux conditions ci-dessous."},
      {"titre": "Emploi et qualification", "texte": "Emploi : {{poste_intitule}}. Qualification ou catégorie : {{qualification}}."},
      {"titre": "Contrat", "texte": "{{contrat_type}} à compter du {{date_debut}}.", "si": "sans_fin"},
      {"titre": "Contrat", "texte": "{{contrat_type}} du {{date_debut}} au {{date_fin}}.", "si": "avec_fin"},
      {"titre": "Lieu de travail", "texte": "{{lieux_travail}}"},
      {"titre": "Durée du travail", "texte": "{{duree_travail}}"},
      {"titre": "Rémunération", "texte": "Rémunération brute : {{remuneration}}."},
      {"titre": "Congés payés", "texte": "Congés payés prévus par les articles L3141-1 et suivants du Code du travail et par la convention collective applicable."},
      {"titre": "Période d'essai", "texte": "{{essai}}", "si": "essai"},
      {"titre": "Préavis", "texte": "{{preavis}}", "si": "preavis"},
      {"titre": "Délai d'option", "texte": "Vous disposez d'un délai jusqu'au {{reponse_avant}} pour accepter cette promesse. Votre acceptation écrite avant cette date vaut conclusion du contrat de travail aux conditions ci-dessus."}
    ]$j$::jsonb)
  ) as m(kind, title, articles)
  where not exists (select 1 from public.hr_contract_models x where x.company_id = p_company and x.kind = m.kind)
$$;
revoke all on function app.hr_modeles_proposition_depart(uuid) from public, anon, authenticated;
select app.hr_modeles_proposition_depart(c.id) from public.companies c;

-- « Poser les modèles de départ » pose aussi les deux modèles de proposition (remplacement contrôlé)
do $$
declare
  v_def text := pg_get_functiondef('public.hr_modeles_contrat_poser(uuid)'::regprocedure);
  v_avant text := E'  perform app.hr_modeles_contrat_depart(p_company);\n';
  v_apres text := E'  perform app.hr_modeles_contrat_depart(p_company);\n  perform app.hr_modeles_proposition_depart(p_company);\n';
begin
  if position(v_apres in v_def) > 0 then return; end if;
  if position(v_avant in v_def) = 0 then raise exception '0540 : texte introuvable dans hr_modeles_contrat_poser'; end if;
  execute replace(v_def, v_avant, v_apres);
end $$;

-- Adresse du candidat reprise sur la fiche du personnel à l'embauche (remplacement contrôlé de hr_proposition_suivi)
do $$
declare
  v_def text := pg_get_functiondef('public.hr_proposition_suivi(uuid,text,date,text)'::regprocedure);
  v_avant text := $a$      insert into public.hr_people (company_id, first_name, last_name, personal_email, personal_phone, notes)
      values (p.company_id, btrim(a.first_name), btrim(a.last_name), nullif(btrim(coalesce(a.email, '')), ''),$a$;
  v_apres text := $a$      insert into public.hr_people (company_id, first_name, last_name, personal_address, personal_email, personal_phone, notes)
      values (p.company_id, btrim(a.first_name), btrim(a.last_name), nullif(btrim(coalesce(p.candidate_address, '')), ''), nullif(btrim(coalesce(a.email, '')), ''),$a$;
  v_q_avant text := $a$    insert into public.hr_employments (company_id, person_id, contract_type, start_on, end_on, job_id, job_title, weekly_hours, work_places)
    values (p.company_id, v_person, p.contract_type, p.start_on, p.end_on, p.job_id, p.job_title, p.weekly_hours, p.work_place)$a$;
  v_q_apres text := $a$    insert into public.hr_employments (company_id, person_id, contract_type, start_on, end_on, job_id, job_title, qualification, weekly_hours, work_places)
    values (p.company_id, v_person, p.contract_type, p.start_on, p.end_on, p.job_id, p.job_title, p.qualification, p.weekly_hours, p.work_place)$a$;
begin
  if position(v_apres in v_def) = 0 then
    if position(v_avant in v_def) = 0 then raise exception '0540 : texte introuvable dans hr_proposition_suivi (fiche)'; end if;
    v_def := replace(v_def, v_avant, v_apres);
  end if;
  if position(v_q_apres in v_def) = 0 then
    if position(v_q_avant in v_def) = 0 then raise exception '0540 : texte introuvable dans hr_proposition_suivi (contrat)'; end if;
    v_def := replace(v_def, v_q_avant, v_q_apres);
  end if;
  execute v_def;
end $$;

-- ── 2. Accueil sécurité supprimé : la liste d'arrivée suit ──
create or replace function app.hr_accueil_retire()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.signed_at is null then return null; end if;
  if exists (select 1 from public.hr_safety_inductions s where s.person_id = old.person_id and s.signed_at is not null) then
    return null;
  end if;
  update public.hr_checklists l
     set items = (select coalesce(jsonb_agg(case when x->>'label' = 'Accueil sécurité fait' and x->>'done_on' = old.done_on::text
                                            then x - 'done_on' - 'done_by'
                                            else x end order by o), '[]'::jsonb)
                  from jsonb_array_elements(l.items) with ordinality as t(x, o))
   where l.person_id = old.person_id and l.kind = 'arrivee'
     and exists (select 1 from jsonb_array_elements(l.items) x where x->>'label' = 'Accueil sécurité fait' and x->>'done_on' = old.done_on::text);
  return null;
end
$$;
revoke all on function app.hr_accueil_retire() from public, anon, authenticated;
drop trigger if exists hr_safety_inductions_retire on public.hr_safety_inductions;
create trigger hr_safety_inductions_retire after delete on public.hr_safety_inductions
  for each row execute function app.hr_accueil_retire();

-- ── 3. Jours fériés posés chaque année ──
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'odet_feries_annuel';
    perform cron.schedule('odet_feries_annuel', '17 3 1 12 *', 'select app.hr_feries_depart(c.id) from public.companies c');
  end if;
end $$;
