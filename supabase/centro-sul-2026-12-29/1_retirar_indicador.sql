-- Centro Sul (3102), Indicador 3: retirado das telas do ciclo 2026 (CEAR, 29/12/2026). Tudo ou nada.
-- Nenhuma ação, meta ou resultado é apagado ou alterado. O ciclo 2025 não muda.
begin;
select set_config('pri.importando', 'sim', true);
select set_config('pri.justificativa', 'Retirada do Indicador 3 da Centro Sul no ciclo 2026 (CEAR, 29/12/2026)', true);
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
insert into indicador_ciclo (indicador_id, ano, situacao, nota) values
  ('3102-I3', 2026, 'retirado', 'Indicador retirado do ciclo 2026. A planilha de 2026 registra a exclusão de todo o indicador.');
insert into painel_atualizacao(descricao) values ('Retirada do Indicador 3 da Centro Sul no ciclo 2026 (29/12/2026)');
commit;
select ano, sum(realizadas + nao_realizadas + em_andamento + em_apuracao + excluidas + nao_apurado) as acoes, sum(realizadas) as executadas,
       sum(nao_realizadas) as nao_iniciadas, sum(em_apuracao) as em_apuracao, sum(excluidas) as excluidas, (select count(*) from indicador_ciclo) as indicadores_com_decisao,
       (select md5(string_agg(to_jsonb(c)::text, '|' order by acao_id, ano)) from acao_ciclo c) as conferencia
  from vw_execucao_macro group by ano order by ano;
