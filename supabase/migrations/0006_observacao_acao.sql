-- Observação da CEAR em uma ação, exibida no painel público. Não altera situação nem contagem.
alter table acao_ciclo add column if not exists observacao text;
create or replace view vw_acao_ciclo_publico as
  select acao_id, ano, situacao, case when publicar_relato then relato end as relato, situacao_origem, observacao
    from acao_ciclo;
revoke insert, update, delete, truncate on vw_acao_ciclo_publico from anon, authenticated;
grant select on vw_acao_ciclo_publico to anon, authenticated;
