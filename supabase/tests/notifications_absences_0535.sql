-- Essai de 0535. Rouge sans 0535 : 1. aucune notification aux valideurs d'une absence ; 2. la lecture d'un compte
-- n'est pas séparée de celle des autres (table notification_reads absente) ; 3. une même personne valide les deux
-- étapes ; 4. la RH qui demande ses congés passe par l'étape RH ; 5. une raison sociale reste en minuscules.
-- Comptes fictifs dans la société par défaut : E (salarié, base lecture), R (base lecture et profil RH), D1 (direction sans l'étape RH), D2 (direction avec
-- les deux droits). Tout est annulé.
begin;
set local client_min_messages = warning;
do $$
declare
  c uuid := app.company_default();
  e uuid := gen_random_uuid(); r uuid := gen_random_uuid(); d1 uuid := gen_random_uuid(); d2 uuid := gen_random_uuid();
  m_d1 uuid; m_d2 uuid;
  v_req uuid; v_req2 uuid; v_notif uuid; v_n int; v_step int; v_status text; v_refus boolean := false;
  v_profils jsonb; v_nom text;
begin
  if c is null then raise exception '0. aucune société par défaut'; end if;
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  select x.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', x.email, '{}'::jsonb, now(), now()
  from (values (e, 'essai-0535-e@invalid.test'), (r, 'essai-0535-r@invalid.test'), (d1, 'essai-0535-d1@invalid.test'),
               (d2, 'essai-0535-d2@invalid.test')) x(id, email);
  update public.profiles set is_active = true where id in (e, r, d1, d2);
  insert into public.company_members (company_id, profile_id, role, is_default)
  values (c, e, 'lecture', true), (c, r, 'lecture', true), (c, d1, 'direction', true), (c, d2, 'direction', true)
  on conflict (company_id, profile_id) do update set role = excluded.role, is_default = true, is_active = true;
  -- R : profil « Ressources humaines » en plus de sa base
  insert into public.company_member_roles (member_id, role_key)
  select m.id, 'rh' from public.company_members m where m.company_id = c and m.profile_id = r;
  select id into m_d1 from public.company_members where company_id = c and profile_id = d1;
  select id into m_d2 from public.company_members where company_id = c and profile_id = d2;
  -- Droit de l'étape direction (nouveau en 0535 : absent sans elle, l'insertion échoue sur la clé étrangère si elle existe)
  insert into public.permissions (code, module, label, description, data_scope, own_scope, shows_prices,
    full_license_only, platform_only, position)
  values ('rh.absences.direction', 'rh', 'Essai', 'Essai', '', false, false, false, false, 1105) on conflict (code) do nothing;
  insert into public.company_member_rights (company_id, member_id, right_code, effect, reason) values
    (c, m_d1, 'rh.absences.direction', 'grant', 'essai 0535'), (c, m_d1, 'rh.absences.valider', 'revoke', 'essai 0535'),
    (c, m_d2, 'rh.absences.direction', 'grant', 'essai 0535');
  delete from public.approval_rules where company_id = c and scope = 'absence';
  insert into public.approval_rules (company_id, scope, mode, validator_right, extra_steps, is_active)
  values (c, 'absence', 'always', 'rh.absences.valider', '["rh.absences.direction"]'::jsonb, true);

  -- 1. Le salarié dépose : étape 1 sur 2, notification à R et D2 (étape RH), pas à D1 ni à E
  perform set_config('request.jwt.claims', json_build_object('sub', e, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_req := public.approval_submit('absence', 'hr_absence_requests', gen_random_uuid(), null, null, 'Essai 0535');
  execute 'reset role';
  select current_step into v_step from public.approval_requests where id = v_req;
  if v_step is distinct from 0 then raise exception '1. demande du salarié à l''étape % au lieu de 0', v_step; end if;
  select n.id, n.metadata -> 'profils' into v_notif, v_profils from public.notifications n
   where n.type = 'validation' and n.metadata ->> 'request_id' = v_req::text and (n.metadata ->> 'etape')::int = 1;
  if v_notif is null then raise exception '1. aucune notification aux valideurs de l''étape RH'; end if;
  if not (v_profils ? r::text and v_profils ? d2::text) or v_profils ? d1::text or v_profils ? e::text then
    raise exception '1. destinataires de l''étape RH faux : %', v_profils;
  end if;

  -- 2. R lit la notification : lue pour R seulement
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.notification_reads (notification_id) values (v_notif);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', d2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.notification_reads where notification_id = v_notif;
  execute 'reset role';
  if v_n <> 0 then raise exception '2. D2 voit % lecture(s) d''un autre compte', v_n; end if;
  select count(*) into v_n from public.notification_reads where notification_id = v_notif and profile_id = r;
  if v_n <> 1 then raise exception '2. lecture de R non enregistrée'; end if;

  -- 3. D2 valide l'étape RH, puis ne peut pas valider l'étape direction ; D1 la valide
  perform set_config('request.jwt.claims', json_build_object('sub', d2, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.approval_decide(v_req, 'approved', null);
  begin
    perform public.approval_decide(v_req, 'approved', null);
  exception when insufficient_privilege then v_refus := true;
  end;
  execute 'reset role';
  if not v_refus then raise exception '3. D2 a validé les deux étapes'; end if;
  select n.metadata -> 'profils' into v_profils from public.notifications n
   where n.type = 'validation' and n.metadata ->> 'request_id' = v_req::text and (n.metadata ->> 'etape')::int = 2;
  if v_profils is null or not (v_profils ? d1::text) or v_profils ? d2::text then
    raise exception '3. destinataires de l''étape direction faux : %', v_profils;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', d1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_status := public.approval_decide(v_req, 'approved', null);
  execute 'reset role';
  if v_status is distinct from 'approved' then raise exception '3. étape direction : statut % au lieu de approved', v_status; end if;

  -- 4. La RH dépose : étape RH passée, direction seule
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_req2 := public.approval_submit('absence', 'hr_absence_requests', gen_random_uuid(), null, null, 'Essai 0535 RH');
  execute 'reset role';
  select current_step into v_step from public.approval_requests where id = v_req2;
  if v_step is distinct from 1 then raise exception '4. demande de la RH à l''étape % au lieu de 1', v_step; end if;
  perform set_config('request.jwt.claims', '', true);

  -- 5. Raison sociale : majuscules pour un pro, casse gardée pour un particulier
  insert into public.clients (name, client_type, company_id) values ('essai minuscule 0535', 'entreprise', c) returning name into v_nom;
  if v_nom is distinct from 'ESSAI MINUSCULE 0535' then raise exception '5. raison sociale enregistrée « % »', v_nom; end if;
  insert into public.clients (name, client_type, company_id) values ('Jean Essai 0535', 'particulier', c) returning name into v_nom;
  if v_nom is distinct from 'Jean Essai 0535' then raise exception '5. particulier enregistré « % »', v_nom; end if;
end $$;
rollback;
