-- 1. Cópia de segurança. Fica no próprio banco, no esquema copia_2026_feedback, sem acesso pelo site.
-- Se o esquema já existir, o comando falha e a cópia anterior é preservada.
begin;
create schema copia_2026_feedback;
revoke all on schema copia_2026_feedback from public;
create table copia_2026_feedback.macrorregiao as table public.macrorregiao;
create table copia_2026_feedback.urs as table public.urs;
create table copia_2026_feedback.urs_macro as table public.urs_macro;
create table copia_2026_feedback.microrregiao as table public.microrregiao;
create table copia_2026_feedback.municipio as table public.municipio;
create table copia_2026_feedback.ciclo as table public.ciclo;
create table copia_2026_feedback.plano as table public.plano;
create table copia_2026_feedback.objetivo as table public.objetivo;
create table copia_2026_feedback.indicador as table public.indicador;
create table copia_2026_feedback.meta as table public.meta;
create table copia_2026_feedback.medicao as table public.medicao;
create table copia_2026_feedback.acao as table public.acao;
create table copia_2026_feedback.acao_ciclo as table public.acao_ciclo;
create table copia_2026_feedback.perfil_usuario as table public.perfil_usuario;
create table copia_2026_feedback.alteracao as table public.alteracao;
create table copia_2026_feedback.historico as table public.historico;
create table copia_2026_feedback.painel_atualizacao as table public.painel_atualizacao;
create table copia_2026_feedback.importacao as table public.importacao;
create table copia_2026_feedback.inconsistencia as table public.inconsistencia;
commit;
select 'macrorregiao' as tabela, (select count(*) from public.macrorregiao) as original, (select count(*) from copia_2026_feedback.macrorregiao) as copia union all select 'urs' as tabela, (select count(*) from public.urs) as original, (select count(*) from copia_2026_feedback.urs) as copia union all select 'urs_macro' as tabela, (select count(*) from public.urs_macro) as original, (select count(*) from copia_2026_feedback.urs_macro) as copia union all select 'microrregiao' as tabela, (select count(*) from public.microrregiao) as original, (select count(*) from copia_2026_feedback.microrregiao) as copia union all select 'municipio' as tabela, (select count(*) from public.municipio) as original, (select count(*) from copia_2026_feedback.municipio) as copia union all select 'ciclo' as tabela, (select count(*) from public.ciclo) as original, (select count(*) from copia_2026_feedback.ciclo) as copia union all select 'plano' as tabela, (select count(*) from public.plano) as original, (select count(*) from copia_2026_feedback.plano) as copia union all select 'objetivo' as tabela, (select count(*) from public.objetivo) as original, (select count(*) from copia_2026_feedback.objetivo) as copia union all select 'indicador' as tabela, (select count(*) from public.indicador) as original, (select count(*) from copia_2026_feedback.indicador) as copia union all select 'meta' as tabela, (select count(*) from public.meta) as original, (select count(*) from copia_2026_feedback.meta) as copia union all select 'medicao' as tabela, (select count(*) from public.medicao) as original, (select count(*) from copia_2026_feedback.medicao) as copia union all select 'acao' as tabela, (select count(*) from public.acao) as original, (select count(*) from copia_2026_feedback.acao) as copia union all select 'acao_ciclo' as tabela, (select count(*) from public.acao_ciclo) as original, (select count(*) from copia_2026_feedback.acao_ciclo) as copia union all select 'perfil_usuario' as tabela, (select count(*) from public.perfil_usuario) as original, (select count(*) from copia_2026_feedback.perfil_usuario) as copia union all select 'alteracao' as tabela, (select count(*) from public.alteracao) as original, (select count(*) from copia_2026_feedback.alteracao) as copia union all select 'historico' as tabela, (select count(*) from public.historico) as original, (select count(*) from copia_2026_feedback.historico) as copia union all select 'painel_atualizacao' as tabela, (select count(*) from public.painel_atualizacao) as original, (select count(*) from copia_2026_feedback.painel_atualizacao) as copia union all select 'importacao' as tabela, (select count(*) from public.importacao) as original, (select count(*) from copia_2026_feedback.importacao) as copia union all select 'inconsistencia' as tabela, (select count(*) from public.inconsistencia) as original, (select count(*) from copia_2026_feedback.inconsistencia) as copia;
