-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (numerotation_0531) : ne pas modifier à la main.
-- Essai du retour arrière en transaction annulée : photographie, 0531_numerotation_compteur_commun.sql, retour arrière,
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

-- ===== supabase/migrations/0531_numerotation_compteur_commun.sql =====
-- 0531 (sprint S6, 30/11) : reprendre la numérotation d'Henrri sans trou ni doublon.
-- Constat (export Henrri du 29/11, 4 724 documents) : factures ET avoirs partagent UN seul compteur continu
-- (22-03-1 … 26-11-4724, aucun trou, aucun doublon), au format AA-MM-N (année sur 2 chiffres, mois, compteur).
-- L'outil avait deux compteurs séparés (factures, avoirs) et pas d'année sur 2 chiffres.
-- Règle du 17/10 : une société existante garde le format et la suite de ses numéros.
-- 1. app.billing_format : nouveau repère {AA} (année sur 2 chiffres).
-- 2. billing_settings.shared_counter : « les avoirs suivent le même compteur que les factures » (faux par défaut :
--    rien ne change pour les autres sociétés). Le format peut alors se passer du préfixe (contrôle assoupli).
-- 3. billing_issue et billing_next_number : avec le compteur commun, la série « invoice » sert aux deux, le dernier
--    numéro de reprise est celui des factures, et la recherche de secours ne dépend plus d'un préfixe absent du format.
-- billing_issue est modifié par remplacements contrôlés de sa définition en base (aucune réécriture à la main) :
-- chaque remplacement doit trouver son texte, sinon tout est annulé.
-- Retour arrière : supabase/rollback/0531_numerotation_compteur_commun_retour.sql
-- Essai : supabase/tests/numerotation_0531.sql (transaction annulée). Lot : numerotation_0531.

alter table public.billing_settings add column if not exists shared_counter boolean not null default false;
comment on column public.billing_settings.shared_counter is
  'Vrai : factures et avoirs suivent un seul compteur (série invoice), comme Henrri. Faux : deux compteurs (0531)';

-- Le préfixe dans le format servait à distinguer factures et avoirs quand ils ont chacun leur compteur (sinon deux
-- documents pourraient porter le même numéro). Avec le compteur commun, chaque numéro est unique sans préfixe.
alter table public.billing_settings drop constraint if exists billing_settings_number_format_check;
alter table public.billing_settings add constraint billing_settings_number_format_check check (
  number_format ~ '\{N[0-9]?\}' and (shared_counter or number_format ~ '\{PREFIXE\}') and char_length(number_format) <= 60);

create or replace function app.billing_format(p_format text, p_prefix text, p_day date, p_number bigint)
 returns text
 language plpgsql
 immutable
 set search_path to ''
as $function$
declare
  v text := p_format;
  m text[];
begin
  v := replace(v, '{PREFIXE}', p_prefix);
  v := replace(v, '{AAAAMMJJ}', to_char(p_day, 'YYYYMMDD'));
  v := replace(v, '{AAAA}', to_char(p_day, 'YYYY'));
  v := replace(v, '{AA}', to_char(p_day, 'YY'));
  v := replace(v, '{MM}', to_char(p_day, 'MM'));
  v := replace(v, '{JJ}', to_char(p_day, 'DD'));
  m := regexp_match(v, '\{N([0-9]?)\}');
  if m is null then
    raise exception 'Format de numéro sans compteur : %', p_format using errcode = '22023';
  end if;
  return regexp_replace(v, '\{N[0-9]?\}',
    case when m[1] = '' then p_number::text else lpad(p_number::text, greatest(m[1]::int, length(p_number::text)), '0') end);
end
$function$;

create or replace function public.billing_next_number(p_type text default 'invoice'::text)
 returns text
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_company uuid := app.billing_company();
  s public.billing_settings;
  v_prefix text;
  v_series text;
  v_last bigint;
begin
  if not (app.a_le_droit('facturation.factures.voir')) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select * into s from public.billing_settings where company_id = v_company;
  v_series := case when coalesce(s.shared_counter, false) then 'invoice' else p_type end;
  v_prefix := case when p_type = 'credit_note' then coalesce(s.credit_prefix, 'AVR') else coalesce(s.invoice_prefix, 'FACT') end;
  select q.last_number into v_last from public.billing_sequences q where q.company_id = v_company and q.series = v_series;
  if v_last is null then
    v_last := coalesce(case when v_series = 'credit_note' then s.credit_last_number_before else s.invoice_last_number_before end,
      (select max((regexp_match(i.reference, '([0-9]+)$'))[1]::bigint) from public.invoices i
        where i.issued_at is not null and i.company_id = v_company
          and (i.type = p_type or (coalesce(s.shared_counter, false) and i.type in ('invoice', 'credit_note')))
          and (position('{PREFIXE}' in coalesce(s.number_format, '{PREFIXE}')) = 0 or i.reference like v_prefix || '%'
               or (coalesce(s.shared_counter, false) and (i.reference like s.invoice_prefix || '%' or i.reference like s.credit_prefix || '%')))), 0);
  end if;
  return app.billing_format(coalesce(s.number_format, '{PREFIXE}-{AAAAMMJJ}-{N5}'), v_prefix,
                            (now() at time zone 'Europe/Paris')::date, v_last + 1);
