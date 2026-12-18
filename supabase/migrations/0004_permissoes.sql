-- Painel do PRI — permissões explícitas da API do Supabase.
-- Projetos novos do Supabase não expõem tabelas automaticamente aos papéis anon e authenticated.
-- Aqui ficam os acessos mínimos; a RLS de cada tabela continua decidindo o que cada pessoa vê.
grant usage on schema public to anon, authenticated;

-- leitura (sob RLS)
grant select on all tables in schema public to anon, authenticated;

-- o público lê a situação das ações, mas o relato só pela vista que retém dados pessoais
revoke select on acao_ciclo from anon;
grant select (acao_id, ano, situacao, situacao_origem, publicar_relato) on acao_ciclo to anon;

-- vistas: só leitura
revoke insert, update, delete, truncate on vw_acao_ciclo_publico, vw_atualizado_em, vw_execucao_macro from anon, authenticated;

-- escrita direta só na proposta de alteração (URS e CEAR); o resto passa pelas funções da CEAR
grant insert, update on alteracao to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- funções usadas pelas regras de acesso
grant execute on function eh_cear(), urs_do_usuario(), pode_editar_macro(int) to anon, authenticated;
