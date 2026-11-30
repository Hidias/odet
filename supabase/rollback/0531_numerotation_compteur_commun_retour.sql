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