end
$function$;

do $$
declare
  v_def text := pg_get_functiondef('public.billing_issue(uuid)'::regprocedure);
  v_new text;
  r record;
begin
  v_new := v_def;
  for r in select * from (values
    (1, '  v_bloquants text;' || chr(10) || 'begin',
        '  v_bloquants text;' || chr(10) || '  v_series text;' || chr(10) || 'begin'),
    (2, '  select * into s from public.billing_settings where company_id = v_company;' || chr(10) || '  v_prefix := ',
        '  select * into s from public.billing_settings where company_id = v_company;' || chr(10)
        || '  v_series := case when coalesce(s.shared_counter, false) then ''invoice'' else inv.type end;' || chr(10) || '  v_prefix := '),
    (3, 'where q.company_id = v_company and q.series = inv.type for update;',
        'where q.company_id = v_company and q.series = v_series for update;'),
    (4, 'values (v_company, inv.type, v_last)', 'values (v_company, v_series, v_last)'),
    (5, 'where company_id = v_company and series = inv.type;', 'where company_id = v_company and series = v_series;'),
    (6, 'case when inv.type = ''credit_note'' then s.credit_last_number_before else s.invoice_last_number_before end',
        'case when v_series = ''credit_note'' then s.credit_last_number_before else s.invoice_last_number_before end'),
    (7, 'where i.issued_at is not null and i.type = inv.type and i.company_id = v_company and i.reference like v_prefix || ''%''',
        'where i.issued_at is not null and i.company_id = v_company'
        || ' and (i.type = inv.type or (coalesce(s.shared_counter, false) and i.type in (''invoice'', ''credit_note'')))'
        || ' and (position(''{PREFIXE}'' in coalesce(s.number_format, ''{PREFIXE}'')) = 0 or i.reference like v_prefix || ''%'''
        || ' or (coalesce(s.shared_counter, false) and (i.reference like s.invoice_prefix || ''%'' or i.reference like s.credit_prefix || ''%'')))')
  ) t(n, avant, apres) loop
    if position(r.avant in v_new) = 0 then
      raise exception '0531 : remplacement % introuvable dans billing_issue', r.n;
    end if;
    v_new := replace(v_new, r.avant, r.apres);
  end loop;
  if position('q.series = inv.type' in v_new) > 0 or position('series = inv.type' in v_new) > 0 then
    raise exception '0531 : une référence à la série du document reste dans billing_issue';
  end if;
  execute v_new;
end
$$;

insert into public.schema_migrations (version) values ('0531_numerotation_compteur_commun') on conflict (version) do nothing;

-- ===== supabase/rollback/0531_numerotation_compteur_commun_retour.sql =====
-- Retour arrière de 0531 (compteur commun factures/avoirs, repère {AA}). Idempotent.
-- Refusé si le compteur commun est déjà utilisé (une série unique a servi aux avoirs) : revenir à deux compteurs
-- casserait la suite des numéros. Dans ce cas, ne pas revenir en arrière : corriger en avant.

do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public'
             and table_name = 'billing_settings' and column_name = 'shared_counter') then
    if exists (select 1 from public.billing_settings s where s.shared_counter
               and exists (select 1 from public.billing_sequences q where q.company_id = s.company_id)) then
      raise exception 'Retour de 0531 refusé : le compteur commun a déjà servi (numéros émis)';
    end if;
    update public.billing_settings set number_format = '{PREFIXE}-{AAAAMMJJ}-{N5}'
     where number_format !~ '\{PREFIXE\}' or number_format ~ '\{AA\}';
  end if;
end
$$;

create or replace function app.billing_format(p_format text, p_prefix text, p_day date, p_number bigint)
 returns text
 language plpgsql
 immutable
 set search_path to ''
as $function$
declare
  v text := p_format;
  m text[];
begin
  v := replace(v, '{PREFIXE}', p_prefix);
  v := replace(v, '{AAAAMMJJ}', to_char(p_day, 'YYYYMMDD'));
  v := replace(v, '{AAAA}', to_char(p_day, 'YYYY'));
  v := replace(v, '{MM}', to_char(p_day, 'MM'));
  v := replace(v, '{JJ}', to_char(p_day, 'DD'));
  m := regexp_match(v, '\{N([0-9]?)\}');
  if m is null then
    raise exception 'Format de numéro sans compteur : %', p_format using errcode = '22023';
  end if;
  return regexp_replace(v, '\{N[0-9]?\}',
    case when m[1] = '' then p_number::text else lpad(p_number::text, greatest(m[1]::int, length(p_number::text)), '0') end);
