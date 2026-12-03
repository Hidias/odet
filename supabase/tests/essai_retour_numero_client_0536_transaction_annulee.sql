-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (numero_client_0536) : ne pas modifier à la main.
-- Essai du retour arrière en transaction annulée : photographie, 0536_numero_client.sql, retour arrière,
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

-- ===== supabase/migrations/0536_numero_client.sql =====
-- 0536 (03/12, retour d'Anthony 11e1edc3, choix de H du QCM V99) : numéro client.
-- 1. clients.client_number : numéro client, unique par société, donné par la base au passage en client (jamais à un
--    prospect), puis figé : aucun compte ne peut l'écrire ni le changer, il reste même si la fiche est modifiée.
-- 2. clients.legacy_number : ancien numéro du logiciel précédent (Henrri chez GLD). Un prospect qui devient client
--    reprend son ancien numéro s'il est libre dans sa société, sinon il prend le suivant.
-- 3. client_number_sequences : dernier numéro donné par société (un numéro n'est jamais redonné, même après
--    suppression d'une fiche). Écrite seulement par la base ; lue avec les fiches clients.
-- 4. Reprise (choix de H, V99) : ancien numéro relu dans la note « N° Henrri : … » de la reprise du 03/12 ; un client
--    garde son ancien numéro s'il est le seul client de sa société à le porter ; les autres clients (sans ancien
--    numéro, ou numéro partagé) prennent la suite, dans l'ordre alphabétique, après le plus grand ancien numéro de
--    la société (prospects compris, pour qu'un prospect puisse reprendre le sien plus tard). Les prospects n'ont pas
--    de numéro.
-- Les déclencheurs de clients sont coupés le temps de la reprise (aucune date de modification, aucun contrôle de
-- fiche rejoué sur 1 790 fiches), puis remis.
-- Idempotente. Retour arrière : supabase/rollback/0536_numero_client_retour.sql

-- ── 1, 2. Colonnes ──
alter table public.clients add column if not exists client_number integer;
alter table public.clients add column if not exists legacy_number integer;
comment on column public.clients.client_number is
  'Numéro client, unique par société, donné par la base au passage en client puis figé (0536)';
comment on column public.clients.legacy_number is
  'Ancien numéro du logiciel précédent ; repris comme numéro client au passage en client s''il est libre (0536)';
alter table public.clients drop constraint if exists clients_client_number_check;
alter table public.clients add constraint clients_client_number_check check (client_number is null or client_number > 0);
create unique index if not exists clients_numero_unique on public.clients (company_id, client_number)
  where client_number is not null;

-- ── 3. Compteur par société ──
create table if not exists public.client_number_sequences (
  company_id uuid primary key references public.companies (id) on delete cascade,
  last_number integer not null default 0 check (last_number >= 0),
  updated_at timestamptz not null default now()
);
comment on table public.client_number_sequences is 'Dernier numéro client donné, par société ; écrit par la base seulement (0536)';
revoke all on public.client_number_sequences from public, anon;
grant select on public.client_number_sequences to authenticated;

-- ── 4. Reprise ──
alter table public.clients disable trigger user;

update public.clients c set legacy_number = (regexp_match(c.notes, 'N° Henrri : ?([0-9]+)'))[1]::int
 where c.legacy_number is null and c.notes ~ 'N° Henrri : ?[0-9]+';

-- Clients seuls de leur société à porter leur ancien numéro : ils le gardent
update public.clients c set client_number = c.legacy_number
 where c.client_number is null and c.type = 'client' and c.legacy_number > 0
   and not exists (select 1 from public.clients o where o.company_id = c.company_id and o.id <> c.id
                     and o.type = 'client' and o.legacy_number = c.legacy_number);

-- Autres clients : la suite, par ordre alphabétique, après le plus grand numéro connu de la société
with base as (
  select company_id, greatest(coalesce(max(client_number), 0), coalesce(max(legacy_number), 0)) as dernier
  from public.clients group by company_id
), a_numeroter as (
  select c.id, b.dernier + row_number() over (partition by c.company_id order by upper(c.name), c.id) as num
  from public.clients c join base b using (company_id)
  where c.type = 'client' and c.client_number is null and c.company_id is not null
)
update public.clients c set client_number = a.num from a_numeroter a where a.id = c.id;

alter table public.clients enable trigger user;

insert into public.client_number_sequences (company_id, last_number)
select company_id, greatest(coalesce(max(client_number), 0), coalesce(max(legacy_number), 0))
  from public.clients where company_id is not null group by company_id
on conflict (company_id) do update set last_number = greatest(public.client_number_sequences.last_number, excluded.last_number),
  updated_at = now();

-- ── 1. Attribution et gel par la base ──
-- Nommé « clients_numero » : passe après « client_type_statut » (ordre alphabétique des déclencheurs), qui fixe le
-- type ; le numéro suit donc le type réel de la fiche.
-- Numéro à donner (ancien numéro s'il est libre, sinon le suivant) : seule voie d'écriture du compteur.
create or replace function app.client_numero_donner(p_company uuid, p_client uuid, p_legacy integer)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_num integer;
begin
  perform pg_advisory_xact_lock(hashtext('odet_numero_client'), hashtext(p_company::text));
  if p_legacy > 0 and not exists (select 1 from public.clients c where c.company_id = p_company
       and c.client_number = p_legacy and c.id is distinct from p_client) then
    return p_legacy;
  end if;
  insert into public.client_number_sequences (company_id, last_number)
  values (p_company, (select greatest(coalesce(max(c.client_number), 0), coalesce(max(c.legacy_number), 0))
                        from public.clients c where c.company_id = p_company))
  on conflict (company_id) do nothing;
  -- Un numéro déjà pris (ancien numéro repris au-delà du compteur) est sauté
  loop
    update public.client_number_sequences s set last_number = s.last_number + 1, updated_at = now()
     where s.company_id = p_company returning s.last_number into v_num;
    exit when not exists (select 1 from public.clients c where c.company_id = p_company and c.client_number = v_num);
  end loop;
  return v_num;
end
$$;
revoke all on function app.client_numero_donner(uuid, uuid, integer) from public, anon;
-- Appelée par le déclencheur avec les droits du compte (fiche déjà client sans numéro) ; le schéma app n'est pas
-- exposé par l'API.
grant execute on function app.client_numero_donner(uuid, uuid, integer) to authenticated;

-- Déclencheur (droits de l'appelant, pour reconnaître un compte) : gel, puis attribution au passage en client.
create or replace function app.clients_numero()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.legacy_number := old.legacy_number;
    if old.client_number is not null then
      new.client_number := old.client_number;
      return new;
    end if;
  end if;
  -- Jamais écrit par un compte
  if current_user in ('authenticated', 'anon') then
    new.client_number := null;
  end if;
  if new.client_number is null and new.type = 'client' and new.company_id is not null then
    new.client_number := app.client_numero_donner(new.company_id, new.id, new.legacy_number);
  end if;
  return new;
end
$$;
drop trigger if exists clients_numero on public.clients;
create trigger clients_numero before insert or update on public.clients
  for each row execute function app.clients_numero();

-- Règles d'accès (générées par scripts/securite/regles.py, build_suite('0536'))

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
           where schemaname = 'public' and tablename = any (array['client_number_sequences'])
             and policyname in (tablename || '_lire', tablename || '_creer', tablename || '_modifier', tablename || '_supprimer') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;


-- client_number_sequences
select pg_temp.regles(array['client_number_sequences'], null,
  $r$company_id in (select app.societes_avec_droit('clients.fiches.voir'))$r$,
  null,
  null,
  null);


-- ===== supabase/rollback/0536_numero_client_retour.sql =====
-- Retour arrière de 0536 : retire l'attribution des numéros clients, le compteur et les deux colonnes. Les numéros
-- donnés sont perdus (l'ancien numéro reste dans la note « N° Henrri » des fiches de la reprise).

drop trigger if exists clients_numero on public.clients;
drop function if exists app.clients_numero();
drop function if exists app.client_numero_donner(uuid, uuid, integer);
drop table if exists public.client_number_sequences;
drop index if exists public.clients_numero_unique;
alter table public.clients drop constraint if exists clients_client_number_check;
alter table public.clients drop column if exists client_number;
alter table public.clients drop column if exists legacy_number;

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
  raise exception E'RÉSULTAT DE L''ESSAI DU RETOUR ARRIÈRE numero_client_0536 (tout est annulé)\n% écart(s) avec l''état d''avant (%)\n%',
    v_n, coalesce(v_par, 'aucun'), coalesce(array_to_string(v_diff, E'\n'), '');
end
$verif$;
