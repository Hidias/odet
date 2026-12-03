-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (signatures_0534) : ne pas modifier à la main.
-- APPLICATION RÉELLE sur l'instance : 0534_signatures_societe_role_par_defaut.sql. Une seule transaction : si une instruction échoue,
-- rien n'est appliqué. Retour arrière : supabase/rollback/0534_signatures_societe_role_par_defaut_retour.sql
select set_config('lock_timeout', '5s', true), set_config('statement_timeout', '300s', true);

-- ===== supabase/migrations/0534_signatures_societe_role_par_defaut.sql =====
-- 0534 (03/12) : deux défauts de sécurité relevés pendant le sprint de bascule.
-- 1. user_signatures : la création et la modification contrôlaient le compte (chacun sa signature) mais pas la société :
--    un compte pouvait enregistrer sa signature sous une société dont il n'est pas membre. Désormais l'écriture exige
--    aussi une société visible du compte (app.visible_companies). Lecture et suppression inchangées.
-- 2. handle_new_user : un compte Auth créé sans rôle (ex. depuis le tableau de bord Supabase) recevait « gestionnaire ».
--    Désormais « membre » (Sans profil de base : aucun droit tant qu'aucun profil n'est attribué). Toutes les créations
--    de l'outil (invitation, espace entreprise, comptes extérieurs) passent déjà un rôle : aucun changement pour elles.
-- 3. Bucket « media » : la règle de lecture odet_public_lire ouvrait la liste des fichiers à anon (n'importe qui avec la
--    clé publique pouvait lister media/branding/, dont la signature du dirigeant). Les fichiers d'un bucket public restent
--    servis par leur adresse publique sans cette règle (logo, publications) ; la liste est réservée aux comptes connectés
--    (l'envoi avec remplacement en a besoin). Aucun écran ne liste ce bucket.
-- Migration idempotente. Retour arrière : supabase/rollback/0534_signatures_societe_role_par_defaut_retour.sql

-- Règles d'accès (générées par scripts/securite/regles.py, build_suite('0534'))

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
           where schemaname = 'public' and tablename = any (array['user_signatures'])
             and policyname in (tablename || '_lire', tablename || '_creer', tablename || '_modifier', tablename || '_supprimer') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;


-- user_signatures
select pg_temp.regles(array['user_signatures'], null,
  $r$(profile_id = (select auth.uid()) or company_id in (select app.societes_avec_droit('rh.dossiers.gerer')) or company_id in (select app.societes_avec_droit('formation.sessions.creer')))$r$,
  $r$(profile_id = (select auth.uid()) and company_id in (select app.visible_companies()))$r$,
  $r$(profile_id = (select auth.uid()) and company_id in (select app.visible_companies()))$r$,
  $r$profile_id = (select auth.uid())$r$);


create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path to 'public' as $function$
begin
  insert into public.profiles (id, email, display_name, first_name, last_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)),
    new.raw_user_meta_data ->> 'first_name',
    new.raw_user_meta_data ->> 'last_name',
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'role'), ''), 'membre')
  )
  on conflict (id) do nothing;
  return new;
end $function$;

drop policy if exists odet_public_lire on storage.objects;
create policy odet_public_lire on storage.objects for select to authenticated
  using (bucket_id = 'media');
