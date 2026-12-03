-- Essai de 0536. Rouge sans 0536 : les colonnes client_number et legacy_number n'existent pas.
-- Contrôles : 1. tout client de la reprise a un numéro, aucun prospect n'en a, aucun doublon ; 2. un client seul à
-- porter son ancien numéro le garde ; 3. un prospect qui devient client reprend son ancien numéro s'il est libre ;
-- 4. sinon il prend le suivant du compteur ; 5. un compte ne peut ni écrire ni changer un numéro ; 6. un numéro
-- donné reste après modification de la fiche. Compte fictif G (gestionnaire) dans la société par défaut. Tout est annulé.
begin;
set local client_min_messages = warning;
do $$
declare
  c uuid := app.company_default();
  g uuid := gen_random_uuid();
  v_libre int; v_pris int; v_compteur int;
  p1 uuid; p2 uuid; p3 uuid;
  v_num int; v_n int;
begin
  if c is null then raise exception '0. aucune société par défaut'; end if;

  -- 1. Reprise
  select count(*) into v_n from public.clients where type = 'client' and client_number is null and company_id is not null;
  if v_n > 0 then raise exception '1. % client(s) sans numéro', v_n; end if;
  select count(*) into v_n from public.clients where type = 'prospect' and client_number is not null;
  if v_n > 0 then raise exception '1. % prospect(s) avec un numéro', v_n; end if;
  select count(*) into v_n from (select company_id, client_number from public.clients where client_number is not null
                                  group by 1, 2 having count(*) > 1) d;
  if v_n > 0 then raise exception '1. % numéro(s) en double', v_n; end if;

  -- 2. Ancien numéro propre à un seul client : gardé
  select count(*) into v_n from public.clients x
   where x.type = 'client' and x.legacy_number > 0 and x.client_number <> x.legacy_number
     and not exists (select 1 from public.clients o where o.company_id = x.company_id and o.id <> x.id
                       and o.type = 'client' and o.legacy_number = x.legacy_number);
  if v_n > 0 then raise exception '2. % client(s) ont perdu leur ancien numéro propre', v_n; end if;

  select greatest(coalesce(max(client_number), 0), coalesce(max(legacy_number), 0)) + 500 into v_libre
    from public.clients where company_id = c;
  select min(client_number) into v_pris from public.clients where company_id = c and client_number is not null;

  -- 3. Prospect avec ancien numéro libre, devenu client par la base
  insert into public.clients (name, company_id, legacy_number) values ('ESSAI 0536 UN', c, v_libre) returning id into p1;
  select client_number into v_num from public.clients where id = p1;
  if v_num is not null then raise exception '3. un prospect a reçu un numéro (%)', v_num; end if;
  perform app.devenir_client(p1);
  select client_number into v_num from public.clients where id = p1;
  if v_num is distinct from v_libre then raise exception '3. ancien numéro libre non repris (% au lieu de %)', v_num, v_libre; end if;

  -- 4. Ancien numéro déjà pris : le suivant du compteur
  select last_number into v_compteur from public.client_number_sequences where company_id = c;
  insert into public.clients (name, company_id, legacy_number) values ('ESSAI 0536 DEUX', c, v_pris) returning id into p2;
  perform app.devenir_client(p2);
  select client_number into v_num from public.clients where id = p2;
  if v_num is distinct from v_compteur + 1 then
    raise exception '4. numéro % au lieu du suivant %', v_num, v_compteur + 1;
  end if;

  -- 5, 6. Un compte (gestionnaire) ne pose ni ne change un numéro ; la fiche modifiée garde le sien
  insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
  values (g, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'essai-0536-g@invalid.test', '{}'::jsonb, now(), now());
  update public.profiles set is_active = true where id = g;
  insert into public.company_members (company_id, profile_id, role, is_default) values (c, g, 'gestionnaire', true)
  on conflict (company_id, profile_id) do update set role = excluded.role, is_default = true, is_active = true;
  perform set_config('request.jwt.claims', json_build_object('sub', g, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  insert into public.clients (name, company_id, client_number) values ('ESSAI 0536 TROIS', c, 424242) returning id into p3;
  update public.clients set client_number = 999999, name = 'ESSAI 0536 UN BIS' where id = p1;
  execute 'reset role';
  select client_number into v_num from public.clients where id = p3;
  if v_num is not null then raise exception '5. numéro posé par un compte (%)', v_num; end if;
  select client_number into v_num from public.clients where id = p1;
  if v_num is distinct from v_libre then raise exception '6. numéro changé par un compte (% au lieu de %)', v_num, v_libre; end if;
  select count(*) into v_n from public.clients where id = p1 and name = 'ESSAI 0536 UN BIS';
  if v_n <> 1 then raise exception '6. la modification de la fiche n''est pas passée'; end if;
end $$;
rollback;
