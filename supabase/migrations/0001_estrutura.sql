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
