-- Essai de 0534. Rouge sans 0534 : 1. un compte membre de la seule société enregistre sa signature sous une autre
-- société (créée pour l'essai) sans refus ; 2. un compte Auth créé sans rôle reçoit « gestionnaire » ; 3. anon liste les
-- fichiers du bucket media. Tout est annulé.
begin;
set local client_min_messages = warning;
do $$
declare v_prof uuid; v_autre uuid; v_refus boolean := false; v_role text; v_uid uuid := gen_random_uuid(); v_n int;
begin
  select m.profile_id into v_prof from public.company_members m join public.profiles p on p.id = m.profile_id
   where m.is_active and p.is_active and p.role <> 'superadmin' and m.company_id = app.company_default()
   order by p.created_at limit 1;
  if v_prof is null then raise exception '0. aucun compte membre non super administrateur'; end if;
  insert into public.companies (legal_name) values ('Société essai 0534') returning id into v_autre;
  perform set_config('request.jwt.claims', json_build_object('sub', v_prof, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    insert into public.user_signatures (company_id, profile_id, image) values (v_autre, v_prof, 'data:image/png;base64,AAAA');
  exception when insufficient_privilege then v_refus := true;
  end;
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
  if not v_refus then raise exception '1. signature enregistrée sous une société dont le compte n''est pas membre'; end if;

  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (v_uid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'essai-0534@invalid.test', '{}'::jsonb, now(), now());
  select role into v_role from public.profiles where id = v_uid;
  if v_role is distinct from 'membre' then raise exception '2. compte sans rôle créé en % au lieu de membre', coalesce(v_role, 'aucun'); end if;

  execute 'set local role anon';
  select count(*) into v_n from storage.objects where bucket_id = 'media';
  execute 'reset role';
  if v_n > 0 then raise exception '3. anon voit % fichier(s) du bucket media', v_n; end if;
end $$;
rollback;
