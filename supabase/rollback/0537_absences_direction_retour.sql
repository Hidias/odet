-- Retour arrière de 0537 : règle de lecture des demandes d'absence telle que posée par 0312.
drop policy if exists hr_absence_requests_lire on public.hr_absence_requests;
create policy hr_absence_requests_lire on public.hr_absence_requests for select to authenticated using (
  company_id in (select app.societes_avec_droit('rh.dossiers.voir')) or company_id in (select app.societes_avec_droit('rh.absences.valider'))
  or person_id in (select app.hr_mes_personnes()) or person_id in (select app.hr_mon_equipe()));
