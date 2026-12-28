-- 1. Cópia de segurança. Fica no próprio banco, no esquema copia_2026_feedback, sem acesso pelo site.
-- Se o esquema já existir, o comando falha e a cópia anterior é preservada.
begin;
create schema copia_2026_feedback;
revoke all on schema copia_2026_feedback from public;
create table copia_2026_feedback.indicador as table public.indicador;
create table copia_2026_feedback.meta as table public.meta;
create table copia_2026_feedback.medicao as table public.medicao;
create table copia_2026_feedback.acao as table public.acao;
create table copia_2026_feedback.acao_ciclo as table public.acao_ciclo;
create table copia_2026_feedback.alteracao as table public.alteracao;
commit;
select 'indicador' as tabela, (select count(*) from public.indicador) as original, (select count(*) from copia_2026_feedback.indicador) as copia union all select 'meta' as tabela, (select count(*) from public.meta) as original, (select count(*) from copia_2026_feedback.meta) as copia union all select 'medicao' as tabela, (select count(*) from public.medicao) as original, (select count(*) from copia_2026_feedback.medicao) as copia union all select 'acao' as tabela, (select count(*) from public.acao) as original, (select count(*) from copia_2026_feedback.acao) as copia union all select 'acao_ciclo' as tabela, (select count(*) from public.acao_ciclo) as original, (select count(*) from copia_2026_feedback.acao_ciclo) as copia union all select 'alteracao' as tabela, (select count(*) from public.alteracao) as original, (select count(*) from copia_2026_feedback.alteracao) as copia;
