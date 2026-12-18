-- Parte 1 de 5: estrutura, segurança e funções. Executar primeiro, uma única vez.
-- Painel do PRI (SES/MG) · estrutura do banco
-- Supabase / PostgreSQL. Row Level Security ligada em todas as tabelas.
-- O ano é um dado (tabela ciclo): 2027, 2028... entram sem mudar a estrutura.

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ tipos
create type situacao_ciclo   as enum ('aberto', 'fechado');
create type situacao_acao    as enum ('realizada', 'nao_realizada', 'em_apuracao', 'excluida', 'nao_apurado');
create type tipo_perfil      as enum ('cear', 'urs');
create type status_alteracao as enum ('rascunho', 'enviada', 'aprovada', 'devolvida', 'cancelada');
create type polaridade_ind   as enum ('maior_melhor', 'menor_melhor', 'nao_se_aplica');
create type periodicidade_ind as enum ('quadrimestral', 'semestral', 'anual');

-- ------------------------------------------------------------------ território (Planilha de Regionalização 2026)
create table macrorregiao (
  codigo              int primary key,               -- Código Macro (ex.: 3101)
  nome                text not null unique,
  linha_cuidado       text,
  prioridade_oficial  text,                          -- Prioridades Sanitárias do PRI (01/02/2024)
  diretriz            text,
  n_municipios        int,
  n_microrregioes     int,
  populacao_ibge_2025 bigint,
  ativo               boolean not null default true
);

create table urs (
  id               serial primary key,
  nome             text not null unique,
  codigo_ibge_sede text
);

create table urs_macro (
  urs_id        int not null references urs(id) on delete restrict,
  codigo_macro  int not null references macrorregiao(codigo) on delete restrict,
  referencia    boolean not null default false,       -- URS de referência da macro
  primary key (urs_id, codigo_macro)
);

create table microrregiao (
  codigo       int primary key,                       -- Código Micro
  nome         text not null,
  codigo_macro int not null references macrorregiao(codigo) on delete restrict
);

create table municipio (
  codigo_ibge         text primary key,
  codigo_datasus      text,
  nome                text not null,
  populacao_ibge_2025 int,
  codigo_micro        int not null references microrregiao(codigo) on delete restrict,
  codigo_macro        int not null references macrorregiao(codigo) on delete restrict,
  urs_id              int references urs(id) on delete restrict
);

-- ------------------------------------------------------------------ ciclos de monitoramento
create table ciclo (
  ano               int primary key check (ano between 2024 and 2100),
  rotulo            text not null,
  situacao          situacao_ciclo not null default 'aberto',
  periodos_cobertos text[] not null default '{}',     -- ex.: {Q1,Q2}
  dados_ate         text,                             -- ex.: Q2
  nota              text
);

-- ------------------------------------------------------------------ plano
create table plano (
  id                  bigserial primary key,
  codigo_macro        int not null references macrorregiao(codigo) on delete restrict,
  ano                 int not null references ciclo(ano) on delete restrict,
  prioridade_planilha text,
  diretriz            text,
  unique (codigo_macro, ano)
);

create table objetivo (
  id            text primary key,                     -- ex.: 3101-O1
  codigo_macro  int not null references macrorregiao(codigo) on delete restrict,
  numero        int not null,
  ordem         int not null default 0,
  descricao     text,
  ativo         boolean not null default true,
  unique (codigo_macro, numero)
);

create table indicador (
  id                     text primary key,            -- ex.: 3101-I1
  codigo_macro           int not null references macrorregiao(codigo) on delete restrict,
  objetivo_id            text not null references objetivo(id) on delete restrict,
  numero                 int not null,
  ordem                  int not null default 0,
  nome                   text not null,
  nome_curto             text,
  meta_texto             text,
  unidade                text,                        -- percentual | absoluto | taxa | razao | indice | qualitativo
  unidade_origem         text,                        -- planilha | inferida | cear
  polaridade             polaridade_ind,
  polaridade_origem      text,
  tipo_meta              text not null default 'valor_alvo', -- valor_alvo | variacao_relativa | binaria
  regra_alcance_validada boolean not null default false,
  periodicidade          periodicidade_ind,
  valor_referencia       numeric,
  valor_referencia_texto text,
  ano_referencia         int,
  fonte                  text,
  formula                text,
  serie_externa          jsonb,                       -- ex.: série RHC 2020–2027 (Triângulo do Norte)
  ativo                  boolean not null default true,
  unique (codigo_macro, numero)
);

