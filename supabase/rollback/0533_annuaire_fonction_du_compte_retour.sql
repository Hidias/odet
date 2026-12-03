-- Retour arrière de 0533 : l'emploi de l'annuaire vient du contrat seul (définition de 0530).
create or replace function app.hr_annuaire_lignes()
returns table (id uuid, company_id uuid, first_name text, last_name text, usage_name text, work_phone text,
               work_email text, photo_url text, job_title text, contract_type text, start_on date, end_on date,
               team_id uuid, team text, establishment text, statut text)
language sql stable security definer set search_path = '' as $f$
  select p.id, p.company_id, p.first_name, p.last_name, p.usage_name, p.work_phone, p.work_email, p.photo_url,
         e.job_title, e.contract_type, e.start_on, e.end_on, t.id, t.name, ce.name,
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
   where p.archived_at is null
     and p.company_id in (select app.societes_avec_droit('rh.personnel.voir'))
$f$;
