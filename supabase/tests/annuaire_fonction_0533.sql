-- Essai de 0533 : une fiche du personnel sans contrat, reliée à un compte qui a une fonction, sort dans l'annuaire avec
-- cette fonction. Rouge sans 0533 (emploi vide). Lu avec l'identité du super administrateur. Tout est annulé.
begin;
set local client_min_messages = warning;
do $$
declare v_admin uuid; v_prof uuid; v_pers uuid; v_job text;
begin
  select id into v_admin from public.profiles where role = 'superadmin' and is_active order by created_at limit 1;
  perform set_config('request.jwt.claims', json_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  select h.id, h.profile_id into v_pers, v_prof from public.hr_people h
   where h.profile_id is not null and h.archived_at is null
     and not exists (select 1 from public.hr_employments x where x.person_id = h.id)
   order by h.created_at limit 1;
  if v_pers is null then
    v_prof := v_admin;
    insert into public.hr_people (first_name, last_name, profile_id) values ('Essai', 'Annuaire 0533', v_prof)
    returning id into v_pers;
  end if;
  update public.profiles set fonction = 'Essai 0533 fonction' where id = v_prof;
  select l.job_title into v_job from app.hr_annuaire_lignes() l where l.id = v_pers;
  if v_job is distinct from 'Essai 0533 fonction' then
    raise exception '1. annuaire : emploi % au lieu de la fonction du compte', coalesce(v_job, 'vide');
  end if;
end $$;
rollback;
