-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (signature_dirigeant_0538) : ne pas modifier à la main.
-- Essai du retour arrière en transaction annulée : photographie, 0538_signature_dirigeant_privee.sql, retour arrière,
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

-- ===== supabase/migrations/0538_signature_dirigeant_privee.sql =====
-- 0538 (03/12, choix de H du QCM V99) : la signature du dirigeant quitte l'espace public `media` (adresse devinable,
-- lisible par tout le monde) pour la base, comme le tampon : organization_settings.dirigeant_signature_base64, lue
-- seulement avec le droit « organisation.reglages.voir » et par les fonctions des espaces qui en ont besoin
-- (app.org_documents pour l'espace stagiaire et le formateur externe, ent_org pour l'espace entreprise,
-- client_portal_org pour le portail client avec son jeton), comme stamp_base64.
-- L'image elle-même n'est pas dans cette migration (dépôt public) : elle est reportée en base après application, avec
-- contrôle d'empreinte, puis l'adresse publique est vidée et le fichier retiré de `media` avec l'accord de H.
-- Les fonctions sont modifiées par remplacements contrôlés de leur définition en base : chaque remplacement doit trouver
-- son texte, sinon tout est annulé. Idempotente.
-- Retour arrière : supabase/rollback/0538_signature_dirigeant_privee_retour.sql

alter table public.organization_settings add column if not exists dirigeant_signature_base64 text;
alter table public.organization_settings drop constraint if exists organization_settings_signature_taille;
alter table public.organization_settings add constraint organization_settings_signature_taille
  check (dirigeant_signature_base64 is null or char_length(dirigeant_signature_base64) <= 700000);
comment on column public.organization_settings.dirigeant_signature_base64 is
  'Signature du dirigeant (image en data URL), gardée en base comme le tampon ; remplace l''adresse publique (0538)';

do $$
declare
  r record;
  v_def text;
begin
  for r in select * from (values
    ('app.org_documents(uuid)', '''dirigeant_signature_url'', ''logo_url''', '''dirigeant_signature_url'', ''dirigeant_signature_base64'', ''logo_url'''),
    ('public.ent_org()', '''dirigeant_signature_url'', ''logo_url''', '''dirigeant_signature_url'', ''dirigeant_signature_base64'', ''logo_url'''),
    ('public.client_portal_org(text,text)', '''dirigeant_signature_url'', dirigeant_signature_url,',
       '''dirigeant_signature_url'', dirigeant_signature_url, ''dirigeant_signature_base64'', dirigeant_signature_base64,')
  ) t(fn, avant, apres) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    if position(r.apres in v_def) > 0 then
      continue;
    end if;
    if position(r.avant in v_def) = 0 then
      raise exception '0538 : texte introuvable dans %', r.fn;
    end if;
    execute replace(v_def, r.avant, r.apres);
  end loop;
end $$;

-- ===== supabase/rollback/0538_signature_dirigeant_privee_retour.sql =====
-- Retour arrière de 0538 : fonctions remises (clé dirigeant_signature_base64 retirée), colonne retirée. La signature
-- gardée en base est perdue : la reposer par Paramètres (elle repartira dans l'espace public media).
do $$
declare
  r record;
  v_def text;
begin
  for r in select * from (values
    ('app.org_documents(uuid)', '''dirigeant_signature_url'', ''dirigeant_signature_base64'', ''logo_url''', '''dirigeant_signature_url'', ''logo_url'''),
    ('public.ent_org()', '''dirigeant_signature_url'', ''dirigeant_signature_base64'', ''logo_url''', '''dirigeant_signature_url'', ''logo_url'''),
    ('public.client_portal_org(text,text)', '''dirigeant_signature_url'', dirigeant_signature_url, ''dirigeant_signature_base64'', dirigeant_signature_base64,',
       '''dirigeant_signature_url'', dirigeant_signature_url,')
  ) t(fn, avant, apres) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    if position(r.avant in v_def) > 0 then
      execute replace(v_def, r.avant, r.apres);
    end if;
  end loop;
end $$;
alter table public.organization_settings drop constraint if exists organization_settings_signature_taille;
alter table public.organization_settings drop column if exists dirigeant_signature_base64;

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
  raise exception E'RÉSULTAT DE L''ESSAI DU RETOUR ARRIÈRE signature_dirigeant_0538 (tout est annulé)\n% écart(s) avec l''état d''avant (%)\n%',
    v_n, coalesce(v_par, 'aucun'), coalesce(array_to_string(v_diff, E'\n'), '');
end
$verif$;
