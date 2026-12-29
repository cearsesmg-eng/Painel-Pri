-- Desfaz as observações de 29/12/2026. A coluna observacao permanece, vazia.
begin;
select set_config('pri.importando', 'sim', true);
select set_config('pri.justificativa', 'Retirada das observações de 29/12/2026', true);
update acao_ciclo set observacao = null where acao_id = '3106-I10-A1' and ano = 2026;
update acao_ciclo set observacao = null where acao_id = '3110-I1-A4' and ano = 2026;
update acao_ciclo set observacao = null where acao_id = '3110-I5-A1' and ano = 2026;
update acao_ciclo set observacao = null where acao_id = '3110-I5-A3' and ano = 2026;
update acao_ciclo set observacao = null where acao_id = '3107-I2-A2' and ano = 2026;
update acao_ciclo set observacao = null where acao_id = '3107-I3-A1' and ano = 2026;
update acao_ciclo set observacao = null where acao_id = '3107-I5-A1' and ano = 2026;
update acao_ciclo set observacao = null where acao_id = '3107-I8-A1' and ano = 2026;
update acao_ciclo set observacao = null where acao_id = '3107-I10-A1' and ano = 2026;
update indicador_ciclo set nota = 'O relato informa que o indicador não se aplica mais, pela desmobilização da Central de Regulação. Definição pendente na CEAR.' where indicador_id = '3108-I11' and ano = 2026;
update indicador_ciclo set nota = 'Excluído a pedido da área: não há política estadual que contemple a implantação.' where indicador_id = '3104-I3' and ano = 2026;
commit;
