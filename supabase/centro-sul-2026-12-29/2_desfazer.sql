-- Desfaz a retirada: o Indicador 3 da Centro Sul volta a aparecer no ciclo 2026.
begin;
select set_config('pri.importando', 'sim', true);
select set_config('pri.justificativa', 'Desfaz a retirada do Indicador 3 da Centro Sul no ciclo 2026', true);
delete from indicador_ciclo where indicador_id = '3102-I3' and ano = 2026 and situacao = 'retirado';
commit;
