-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (annuaire_0533) : ne pas modifier à la main.
-- Essai du retour arrière en transaction annulée : photographie, 0533_annuaire_fonction_du_compte.sql, retour arrière,
-- comparaison. Se termine TOUJOURS par l'erreur volontaire « RÉSULTAT DE L'ESSAI DU RETOUR ARRIÈRE » : tout est annulé.
select set_config('lock_timeout', '5s', true), set_config('statement_timeout', '300s', true);

create temp view etat_essai as
  select 'règle' as kind, schemaname || '.' || tablename || '.' || policyname as name,
         md5(concat_ws('|', permissive, roles::text, cmd, qual, with_check)) as v
  from pg_policies where schemaname in ('public', 'storage')
  union all
  select 'fonction', p.oid::regprocedure::text,
         md5(concat_ws('|', pg_get_functiondef(p.oid), p.prosecdef::text, p.proconfig::text,
             (select string_agg(a.grantee::regrole::text || ':' || a.privilege_type, ',' order by a.grantee::regrole::text, a.privilege_type)
              from aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a)))
  from pg_proc p where p.pronamespace in ('public'::regnamespace, 'app'::regnamespace) and p.prokind in ('f', 'p')
  union all
  select 'droits table', c.oid::regclass::text,
         md5(coalesce((select string_agg(a.grantee::regrole::text || ':' || a.privilege_type || ':' || a.is_grantable::text, ','
                               order by a.grantee::regrole::text, a.privilege_type)
                       from aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a), '') || c.relrowsecurity::text)
  from pg_class c where c.relnamespace in ('public'::regnamespace, 'app'::regnamespace) and c.relkind in ('r', 'v', 'm', 'p')
  union all
  select 'vue', c.oid::regclass::text, md5(pg_get_viewdef(c.oid) || coalesce(c.reloptions::text, ''))
  from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'
  union all
  select 'colonne', table_schema || '.' || table_name || '.' || column_name, md5(data_type || is_nullable || coalesce(column_default, ''))
  from information_schema.columns where table_schema in ('public', 'app')
  union all
  select 'contrainte', conrelid::regclass::text || '.' || conname, md5(pg_get_constraintdef(oid))
  from pg_constraint where connamespace in ('public'::regnamespace, 'app'::regnamespace)
  union all
  select 'index', indexrelid::regclass::text, md5(pg_get_indexdef(indexrelid))
  from pg_index where indrelid in (select oid from pg_class where relnamespace in ('public'::regnamespace, 'app'::regnamespace))
  union all
  select 'déclencheur', tgrelid::regclass::text || '.' || tgname, md5(tgfoid::regprocedure::text || tgenabled::text)
  from pg_trigger where not tgisinternal
    and tgrelid in (select oid from pg_class where relnamespace in ('public'::regnamespace, 'app'::regnamespace))
  union all
  select 'migrations', 'public.schema_migrations', md5(coalesce(string_agg(version, ',' order by version), ''))
  from public.schema_migrations
  union all
  select 'données', 'organization_settings', md5(coalesce(string_agg(t::text, ',' order by t.id), '')) from public.organization_settings t
  union all
  select 'données', 'profiles', md5(coalesce(string_agg(t::text, ',' order by t.id), '')) from public.profiles t
  union all
  select 'données', 'org_modules', md5(coalesce(string_agg(t::text, ',' order by t.key), '')) from public.org_modules t
  union all
  select 'données', 'company_members', md5(coalesce(string_agg(t::text, ',' order by t.id), '')) from public.company_members t
  union all
  select 'données', 'company_member_roles', md5(coalesce(string_agg(t::text, ',' order by t.id), '')) from public.company_member_roles t;
create temp table etat_essai_avant as select * from etat_essai;

-- ===== supabase/migrations/0533_annuaire_fonction_du_compte.sql =====
-- 0533 (03/12) : annuaire du personnel, emploi affiché. Sans contrat saisi, l'emploi venait vide (« Emploi non renseigné »)
-- alors que la fonction est déjà saisie sur le compte (Paramètres › Utilisateurs). L'emploi du contrat reste prioritaire ;
-- à défaut, la fonction du compte relié à la fiche. Aucune double saisie, aucune colonne nouvelle, droits inchangés
-- (fonction en définisseur, filtrée par « Voir le personnel », comme en 0530).
create or replace function app.hr_annuaire_lignes()
returns table (id uuid, company_id uuid, first_name text, last_name text, usage_name text, work_phone text,
               work_email text, photo_url text, job_title text, contract_type text, start_on date, end_on date,
               team_id uuid, team text, establishment text, statut text)
