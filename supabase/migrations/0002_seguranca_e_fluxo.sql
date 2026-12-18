-- Painel do PRI · permissões (RLS), histórico automático e fluxo rascunho → aprovação

-- ------------------------------------------------------------------ funções de perfil
create or replace function eh_cear() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfil_usuario p
                 where p.user_id = auth.uid() and p.perfil = 'cear' and p.ativo);
$$;

create or replace function urs_do_usuario() returns int
language sql stable security definer set search_path = public as $$
  select p.urs_id from perfil_usuario p where p.user_id = auth.uid() and p.ativo;
$$;

-- URS edita só as macros da sua abrangência (Planilha de Regionalização 2026).
create or replace function pode_editar_macro(m int) returns boolean
language sql stable security definer set search_path = public as $$
  select eh_cear() or exists (
    select 1 from urs_macro um where um.codigo_macro = m and um.urs_id = urs_do_usuario());
$$;

-- ------------------------------------------------------------------ RLS
do $$
declare t text;
begin
  foreach t in array array['macrorregiao','urs','urs_macro','microrregiao','municipio','ciclo','plano',
                           'objetivo','indicador','meta','medicao','acao','acao_ciclo']
  loop
    execute format('alter table %I enable row level security', t);
    -- leitura pública (o painel público não exige login)
    execute format('create policy leitura_publica on %I for select using (true)', t);
    -- escrita direta: só CEAR (a URS escreve via alteracao + aprovação)
    execute format('create policy escrita_cear_ins on %I for insert with check (eh_cear())', t);
    execute format('create policy escrita_cear_upd on %I for update using (eh_cear()) with check (eh_cear())', t);
    execute format('create policy escrita_cear_del on %I for delete using (eh_cear())', t);
  end loop;
end $$;

-- relatos retidos (possível dado pessoal) não saem para o público:
-- o público lê a situação de todas as ações, mas o relato só pela vista abaixo.
revoke select on acao_ciclo from anon;
grant select (acao_id, ano, situacao, situacao_origem, publicar_relato) on acao_ciclo to anon;
create or replace view vw_acao_ciclo_publico as
  select acao_id, ano, situacao, case when publicar_relato then relato end as relato
    from acao_ciclo;
grant select on vw_acao_ciclo_publico to anon, authenticated;
-- As vistas rodam com os direitos do dono: só leitura para o público e para os usuários.
revoke insert, update, delete, truncate on vw_acao_ciclo_publico from anon, authenticated;

alter table perfil_usuario enable row level security;
create policy ver_proprio_ou_cear on perfil_usuario for select using (user_id = auth.uid() or eh_cear());
create policy cear_gerencia on perfil_usuario for all using (eh_cear()) with check (eh_cear());

alter table alteracao enable row level security;
create policy ver_alteracoes on alteracao for select using (eh_cear() or autor = auth.uid() or pode_editar_macro(codigo_macro));
create policy criar_alteracao on alteracao for insert with check (
  autor = auth.uid() and status = 'rascunho' and pode_editar_macro(codigo_macro));
create policy editar_rascunho on alteracao for update using (
  autor = auth.uid() and status in ('rascunho','devolvida'))
  with check (autor = auth.uid() and status in ('rascunho','devolvida','cancelada'));
-- envio, aprovação e devolução passam pelas funções abaixo (security definer)

alter table historico enable row level security;
create policy ver_historico on historico for select using (eh_cear() or autor = auth.uid());
-- sem políticas de insert/update/delete: só os gatilhos gravam; ninguém apaga pelo site.

alter table painel_atualizacao enable row level security;
create policy leitura_publica on painel_atualizacao for select using (true);

alter table importacao enable row level security;
create policy cear_importa on importacao for all using (eh_cear()) with check (eh_cear());

alter table inconsistencia enable row level security;
create policy cear_inconsistencias on inconsistencia for all using (eh_cear()) with check (eh_cear());

-- ------------------------------------------------------------------ histórico automático
-- Justificativa opcional: select set_config('pri.justificativa', 'texto', true) antes da escrita.
create or replace function registrar_historico() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  k jsonb; antigo jsonb; novo jsonb; c text;
  pk text[] := tg_argv::text[];
  alt bigint;
  quem uuid;
