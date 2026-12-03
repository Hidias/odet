-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (notifications_absences_0535) : ne pas modifier à la main.
-- APPLICATION RÉELLE sur l'instance : 0535_notifications_absences_majuscules.sql. Une seule transaction : si une instruction échoue,
-- rien n'est appliqué. Retour arrière : supabase/rollback/0535_notifications_absences_majuscules_retour.sql
select set_config('lock_timeout', '5s', true), set_config('statement_timeout', '300s', true);

-- ===== supabase/migrations/0535_notifications_absences_majuscules.sql =====
-- 0535 (03/12, retours de Léandra et décisions de H du QCM V96 et V97) :
-- 1. Lecture des notifications propre à chaque compte : notifications.read_at était commun (« Tout marquer comme lu »
--    par un compte vidait la cloche des autres). Nouvelle table notification_reads (une ligne par notification et par
--    compte, chacun ses lignes). read_at n'est plus écrit par l'interface ; une notification marquée lue avant 0535
--    reste lue pour tous (aucune reprise de données).
-- 2. Absences en deux étapes (RH puis direction), choix de H :
--    a. nouveau droit « Valider les absences (direction) » (rh.absences.direction), donné au modèle Super
--       administrateur ; accordé aux personnes par l'écran Droits (rien d'autre en dur ici). La règle de circuit
--       (approval_rules, scope absence, extra_steps ["rh.absences.direction"]) se pose par société, hors migration ;
--    b. approval_submit : les premières étapes dont le demandeur détient le droit sont passées (notées « skipped »)
--       tant qu'il reste une étape (ex. la RH qui demande ses congés : direction seule) ;
--    c. approval_decide : une même personne ne valide pas deux étapes d'une même demande (choix de H, V97) ;
--    d. responsable d'équipe (0312) : décide à la place de la 1re étape seulement, jamais d'une étape suivante ;
--    e. approval_mes_decisions : étape en cours et « peut décider » des demandes lisibles, pour les écrans ;
--    f. notification aux personnes qui peuvent valider l'étape en cours (audience profils ; le super administrateur à
--       partir de la 2e étape seulement), à la création et à chaque passage d'étape, pour les absences ;
--    g. mail de ces notifications : notifications.mailed_at, public.validation_mails_reserver (route serveur
--       /api/validations-mail, boîte d'envoi par défaut de l'organisme), appelée par la tâche planifiée
--       odet_validations_mail (toutes les 2 minutes, seulement s'il y a un mail en attente de moins de 2 jours).
-- 3. Raison sociale en majuscules à l'enregistrement, pour toute fiche client sauf un particulier (choix de H, V97).
--    Les fiches existantes ne sont pas réécrites ; une fiche le devient à sa prochaine modification du nom.
-- Idempotente. Retour arrière : supabase/rollback/0535_notifications_absences_majuscules_retour.sql

-- ── 1. Lecture des notifications par compte ──
create table if not exists public.notification_reads (
  notification_id uuid not null references public.notifications (id) on delete cascade,
  profile_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  company_id uuid,
  read_at timestamptz not null default now(),
  primary key (notification_id, profile_id)
);
create index if not exists notification_reads_profile on public.notification_reads (profile_id);
comment on table public.notification_reads is 'Lectures des notifications, une ligne par notification et par compte (0535)';

-- Société reprise de la notification, date posée par la base
create or replace function app.notification_reads_completer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select n.company_id into new.company_id from public.notifications n where n.id = new.notification_id;
  new.read_at := now();
  return new;
end
$$;
drop trigger if exists notification_reads_completer on public.notification_reads;
create trigger notification_reads_completer before insert or update on public.notification_reads
  for each row execute function app.notification_reads_completer();

revoke all on public.notification_reads from public, anon;
grant select, insert, update, delete on public.notification_reads to authenticated;

-- ── 2a. Droit « Valider les absences (direction) » ──
insert into public.permissions (code, module, label, description, data_scope, own_scope, shows_prices,
  full_license_only, platform_only, position) values
  ('rh.absences.direction', 'rh', 'Valider les absences (direction)', 'Donner la validation de la direction après celle de la RH, quand la société demande deux validations', 'hr_absence_requests, approval_requests', false, false, false, false, 1105)
on conflict (code) do update set module = excluded.module, label = excluded.label,
  description = excluded.description, data_scope = excluded.data_scope, updated_at = now();
insert into public.permission_profile_rights (profile_id, right_code)
select p.id, 'rh.absences.direction' from public.permission_profiles p where p.key = 'superadmin' and p.company_id is null
on conflict do nothing;

-- ── 2b. Dépôt d'une demande : étapes du demandeur passées tant qu'il en reste une ──
create or replace function public.approval_submit(p_scope text, p_object_table text, p_object_id uuid,
  p_amount numeric default null, p_client uuid default null, p_label text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company uuid := app.current_company();
  v_need jsonb;
  v_steps jsonb;
  v_step int := 0;
  v_hist jsonb;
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
  v_steps := v_need -> 'steps';
  v_hist := jsonb_build_array(jsonb_build_object('at', now(), 'by', (select auth.uid()), 'action', 'submitted'));
  -- 0535 : le demandeur ne valide jamais sa propre demande ; une étape dont il a le droit est passée s'il en reste une
  while v_step < jsonb_array_length(v_steps) - 1 and app.a_le_droit_dans(v_company, v_steps ->> v_step) loop
    v_hist := v_hist || jsonb_build_array(jsonb_build_object('at', now(), 'by', (select auth.uid()), 'action', 'skipped',
                                                             'step', v_step));
    v_step := v_step + 1;
  end loop;
  insert into public.approval_requests (company_id, scope, object_table, object_id, client_id, amount, label,
                                        requested_by, steps, current_step, history)
  values (v_company, p_scope, p_object_table, p_object_id, p_client, p_amount, left(p_label, 200),
          (select auth.uid()), v_steps, v_step, v_hist)
  returning id into v_id;
  return v_id;
end
$$;

-- ── 2c. Une personne ne valide qu'une étape d'une même demande ──
create or replace function app.approval_deja_valide(p_history jsonb)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from jsonb_array_elements(coalesce(p_history, '[]'::jsonb)) h
                 where h ->> 'action' = 'approved' and h ->> 'by' = (select auth.uid())::text)
$$;
revoke all on function app.approval_deja_valide(jsonb) from public, anon;
grant execute on function app.approval_deja_valide(jsonb) to authenticated;

create or replace function public.approval_decide(p_request uuid, p_decision text, p_comment text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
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
  -- 0535 : deux étapes, deux personnes
  if app.approval_deja_valide(r.history) then
    raise exception 'Vous avez déjà validé une étape de cette demande : une autre personne doit valider celle-ci'
      using errcode = '42501';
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
$$;

-- ── 2d. Responsable d'équipe : 1re étape seulement ──
create or replace function app.hr_responsable_peut_decider(p_request uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.approval_requests;
  v_pers uuid;
begin
  select * into r from public.approval_requests where id = p_request;
  if r.id is null or r.status <> 'pending' or r.requested_by is not distinct from (select auth.uid()) then return false; end if;
  -- 0535 : le responsable remplace la 1re étape, jamais la validation de la direction qui suit
  if r.current_step <> 0 then return false; end if;
  if r.scope = 'absence' and r.object_table = 'hr_absence_requests' then
    select a.person_id into v_pers from public.hr_absence_requests a where a.id = r.object_id and a.company_id = r.company_id;
  elsif r.scope = 'timesheet' and r.object_table = 'hr_timesheets' then
    select s.person_id into v_pers from public.hr_timesheets s where s.id = r.object_id and s.company_id = r.company_id;
  else
    return false;
  end if;
  return v_pers is not null and v_pers in (select app.hr_mon_equipe());
end
$$;

-- ── 2e. Étape en cours et décision possible, pour les écrans ──
create or replace function public.approval_mes_decisions(p_ids uuid[])
returns table (id uuid, etape int, etapes int, droit text, peut_decider boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.current_step + 1, jsonb_array_length(r.steps), r.steps ->> r.current_step,
         r.status = 'pending'
         and (app.approval_can_decide(r.company_id, r.scope, r.steps ->> r.current_step, r.requested_by, r.status)
              or app.hr_responsable_peut_decider(r.id))
         and not app.approval_deja_valide(r.history)
  from public.approval_requests r
  where r.id = any (p_ids)
    and (r.requested_by = (select auth.uid())
         or r.company_id in (select app.societes_avec_droit('manager.validations.voir'))
         or app.approval_can_decide(r.company_id, r.scope, r.steps ->> r.current_step, r.requested_by, r.status)
         or app.hr_responsable_peut_decider(r.id))
$$;
revoke all on function public.approval_mes_decisions(uuid[]) from public, anon;
grant execute on function public.approval_mes_decisions(uuid[]) to authenticated;

-- ── 2f. Notification aux personnes qui peuvent valider l'étape en cours (absences) ──
alter table public.notifications add column if not exists mailed_at timestamptz;

create or replace function app.approval_notifier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_droit text;
  v_etapes int;
  v_profils jsonb;
  v_dem text;
begin
  if new.scope <> 'absence' or new.status <> 'pending' then return null; end if;
  if tg_op = 'UPDATE' and new.current_step is not distinct from old.current_step and new.status is not distinct from old.status then
    return null;
  end if;
  v_droit := new.steps ->> new.current_step;
  v_etapes := jsonb_array_length(new.steps);
  select coalesce(jsonb_agg(distinct p.id::text), '[]'::jsonb) into v_profils
  from public.profiles p
  where p.is_active and p.id is distinct from new.requested_by
    and ((p.role = 'superadmin' and new.current_step > 0)
         or exists (select 1 from public.company_members m
                    where m.company_id = new.company_id and m.profile_id = p.id and m.is_active))
    and v_droit = any (app.rights_for(p.id, new.company_id))
    and not exists (select 1 from jsonb_array_elements(coalesce(new.history, '[]'::jsonb)) h
                    where h ->> 'action' = 'approved' and h ->> 'by' = p.id::text);
  if jsonb_array_length(v_profils) = 0 then return null; end if;
  select coalesce(nullif(btrim(coalesce(p.display_name, concat_ws(' ', p.first_name, p.last_name))), ''), p.email)
    into v_dem from public.profiles p where p.id = new.requested_by;
  insert into public.notifications (company_id, type, title, message, link, metadata)
  values (new.company_id, 'validation',
          case when v_etapes > 1 then format('Absence à valider (étape %s sur %s)', new.current_step + 1, v_etapes)
               else 'Absence à valider' end,
          left(concat_ws(' : ', v_dem, new.label), 500), '/collaborateurs/absences',
          jsonb_build_object('audience', 'profils', 'profils', v_profils, 'request_id', new.id, 'scope', new.scope,
                             'etape', new.current_step + 1, 'mail', true));
  return null;
end
$$;
drop trigger if exists approval_requests_notifier on public.approval_requests;
create trigger approval_requests_notifier after insert or update of current_step, status on public.approval_requests
  for each row execute function app.approval_notifier();

-- ── 2g. Mails des notifications de validation ──
-- Réservation : mailed_at posé avant l'envoi (un mail ne part jamais deux fois ; un échec n'est pas repris seul)
create or replace function public.validation_mails_reserver(p_limite int default 20)
returns table (id uuid, company_id uuid, title text, message text, link text, destinataires jsonb)
language sql
volatile
security definer
set search_path = ''
as $$
  with c as (
    select n.id from public.notifications n
    where n.type = 'validation' and n.mailed_at is null and coalesce((n.metadata ->> 'mail')::boolean, false)
      and n.created_at > now() - interval '2 days'
    order by n.created_at
    limit greatest(1, least(coalesce(p_limite, 20), 50))
    for update skip locked
  ), u as (
    update public.notifications n set mailed_at = now() from c where n.id = c.id returning n.*
  )
  select u.id, u.company_id, u.title::text, u.message, u.link::text,
         (select coalesce(jsonb_agg(jsonb_build_object('email', coalesce(nullif(btrim(p.sender_email), ''), p.email),
                                                       'prenom', coalesce(nullif(p.first_name, ''), split_part(coalesce(p.display_name, ''), ' ', 1)))), '[]'::jsonb)
          from public.profiles p
          where p.is_active and p.id::text in (select jsonb_array_elements_text(u.metadata -> 'profils'))
            and coalesce(nullif(btrim(p.sender_email), ''), p.email) is not null)
  from u
$$;
revoke all on function public.validation_mails_reserver(int) from public, anon, authenticated;
grant execute on function public.validation_mails_reserver(int) to service_role;

create or replace function public.validation_mails_tick()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.notifications n
                 where n.type = 'validation' and n.mailed_at is null and coalesce((n.metadata ->> 'mail')::boolean, false)
                   and n.created_at > now() - interval '2 days') then
    return jsonb_build_object('appel', false);
  end if;
  perform public.cron_call_vercel('/api/validations-mail');
  return jsonb_build_object('appel', true);
end
$$;
revoke all on function public.validation_mails_tick() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'odet_validations_mail';
    perform cron.schedule('odet_validations_mail', '*/2 * * * *', 'select public.validation_mails_tick()');
  end if;
end $$;

-- ── 3. Raison sociale en majuscules (sauf particulier) ──
create or replace function app.clients_nom_majuscules()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.name is not null and coalesce(new.client_type, 'entreprise') <> 'particulier' then
    new.name := upper(new.name);
  end if;
  return new;
end
$$;
drop trigger if exists clients_nom_majuscules on public.clients;
create trigger clients_nom_majuscules before insert or update of name, client_type on public.clients
  for each row execute function app.clients_nom_majuscules();

-- Règles d'accès (générées par scripts/securite/regles.py, build_suite('0535'))


-- Pose des règles d'une liste de tables : une règle par action, garde du module ajoutée ici.
-- Lecture : module actif, ou super administrateur. Écriture : module actif.
create or replace function pg_temp.regles(p_tables text[], p_module text, p_sel text, p_ins text, p_upd text, p_del text)
returns void
language plpgsql
as $f$
declare
  t text;
  v_on text;
  v_sel text := p_sel; v_ins text := p_ins; v_upd text := p_upd; v_del text := p_del;
begin
  if p_module is not null then
    select '(' || string_agg(format('(select app.module_on(%L))', m), ' or ') || ')' into v_on
    from unnest(string_to_array(p_module, '|')) m;
    if v_sel is not null then v_sel := format('((%s and %s) or (select app.is_superadmin()))', v_on, v_sel); end if;
    if v_ins is not null then v_ins := format('(%s and %s)', v_on, v_ins); end if;
    if v_upd is not null then v_upd := format('(%s and %s)', v_on, v_upd); end if;
    if v_del is not null then v_del := format('(%s and %s)', v_on, v_del); end if;
  end if;
  foreach t in array p_tables loop
    execute format('alter table public.%I enable row level security', t);
    if v_sel is not null then
      execute format('create policy %I on public.%I for select to authenticated using (%s)', t || '_lire', t, v_sel);
    end if;
    if v_ins is not null then
      execute format('create policy %I on public.%I for insert to authenticated with check (%s)', t || '_creer', t, v_ins);
    end if;
    if v_upd is not null then
      execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', t || '_modifier', t, v_upd, v_upd);
    end if;
    if v_del is not null then
      execute format('create policy %I on public.%I for delete to authenticated using (%s)', t || '_supprimer', t, v_del);
    end if;
  end loop;
end
$f$;

-- Suppression des règles nommées du générateur (lire, créer, modifier, supprimer) ; les autres règles
-- (règle restrictive des notifications de 0070, etc.) ne sont pas touchées
do $$
declare r record;
begin
  for r in select tablename, policyname from pg_policies
           where schemaname = 'public' and tablename = any (array['notification_reads'])
             and policyname in (tablename || '_lire', tablename || '_creer', tablename || '_modifier', tablename || '_supprimer') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;


-- notification_reads
select pg_temp.regles(array['notification_reads'], null,
  $r$profile_id = (select auth.uid())$r$,
  $r$(profile_id = (select auth.uid()) and notification_id in (select n.id from public.notifications n))$r$,
  $r$(profile_id = (select auth.uid()) and notification_id in (select n.id from public.notifications n))$r$,
  $r$profile_id = (select auth.uid())$r$);

