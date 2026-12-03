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
