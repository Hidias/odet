-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (signature_dirigeant_0538) : ne pas modifier à la main.
-- APPLICATION RÉELLE sur l'instance : 0538_signature_dirigeant_privee.sql. Une seule transaction : si une instruction échoue,
-- rien n'est appliqué. Retour arrière : supabase/rollback/0538_signature_dirigeant_privee_retour.sql
select set_config('lock_timeout', '5s', true), set_config('statement_timeout', '300s', true);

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
