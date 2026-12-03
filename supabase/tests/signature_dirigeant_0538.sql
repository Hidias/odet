-- Essai de 0538. Rouge sans 0538 : la colonne dirigeant_signature_base64 n'existe pas.
-- Contrôles : 1. la signature se garde en base ; 2. les trois fonctions des espaces la renvoient ; 3. un visiteur
-- anonyme ne lit pas les réglages de l'organisme. Tout est annulé.
begin;
set local client_min_messages = warning;
do $$
declare
  v_n int; v_ok boolean := false;
begin
  update public.organization_settings set dirigeant_signature_base64 = 'data:image/png;base64,iVBORw0KGgo=';
  select count(*) into v_n from public.organization_settings where dirigeant_signature_base64 like 'data:image/png%';
  if v_n < 1 then raise exception '1. signature non gardée en base'; end if;
  if pg_get_functiondef('app.org_documents(uuid)'::regprocedure) !~ '''dirigeant_signature_base64''' then raise exception '2. org_documents sans la signature'; end if;
  if pg_get_functiondef('public.ent_org()'::regprocedure) !~ '''dirigeant_signature_base64''' then raise exception '2. ent_org sans la signature'; end if;
  if pg_get_functiondef('public.client_portal_org(text,text)'::regprocedure) !~ '''dirigeant_signature_base64'', dirigeant_signature_base64' then
    raise exception '2. client_portal_org sans la signature';
  end if;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  execute 'set local role anon';
  begin
    execute 'select count(*) from public.organization_settings' into v_n;
  exception when insufficient_privilege then v_ok := true; v_n := 0;
  end;
  execute 'reset role';
  if not v_ok and v_n > 0 then raise exception '3. un visiteur anonyme lit les réglages de l''organisme'; end if;
end $$;
rollback;