begin
  antigo := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  novo   := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  select jsonb_object_agg(x, coalesce(novo, antigo) -> x) into k from unnest(pk) x;
  alt := nullif(current_setting('pri.alteracao_id', true), '')::bigint;
  -- Em alteração aprovada, o autor registrado é quem propôs; quem aprovou fica em aprovado_por.
  quem := coalesce((select a.autor from alteracao a where a.id = alt), auth.uid());
  if tg_op = 'UPDATE' then
    for c in select jsonb_object_keys(novo) loop
      if (antigo -> c) is distinct from (novo -> c) then
        insert into historico(tabela, chave, campo, operacao, valor_antigo, valor_novo, autor, justificativa,
                              alteracao_id, aprovado_por, aprovado_em)
        values (tg_table_name, k, c, tg_op, antigo -> c, novo -> c, quem,
                nullif(current_setting('pri.justificativa', true), ''), alt,
                case when alt is not null then auth.uid() end,
                case when alt is not null then now() end);
      end if;
    end loop;
  else
    insert into historico(tabela, chave, campo, operacao, valor_antigo, valor_novo, autor, justificativa,
                          alteracao_id, aprovado_por, aprovado_em)
    values (tg_table_name, k, null, tg_op, antigo, novo, quem, nullif(current_setting('pri.justificativa', true), ''),
            alt, case when alt is not null then auth.uid() end, case when alt is not null then now() end);
  end if;
  -- toda escrita direta da CEAR também atualiza a data do painel
  if current_setting('pri.importando', true) is distinct from 'sim' then
    insert into painel_atualizacao(descricao, autor) values (tg_table_name || ' ' || lower(tg_op), auth.uid());
  end if;
  return coalesce(new, old);
end $$;

create trigger hist after insert or update or delete on macrorregiao for each row execute function registrar_historico('codigo');
create trigger hist after insert or update or delete on plano        for each row execute function registrar_historico('codigo_macro','ano');
create trigger hist after insert or update or delete on objetivo     for each row execute function registrar_historico('id');
create trigger hist after insert or update or delete on indicador    for each row execute function registrar_historico('id');
create trigger hist after insert or update or delete on meta         for each row execute function registrar_historico('indicador_id','ano');
create trigger hist after insert or update or delete on medicao      for each row execute function registrar_historico('indicador_id','ano','periodo','recorte');
create trigger hist after insert or update or delete on acao         for each row execute function registrar_historico('id');
create trigger hist after insert or update or delete on acao_ciclo   for each row execute function registrar_historico('acao_id','ano');
create trigger hist after insert or update or delete on ciclo        for each row execute function registrar_historico('ano');
create trigger hist after insert or update or delete on perfil_usuario for each row execute function registrar_historico('user_id');