end
$function$;

create or replace function public.billing_next_number(p_type text default 'invoice'::text)
 returns text
 language plpgsql
 stable security definer
 set search_path to ''
as $function$
declare
  v_company uuid := app.billing_company();
  s public.billing_settings;
  v_prefix text;
  v_last bigint;
begin
  if not (app.a_le_droit('facturation.factures.voir')) then
    raise exception 'Accès refusé' using errcode = '42501';
  end if;
  select * into s from public.billing_settings where company_id = v_company;
  v_prefix := case when p_type = 'credit_note' then coalesce(s.credit_prefix, 'AVR') else coalesce(s.invoice_prefix, 'FACT') end;
  select q.last_number into v_last from public.billing_sequences q where q.company_id = v_company and q.series = p_type;
  if v_last is null then
    v_last := coalesce(case when p_type = 'credit_note' then s.credit_last_number_before else s.invoice_last_number_before end,
      (select max((regexp_match(i.reference, '([0-9]+)$'))[1]::bigint) from public.invoices i
        where i.issued_at is not null and i.type = p_type and i.company_id = v_company and i.reference like v_prefix || '%'), 0);
  end if;
  return app.billing_format(coalesce(s.number_format, '{PREFIXE}-{AAAAMMJJ}-{N5}'), v_prefix,
                            (now() at time zone 'Europe/Paris')::date, v_last + 1);
end
$function$;

do $$
declare
  v_new text := pg_get_functiondef('public.billing_issue(uuid)'::regprocedure);
  r record;
begin
  if position('v_series' in v_new) = 0 then
    return;
  end if;
  for r in select * from (values
    (1, '  v_bloquants text;' || chr(10) || '  v_series text;' || chr(10) || 'begin',
        '  v_bloquants text;' || chr(10) || 'begin'),
    (2, '  v_series := case when coalesce(s.shared_counter, false) then ''invoice'' else inv.type end;' || chr(10), ''),
    (3, 'where q.company_id = v_company and q.series = v_series for update;',
        'where q.company_id = v_company and q.series = inv.type for update;'),
    (4, 'values (v_company, v_series, v_last)', 'values (v_company, inv.type, v_last)'),
    (5, 'where company_id = v_company and series = v_series;', 'where company_id = v_company and series = inv.type;'),
    (6, 'case when v_series = ''credit_note'' then s.credit_last_number_before else s.invoice_last_number_before end',
        'case when inv.type = ''credit_note'' then s.credit_last_number_before else s.invoice_last_number_before end'),
    (7, 'where i.issued_at is not null and i.company_id = v_company'
        || ' and (i.type = inv.type or (coalesce(s.shared_counter, false) and i.type in (''invoice'', ''credit_note'')))'
        || ' and (position(''{PREFIXE}'' in coalesce(s.number_format, ''{PREFIXE}'')) = 0 or i.reference like v_prefix || ''%'''
        || ' or (coalesce(s.shared_counter, false) and (i.reference like s.invoice_prefix || ''%'' or i.reference like s.credit_prefix || ''%'')))',
        'where i.issued_at is not null and i.type = inv.type and i.company_id = v_company and i.reference like v_prefix || ''%''')
  ) t(n, avant, apres) loop
    if position(r.avant in v_new) = 0 then
      raise exception 'Retour de 0531 : remplacement % introuvable dans billing_issue', r.n;
    end if;
    v_new := replace(v_new, r.avant, r.apres);
  end loop;
  if position('v_series' in v_new) > 0 or position('shared_counter' in v_new) > 0 then
    raise exception 'Retour de 0531 : billing_issue garde une trace du compteur commun';
  end if;
  execute v_new;
end
$$;

alter table public.billing_settings drop constraint if exists billing_settings_number_format_check;
alter table public.billing_settings add constraint billing_settings_number_format_check check (
  number_format ~ '\{N[0-9]?\}' and number_format ~ '\{PREFIXE\}' and char_length(number_format) <= 60);
alter table public.billing_settings drop column if exists shared_counter;

delete from public.schema_migrations where version = '0531_numerotation_compteur_commun';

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
  raise exception E'RÉSULTAT DE L''ESSAI DU RETOUR ARRIÈRE numerotation_0531 (tout est annulé)\n% écart(s) avec l''état d''avant (%)\n%',
    v_n, coalesce(v_par, 'aucun'), coalesce(array_to_string(v_diff, E'\n'), '');
end
$verif$;
