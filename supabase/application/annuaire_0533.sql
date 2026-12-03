-- FICHIER GÉNÉRÉ par scripts/migrations/fabriquer_lot.py (annuaire_0533) : ne pas modifier à la main.
-- APPLICATION RÉELLE sur l'instance : 0533_annuaire_fonction_du_compte.sql. Une seule transaction : si une instruction échoue,
-- rien n'est appliqué. Retour arrière : supabase/rollback/0533_annuaire_fonction_du_compte_retour.sql
select set_config('lock_timeout', '5s', true), set_config('statement_timeout', '300s', true);

-- ===== supabase/migrations/0533_annuaire_fonction_du_compte.sql =====
-- 0533 (03/12) : annuaire du personnel, emploi affiché. Sans contrat saisi, l'emploi venait vide (« Emploi non renseigné »)
-- alors que la fonction est déjà saisie sur le compte (Paramètres › Utilisateurs). L'emploi du contrat reste prioritaire ;
-- à défaut, la fonction du compte relié à la fiche. Aucune double saisie, aucune colonne nouvelle, droits inchangés
-- (fonction en définisseur, filtrée par « Voir le personnel », comme en 0530).
create or replace function app.hr_annuaire_lignes()
returns table (id uuid, company_id uuid, first_name text, last_name text, usage_name text, work_phone text,
               work_email text, photo_url text, job_title text, contract_type text, start_on date, end_on date,
               team_id uuid, team text, establishment text, statut text)
language sql stable security definer set search_path = '' as $f$
  select p.id, p.company_id, p.first_name, p.last_name, p.usage_name, p.work_phone, p.work_email, p.photo_url,
         coalesce(nullif(btrim(e.job_title), ''), nullif(btrim(pr.fonction), '')), e.contract_type, e.start_on, e.end_on, t.id, t.name, ce.name,
         case
           when e.id is null then 'sans_contrat'
           when e.start_on > current_date then 'a_venir'
           when e.end_on is not null and e.end_on < current_date then 'termine'
           else 'actif'
         end
    from public.hr_people p
    left join lateral (
      select x.id, x.job_title, x.contract_type, x.start_on, x.end_on, x.team_id, x.establishment_id
        from public.hr_employments x
       where x.person_id = p.id
       order by (x.end_on is null or x.end_on >= current_date) desc, x.start_on desc
       limit 1) e on true
    left join public.hr_teams t on t.id = e.team_id
    left join public.company_establishments ce on ce.id = e.establishment_id
    left join public.profiles pr on pr.id = p.profile_id
   where p.archived_at is null
     and p.company_id in (select app.societes_avec_droit('rh.personnel.voir'))
$f$;
