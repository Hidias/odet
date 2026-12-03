-- Essai de 0537. Rouge sans 0537 : un compte qui n'a que le droit « Valider les absences (direction) » ne lit pas la
-- demande d'absence qu'il doit valider. Contrôle : un compte de même base sans ce droit ne la lit pas.
-- Comptes fictifs dans la société par défaut : D (lecture + droit direction), E (lecture seule). Tout est annulé.
begin;
set local client_min_messages = warning;
do $$
declare
  c uuid := app.company_default();
  d uuid := gen_random_uuid(); e uuid := gen_random_uuid();
  m_d uuid; v_p uuid; v_cp uuid; v_req uuid; v_n int;
begin
  if c is null then raise exception '0. aucune société par défaut'; end if;
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  select x.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x.email, '{}'::jsonb, now(), now()
  from (values (d, 'essai-0537-d@invalid.test'), (e, 'essai-0537-e@invalid.test')) x(id, email);
  update public.profiles set is_active = true where id in (d, e);
  insert into public.company_members (company_id, profile_id, role, is_default) values (c, d, 'lecture', true), (c, e, 'lecture', true)
  on conflict (company_id, profile_id) do update set role = excluded.role, is_default = true, is_active = true;
  select id into m_d from public.company_members where company_id = c and profile_id = d;
  insert into public.company_member_rights (company_id, member_id, right_code, effect, reason)
  values (c, m_d, 'rh.absences.direction', 'grant', 'essai 0537');

  insert into public.hr_people (company_id, first_name, last_name) values (c, 'Essai', 'Absence0537') returning id into v_p;
  select id into v_cp from public.hr_absence_types where company_id = c and code = 'CP';
  if v_cp is null then raise exception '0. type CP absent'; end if;
  insert into public.hr_absence_requests (company_id, person_id, type_id, start_on, end_on, days)
  values (c, v_p, v_cp, current_date + 60, current_date + 60, 1) returning id into v_req;

  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.hr_absence_requests where id = v_req;
  execute 'reset role';
  if v_n <> 0 then raise exception '0. un compte en lecture seule sans droit lit la demande'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.hr_absence_requests where id = v_req;
  execute 'reset role';
  if v_n <> 1 then raise exception '1. le droit direction seul ne lit pas la demande d''absence'; end if;
end $$;
rollback;
