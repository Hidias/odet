-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (rh_recrutement_0539) : ne pas modifier à la main.
-- Essai du retour arrière en transaction annulée : photographie, 0539_rh_recrutement.sql, retour arrière,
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

-- ===== supabase/migrations/0539_rh_recrutement.sql =====
-- 0539 (04/12) : recrutement (chantier RH S21). Conception validée par H : odet-rh-recrutement-conception-2026-12-04.md
-- Choix de H (04/12, QCM) : tout le circuit ; page publique « Nous recrutons » servie par l'outil, liée depuis le site ;
-- la RH suit, la direction décide.
-- Circuit : offre → candidatures → entretiens → proposition d'embauche → fiche du personnel et contrat préremplis
-- (les échéances existantes suivent : DPAE, contrat à remettre, accueil sécurité). Aucun envoi automatique.
-- Sources (lues le 04/12/2026) :
--   - Code du travail L5331-2 (limite d'âge interdite), L5331-3 (allégations fausses), L5331-4 (français), L1132-1
--     (discrimination) : contrôles du texte de l'offre faits à l'écran (src/modules/rh/lib/rhRecrutement.js).
--   - service-public.gouv.fr F39588 (vérifié le 12/03/2026) : offre de contrat ou promesse unilatérale ; la promesse
--     unilatérale vaut contrat de travail, l'employeur ne peut pas se rétracter pendant le délai laissé au candidat.
--   - CNIL, référentiel « durées de conservation, gestion des ressources humaines » du 02/04/2026 (lu le 04/12/2026) :
--     candidat non retenu, base active le temps de la procédure, puis archivage intermédiaire 5 ans à compter de la date
--     où le poste a été pourvu, à des fins de preuve (Code du travail L1134-5, durée imposée) ; vivier de CV, jusqu'à
--     2 ans après le dernier contact (recommandation), puis la même archive.
-- Règles :
--   1. Droits « Suivre les recrutements » (profil RH, Super administrateur) et « Décider des recrutements » (Direction,
--      Super administrateur, et les comptes qui ont reçu l'étape direction des absences : même rôle de décision).
--   2. hr_settings : page publique ouverte ou non (fermée par défaut), candidatures spontanées, adresse pour les
--      demandes des candidats sur leurs données. hr_jobs : questions d'entretien du poste.
--   3. hr_job_offers : offre (brouillon, publiée, pourvue, fermée) ; publiée seulement par hr_offre_publier (droit
--      « Décider ») ; une offre publiée ne change de texte qu'avec ce droit ; seul un brouillon se supprime.
--   4. hr_applications : candidature (reçue, à appeler, entretien, proposition, embauche, refusée) ; dernier contact
--      tenu pour la durée de conservation ; hr_application_files : CV gardé en base (3 Mo au plus, PDF, image, Word),
--      effacé avec la candidature, jamais modifié.
--   5. hr_interviews : entretien (date, lieu, personnes, questions et notes, avis).
--   6. hr_hiring_proposals : proposition (offre de contrat ou promesse unilatérale, délai de réponse obligatoire) ;
--      statut changé seulement par les fonctions : décision de la direction, envoi noté à la main (rien n'est envoyé par
--      l'outil), réponse du candidat (acceptée : fiche du personnel et contrat brouillon créés, sans ressaisie), retrait
--      (refusé pour une promesse envoyée tant que son délai court).
--   7. public_recrutement() et public_postuler() : page publique sans compte ; deux candidatures par adresse et par
--      société en 24 h, 50 par société et par jour ; notification aux personnes qui suivent (sans mail).
--   8. Archivage intermédiaire (chaque nuit, hr_candidatures_archiver) : candidature non retenue dont la procédure est
--      close (offre pourvue ou fermée, candidature spontanée refusée), vivier passé 2 ans sans contact, embauche (données
--      reprises dans le dossier du personnel) ; une archive n'est lue que par la direction (« Décider »).
--      Purge RGPD : règle « Candidatures archivées », 60 mois après le poste pourvu (sinon après l'archivage), validée par
--      une personne comme les autres.
-- Additive. Idempotente. Retour arrière : supabase/rollback/0539_rh_recrutement_retour.sql

-- ── 1. Droits ──
insert into public.permissions (code, module, label, description, data_scope, own_scope, shows_prices,
  full_license_only, platform_only, position) values
  ('rh.recrutement.suivre', 'rh', 'Suivre les recrutements',
   'Offres d''emploi en brouillon, candidatures, entretiens, propositions d''embauche à faire valider',
   'hr_job_offers, hr_applications, hr_application_files, hr_interviews, hr_hiring_proposals', false, false, false, false, 1142),
  ('rh.recrutement.decider', 'rh', 'Décider des recrutements',
   'Publier une offre d''emploi, valider ou refuser une proposition d''embauche',
   'hr_job_offers, hr_hiring_proposals', false, false, false, false, 1144)
on conflict (code) do update set module = excluded.module, label = excluded.label,
  description = excluded.description, data_scope = excluded.data_scope, updated_at = now();
insert into public.permission_profile_rights (profile_id, right_code)
select p.id, 'rh.recrutement.suivre' from public.permission_profiles p where p.key in ('rh', 'superadmin')
on conflict do nothing;
insert into public.permission_profile_rights (profile_id, right_code)
select p.id, 'rh.recrutement.decider' from public.permission_profiles p where p.key in ('direction', 'superadmin')
on conflict do nothing;
-- Les comptes qui ont reçu l'étape direction des absences décident aussi des recrutements (même rôle de décision)
insert into public.company_member_rights (company_id, member_id, right_code, effect, reason)
select r.company_id, r.member_id, 'rh.recrutement.decider', 'grant', 'Repris de l''étape direction des absences (0539)'
from public.company_member_rights r
where r.right_code = 'rh.absences.direction' and r.effect = 'grant'
  and not exists (select 1 from public.company_member_rights x
                  where x.member_id = r.member_id and x.company_id = r.company_id and x.right_code = 'rh.recrutement.decider');

-- ── 2. Réglages et postes ──
alter table public.hr_settings add column if not exists recrutement_public boolean not null default false;
alter table public.hr_settings add column if not exists recrutement_spontane boolean not null default true;
alter table public.hr_settings add column if not exists recrutement_contact text;
alter table public.hr_settings drop constraint if exists hr_settings_recrutement_contact;
alter table public.hr_settings add constraint hr_settings_recrutement_contact
  check (recrutement_contact is null or (length(recrutement_contact) <= 200 and recrutement_contact ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'));
comment on column public.hr_settings.recrutement_public is 'Page publique « Nous recrutons » ouverte (0539)';
comment on column public.hr_settings.recrutement_spontane is 'Candidatures spontanées acceptées sur la page publique (0539)';
comment on column public.hr_settings.recrutement_contact is 'Adresse donnée aux candidats pour leurs données (0539) ; vide : adresse de la société';

alter table public.hr_jobs add column if not exists interview_questions text[] not null default '{}';
alter table public.hr_jobs drop constraint if exists hr_jobs_questions_entretien;
alter table public.hr_jobs add constraint hr_jobs_questions_entretien check (cardinality(interview_questions) <= 30);
comment on column public.hr_jobs.interview_questions is 'Questions d''entretien d''embauche du poste, reprises à chaque entretien (0539)';

-- ── 3. Offres ──
create table if not exists public.hr_job_offers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default app.company_default() references public.companies(id) on delete cascade,
  job_id uuid references public.hr_jobs(id) on delete set null,
  title text not null check (length(btrim(title)) between 3 and 150),
  contract_type text not null default 'cdi' check (contract_type in ('cdi', 'cdd', 'apprentissage', 'professionnalisation', 'stage', 'interim')),
  location text check (location is null or length(location) <= 200),
  working_time text check (working_time is null or length(working_time) <= 200),
  salary text check (salary is null or length(salary) <= 200),
  missions text not null check (length(btrim(missions)) between 1 and 5000),
  profile text check (profile is null or length(profile) <= 5000),
  conditions text check (conditions is null or length(conditions) <= 3000),
  start_on date,
  status text not null default 'brouillon' check (status in ('brouillon', 'publiee', 'pourvue', 'fermee')),
  published_at timestamptz,
  published_by uuid references public.profiles(id) on delete set null,
  closed_at timestamptz,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hr_job_offers_publiee check (status <> 'publiee' or published_at is not null)
);
create index if not exists hr_job_offers_company_idx on public.hr_job_offers (company_id, status);
comment on table public.hr_job_offers is 'Offres d''emploi (0539) : publiées sur la page « Nous recrutons » par la direction';

-- Publication par hr_offre_publier seulement ; texte d'une offre publiée changé avec « Décider » ; brouillon seul supprimé
create or replace function app.hr_offre_garde()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fonction boolean := coalesce(current_setting('app.recrutement_fonction', true), '') = '1';
  v_decide boolean;
begin
  if tg_op = 'DELETE' then
    if old.status <> 'brouillon' and not v_fonction then
      raise exception 'Seule une offre en brouillon se supprime : fermez-la' using errcode = '22023';
    end if;
    return old;
  end if;
  new.updated_at := now();
  if v_fonction or auth.uid() is null then return new; end if;
  v_decide := new.company_id in (select app.societes_avec_droit('rh.recrutement.decider'));
  if tg_op = 'INSERT' then
    if new.status <> 'brouillon' then raise exception 'Une offre naît en brouillon' using errcode = '22023'; end if;
    new.published_at := null; new.published_by := null; new.closed_at := null;
    return new;
  end if;
  if new.status = 'publiee' and old.status <> 'publiee' then
    raise exception 'Publication par la direction seulement (bouton « Publier »)' using errcode = '42501';
  end if;
  if new.published_at is distinct from old.published_at or new.published_by is distinct from old.published_by then
    raise exception 'Date de publication tenue par l''outil' using errcode = '22023';
  end if;
  if old.status = 'publiee' and not v_decide
     and (new.title, new.contract_type, new.location, new.working_time, new.salary, new.missions, new.profile, new.conditions, new.start_on, new.job_id)
         is distinct from
         (old.title, old.contract_type, old.location, old.working_time, old.salary, old.missions, old.profile, old.conditions, old.start_on, old.job_id) then
    raise exception 'Offre publiée : modification par la direction seulement' using errcode = '42501';
  end if;
  if new.status in ('pourvue', 'fermee') and old.status not in ('pourvue', 'fermee') then new.closed_at := now(); end if;
  if new.status = 'brouillon' and old.status <> 'brouillon' then new.closed_at := null; end if;
  if new.status = 'brouillon' and old.status = 'publiee' then
    raise exception 'Une offre publiée se ferme, elle ne repasse pas en brouillon' using errcode = '22023';
  end if;
  return new;
end
$$;
revoke all on function app.hr_offre_garde() from public, anon, authenticated;
drop trigger if exists hr_job_offers_garde on public.hr_job_offers;
create trigger hr_job_offers_garde before insert or update or delete on public.hr_job_offers
  for each row execute function app.hr_offre_garde();

-- ── 4. Candidatures ──
create table if not exists public.hr_applications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default app.company_default() references public.companies(id) on delete cascade,
  offer_id uuid references public.hr_job_offers(id) on delete set null,
  first_name text not null check (length(btrim(first_name)) between 1 and 80),
  last_name text not null check (length(btrim(last_name)) between 1 and 80),
  email text check (email is null or (length(email) <= 200 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  phone text check (phone is null or length(phone) <= 40),
  message text check (message is null or length(message) <= 3000),
  talent_pool boolean not null default false,
  talent_pool_at timestamptz,
  source text not null default 'saisie' check (source in ('formulaire', 'saisie')),
  stage text not null default 'recue' check (stage in ('recue', 'a_appeler', 'entretien', 'proposition', 'embauche', 'refusee')),
  stage_changed_at timestamptz not null default now(),
  last_contact_at timestamptz not null default now(),
  refusal_note text check (refusal_note is null or length(refusal_note) <= 1000),
  notes text check (notes is null or length(notes) <= 5000),
  person_id uuid references public.hr_people(id) on delete set null,
  archived_at timestamptz,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hr_applications_contact check (nullif(btrim(coalesce(email, '')), '') is not null or nullif(btrim(coalesce(phone, '')), '') is not null),
  constraint hr_applications_vivier check (talent_pool = (talent_pool_at is not null))
);
create index if not exists hr_applications_company_idx on public.hr_applications (company_id, stage);
create index if not exists hr_applications_offer_idx on public.hr_applications (offer_id);
comment on table public.hr_applications is 'Candidatures (0539) : archivées à la fin de la procédure (accès restreint à la direction), effacées 5 ans après le poste pourvu (référentiel CNIL du 02/04/2026, L1134-5)';
comment on column public.hr_applications.archived_at is 'Archivage intermédiaire (0539) : posé par hr_candidatures_archiver, lu seulement avec « Décider des recrutements »';
drop trigger if exists hr_applications_societe on public.hr_applications;
create trigger hr_applications_societe before insert or update of offer_id on public.hr_applications
  for each row execute function app.societe_du_parent('hr_job_offers', 'offer_id');

-- Étapes : « embauche » et « proposition » posées par les fonctions ; date de l'étape et dernier contact tenus
create or replace function app.hr_candidature_garde()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fonction boolean := coalesce(current_setting('app.recrutement_fonction', true), '') = '1';
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if not v_fonction and auth.uid() is not null then
      if new.stage in ('proposition', 'embauche') then raise exception 'Une candidature naît « reçue »' using errcode = '22023'; end if;
      new.source := 'saisie';
      new.person_id := null;
      new.archived_at := null;
    end if;
    new.talent_pool_at := case when new.talent_pool then coalesce(new.talent_pool_at, now()) end;
    return new;
  end if;
  if new.stage is distinct from old.stage then
    if not v_fonction and auth.uid() is not null and (new.stage = 'embauche' or old.stage = 'embauche') then
      raise exception 'L''embauche se note par la réponse à la proposition' using errcode = '22023';
    end if;
    new.stage_changed_at := now();
    new.last_contact_at := now();
  end if;
  if not v_fonction and auth.uid() is not null then
    new.person_id := old.person_id;
    new.source := old.source;
    new.archived_at := old.archived_at;
    if old.archived_at is not null then
      raise exception 'Candidature archivée : elle ne se modifie plus' using errcode = '22023';
    end if;
  end if;
  new.talent_pool_at := case when new.talent_pool then coalesce(old.talent_pool_at, new.talent_pool_at, now()) end;
  return new;
end
$$;
revoke all on function app.hr_candidature_garde() from public, anon, authenticated;
drop trigger if exists hr_applications_garde on public.hr_applications;
create trigger hr_applications_garde before insert or update on public.hr_applications
  for each row execute function app.hr_candidature_garde();

create table if not exists public.hr_application_files (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default app.company_default() references public.companies(id) on delete cascade,
  application_id uuid not null references public.hr_applications(id) on delete cascade,
  file_name text not null check (length(btrim(file_name)) between 1 and 200),
  mime_type text not null check (mime_type in ('application/pdf', 'image/jpeg', 'image/png',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document')),
  size_bytes int not null check (size_bytes between 1 and 3145728),
  content bytea not null,
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  constraint hr_application_files_taille check (octet_length(content) = size_bytes)
);
create index if not exists hr_application_files_app_idx on public.hr_application_files (application_id);
comment on table public.hr_application_files is 'CV et pièces des candidatures (0539), gardés en base et effacés avec la candidature';
drop trigger if exists hr_application_files_societe on public.hr_application_files;
create trigger hr_application_files_societe before insert on public.hr_application_files
  for each row execute function app.societe_du_parent('hr_applications', 'application_id');

-- Contenu contrôlé à l'entrée (type déclaré = premiers octets), empreinte calculée par la base
create or replace function app.hr_fichier_candidature()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_debut bytea := substring(new.content from 1 for 4);
begin
  if not ((new.mime_type = 'application/pdf' and v_debut = '\x25504446'::bytea)
       or (new.mime_type = 'image/png' and v_debut = '\x89504e47'::bytea)
       or (new.mime_type = 'image/jpeg' and substring(new.content from 1 for 3) = '\xffd8ff'::bytea)
       or (new.mime_type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' and v_debut = '\x504b0304'::bytea)) then
    raise exception 'Fichier refusé : PDF, image JPEG ou PNG, ou document Word seulement' using errcode = '22023';
  end if;
  new.size_bytes := octet_length(new.content);
  new.content_sha256 := encode(extensions.digest(new.content, 'sha256'), 'hex');
  return new;
end
$$;
revoke all on function app.hr_fichier_candidature() from public, anon, authenticated;
drop trigger if exists hr_application_files_controle on public.hr_application_files;
create trigger hr_application_files_controle before insert on public.hr_application_files
  for each row execute function app.hr_fichier_candidature();

-- Fichier lu par qui voit la candidature (règles de la table appliquées : fonction de l'appelant)
create or replace function public.hr_candidature_fichier(p_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object('name', f.file_name, 'mime', f.mime_type, 'base64', encode(f.content, 'base64'))
  from public.hr_application_files f where f.id = p_id
$$;
revoke all on function public.hr_candidature_fichier(uuid) from public, anon;
grant execute on function public.hr_candidature_fichier(uuid) to authenticated;

-- CV déposé par qui suit (règles de la table appliquées : fonction de l'appelant), contenu envoyé en base64
create or replace function public.hr_candidature_deposer_cv(p_application uuid, p_name text, p_mime text, p_base64 text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_contenu bytea;
  v_id uuid;
begin
  begin
    v_contenu := decode(coalesce(p_base64, ''), 'base64');
  exception when others then
    raise exception 'Fichier illisible' using errcode = '22023';
  end;
  if octet_length(v_contenu) = 0 then raise exception 'Fichier vide' using errcode = '22023'; end if;
  if octet_length(v_contenu) > 3145728 then raise exception 'Fichier trop lourd : 3 Mo au plus' using errcode = '22023'; end if;
  insert into public.hr_application_files (application_id, file_name, mime_type, size_bytes, content, content_sha256)
  values (p_application, left(coalesce(nullif(btrim(p_name), ''), 'cv'), 200), p_mime, octet_length(v_contenu), v_contenu, repeat('0', 64))
  returning id into v_id;
  return v_id;
end
$$;
revoke all on function public.hr_candidature_deposer_cv(uuid, text, text, text) from public, anon;
grant execute on function public.hr_candidature_deposer_cv(uuid, text, text, text) to authenticated;

-- ── 5. Entretiens ──
create table if not exists public.hr_interviews (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default app.company_default() references public.companies(id) on delete cascade,
  application_id uuid not null references public.hr_applications(id) on delete cascade,
  planned_at timestamptz,
  place text check (place is null or length(place) <= 200),
  interviewers text check (interviewers is null or length(interviewers) <= 300),
  -- [{ "q": "question", "note": "réponse notée" }]
  questions jsonb not null default '[]'::jsonb check (jsonb_typeof(questions) = 'array' and jsonb_array_length(questions) <= 40),
  notes text check (notes is null or length(notes) <= 5000),
  opinion text check (opinion is null or opinion in ('favorable', 'reserve', 'defavorable')),
  done_at timestamptz,
  created_by uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists hr_interviews_app_idx on public.hr_interviews (application_id);
comment on table public.hr_interviews is 'Entretiens d''embauche (0539)';
drop trigger if exists hr_interviews_societe on public.hr_interviews;
create trigger hr_interviews_societe before insert or update of application_id on public.hr_interviews
  for each row execute function app.societe_du_parent('hr_applications', 'application_id');

create or replace function app.hr_entretien_contact()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();
  update public.hr_applications set last_contact_at = now() where id = new.application_id and last_contact_at < now();
  return new;
end
$$;
revoke all on function app.hr_entretien_contact() from public, anon, authenticated;
drop trigger if exists hr_interviews_contact on public.hr_interviews;
create trigger hr_interviews_contact before insert or update on public.hr_interviews
  for each row execute function app.hr_entretien_contact();

-- ── 6. Propositions d'embauche ──
create table if not exists public.hr_hiring_proposals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default app.company_default() references public.companies(id) on delete cascade,
  application_id uuid not null references public.hr_applications(id) on delete cascade,
  form text not null default 'offre' check (form in ('offre', 'promesse')),
  contract_type text not null default 'cdi' check (contract_type in ('cdi', 'cdd', 'apprentissage', 'professionnalisation', 'stage', 'interim')),
  job_id uuid references public.hr_jobs(id) on delete set null,
  job_title text not null check (length(btrim(job_title)) between 1 and 150),
  start_on date not null,
  end_on date,
  weekly_hours numeric check (weekly_hours is null or (weekly_hours > 0 and weekly_hours <= 60)),
  salary text not null check (length(btrim(salary)) between 1 and 200),
  work_place text check (work_place is null or length(work_place) <= 300),
  trial_period text check (trial_period is null or length(trial_period) <= 200),
  reply_by date not null,
  status text not null default 'a_valider' check (status in ('a_valider', 'validee', 'refusee_direction', 'envoyee', 'acceptee', 'declinee', 'retiree')),
  proposed_by uuid default auth.uid() references public.profiles(id) on delete set null,
  decided_by uuid references public.profiles(id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or length(decision_note) <= 1000),
  sent_on date,
  answered_on date,
  person_id uuid references public.hr_people(id) on delete set null,
  employment_id uuid references public.hr_employments(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint hr_hiring_proposals_dates check ((end_on is null or end_on >= start_on) and (contract_type <> 'cdd' or end_on is not null))
);
create index if not exists hr_hiring_proposals_app_idx on public.hr_hiring_proposals (application_id);
create unique index if not exists hr_hiring_proposals_une_en_cours on public.hr_hiring_proposals (application_id)
  where status in ('a_valider', 'validee', 'envoyee');
comment on table public.hr_hiring_proposals is 'Propositions d''embauche (0539) : offre de contrat ou promesse unilatérale ; statut changé par les fonctions';
drop trigger if exists hr_hiring_proposals_societe on public.hr_hiring_proposals;
create trigger hr_hiring_proposals_societe before insert or update of application_id on public.hr_hiring_proposals
  for each row execute function app.societe_du_parent('hr_applications', 'application_id');

-- Statut et traces tenus par les fonctions ; contenu modifiable tant que la proposition attend la direction
create or replace function app.hr_proposition_garde()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fonction boolean := coalesce(current_setting('app.recrutement_fonction', true), '') = '1';
begin
  if tg_op = 'DELETE' then
    if old.status in ('validee', 'envoyee') and not v_fonction then
      raise exception 'Une proposition validée ou envoyée ne se supprime pas : retirez-la' using errcode = '22023';
    end if;
    return old;
  end if;
  new.updated_at := now();
  if v_fonction or auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    if new.status <> 'a_valider' then raise exception 'Une proposition naît « à valider »' using errcode = '22023'; end if;
    if new.reply_by < (now() at time zone 'Europe/Paris')::date then
      raise exception 'Le délai de réponse est déjà passé' using errcode = '22023';
    end if;
    new.proposed_by := auth.uid();
    new.decided_by := null; new.decided_at := null; new.sent_on := null; new.answered_on := null;
    new.person_id := null; new.employment_id := null;
    perform set_config('app.recrutement_fonction', '1', true);
    update public.hr_applications set stage = 'proposition' where id = new.application_id and stage <> 'proposition';
    perform set_config('app.recrutement_fonction', '', true);
    return new;
  end if;
  if (new.status, new.proposed_by, new.decided_by, new.decided_at, new.sent_on, new.answered_on, new.person_id, new.employment_id, new.application_id)
     is distinct from
     (old.status, old.proposed_by, old.decided_by, old.decided_at, old.sent_on, old.answered_on, old.person_id, old.employment_id, old.application_id) then
    raise exception 'Statut de la proposition changé par les boutons seulement' using errcode = '22023';
  end if;
  if old.status <> 'a_valider' then
    raise exception 'Proposition déjà décidée : retirez-la et faites-en une nouvelle' using errcode = '22023';
  end if;
  return new;
end
$$;
revoke all on function app.hr_proposition_garde() from public, anon, authenticated;
drop trigger if exists hr_hiring_proposals_garde on public.hr_hiring_proposals;
create trigger hr_hiring_proposals_garde before insert or update or delete on public.hr_hiring_proposals
  for each row execute function app.hr_proposition_garde();

-- Publication d'une offre (direction)
create or replace function public.hr_offre_publier(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.hr_job_offers;
begin
  select * into o from public.hr_job_offers where id = p_id for update;
  if o.id is null then raise exception 'Offre introuvable' using errcode = 'P0002'; end if;
  if not (o.company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) then
    raise exception 'Droit « Décider des recrutements » requis' using errcode = '42501';
  end if;
  if o.status = 'publiee' then return; end if;
  if o.status not in ('brouillon', 'fermee') then raise exception 'Offre pourvue : faites-en une nouvelle' using errcode = '22023'; end if;
  perform set_config('app.recrutement_fonction', '1', true);
  update public.hr_job_offers set status = 'publiee', published_at = now(), published_by = auth.uid(), closed_at = null where id = p_id;
  perform set_config('app.recrutement_fonction', '', true);
end
$$;
revoke all on function public.hr_offre_publier(uuid) from public, anon;
grant execute on function public.hr_offre_publier(uuid) to authenticated;

-- Décision de la direction sur une proposition
create or replace function public.hr_proposition_decider(p_id uuid, p_decision text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.hr_hiring_proposals;
begin
  select * into p from public.hr_hiring_proposals where id = p_id for update;
  if p.id is null then raise exception 'Proposition introuvable' using errcode = 'P0002'; end if;
  if not (p.company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) then
    raise exception 'Droit « Décider des recrutements » requis' using errcode = '42501';
  end if;
  if p.status <> 'a_valider' then raise exception 'Proposition déjà décidée' using errcode = '22023'; end if;
  if p_decision not in ('valider', 'refuser') then raise exception 'Décision inconnue' using errcode = '22023'; end if;
  if p_note is not null and length(p_note) > 1000 then raise exception 'Note trop longue' using errcode = '22023'; end if;
  perform set_config('app.recrutement_fonction', '1', true);
  update public.hr_hiring_proposals
     set status = case when p_decision = 'valider' then 'validee' else 'refusee_direction' end,
         decided_by = auth.uid(), decided_at = now(), decision_note = nullif(btrim(coalesce(p_note, '')), '')
   where id = p_id;
  perform set_config('app.recrutement_fonction', '', true);
end
$$;
revoke all on function public.hr_proposition_decider(uuid, text, text) from public, anon;
grant execute on function public.hr_proposition_decider(uuid, text, text) to authenticated;

-- Envoi noté (la proposition part hors de l'outil, par la personne), réponse du candidat, retrait
create or replace function public.hr_proposition_suivi(p_id uuid, p_action text, p_date date default null, p_note text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.hr_hiring_proposals;
  a public.hr_applications;
  v_jour date := (now() at time zone 'Europe/Paris')::date;
  v_date date := coalesce(p_date, (now() at time zone 'Europe/Paris')::date);
  v_person uuid;
  v_emploi uuid;
begin
  select * into p from public.hr_hiring_proposals where id = p_id for update;
  if p.id is null then raise exception 'Proposition introuvable' using errcode = 'P0002'; end if;
  if not (p.company_id in (select app.societes_avec_droit('rh.recrutement.suivre'))
          or p.company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) then
    raise exception 'Droit « Suivre les recrutements » requis' using errcode = '42501';
  end if;
  if v_date > v_jour then raise exception 'Date dans le futur' using errcode = '22023'; end if;
  select * into a from public.hr_applications where id = p.application_id for update;
  perform set_config('app.recrutement_fonction', '1', true);
  if p_action = 'envoyee' then
    if p.status <> 'validee' then raise exception 'Seule une proposition validée par la direction part' using errcode = '22023'; end if;
    update public.hr_hiring_proposals set status = 'envoyee', sent_on = v_date where id = p_id;
    update public.hr_applications set last_contact_at = now() where id = a.id;
  elsif p_action = 'declinee' then
    if p.status <> 'envoyee' then raise exception 'Proposition pas encore envoyée' using errcode = '22023'; end if;
    update public.hr_hiring_proposals set status = 'declinee', answered_on = v_date, decision_note = coalesce(nullif(btrim(coalesce(p_note, '')), ''), decision_note) where id = p_id;
    update public.hr_applications set stage = 'refusee', refusal_note = coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'Proposition déclinée par le candidat') where id = a.id;
  elsif p_action = 'retiree' then
    if p.status not in ('a_valider', 'validee', 'envoyee') then raise exception 'Proposition déjà close' using errcode = '22023'; end if;
    -- Promesse unilatérale envoyée : l'employeur ne peut pas se rétracter pendant le délai laissé au candidat
    if p.status = 'envoyee' and p.form = 'promesse' and v_jour <= p.reply_by then
      raise exception 'Promesse unilatérale envoyée : pas de retrait avant la fin du délai de réponse (%). Voyez avec l''expert.', to_char(p.reply_by, 'DD/MM/YYYY') using errcode = '22023';
    end if;
    update public.hr_hiring_proposals set status = 'retiree', decision_note = coalesce(nullif(btrim(coalesce(p_note, '')), ''), decision_note) where id = p_id;
    update public.hr_applications set stage = 'entretien' where id = a.id and stage = 'proposition';
  elsif p_action = 'acceptee' then
    if p.status <> 'envoyee' then raise exception 'Proposition pas encore envoyée' using errcode = '22023'; end if;
    if not (p.company_id in (select app.societes_avec_droit('rh.dossiers.gerer'))) then
      raise exception 'Droit « Tenir les dossiers du personnel » requis pour créer la fiche' using errcode = '42501';
    end if;
    -- Fiche du personnel et contrat brouillon, sans ressaisie (coordonnées de la candidature)
    v_person := a.person_id;
    if v_person is null then
      insert into public.hr_people (company_id, first_name, last_name, personal_email, personal_phone, notes)
      values (p.company_id, btrim(a.first_name), btrim(a.last_name), nullif(btrim(coalesce(a.email, '')), ''),
              nullif(btrim(coalesce(a.phone, '')), ''), 'Créée depuis le recrutement (proposition acceptée le ' || to_char(v_date, 'DD/MM/YYYY') || ')')
      returning id into v_person;
    end if;
    insert into public.hr_employments (company_id, person_id, contract_type, start_on, end_on, job_id, job_title, weekly_hours, work_places)
    values (p.company_id, v_person, p.contract_type, p.start_on, p.end_on, p.job_id, p.job_title, p.weekly_hours, p.work_place)
    returning id into v_emploi;
    update public.hr_hiring_proposals set status = 'acceptee', answered_on = v_date, person_id = v_person, employment_id = v_emploi where id = p_id;
    update public.hr_applications set stage = 'embauche', person_id = v_person where id = a.id;
  else
    raise exception 'Action inconnue' using errcode = '22023';
  end if;
  perform set_config('app.recrutement_fonction', '', true);
  return jsonb_build_object('person_id', v_person, 'employment_id', v_emploi);
end
$$;
revoke all on function public.hr_proposition_suivi(uuid, text, date, text) from public, anon;
grant execute on function public.hr_proposition_suivi(uuid, text, date, text) to authenticated;

-- ── Archivage intermédiaire (chaque nuit) ──
create or replace function public.hr_candidatures_archiver()
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  perform set_config('app.recrutement_fonction', '1', true);
  update public.hr_applications a set archived_at = now()
   where a.archived_at is null
     and a.stage <> 'proposition'
     and (a.stage = 'embauche'
          or (-- procédure close : offre pourvue ou fermée, ou candidature spontanée refusée
              (exists (select 1 from public.hr_job_offers o where o.id = a.offer_id and o.status in ('pourvue', 'fermee'))
               or (a.offer_id is null and a.stage = 'refusee'))
              -- vivier : gardé actif 2 ans après le dernier contact
              and not (a.talent_pool and a.last_contact_at >= now() - interval '24 months')));
  get diagnostics v_n = row_count;
  perform set_config('app.recrutement_fonction', '', true);
  return v_n;
end
$$;
revoke all on function public.hr_candidatures_archiver() from public, anon, authenticated;
grant execute on function public.hr_candidatures_archiver() to service_role;
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'odet_candidatures_archiver';
    perform cron.schedule('odet_candidatures_archiver', '23 2 * * *', 'select public.hr_candidatures_archiver()');
  end if;
end $$;

-- ── 7. Page publique ──
create or replace function public.public_recrutement()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'company_id', c.id,
    'nom', coalesce(nullif(btrim(c.short_name), ''), c.legal_name),
    'ville', c.city,
    'contact', coalesce(nullif(btrim(s.recrutement_contact), ''), c.email),
    'spontane', s.recrutement_spontane,
    'offres', coalesce((select jsonb_agg(jsonb_build_object(
        'id', o.id, 'titre', o.title, 'contrat', o.contract_type, 'lieu', o.location, 'temps', o.working_time,
        'remuneration', o.salary, 'missions', o.missions, 'profil', o.profile, 'conditions', o.conditions,
        'debut', o.start_on, 'publiee_le', (o.published_at at time zone 'Europe/Paris')::date) order by o.published_at desc)
      from public.hr_job_offers o where o.company_id = c.id and o.status = 'publiee'), '[]'::jsonb)
  ) order by c.position, c.legal_name), '[]'::jsonb)
  from public.companies c
  join public.hr_settings s on s.company_id = c.id
  where s.recrutement_public and coalesce(c.status, 'active') <> 'archived'
$$;
revoke all on function public.public_recrutement() from public;
grant execute on function public.public_recrutement() to anon, authenticated;

create or replace function public.public_postuler(p_company uuid, p_offre uuid, p_candidature jsonb, p_fichier jsonb default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.hr_settings;
  o public.hr_job_offers;
  v_email text := lower(nullif(btrim(coalesce(p_candidature->>'email', '')), ''));
  v_tel text := nullif(btrim(coalesce(p_candidature->>'telephone', '')), '');
  v_app uuid;
  v_profils jsonb;
  v_contenu bytea;
  v_mime text;
begin
  select * into s from public.hr_settings where company_id = p_company;
  if s.company_id is null or not s.recrutement_public then
    raise exception 'Candidatures fermées' using errcode = '42501';
  end if;
  if p_offre is not null then
    select * into o from public.hr_job_offers where id = p_offre and company_id = p_company and status = 'publiee';
    if o.id is null then raise exception 'Cette offre n''est plus ouverte' using errcode = '22023'; end if;
  elsif not s.recrutement_spontane then
    raise exception 'Candidatures spontanées fermées' using errcode = '22023';
  end if;
  if length(btrim(coalesce(p_candidature->>'prenom', ''))) not between 1 and 80
     or length(btrim(coalesce(p_candidature->>'nom', ''))) not between 1 and 80 then
    raise exception 'Prénom et nom requis' using errcode = '22023';
  end if;
  if v_email is null and v_tel is null then raise exception 'Un téléphone ou une adresse mail est requis' using errcode = '22023'; end if;
  if length(coalesce(p_candidature->>'message', '')) > 3000 then raise exception 'Message trop long' using errcode = '22023'; end if;
  if v_email is not null and (select count(*) from public.hr_applications a
      where a.company_id = p_company and lower(a.email) = v_email and a.created_at > now() - interval '24 hours') >= 2 then
    raise exception 'Votre candidature est bien arrivée : nous vous répondrons' using errcode = '22023';
  end if;
  if (select count(*) from public.hr_applications a where a.company_id = p_company and a.source = 'formulaire'
      and a.created_at > now() - interval '24 hours') >= 50 then
    raise exception 'Trop de candidatures aujourd''hui : réessayez demain' using errcode = '22023';
  end if;
  if p_fichier is not null then
    v_mime := p_fichier->>'mime';
    begin
      v_contenu := decode(coalesce(p_fichier->>'base64', ''), 'base64');
    exception when others then
      raise exception 'Fichier illisible' using errcode = '22023';
    end;
    if v_contenu is null or octet_length(v_contenu) = 0 then raise exception 'Fichier vide' using errcode = '22023'; end if;
    if octet_length(v_contenu) > 3145728 then raise exception 'Fichier trop lourd : 3 Mo au plus' using errcode = '22023'; end if;
  end if;

  perform set_config('app.recrutement_fonction', '1', true);
  insert into public.hr_applications (company_id, offer_id, first_name, last_name, email, phone, message, talent_pool, source)
  values (p_company, p_offre, btrim(p_candidature->>'prenom'), btrim(p_candidature->>'nom'), v_email, v_tel,
          nullif(btrim(coalesce(p_candidature->>'message', '')), ''), coalesce((p_candidature->>'vivier')::boolean, false), 'formulaire')
  returning id into v_app;
  if v_contenu is not null then
    insert into public.hr_application_files (company_id, application_id, file_name, mime_type, size_bytes, content, content_sha256)
    values (p_company, v_app, left(coalesce(nullif(btrim(p_fichier->>'name'), ''), 'cv'), 200), v_mime, octet_length(v_contenu), v_contenu, repeat('0', 64));
  end if;
  perform set_config('app.recrutement_fonction', '', true);

  -- Notification aux personnes qui suivent les recrutements de la société (pas de mail)
  select coalesce(jsonb_agg(distinct p.id::text), '[]'::jsonb) into v_profils
  from public.profiles p
  where p.is_active
    and exists (select 1 from public.company_members m where m.company_id = p_company and m.profile_id = p.id and m.is_active)
    and 'rh.recrutement.suivre' = any (app.rights_for(p.id, p_company));
  if jsonb_array_length(v_profils) > 0 then
    insert into public.notifications (company_id, type, title, message, link, metadata)
    values (p_company, 'recrutement', 'Nouvelle candidature',
            left(coalesce(o.title, 'Candidature spontanée'), 200), '/collaborateurs/recrutement',
            jsonb_build_object('audience', 'profils', 'profils', v_profils, 'application_id', v_app));
  end if;
  return jsonb_build_object('ok', true);
end
$$;
revoke all on function public.public_postuler(uuid, uuid, jsonb, jsonb) from public;
grant execute on function public.public_postuler(uuid, uuid, jsonb, jsonb) to anon, authenticated;

-- ── 8. Purge RGPD : règle « Candidatures » ──
alter table public.rgpd_purge_regles drop constraint if exists rgpd_purge_regles_cle_check;
alter table public.rgpd_purge_regles add constraint rgpd_purge_regles_cle_check
  check (cle in ('journal', 'prospects', 'stagiaires', 'handicap', 'candidatures'));

do $$
declare
  r record;
  v_def text;
begin
  for r in select * from (values
    ('app.rgpd_purge_regles_depart(uuid)',
     $a$'supprimer', 12, 1)
  on conflict (company_id, cle) do nothing$a$,
     $a$'supprimer', 12, 1),
    (p_company, 'candidatures', 'Candidatures archivées', 'Candidatures et CV archivés, 5 ans après le poste pourvu, sinon après l''archivage (référentiel CNIL du 02/04/2026, L1134-5)', 'supprimer', 60, 60)
  on conflict (company_id, cle) do nothing$a$),
    ('app.rgpd_purge_candidats(public.rgpd_purge_regles)',
     E'  end if;\n  return coalesce(v_ids, ''{}'');',
     E'  elsif p_regle.cle = ''candidatures'' then\n    select coalesce(array_agg(id), ''{}'') into v_ids from (\n      select a.id from public.hr_applications a\n      left join public.hr_job_offers o on o.id = a.offer_id\n      where a.company_id = p_regle.company_id and a.archived_at is not null\n        and coalesce(case when o.status = ''pourvue'' then o.closed_at end, a.archived_at) < v_limite\n        and not exists (select 1 from public.hr_hiring_proposals hp where hp.application_id = a.id and hp.status in (''a_valider'', ''validee'', ''envoyee''))\n      limit 5000) x;\n  end if;\n  return coalesce(v_ids, ''{}'');'),
    ('public.rgpd_purge_decider(uuid,text,text)',
     E'    end if;\n    v_n := cardinality(v_ids);',
     E'    elsif r.cle = ''candidatures'' then\n      delete from public.hr_applications where id = any (v_ids);\n    end if;\n    v_n := cardinality(v_ids);')
  ) t(fn, avant, apres) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    if position(r.apres in v_def) > 0 then
      continue;
    end if;
    if position(r.avant in v_def) = 0 then
      raise exception '0539 : texte introuvable dans %', r.fn;
    end if;
    execute replace(v_def, r.avant, r.apres);
  end loop;
end $$;
select app.rgpd_purge_regles_depart(c.id) from public.companies c;

-- ── Droits des tables ──
revoke all on table public.hr_job_offers, public.hr_applications, public.hr_application_files, public.hr_interviews,
  public.hr_hiring_proposals from public, anon, authenticated;
grant select, insert, update, delete on table public.hr_job_offers, public.hr_applications, public.hr_interviews,
  public.hr_hiring_proposals to authenticated;
grant select, insert, delete on table public.hr_application_files to authenticated;
grant all on table public.hr_job_offers, public.hr_applications, public.hr_application_files, public.hr_interviews,
  public.hr_hiring_proposals to service_role;

-- Règles d'accès (générées par scripts/securite/regles.py, build_suite('0539'))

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
           where schemaname = 'public' and tablename = any (array['hr_application_files', 'hr_applications', 'hr_hiring_proposals', 'hr_interviews', 'hr_job_offers'])
             and policyname in (tablename || '_lire', tablename || '_creer', tablename || '_modifier', tablename || '_supprimer') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;


-- hr_application_files
select pg_temp.regles(array['hr_application_files'], null,
  $r$((company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) and application_id in (select a.id from public.hr_applications a))$r$,
  $r$company_id in (select app.societes_avec_droit('rh.recrutement.suivre'))$r$,
  null,
  $r$((company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) and application_id in (select a.id from public.hr_applications a))$r$);

-- hr_applications
select pg_temp.regles(array['hr_applications'], null,
  $r$((company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) and (archived_at is null or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))))$r$,
  $r$(company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider')))$r$,
  $r$((company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) and archived_at is null)$r$,
  $r$((company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) and (archived_at is null or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))))$r$);

-- hr_hiring_proposals
select pg_temp.regles(array['hr_hiring_proposals'], null,
  $r$((company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) and application_id in (select a.id from public.hr_applications a))$r$,
  $r$company_id in (select app.societes_avec_droit('rh.recrutement.suivre'))$r$,
  $r$((company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) and application_id in (select a.id from public.hr_applications a))$r$,
  $r$company_id in (select app.societes_avec_droit('rh.recrutement.suivre'))$r$);

-- hr_interviews
select pg_temp.regles(array['hr_interviews'], null,
  $r$((company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) and application_id in (select a.id from public.hr_applications a))$r$,
  $r$(company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider')))$r$,
  $r$((company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) and application_id in (select a.id from public.hr_applications a))$r$,
  $r$((company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider'))) and application_id in (select a.id from public.hr_applications a))$r$);

-- hr_job_offers
select pg_temp.regles(array['hr_job_offers'], null,
  $r$(company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider')))$r$,
  $r$(company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider')))$r$,
  $r$(company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider')))$r$,
  $r$(company_id in (select app.societes_avec_droit('rh.recrutement.suivre')) or company_id in (select app.societes_avec_droit('rh.recrutement.decider')))$r$);


-- Vue groupe en lecture seule (0516) : verrou posé sur les seules nouvelles tables (app.vue_groupe_poser() poserait aussi
-- le verrou sur notification_reads et client_number_sequences, sans verrou aujourd'hui : hors de ce lot)
do $$
declare t text;
begin
  foreach t in array array['hr_job_offers', 'hr_applications', 'hr_application_files', 'hr_interviews', 'hr_hiring_proposals'] loop
    if not exists (select 1 from pg_trigger g where g.tgrelid = format('public.%I', t)::regclass and g.tgname = 'aa_vue_groupe_lecture') then
      execute format('create trigger aa_vue_groupe_lecture before insert or update or delete on public.%I for each statement execute function app.vue_groupe_lecture_seule()', t);
    end if;
  end loop;
end $$;

-- ===== supabase/rollback/0539_rh_recrutement_retour.sql =====
-- Retour arrière de 0539 (recrutement) : tables, fonctions, colonnes, droits et règle de purge retirés ; fonctions de
-- purge remises à leur texte d'avant (remplacements inverses contrôlés).

do $$
declare
  r record;
  v_def text;
begin
  for r in select * from (values
    ('app.rgpd_purge_regles_depart(uuid)',
     $a$'supprimer', 12, 1),
    (p_company, 'candidatures', 'Candidatures archivées', 'Candidatures et CV archivés, 5 ans après le poste pourvu, sinon après l''archivage (référentiel CNIL du 02/04/2026, L1134-5)', 'supprimer', 60, 60)
  on conflict (company_id, cle) do nothing$a$,
     $a$'supprimer', 12, 1)
  on conflict (company_id, cle) do nothing$a$),
    ('app.rgpd_purge_candidats(public.rgpd_purge_regles)',
     E'  elsif p_regle.cle = ''candidatures'' then\n    select coalesce(array_agg(id), ''{}'') into v_ids from (\n      select a.id from public.hr_applications a\n      left join public.hr_job_offers o on o.id = a.offer_id\n      where a.company_id = p_regle.company_id and a.archived_at is not null\n        and coalesce(case when o.status = ''pourvue'' then o.closed_at end, a.archived_at) < v_limite\n        and not exists (select 1 from public.hr_hiring_proposals hp where hp.application_id = a.id and hp.status in (''a_valider'', ''validee'', ''envoyee''))\n      limit 5000) x;\n  end if;\n  return coalesce(v_ids, ''{}'');',
     E'  end if;\n  return coalesce(v_ids, ''{}'');'),
    ('public.rgpd_purge_decider(uuid,text,text)',
     E'    elsif r.cle = ''candidatures'' then\n      delete from public.hr_applications where id = any (v_ids);\n    end if;\n    v_n := cardinality(v_ids);',
     E'    end if;\n    v_n := cardinality(v_ids);')
  ) t(fn, avant, apres) loop
    v_def := pg_get_functiondef(r.fn::regprocedure);
    if position(r.avant in v_def) > 0 then
      execute replace(v_def, r.avant, r.apres);
    end if;
  end loop;
end $$;
delete from public.rgpd_purge_passages where cle = 'candidatures';
delete from public.rgpd_purge_regles where cle = 'candidatures';
alter table public.rgpd_purge_regles drop constraint if exists rgpd_purge_regles_cle_check;
alter table public.rgpd_purge_regles add constraint rgpd_purge_regles_cle_check
  check (cle in ('journal', 'prospects', 'stagiaires', 'handicap'));

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'odet_candidatures_archiver';
  end if;
end $$;
drop function if exists public.hr_candidatures_archiver();
drop function if exists public.public_postuler(uuid, uuid, jsonb, jsonb);
drop function if exists public.public_recrutement();
drop function if exists public.hr_proposition_suivi(uuid, text, date, text);
drop function if exists public.hr_proposition_decider(uuid, text, text);
drop function if exists public.hr_offre_publier(uuid);
drop function if exists public.hr_candidature_fichier(uuid);
drop function if exists public.hr_candidature_deposer_cv(uuid, text, text, text);

drop table if exists public.hr_hiring_proposals;
drop table if exists public.hr_interviews;
drop table if exists public.hr_application_files;
drop table if exists public.hr_applications;
drop table if exists public.hr_job_offers;

drop function if exists app.hr_proposition_garde();
drop function if exists app.hr_entretien_contact();
drop function if exists app.hr_fichier_candidature();
drop function if exists app.hr_candidature_garde();
drop function if exists app.hr_offre_garde();

alter table public.hr_jobs drop constraint if exists hr_jobs_questions_entretien;
alter table public.hr_jobs drop column if exists interview_questions;
alter table public.hr_settings drop constraint if exists hr_settings_recrutement_contact;
alter table public.hr_settings drop column if exists recrutement_contact;
alter table public.hr_settings drop column if exists recrutement_spontane;
alter table public.hr_settings drop column if exists recrutement_public;

delete from public.notifications where type = 'recrutement';
delete from public.company_member_rights where right_code in ('rh.recrutement.suivre', 'rh.recrutement.decider');
delete from public.permission_profile_rights where right_code in ('rh.recrutement.suivre', 'rh.recrutement.decider');
delete from public.permissions where code in ('rh.recrutement.suivre', 'rh.recrutement.decider');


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
  raise exception E'RÉSULTAT DE L''ESSAI DU RETOUR ARRIÈRE rh_recrutement_0539 (tout est annulé)\n% écart(s) avec l''état d''avant (%)\n%',
    v_n, coalesce(v_par, 'aucun'), coalesce(array_to_string(v_diff, E'\n'), '');
end
$verif$;
