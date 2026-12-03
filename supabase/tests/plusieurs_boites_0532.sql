-- Essai de 0532 : une deuxième boîte pour la même personne est acceptée, la même adresse deux fois reste refusée.
-- Rouge sans 0532 (la deuxième boîte est refusée par user_email_configs_user_id_key). Tout est annulé.
begin;
set local client_min_messages = warning;

do $$
declare v_user uuid;
begin
  select user_id into v_user from public.user_email_configs order by created_at limit 1;
  if v_user is null then
    select id into v_user from public.profiles order by created_at limit 1;
    insert into public.user_email_configs (user_id, email, smtp_password_encrypted, smtp_host, smtp_port, smtp_secure, is_active)
    values (v_user, 'essai-0532-a@exemple.invalid', 'essai', 'smtp.exemple.invalid', 465, true, true);
  end if;

  -- 1. Deuxième boîte, autre adresse : acceptée
  insert into public.user_email_configs (user_id, email, smtp_password_encrypted, smtp_host, smtp_port, smtp_secure, is_active)
  values (v_user, 'essai-0532-b@exemple.invalid', 'essai', 'smtp.exemple.invalid', 465, true, true);

  -- 2. Même adresse une seconde fois (casse différente) : refusée
  begin
    insert into public.user_email_configs (user_id, email, smtp_password_encrypted, smtp_host, smtp_port, smtp_secure, is_active)
    values (v_user, 'ESSAI-0532-B@exemple.invalid', 'essai', 'smtp.exemple.invalid', 465, true, true);
    raise exception '2. même adresse acceptée deux fois';
  exception when unique_violation then null; end;
end $$;

rollback;