create table meta (
  indicador_id text not null references indicador(id) on delete restrict,
  ano          int  not null references ciclo(ano) on delete restrict,
  valor        numeric,
  texto        text,                                  -- meta não numérica (ex.: "BOM")
  primary key (indicador_id, ano)
);

create table medicao (
  id           bigserial primary key,
  indicador_id text not null references indicador(id) on delete restrict,
  ano          int  not null references ciclo(ano) on delete restrict,
  periodo      text not null check (periodo in ('Q1','Q2','Q3','S1','S2','ANO')),
  recorte      text not null default '',              -- recorte territorial (ex.: DTNA); '' = macro inteira
  valor        numeric,                               -- nulo = sem valor (nunca zero por omissão)
  valor_texto  text,                                  -- valor qualitativo (ex.: BOM)
  observacao   text,
  estado       text not null default 'informado',     -- informado | texto | erro | calculado_planilha
  unique (indicador_id, ano, periodo, recorte)
);

create table acao (
  id           text primary key,                      -- ex.: 3101-I1-A1
  indicador_id text not null references indicador(id) on delete restrict,
  ordem        int not null default 0,
  descricao    text not null,
  responsavel  text,
  ativo        boolean not null default true
);

create table acao_ciclo (
  acao_id          text not null references acao(id) on delete restrict,
  ano              int  not null references ciclo(ano) on delete restrict,
  situacao         situacao_acao not null,
  situacao_origem  text,
  relato           text,
  publicar_relato  boolean not null default true,     -- false = relato retido por conter dado pessoal
  primary key (acao_id, ano)
);

-- ------------------------------------------------------------------ equipe
create table perfil_usuario (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  nome     text not null,
  email    text not null unique,
  perfil   tipo_perfil not null,
  urs_id   int references urs(id) on delete restrict,
  ativo    boolean not null default true,
  check (perfil = 'cear' or urs_id is not null)
);

-- ------------------------------------------------------------------ controle
create table alteracao (
  id               bigserial primary key,
  autor            uuid not null default auth.uid() references auth.users(id),
  autor_nome       text,                              -- nome exibido na lista de aprovação
  descricao        text,                              -- resumo legível (ex.: "Sul · Indicador 1 · 2ºQ 2026 · valor")
  urs_id           int references urs(id),
  codigo_macro     int not null references macrorregiao(codigo),
  tabela           text not null check (tabela in ('medicao','acao_ciclo')),
  chave            jsonb not null,                    -- ex.: {"indicador_id":"3101-I1","ano":2026,"periodo":"Q2","recorte":""}
  campo            text not null,
  valor_atual      jsonb,
  valor_proposto   jsonb,
  justificativa    text,
  status           status_alteracao not null default 'rascunho',
  criada_em        timestamptz not null default now(),
  enviada_em       timestamptz,
  decidida_por     uuid references auth.users(id),
  decidida_em      timestamptz,
  motivo_devolucao text
);

create table historico (
  id            bigserial primary key,
  tabela        text not null,
  chave         jsonb not null,
  campo         text,
  operacao      text not null,                        -- INSERT | UPDATE | DELETE
  valor_antigo  jsonb,
  valor_novo    jsonb,
  autor         uuid,
  quando        timestamptz not null default now(),
  justificativa text,
  alteracao_id  bigint references alteracao(id),
  aprovado_por  uuid,
  aprovado_em   timestamptz
);

create table painel_atualizacao (
  id           bigserial primary key,
  quando       timestamptz not null default now(),
  descricao    text,
  alteracao_id bigint references alteracao(id),
  autor        uuid
);

create table importacao (
  id         bigserial primary key,
  ano        int not null references ciclo(ano),
  arquivo    text not null,
  feita_por  uuid,
  feita_em   timestamptz not null default now(),
  status     text not null default 'previa',          -- previa | confirmada | descartada
  resumo     jsonb
);

create table inconsistencia (
  id            bigserial primary key,
  importacao_id bigint references importacao(id),
  ano           int,
  codigo_macro  int references macrorregiao(codigo),
  aba           text,
  celula        text,
  tipo          text not null,
  gravidade     text not null,                        -- corrigir | validar | informativo
  mensagem      text not null,
  resolvida     boolean not null default false,
  resolvida_por uuid,
  resolvida_em  timestamptz,
  nota          text
);

create index on indicador(objetivo_id);
create index on acao(indicador_id);
create index on medicao(indicador_id, ano);
create index on alteracao(status, codigo_macro);
create index on historico(tabela, quando desc);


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