-- ------------------------------------------------------------------ fluxo de aprovação
create or replace function enviar_alteracao(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  update alteracao set status = 'enviada', enviada_em = now()
   where id = p_id and autor = auth.uid() and status in ('rascunho','devolvida');
  if not found then raise exception 'Alteração não encontrada ou já enviada.'; end if;
end $$;

create or replace function devolver_alteracao(p_id bigint, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not eh_cear() then raise exception 'Somente a CEAR devolve alterações.'; end if;
  if coalesce(trim(p_motivo), '') = '' then raise exception 'Informe o motivo da devolução.'; end if;
  update alteracao set status = 'devolvida', decidida_por = auth.uid(), decidida_em = now(), motivo_devolucao = p_motivo
   where id = p_id and status = 'enviada';
  if not found then raise exception 'Alteração não está aguardando aprovação.'; end if;
end $$;

-- Campos que a URS pode alterar (apuração). Estrutura fica com a CEAR.
create or replace function aprovar_alteracao(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare a alteracao; k jsonb; v jsonb;
begin
  if not eh_cear() then raise exception 'Somente a CEAR aprova alterações.'; end if;
  select * into a from alteracao where id = p_id and status = 'enviada' for update;
  if not found then raise exception 'Alteração não está aguardando aprovação.'; end if;
  k := a.chave; v := a.valor_proposto;
  perform set_config('pri.alteracao_id', a.id::text, true);
  perform set_config('pri.justificativa', coalesce(a.justificativa, ''), true);
  perform set_config('pri.importando', 'sim', true);
  if a.tabela = 'medicao' then
    if a.campo not in ('valor','valor_texto','observacao') then raise exception 'Campo não editável: %', a.campo; end if;
    insert into medicao(indicador_id, ano, periodo, recorte, valor, valor_texto, observacao, estado)
    values (k->>'indicador_id', (k->>'ano')::int, k->>'periodo', coalesce(k->>'recorte',''),
            case when a.campo = 'valor' then (v #>> '{}')::numeric end,
            case when a.campo = 'valor_texto' then v #>> '{}' end,
            case when a.campo = 'observacao' then v #>> '{}' end, 'informado')
    on conflict (indicador_id, ano, periodo, recorte) do update set
      valor       = case when a.campo = 'valor' then (v #>> '{}')::numeric else medicao.valor end,
      valor_texto = case when a.campo = 'valor_texto' then v #>> '{}' else medicao.valor_texto end,
      observacao  = case when a.campo = 'observacao' then v #>> '{}' else medicao.observacao end,
      estado      = 'informado';
  elsif a.tabela = 'acao_ciclo' then
    if a.campo not in ('situacao','relato') then raise exception 'Campo não editável: %', a.campo; end if;
    insert into acao_ciclo(acao_id, ano, situacao, relato, situacao_origem)
    values (k->>'acao_id', (k->>'ano')::int,
            coalesce(case when a.campo = 'situacao' then (v #>> '{}')::situacao_acao end, 'em_apuracao'),
            case when a.campo = 'relato' then v #>> '{}' end, 'urs')
    on conflict (acao_id, ano) do update set
      situacao = case when a.campo = 'situacao' then (v #>> '{}')::situacao_acao else acao_ciclo.situacao end,
      relato   = case when a.campo = 'relato' then v #>> '{}' else acao_ciclo.relato end,
      situacao_origem = 'urs';
  end if;
  update alteracao set status = 'aprovada', decidida_por = auth.uid(), decidida_em = now() where id = a.id;
  insert into painel_atualizacao(descricao, alteracao_id, autor) values ('alteração aprovada', a.id, auth.uid());
end $$;

revoke all on function aprovar_alteracao(bigint), devolver_alteracao(bigint, text), enviar_alteracao(bigint) from public, anon;
grant execute on function aprovar_alteracao(bigint), devolver_alteracao(bigint, text), enviar_alteracao(bigint) to authenticated;

-- ------------------------------------------------------------------ vistas do painel
create or replace view vw_atualizado_em as
  select max(quando) as atualizado_em from painel_atualizacao;

-- % de execução = realizadas ÷ (realizadas + ainda não realizadas); em apuração, excluídas e não apurado ficam fora.
create or replace view vw_execucao_macro as
  select i.codigo_macro, ac.ano,
         count(*) filter (where ac.situacao = 'realizada')     as realizadas,
         count(*) filter (where ac.situacao = 'nao_realizada') as nao_realizadas,
         count(*) filter (where ac.situacao = 'em_apuracao')   as em_apuracao,
         count(*) filter (where ac.situacao = 'excluida')      as excluidas,
         count(*) filter (where ac.situacao = 'nao_apurado')   as nao_apurado,
         round(100.0 * count(*) filter (where ac.situacao = 'realizada')
               / nullif(count(*) filter (where ac.situacao in ('realizada','nao_realizada')), 0), 1) as pct_execucao
    from acao_ciclo ac join acao a on a.id = ac.acao_id join indicador i on i.id = a.indicador_id
   where a.ativo
   group by i.codigo_macro, ac.ano;

revoke insert, update, delete, truncate on vw_atualizado_em, vw_execucao_macro from anon, authenticated;
grant select on vw_atualizado_em, vw_execucao_macro to anon, authenticated;
