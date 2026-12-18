-- Painel do PRI — cadastro de contas sem Supabase.
-- A CEAR cadastra o e-mail e o perfil na área da equipe; a conta de acesso é criada aqui. Não há cadastro aberto.
create or replace function cear_salvar_perfil(p_email text, p_nome text, p_perfil tipo_perfil, p_urs text, p_ativo boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_urs integer; v_email text := lower(trim(p_email));
begin
  if not eh_cear() then raise exception 'Somente a CEAR pode cadastrar usuários.'; end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'E-mail inválido.'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'Informe o nome.'; end if;
  if p_perfil = 'urs' then
    select id into v_urs from urs where nome = p_urs;
    if v_urs is null then raise exception 'URS não encontrada: %', p_urs; end if;
  end if;
  insert into auth.users(email) values (v_email) on conflict (email) do nothing;
  select id into v_uid from auth.users where email = v_email;
  insert into perfil_usuario(user_id, nome, email, perfil, urs_id, ativo)
  values (v_uid, trim(p_nome), v_email, p_perfil, v_urs, coalesce(p_ativo, true))
  on conflict (user_id) do update set nome = excluded.nome, perfil = excluded.perfil, urs_id = excluded.urs_id, ativo = excluded.ativo;
  -- conta desativada perde as sessões abertas
  if not coalesce(p_ativo, true) then delete from auth.sessao where user_id = v_uid; end if;
end $$;
revoke all on function cear_salvar_perfil(text, text, tipo_perfil, text, boolean) from public, anon;
grant execute on function cear_salvar_perfil(text, text, tipo_perfil, text, boolean) to authenticated;

-- Primeiro acesso da CEAR (executar uma vez, pelo dono do banco, trocando nome e e-mail):
--   with u as (insert into auth.users(email) values ('email@saude.mg.gov.br') returning id)
--   insert into perfil_usuario(user_id, nome, email, perfil) select id, 'Nome', 'email@saude.mg.gov.br', 'cear' from u;

-- Usado pelo servidor no pedido de link de acesso: devolve a conta só se o perfil estiver ativo.
create or replace function auth.conta_ativa(p_email text) returns uuid
language sql stable security definer set search_path = public as $$
  select u.id from auth.users u join perfil_usuario p on p.user_id = u.id
   where u.email = lower(trim(p_email)) and p.ativo
$$;
revoke all on function auth.conta_ativa(text) from public, anon, authenticated;
grant execute on function auth.conta_ativa(text) to painel_api;
