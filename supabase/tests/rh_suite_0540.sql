-- Essai de 0540. Rouge sans 0540 : modèles de proposition absents, accueil supprimé sans effet sur la liste d'arrivée.
-- Tout est annulé.
begin;
set local client_min_messages = warning;
do $$
declare
  c uuid := app.company_default();
  v_p uuid; v_acc uuid; v_n int; v_items jsonb;
begin
  if c is null then raise exception '0. aucune société par défaut'; end if;
  -- 1. Modèles de proposition posés en « projet »
  select count(*) into v_n from public.hr_contract_models
   where company_id = c and kind in ('offre_embauche', 'promesse_embauche') and status = 'projet';
  if v_n <> 2 then raise exception '1. modèles de proposition absents (% trouvé(s))', v_n; end if;
  if position('p.candidate_address' in pg_get_functiondef('public.hr_proposition_suivi(uuid,text,date,text)'::regprocedure)) = 0 then
    raise exception '1. adresse du candidat non reprise sur la fiche à l''embauche';
  end if;

  -- 2. Accueil signé puis supprimé : la ligne de la liste d'arrivée se décoche
  insert into public.hr_people (company_id, first_name, last_name) values (c, 'Essai', 'ACCUEIL0540') returning id into v_p;
  delete from public.hr_checklists where person_id = v_p and kind = 'arrivee';
  insert into public.hr_checklists (company_id, person_id, kind, items)
  values (c, v_p, 'arrivee', '[{"label": "Accueil sécurité fait"}, {"label": "Autre ligne"}]'::jsonb);
  insert into public.hr_safety_inductions (company_id, person_id, done_on, reason, topics, employee_signature)
  values (c, v_p, current_date, 'embauche', '[{"label": "Circulation", "done": true}]'::jsonb, 'data:image/png;base64,iVBORw0KGgo=')
  returning id into v_acc;
  select items into v_items from public.hr_checklists where person_id = v_p and kind = 'arrivee';
  if not exists (select 1 from jsonb_array_elements(v_items) x where x->>'label' = 'Accueil sécurité fait' and coalesce(x->>'done_on', '') <> '') then
    raise exception '2. préparation : la ligne ne s''est pas cochée à la signature';
  end if;
  delete from public.hr_safety_inductions where id = v_acc;
  select items into v_items from public.hr_checklists where person_id = v_p and kind = 'arrivee';
  if exists (select 1 from jsonb_array_elements(v_items) x where x->>'label' = 'Accueil sécurité fait' and coalesce(x->>'done_on', '') <> '') then
    raise exception '2. accueil supprimé : la ligne « Accueil sécurité fait » reste cochée';
  end if;
  if jsonb_array_length(v_items) <> 2 then raise exception '2. liste d''arrivée abîmée'; end if;

  -- 3. Fériés : tâche annuelle posée (si la base a pg_cron)
  if to_regclass('cron.job') is not null and not exists (select 1 from cron.job where jobname = 'odet_feries_annuel') then
    raise exception '3. tâche annuelle des jours fériés absente';
  end if;
end $$;
rollback;
