-- Desfaz a exclusão do Indicador 3 da Centro Sul no ciclo 2026.
begin;
select set_config('pri.importando', 'sim', true);
select set_config('pri.justificativa', 'Desfaz a exclusão do Indicador 3 da Centro Sul no ciclo 2026', true);
update acao_ciclo set situacao = 'em_apuracao', situacao_origem = 'sem_resposta'
 where ano = 2026 and acao_id in ('3102-I3-A1', '3102-I3-A2') and situacao::text = 'excluida' and situacao_origem = 'decisao_cear';
delete from indicador_ciclo where indicador_id = '3102-I3' and ano = 2026 and situacao = 'excluida';
commit;
