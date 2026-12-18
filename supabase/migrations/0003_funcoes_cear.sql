-- Painel do PRI · gravação estrutural pela CEAR com justificativa no histórico
-- O site chama estas funções (RPC). Elas conferem o perfil, gravam a justificativa
-- e deixam o gatilho de histórico registrar valor antigo e novo.

create or replace function cear_salvar(p_tabela text, p_dados jsonb, p_justificativa text default null)
returns void language plpgsql security definer set search_path = public as $$
declare chaves text[]; cols text; sets text; cond text;
begin
  if not eh_cear() then raise exception 'Somente a CEAR altera a estrutura do PRI.'; end if;
  chaves := case p_tabela
    when 'macrorregiao' then array['codigo']
    when 'plano'        then array['codigo_macro','ano']
    when 'objetivo'     then array['id']
    when 'indicador'    then array['id']
    when 'meta'         then array['indicador_id','ano']
    when 'medicao'      then array['indicador_id','ano','periodo','recorte']
    when 'acao'         then array['id']
    when 'acao_ciclo'   then array['acao_id','ano']
    when 'ciclo'        then array['ano']
    else null end;
  if chaves is null then raise exception 'Tabela não permitida: %', p_tabela; end if;
  perform set_config('pri.justificativa', coalesce(p_justificativa, ''), true);
  select string_agg(quote_ident(k), ', ') into cols from jsonb_object_keys(p_dados) k;
  select string_agg(format('%1$I = r.%1$I', k), ', ') into sets
    from jsonb_object_keys(p_dados) k where k <> all(chaves);
  select string_agg(format('t.%1$I = r.%1$I', k), ' and ') into cond from unnest(chaves) k;
  if sets is not null then
    execute format('update %1$I t set %2$s from jsonb_populate_record(null::%1$I, $1) r where %3$s',
                   p_tabela, sets, cond) using p_dados;
    if found then return; end if;
  end if;
  execute format('insert into %1$I (%2$s) select %2$s from jsonb_populate_record(null::%1$I, $1) on conflict do nothing',
                 p_tabela, cols) using p_dados;
end $$;

-- Exclusão: só sem registros vinculados (as chaves estrangeiras usam "restrict").
create or replace function cear_excluir(p_tabela text, p_chave jsonb, p_justificativa text)
returns void language plpgsql security definer set search_path = public as $$
declare cond text;
begin
  if not eh_cear() then raise exception 'Somente a CEAR exclui registros.'; end if;
  if coalesce(trim(p_justificativa), '') = '' then raise exception 'Informe a justificativa da exclusão.'; end if;
  if p_tabela not in ('objetivo','indicador','meta','medicao','acao','acao_ciclo','ciclo','plano') then
    raise exception 'Tabela não permitida: %', p_tabela; end if;
  perform set_config('pri.justificativa', p_justificativa, true);
  select string_agg(format('%I::text = %L', k, p_chave ->> k), ' and ') into cond from jsonb_object_keys(p_chave) k;
  execute format('delete from %I where %s', p_tabela, cond);
exception when foreign_key_violation then
  raise exception 'Não é possível excluir: há registros vinculados (ex.: ações ou apurações). Exclua ou mova esses registros antes.';
end $$;

revoke all on function cear_salvar(text, jsonb, text), cear_excluir(text, jsonb, text) from public, anon;
grant execute on function cear_salvar(text, jsonb, text), cear_excluir(text, jsonb, text) to authenticated;

-- Novo ciclo (ano futuro): copia a estrutura vigente; metas e apurações começam vazias.
create or replace function cear_novo_ciclo(p_ano int, p_rotulo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not eh_cear() then raise exception 'Somente a CEAR cria ciclos.'; end if;
  insert into ciclo(ano, rotulo, situacao, periodos_cobertos) values (p_ano, p_rotulo, 'aberto', '{}');
  insert into plano(codigo_macro, ano, prioridade_planilha, diretriz)
    select codigo, p_ano, prioridade_oficial, diretriz from macrorregiao on conflict do nothing;
  insert into acao_ciclo(acao_id, ano, situacao, situacao_origem)
    select id, p_ano, 'em_apuracao', 'novo_ciclo' from acao where ativo on conflict do nothing;
end $$;
revoke all on function cear_novo_ciclo(int, text) from public, anon;
grant execute on function cear_novo_ciclo(int, text) to authenticated;

-- ------------------------------------------------------------------ cadastro de perfil (só CEAR)
-- A conta de login é criada pelo convite do Supabase (Authentication → Users → Invite user).
-- Esta função liga o e-mail convidado ao perfil (CEAR ou URS). Não existe cadastro aberto.
create or replace function cear_salvar_perfil(p_email text, p_nome text, p_perfil tipo_perfil, p_urs text, p_ativo boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid; v_urs integer;
begin
  if not eh_cear() then raise exception 'Somente a CEAR pode cadastrar usuários.'; end if;
  select id into v_uid from auth.users where lower(email) = lower(trim(p_email));
  if v_uid is null then raise exception 'E-mail não encontrado. Convide o e-mail no Supabase (Authentication → Users → Invite user) antes de cadastrar o perfil.'; end if;
  if p_perfil = 'urs' then
    select id into v_urs from urs where nome = p_urs;
    if v_urs is null then raise exception 'URS não encontrada: %', p_urs; end if;
  end if;
  insert into perfil_usuario(user_id, nome, email, perfil, urs_id, ativo)
  values (v_uid, p_nome, lower(trim(p_email)), p_perfil, v_urs, coalesce(p_ativo, true))
  on conflict (user_id) do update set nome = excluded.nome, perfil = excluded.perfil, urs_id = excluded.urs_id, ativo = excluded.ativo;
end $$;
revoke all on function cear_salvar_perfil(text, text, tipo_perfil, text, boolean) from public, anon;
grant execute on function cear_salvar_perfil(text, text, tipo_perfil, text, boolean) to authenticated;
