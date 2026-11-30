-- Essai de 0531 : format AA-MM-N et compteur commun factures/avoirs, comme Henrri. Rouge sans 0531. Tout est annulé.
-- Émet pour de vrai, dans la transaction annulée, une facture puis un avoir d'essai et vérifie qu'ils se suivent
-- sur un seul compteur (…-4725, puis …-4726, puis prochain …-4727).
begin;
set local client_min_messages = warning;

do $$
declare
  v_cie uuid; v_src uuid; v_client uuid; v_admin uuid;
  v_f uuid := gen_random_uuid(); v_a uuid := gen_random_uuid();
  r1 jsonb; r2 jsonb; v_aa text := to_char((now() at time zone 'Europe/Paris')::date, 'YY-MM');
begin
  -- 1. Repère {AA}, anciens formats inchangés
  if app.billing_format('{AA}-{MM}-{N}', 'FACT', date '2026-12-11', 4725) <> '26-12-4725' then
    raise exception '1a. {AA}-{MM}-{N} ne donne pas 26-12-4725'; end if;
  if app.billing_format('{PREFIXE}-{AAAAMMJJ}-{N5}', 'FACT', date '2026-12-11', 7) <> 'FACT-20261211-00007' then
    raise exception '1b. ancien format modifié'; end if;
  if app.billing_format('{AAAA}/{N}', 'F', date '2026-12-11', 3) <> '2026/3' then
    raise exception '1c. {AAAA} cassé par {AA}'; end if;

  -- 2. Sans compteur commun, un format sans préfixe reste refusé
  select company_id into v_cie from public.billing_settings order by updated_at desc nulls last limit 1;
  begin
    update public.billing_settings set shared_counter = false, number_format = '{AA}-{MM}-{N}' where company_id = v_cie;
    raise exception '2a. format sans préfixe accepté sans compteur commun';
  exception when check_violation then null; end;

  -- 3. Émission réelle annulée (seulement si le compteur de la société n'est pas encore lancé)
  if exists (select 1 from public.billing_sequences where company_id = v_cie) then
    return;
  end if;
  update public.billing_settings set shared_counter = true, number_format = '{AA}-{MM}-{N}',
    invoice_last_number_before = 4724, credit_last_number_before = null where company_id = v_cie;
  select p.id into v_admin from public.profiles p where p.role = 'superadmin' order by p.created_at limit 1;
  select c.id into v_client from public.clients c
   where length(btrim(coalesce(c.siret, ''))) >= 9 and coalesce(c.client_type, 'entreprise') <> 'public'
   order by c.created_at limit 1;
  select id into v_src from public.invoices where company_id = v_cie order by created_at limit 1;
  if v_admin is null or v_client is null or v_src is null then
    return;
  end if;
  create temp table t_inv on commit drop as select * from public.invoices where id = v_src;
  update t_inv set id = v_f, reference = 'BROUILLON-E0531F', type = 'invoice', client_id = v_client,
    billing_client_id = null, session_id = null, quote_id = null, parent_invoice_id = null, issued_at = null,
    siret_motif_at = now(), siret_check_motif = 'essai 0531 annulé';
  insert into public.invoices select * from t_inv;
  insert into public.invoice_items (invoice_id, position, description_title, quantity, unit, unit_price_ht, tva_rate, total_ht)
  values (v_f, 0, 'Essai 0531', 1, 'unité', 100, 20, 100);
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
  if public.billing_next_number('credit_note') <> v_aa || '-4725' then
    raise exception '3a. prochain avoir % (attendu %-4725, même compteur)', public.billing_next_number('credit_note'), v_aa; end if;
  r1 := public.billing_issue(v_f);
  perform set_config('role', 'postgres', true);
  if r1 ->> 'reference' <> v_aa || '-4725' then raise exception '3b. facture émise %', r1 ->> 'reference'; end if;
  update t_inv set id = v_a, reference = 'BROUILLON-E0531A', type = 'credit_note', parent_invoice_id = v_f;
  insert into public.invoices select * from t_inv;
  insert into public.invoice_items (invoice_id, position, description_title, quantity, unit, unit_price_ht, tva_rate, total_ht)
  values (v_a, 0, 'Avoir essai 0531', 1, 'unité', 50, 20, 50);
  perform set_config('role', 'authenticated', true);
  r2 := public.billing_issue(v_a);
  perform set_config('role', 'postgres', true);
  if r2 ->> 'reference' <> v_aa || '-4726' then raise exception '3c. avoir émis % (attendu %-4726)', r2 ->> 'reference', v_aa; end if;
  if (select count(*) from public.billing_sequences where company_id = v_cie) <> 1 then
    raise exception '3d. plus d''une série de compteur'; end if;
  perform set_config('request.jwt.claims', '', true);
end
$$;

rollback;
