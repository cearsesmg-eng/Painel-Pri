-- Situação "retirado": o indicador e as ações deixam de aparecer e de contar no ciclo. Os registros continuam guardados. Não altera dados.
alter table indicador_ciclo drop constraint indicador_ciclo_situacao_check;
alter table indicador_ciclo add constraint indicador_ciclo_situacao_check
  check (situacao in ('alcancada','em_progresso','abaixo','em_apuracao','nao_apurado','sem_regra','excluida','retirado'));
create or replace view vw_execucao_macro as
  select i.codigo_macro, ac.ano,
         count(*) filter (where ac.situacao = 'realizada')     as realizadas,
         count(*) filter (where ac.situacao = 'nao_realizada') as nao_realizadas,
         count(*) filter (where ac.situacao = 'em_apuracao')   as em_apuracao,
         count(*) filter (where ac.situacao = 'excluida')      as excluidas,
         count(*) filter (where ac.situacao = 'nao_apurado')   as nao_apurado,
         round(100.0 * count(*) filter (where ac.situacao = 'realizada')
               / nullif(count(*) filter (where ac.situacao::text in ('realizada','em_andamento','nao_realizada')), 0), 1) as pct_execucao,
         count(*) filter (where ac.situacao::text = 'em_andamento') as em_andamento
    from acao_ciclo ac join acao a on a.id = ac.acao_id join indicador i on i.id = a.indicador_id
   where a.ativo and not exists (select 1 from indicador_ciclo r where r.indicador_id = i.id and r.ano = ac.ano and r.situacao = 'retirado')
   group by i.codigo_macro, ac.ano;
revoke insert, update, delete, truncate on vw_execucao_macro from anon, authenticated;
grant select on vw_execucao_macro to anon, authenticated;
