-- Essai de 0530 : les 4 vues passent en mode invocateur, en lecture seule, et montrent exactement les mêmes lignes
-- qu'avant pour un compte administrateur et pour un compte sans droit. Rouge sans 0530. Tout est annulé.
begin;
set local client_min_messages = warning;

do $$
declare
  v_cie uuid;
  v_u uuid := 'e0530000-0000-4000-8000-000000000001';
  v_z uuid := 'e0530000-0000-4000-8000-000000000002';
  c_u text; c_z text; h_cie text;
  v_vue text; v_avant int; v_apres int; v_tour int;
begin
  -- 0. Structure : mode invocateur, aucune écriture, rien pour anon, fonctions fermées à anon
  foreach v_vue in array array['itv_parts_terrain', 'itv_settings_terrain', 'itv_visit_parts_terrain', 'v_hr_annuaire'] loop
    if not exists (select 1 from pg_class where oid = format('public.%I', v_vue)::regclass
                   and 'security_invoker=true' = any(coalesce(reloptions, '{}'))) then
      raise exception '0a. % pas en mode invocateur', v_vue; end if;
    if has_table_privilege('authenticated', format('public.%I', v_vue), 'INSERT')
       or has_table_privilege('authenticated', format('public.%I', v_vue), 'UPDATE')
       or has_table_privilege('authenticated', format('public.%I', v_vue), 'DELETE') then
      raise exception '0b. % modifiable par authenticated', v_vue; end if;
    if not has_table_privilege('authenticated', format('public.%I', v_vue), 'SELECT') then
      raise exception '0c. % illisible par authenticated', v_vue; end if;
    if has_table_privilege('anon', format('public.%I', v_vue), 'SELECT') then
      raise exception '0d. % lisible par anon', v_vue; end if;
  end loop;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'app' and p.proname in ('itv_parts_terrain_lignes', 'itv_settings_terrain_lignes',
                   'itv_visit_parts_terrain_lignes', 'hr_annuaire_lignes')
               and (not p.prosecdef or coalesce(array_to_string(p.proconfig, ','), '') <> 'search_path=""'
                    or has_function_privilege('anon', p.oid, 'EXECUTE'))) then
    raise exception '0e. fonction de lecture mal fermée'; end if;
  if (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app'
        and p.proname in ('itv_parts_terrain_lignes', 'itv_settings_terrain_lignes', 'itv_visit_parts_terrain_lignes', 'hr_annuaire_lignes')) <> 4 then
    raise exception '0f. fonctions de lecture absentes'; end if;

  -- Comptes d'essai : un administrateur de la première société, un compte sans société
  select id into v_cie from public.companies order by created_at limit 1;
  insert into auth.users (id, email, aud, role) values
    (v_u, 'u-0530@exemple.invalid', 'authenticated', 'authenticated'),
    (v_z, 'z-0530@exemple.invalid', 'authenticated', 'authenticated');
  insert into public.profiles (id, email) values (v_u, 'u-0530@exemple.invalid'), (v_z, 'z-0530@exemple.invalid')
    on conflict (id) do nothing;
  update public.profiles set is_active = true where id = v_u;
  -- Une nouvelle fiche est rattachée d'office à la société par défaut (« gestionnaire ») et, sans appartenance
  -- active, garde le rôle de sa fiche : le compte z est donc désactivé (fiche inactive), il n'a plus aucun droit
  update public.profiles set is_active = false where id = v_z;
  insert into public.company_members (company_id, profile_id, role, is_default, is_active) values (v_cie, v_u, 'admin', true, true)
    on conflict (company_id, profile_id) do update set role = 'admin', is_active = true;
  c_u := json_build_object('sub', v_u, 'role', 'authenticated')::text;
  c_z := json_build_object('sub', v_z, 'role', 'authenticated')::text;
  h_cie := json_build_object('x-company-id', v_cie)::text;

  -- 1. Mêmes lignes qu'avec l'ancienne définition (calculée ici avec les droits du propriétaire, comme avant)
  for v_tour in 1..2 loop
    perform set_config('role', 'postgres', true);
    perform set_config('request.jwt.claims', case v_tour when 1 then c_u else c_z end, true);
    perform set_config('request.headers', h_cie, true);
    foreach v_vue in array array['itv_parts_terrain', 'itv_settings_terrain', 'itv_visit_parts_terrain', 'v_hr_annuaire'] loop
      perform set_config('role', 'postgres', true);
      if v_vue = 'itv_parts_terrain' then
        select count(*) into v_avant from public.itv_parts p
         where (select app.module_on('interventions'))
           and ((select app.a_le_droit('interventions.missions.voir')) or (select app.a_le_droit('interventions.referentiel.voir')));
      elsif v_vue = 'itv_settings_terrain' then
        select count(*) into v_avant from public.itv_settings s
         where (select app.module_on('interventions'))
           and ((select app.a_le_droit('interventions.missions.voir')) or (select app.a_le_droit('interventions.referentiel.voir')));
      elsif v_vue = 'itv_visit_parts_terrain' then
        select count(*) into v_avant from public.itv_visit_parts vp
         where (select app.module_on('interventions'))
           and ((select app.a_le_droit('interventions.visites.voir'))
                or (select app.a_le_droit('interventions.missions.voir')) and vp.visit_id in (select app.tech_scope_visit_ids()));
      else
        select count(*) into v_avant from public.hr_people p
         where p.archived_at is null and p.company_id in (select app.societes_avec_droit('rh.personnel.voir'));
      end if;
      perform set_config('role', 'authenticated', true);
      execute format('select count(*) from public.%I', v_vue) into v_apres;
      if v_avant <> v_apres then
        raise exception '1. % : % ligne(s) avant, % après (compte %)', v_vue, v_avant, v_apres, v_tour; end if;
      if v_tour = 2 and v_apres <> 0 then raise exception '1b. % visible sans droit', v_vue; end if;
    end loop;
  end loop;

  -- 2. Écriture par les vues refusée au compte connecté (même administrateur)
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', c_u, true);
  perform set_config('role', 'authenticated', true);
  begin
    update public.itv_settings_terrain set tva_rate = tva_rate where false;
    raise exception '2a. réglages modifiables par la vue';
  exception when insufficient_privilege or object_not_in_prerequisite_state then null;
  end;
  begin
    insert into public.itv_parts_terrain (name) values ('Pièce essai 0530');
    raise exception '2b. pièce ajoutée par la vue';
  exception when insufficient_privilege or object_not_in_prerequisite_state then null;
  end;
  begin
    delete from public.itv_visit_parts_terrain where false;
    raise exception '2c. pièce de visite supprimable par la vue';
  exception when insufficient_privilege or object_not_in_prerequisite_state then null;
  end;

  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.headers', '', true);
  raise warning 'Essai 0530 : 0 échec';
end $$;

rollback;
