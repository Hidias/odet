-- Essai de 0539 (recrutement). Rouge sans 0539 : tables et fonctions absentes.
-- Comptes fictifs dans la société par défaut : R (lecture + suivre + tenir les dossiers), D (lecture + décider),
-- X (lecture seule). Tout est annulé.
begin;
set local client_min_messages = warning;
do $$
declare
  c uuid := app.company_default();
  r uuid := gen_random_uuid(); d uuid := gen_random_uuid(); x uuid := gen_random_uuid();
  m_r uuid; m_d uuid;
  v_offre uuid; v_app uuid; v_app2 uuid; v_prop uuid; v_n int; v_ok boolean; v_res jsonb; v_txt text;
  v_regle public.rgpd_purge_regles;
begin
  if c is null then raise exception '0. aucune société par défaut'; end if;
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  select y.id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', y.email, '{}'::jsonb, now(), now()
  from (values (r, 'essai-0539-r@invalid.test'), (d, 'essai-0539-d@invalid.test'), (x, 'essai-0539-x@invalid.test')) y(id, email);
  update public.profiles set is_active = true where id in (r, d, x);
  insert into public.company_members (company_id, profile_id, role, is_default)
  values (c, r, 'lecture', true), (c, d, 'lecture', true), (c, x, 'lecture', true)
  on conflict (company_id, profile_id) do update set role = excluded.role, is_default = true, is_active = true;
  select id into m_r from public.company_members where company_id = c and profile_id = r;
  select id into m_d from public.company_members where company_id = c and profile_id = d;
  insert into public.company_member_rights (company_id, member_id, right_code, effect, reason) values
    (c, m_r, 'rh.recrutement.suivre', 'grant', 'essai 0539'), (c, m_r, 'rh.dossiers.gerer', 'grant', 'essai 0539'),
    (c, m_d, 'rh.recrutement.decider', 'grant', 'essai 0539');
  insert into public.hr_settings (company_id, recrutement_public) values (c, true)
  on conflict (company_id) do update set recrutement_public = true, recrutement_spontane = true;

  -- 1. La RH crée un brouillon, ne le publie pas elle-même ; la direction publie
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.hr_job_offers (title, missions) values ('Technicien essai 0539 (H/F)', 'Missions d''essai') returning id into v_offre;
  begin
    update public.hr_job_offers set status = 'publiee', published_at = now() where id = v_offre;
    v_ok := true;
  exception when others then v_ok := false;
  end;
  if v_ok then raise exception '1. la RH publie une offre sans la direction'; end if;
  begin
    perform public.hr_offre_publier(v_offre);
    v_ok := true;
  exception when others then v_ok := false;
  end;
  if v_ok then raise exception '1. hr_offre_publier accepté sans le droit « Décider »'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.hr_offre_publier(v_offre);
  execute 'reset role';
  if (select status from public.hr_job_offers where id = v_offre) <> 'publiee' then raise exception '1. offre non publiée par la direction'; end if;

  -- 2. Page publique : l'offre se lit, une candidature avec CV se dépose, la troisième de la même adresse est refusée
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  v_res := public.public_recrutement();
  if not exists (select 1 from jsonb_array_elements(v_res) s, jsonb_array_elements(s->'offres') o where o->>'id' = v_offre::text) then
    raise exception '2. offre publiée absente de la page publique';
  end if;
  perform public.public_postuler(c, v_offre, jsonb_build_object('prenom', 'Essai', 'nom', 'CANDIDAT0539', 'email', 'candidat-0539@invalid.test', 'vivier', true),
    jsonb_build_object('name', 'cv.pdf', 'mime', 'application/pdf', 'base64', encode('%PDF-1.4 essai'::bytea, 'base64')));
  begin
    perform public.public_postuler(c, v_offre, jsonb_build_object('prenom', 'Essai', 'nom', 'Faux', 'email', 'faux-0539@invalid.test'),
      jsonb_build_object('name', 'cv.pdf', 'mime', 'application/pdf', 'base64', encode('PAS UN PDF'::bytea, 'base64')));
    v_ok := true;
  exception when others then v_ok := false;
  end;
  if v_ok then raise exception '2. faux PDF accepté'; end if;
  perform public.public_postuler(c, null, jsonb_build_object('prenom', 'Essai', 'nom', 'CANDIDAT0539', 'email', 'candidat-0539@invalid.test'), null);
  begin
    perform public.public_postuler(c, null, jsonb_build_object('prenom', 'Essai', 'nom', 'CANDIDAT0539', 'email', 'candidat-0539@invalid.test'), null);
    v_ok := true;
  exception when others then v_ok := false;
  end;
  if v_ok then raise exception '2. troisième candidature de la même adresse acceptée'; end if;
  begin
    select count(*) into v_n from public.hr_applications;
    v_ok := true;
  exception when others then v_ok := false;
  end;
  if v_ok then raise exception '2. un visiteur sans compte lit les candidatures'; end if;
  execute 'reset role';
  select a.id into v_app from public.hr_applications a where a.offer_id = v_offre and a.last_name = 'CANDIDAT0539';
  if v_app is null then raise exception '2. candidature non enregistrée'; end if;
  if (select content_sha256 from public.hr_application_files where application_id = v_app) <> encode(extensions.digest('%PDF-1.4 essai'::bytea, 'sha256'), 'hex') then
    raise exception '2. empreinte du CV non calculée par la base';
  end if;
  if not (select talent_pool and talent_pool_at is not null from public.hr_applications where id = v_app) then
    raise exception '2. accord pour le vivier non gardé';
  end if;

  -- 3. Un compte sans droit ne lit ni les candidatures ni les offres
  perform set_config('request.jwt.claims', json_build_object('sub', x, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.hr_applications where id = v_app;
  if v_n <> 0 then raise exception '3. un compte en lecture seule lit une candidature'; end if;
  select count(*) into v_n from public.hr_job_offers where id = v_offre;
  if v_n <> 0 then raise exception '3. un compte en lecture seule lit une offre'; end if;
  execute 'reset role';

  -- 4. Proposition : faite par la RH, décidée par la direction, envoyée, promesse non retirable, acceptée
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  v_res := public.hr_candidature_fichier((select id from public.hr_application_files where application_id = v_app));
  if v_res->>'name' <> 'cv.pdf' then raise exception '4. la RH ne lit pas le CV'; end if;
  insert into public.hr_hiring_proposals (application_id, form, job_title, start_on, salary, reply_by)
  values (v_app, 'promesse', 'Technicien essai', current_date + 30, '[essai]', current_date + 7) returning id into v_prop;
  if (select stage from public.hr_applications where id = v_app) <> 'proposition' then raise exception '4. candidature non passée en proposition'; end if;
  begin
    perform public.hr_proposition_decider(v_prop, 'valider');
    v_ok := true;
  exception when others then v_ok := false;
  end;
  if v_ok then raise exception '4. la RH valide sa propre proposition'; end if;
  begin
    update public.hr_hiring_proposals set status = 'validee' where id = v_prop;
    v_ok := true;
  exception when others then v_ok := false;
  end;
  if v_ok then raise exception '4. statut changé directement'; end if;
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.hr_proposition_decider(v_prop, 'valider');
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.hr_proposition_suivi(v_prop, 'envoyee');
  begin
    perform public.hr_proposition_suivi(v_prop, 'retiree');
    v_ok := true;
  exception when others then v_ok := false;
  end;
  if v_ok then raise exception '4. promesse unilatérale retirée pendant son délai'; end if;
  v_res := public.hr_proposition_suivi(v_prop, 'acceptee');
  execute 'reset role';
  if (v_res->>'person_id') is null or (v_res->>'employment_id') is null then raise exception '4. fiche ou contrat non créé'; end if;
  if not exists (select 1 from public.hr_people p where p.id = (v_res->>'person_id')::uuid and p.last_name = 'CANDIDAT0539' and p.personal_email = 'candidat-0539@invalid.test') then
    raise exception '4. fiche du personnel sans les coordonnées de la candidature';
  end if;
  if (select stage from public.hr_applications where id = v_app) <> 'embauche' then raise exception '4. candidature non passée en embauche'; end if;

  -- 5. Archivage : offre pourvue, les candidatures non retenues partent en archive ; la RH ne les lit plus, la direction oui
  select a.id into v_app2 from public.hr_applications a where a.offer_id is null and a.last_name = 'CANDIDAT0539';
  insert into public.hr_applications (company_id, offer_id, first_name, last_name, phone) values (c, v_offre, 'Essai', 'REFUS0539', '0600000000')
  returning id into v_app2;
  update public.hr_job_offers set status = 'pourvue' where id = v_offre;
  perform public.hr_candidatures_archiver();
  if (select archived_at from public.hr_applications where id = v_app2) is null then raise exception '5. candidature non retenue non archivée'; end if;
  if (select archived_at from public.hr_applications where id = v_app) is null then raise exception '5. candidature embauchée non archivée'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', r, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.hr_applications where id = v_app2;
  execute 'reset role';
  if v_n <> 0 then raise exception '5. la RH lit une candidature archivée'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', d, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into v_n from public.hr_applications where id = v_app2;
  execute 'reset role';
  if v_n <> 1 then raise exception '5. la direction ne lit pas une candidature archivée'; end if;

  -- 6. Purge : 5 ans après le poste pourvu, pas avant
  select * into v_regle from public.rgpd_purge_regles where company_id = c and cle = 'candidatures';
  if v_regle.id is null or v_regle.delai_mois <> 60 then raise exception '6. règle de purge « candidatures » absente ou mal réglée'; end if;
  if v_app2 = any (app.rgpd_purge_candidats(v_regle)) then raise exception '6. candidature proposée à la purge avant 5 ans'; end if;
  update public.hr_job_offers set closed_at = now() - interval '61 months' where id = v_offre;
  if not (v_app2 = any (app.rgpd_purge_candidats(v_regle))) then raise exception '6. candidature archivée depuis plus de 5 ans non proposée'; end if;
end $$;
rollback;
