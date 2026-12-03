-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (absences_direction_0537) : ne pas modifier à la main.
-- APPLICATION RÉELLE sur l'instance : 0537_absences_direction.sql. Une seule transaction : si une instruction échoue,
-- rien n'est appliqué. Retour arrière : supabase/rollback/0537_absences_direction_retour.sql
select set_config('lock_timeout', '5s', true), set_config('statement_timeout', '300s', true);

-- ===== supabase/migrations/0537_absences_direction.sql =====
-- 0537 (03/12, point d'attention de V97) : les demandes d'absence sont lues aussi par le droit « Valider les absences
-- (direction) ». Avant : une personne qui n'avait que l'étape direction (sans « Voir les dossiers » ni « Valider les
-- absences ») ne voyait pas la demande qu'elle devait valider. Sans effet chez GLD aujourd'hui (Hubert, Anthony et H
-- ont « Voir les dossiers »), mais nécessaire pour une société qui donnerait l'étape direction seule.
-- Retour arrière : supabase/rollback/0537_absences_direction_retour.sql

-- Règles d'accès (générées par scripts/securite/regles.py, build_suite('0537'))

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
           where schemaname = 'public' and tablename = any (array['hr_absence_requests'])
             and policyname in (tablename || '_lire', tablename || '_creer', tablename || '_modifier', tablename || '_supprimer') loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;


-- hr_absence_requests
select pg_temp.regles(array['hr_absence_requests'], null,
  $r$(company_id in (select app.societes_avec_droit('rh.dossiers.voir')) or company_id in (select app.societes_avec_droit('rh.absences.valider')) or company_id in (select app.societes_avec_droit('rh.absences.direction')) or person_id in (select app.hr_mes_personnes()) or person_id in (select app.hr_mon_equipe()))$r$,
  null,
  null,
  null);

