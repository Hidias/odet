-- Retour arrière de 0535 : remet les fonctions du circuit de validation telles qu'avant (définitions relues en base le
-- 03/12), retire la lecture par compte, le droit « Valider les absences (direction) », les notifications et mails de
-- validation, et les majuscules automatiques. Les notifications déjà créées restent ; leurs lectures par compte et la
-- colonne mailed_at sont effacées. Les fiches clients passées en majuscules le restent.

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'odet_validations_mail';
  end if;
end $$;

drop trigger if exists clients_nom_majuscules on public.clients;
drop function if exists app.clients_nom_majuscules();

drop function if exists public.validation_mails_tick();
drop function if exists public.validation_mails_reserver(int);
drop trigger if exists approval_requests_notifier on public.approval_requests;
drop function if exists app.approval_notifier();
alter table public.notifications drop column if exists mailed_at;
drop function if exists public.approval_mes_decisions(uuid[]);

CREATE OR REPLACE FUNCTION public.approval_decide(p_request uuid, p_decision text, p_comment text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.approval_requests;
  v_right text;
  v_as uuid;
  v_status text;
begin
  select * into r from public.approval_requests where id = p_request for update;
  if r.id is null then
    raise exception 'Demande introuvable' using errcode = '22023';
  end if;
  v_right := r.steps ->> r.current_step;
  if not (app.approval_can_decide(r.company_id, r.scope, v_right, r.requested_by, r.status)
          or app.hr_responsable_peut_decider(r.id)) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Décision inconnue : %', p_decision using errcode = '22023';
  end if;
  if p_decision = 'rejected' and char_length(btrim(coalesce(p_comment, ''))) < 3 then
    raise exception 'Un refus demande un motif' using errcode = '22023';
  end if;
  -- Décision au nom d'une autre personne (délégation) : notée
  if not app.a_le_droit_dans(r.company_id, v_right) then
    select d.from_profile into v_as from public.approval_delegations d
    where d.company_id = r.company_id and d.to_profile = (select auth.uid()) and d.revoked_at is null
      and now() >= d.starts_at and now() < d.ends_at and (d.scope is null or d.scope = r.scope)
      and v_right = any (app.rights_for(d.from_profile, r.company_id))
    order by d.created_at limit 1;
  end if;
  v_status := case when p_decision = 'rejected' then 'rejected'
                   when r.current_step + 1 >= jsonb_array_length(r.steps) then 'approved'
                   else 'pending' end;
  update public.approval_requests set
    status = v_status,
    current_step = case when v_status = 'pending' then r.current_step + 1 else r.current_step end,
    history = r.history || jsonb_build_array(jsonb_build_object('at', now(), 'by', (select auth.uid()), 'as', v_as,
                                                                'action', p_decision, 'step', r.current_step,
                                                                'comment', left(p_comment, 500))),
    decided_by = case when v_status <> 'pending' then (select auth.uid()) end,
    decided_at = case when v_status <> 'pending' then now() end,
    decision_comment = case when v_status <> 'pending' then left(p_comment, 500) end,
    updated_at = now()
  where id = r.id;
  insert into public.audit_logs (user_id, user_email, action, entity_type, entity_id, entity_name, details)
  values ((select auth.uid()), (select auth.jwt()) ->> 'email', 'update', 'system', r.id, 'Validation : ' || p_decision,
          jsonb_build_object('company_id', r.company_id, 'scope', r.scope, 'object_table', r.object_table,
                             'step', r.current_step, 'on_behalf_of', v_as, 'status', v_status));
  return v_status;
end
$function$
;

CREATE OR REPLACE FUNCTION public.approval_submit(p_scope text, p_object_table text, p_object_id uuid, p_amount numeric DEFAULT NULL::numeric, p_client uuid DEFAULT NULL::uuid, p_label text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_company uuid := app.current_company();
  v_need jsonb;
  v_id uuid;
begin
  if app.role() is null or v_company is null then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  if p_object_table !~ '^[a-z_][a-z0-9_]{0,62}$' or to_regclass('public.' || p_object_table) is null then
    raise exception 'Objet inconnu' using errcode = '22023';
  end if;
  v_need := public.approval_required(p_scope, p_amount, p_client);
  if not (v_need ->> 'required')::boolean then
    return null;
  end if;
  insert into public.approval_requests (company_id, scope, object_table, object_id, client_id, amount, label,
                                        requested_by, steps, history)
  values (v_company, p_scope, p_object_table, p_object_id, p_client, p_amount, left(p_label, 200),
          (select auth.uid()), v_need -> 'steps',
          jsonb_build_array(jsonb_build_object('at', now(), 'by', (select auth.uid()), 'action', 'submitted')))
  returning id into v_id;
  return v_id;
end
$function$
;

CREATE OR REPLACE FUNCTION app.hr_responsable_peut_decider(p_request uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.approval_requests;
  v_pers uuid;
begin
  select * into r from public.approval_requests where id = p_request;
  if r.id is null or r.status <> 'pending' or r.requested_by is not distinct from (select auth.uid()) then return false; end if;
  if r.scope = 'absence' and r.object_table = 'hr_absence_requests' then
    select a.person_id into v_pers from public.hr_absence_requests a where a.id = r.object_id and a.company_id = r.company_id;
  elsif r.scope = 'timesheet' and r.object_table = 'hr_timesheets' then
    select s.person_id into v_pers from public.hr_timesheets s where s.id = r.object_id and s.company_id = r.company_id;
  else
    return false;
  end if;
  return v_pers is not null and v_pers in (select app.hr_mon_equipe());
end
$function$
;

drop function if exists app.approval_deja_valide(jsonb);

delete from public.permission_profile_rights where right_code = 'rh.absences.direction';
delete from public.company_member_rights where right_code = 'rh.absences.direction';
delete from public.approval_rules where scope = 'absence' and extra_steps ? 'rh.absences.direction';
delete from public.permissions where code = 'rh.absences.direction';

drop table if exists public.notification_reads;
drop function if exists app.notification_reads_completer();
