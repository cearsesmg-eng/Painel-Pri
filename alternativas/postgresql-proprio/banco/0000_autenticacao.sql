-- Painel do PRI — autenticação e papéis de acesso (PostgreSQL próprio, sem Supabase).
-- Executar como dono do banco, antes das demais migrações.
-- Papéis:
--   anon           visitante do painel público (só leitura, sob RLS)
--   authenticated  usuário da equipe (CEAR ou URS), sob RLS
--   painel_api     login usado pelo servidor; não lê dados por si: assume anon ou authenticated a cada pedido
do $$ begin
  if not exists (select from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select from pg_roles where rolname = 'painel_api') then create role painel_api login noinherit; end if;
end $$;
grant anon, authenticated to painel_api;

create extension if not exists pgcrypto;
create schema if not exists auth;

-- Contas de acesso. Não existe cadastro aberto: só a CEAR cria contas (função cear_salvar_perfil).
create table if not exists auth.users (
  id        uuid primary key default gen_random_uuid(),
  email     text not null unique check (email = lower(email)),
  criado_em timestamptz not null default now()
);
-- Links de acesso enviados por e-mail (uso único, validade curta). Só o resumo (hash) do código é guardado.
create table if not exists auth.link_acesso (
  token_hash text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  criado_em  timestamptz not null default now(),
  expira_em  timestamptz not null,
  usado_em   timestamptz
);
-- Sessões abertas (cookie httpOnly no navegador; aqui só o hash).
create table if not exists auth.sessao (
  token_hash text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  criada_em  timestamptz not null default now(),
  expira_em  timestamptz not null
);
create index if not exists sessao_user on auth.sessao(user_id);

-- Usuário do pedido atual: o servidor define request.jwt.uid dentro da transação.
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.uid', true), '')::uuid
$$;

revoke all on schema auth from public;
grant usage on schema auth to anon, authenticated, painel_api;
grant execute on function auth.uid() to anon, authenticated;
grant select on auth.users to painel_api;
grant select, insert, update, delete on auth.link_acesso, auth.sessao to painel_api;

grant usage on schema public to anon, authenticated;
-- Privilégios padrão das tabelas criadas a seguir. A RLS de cada tabela decide o que cada pessoa vê e altera.
alter default privileges in schema public grant select on tables to anon, authenticated;
alter default privileges in schema public grant insert, update, delete on tables to authenticated;
alter default privileges in schema public grant usage, select on sequences to authenticated;