language sql stable security definer set search_path = '' as $f$
  select p.id, p.company_id, p.first_name, p.last_name, p.usage_name, p.work_phone, p.work_email, p.photo_url,
         coalesce(nullif(btrim(e.job_title), ''), nullif(btrim(pr.fonction), '')), e.contract_type, e.start_on, e.end_on, t.id, t.name, ce.name,
         case
           when e.id is null then 'sans_contrat'
           when e.start_on > current_date then 'a_venir'
           when e.end_on is not null and e.end_on < current_date then 'termine'
           else 'actif'
         end
    from public.hr_people p
    left join lateral (
      select x.id, x.job_title, x.contract_type, x.start_on, x.end_on, x.team_id, x.establishment_id
        from public.hr_employments x
       where x.person_id = p.id
       order by (x.end_on is null or x.end_on >= current_date) desc, x.start_on desc
       limit 1) e on true
    left join public.hr_teams t on t.id = e.team_id
    left join public.company_establishments ce on ce.id = e.establishment_id
    left join public.profiles pr on pr.id = p.profile_id
   where p.archived_at is null
     and p.company_id in (select app.societes_avec_droit('rh.personnel.voir'))
$f$;

-- ===== supabase/rollback/0533_annuaire_fonction_du_compte_retour.sql =====
-- Retour arrière de 0533 : l'emploi de l'annuaire vient du contrat seul (définition de 0530).
create or replace function app.hr_annuaire_lignes()
returns table (id uuid, company_id uuid, first_name text, last_name text, usage_name text, work_phone text,
               work_email text, photo_url text, job_title text, contract_type text, start_on date, end_on date,
               team_id uuid, team text, establishment text, statut text)
language sql stable security definer set search_path = '' as $f$
  select p.id, p.company_id, p.first_name, p.last_name, p.usage_name, p.work_phone, p.work_email, p.photo_url,
         e.job_title, e.contract_type, e.start_on, e.end_on, t.id, t.name, ce.name,
         case
           when e.id is null then 'sans_contrat'
           when e.start_on > current_date then 'a_venir'
           when e.end_on is not null and e.end_on < current_date then 'termine'
           else 'actif'
         end
    from public.hr_people p
    left join lateral (
      select x.id, x.job_title, x.contract_type, x.start_on, x.end_on, x.team_id, x.establishment_id
        from public.hr_employments x
       where x.person_id = p.id
       order by (x.end_on is null or x.end_on >= current_date) desc, x.start_on desc
       limit 1) e on true
    left join public.hr_teams t on t.id = e.team_id
    left join public.company_establishments ce on ce.id = e.establishment_id
   where p.archived_at is null
     and p.company_id in (select app.societes_avec_droit('rh.personnel.voir'))
$f$;

do $verif$
declare
  v_diff text[];
  v_n int;
  v_par text;
begin
  select count(*), (array_agg(coalesce(a.kind, b.kind) || ' ' || coalesce(a.name, b.name) || case
           when a.name is null then ' (en trop après retour)' when b.name is null then ' (manquant après retour)'
           else ' (différent)' end order by coalesce(a.kind, b.kind) desc, coalesce(a.name, b.name)))[1:40]
    into v_n, v_diff
  from etat_essai_avant a full join etat_essai b on a.kind = b.kind and a.name = b.name
  where a.v is distinct from b.v;
  select string_agg(k || ' ' || n, ', ') into v_par from (
    select coalesce(a.kind, b.kind) k, count(*) n
    from etat_essai_avant a full join etat_essai b on a.kind = b.kind and a.name = b.name
    where a.v is distinct from b.v group by 1) z;
  raise exception E'RÉSULTAT DE L''ESSAI DU RETOUR ARRIÈRE annuaire_0533 (tout est annulé)\n% écart(s) avec l''état d''avant (%)\n%',
    v_n, coalesce(v_par, 'aucun'), coalesce(array_to_string(v_diff, E'\n'), '');
end
$verif$;
