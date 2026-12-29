-- Observações da CEAR de 29/12/2026. Tudo ou nada. Não altera situação, resultado, meta nem contagem.
begin;
select set_config('pri.importando', 'sim', true);
select set_config('pri.justificativa', 'Observações definidas pela CEAR (29/12/2026)', true);
create temp table antes_obs on commit drop as select (select md5(string_agg((to_jsonb(c) - 'observacao')::text, '|' order by acao_id, ano)) from acao_ciclo c) h_acao, (select md5(string_agg((to_jsonb(i) - 'nota')::text, '|' order by indicador_id, ano)) from indicador_ciclo i) h_ind;
-- Observação da CEAR em uma ação, exibida no painel público. Não altera situação nem contagem.
alter table acao_ciclo add column if not exists observacao text;
create or replace view vw_acao_ciclo_publico as
  select acao_id, ano, situacao, case when publicar_relato then relato end as relato, situacao_origem, observacao
    from acao_ciclo;
revoke insert, update, delete, truncate on vw_acao_ciclo_publico from anon, authenticated;
grant select on vw_acao_ciclo_publico to anon, authenticated;
do $obs$
declare n int;
begin
  update acao_ciclo set observacao = 'Checklist marcado, sem relato da macrorregião.' where acao_id = '3106-I10-A1' and ano = 2026 and situacao::text = 'realizada' and relato is not distinct from null and observacao is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: %', '3106-I10-A1'; end if;
  update acao_ciclo set observacao = 'Checklist marcado, sem relato da macrorregião.' where acao_id = '3110-I1-A4' and ano = 2026 and situacao::text = 'realizada' and relato is not distinct from null and observacao is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: %', '3110-I1-A4'; end if;
  update acao_ciclo set observacao = 'Checklist marcado, sem relato da macrorregião.' where acao_id = '3110-I5-A1' and ano = 2026 and situacao::text = 'realizada' and relato is not distinct from null and observacao is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: %', '3110-I5-A1'; end if;
  update acao_ciclo set observacao = 'Checklist marcado, sem relato da macrorregião.' where acao_id = '3110-I5-A3' and ano = 2026 and situacao::text = 'realizada' and relato is not distinct from null and observacao is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: %', '3110-I5-A3'; end if;
  update acao_ciclo set observacao = 'O relato informa pedido de exclusão deste indicador.' where acao_id = '3107-I2-A2' and ano = 2026 and situacao::text = 'realizada' and relato is not distinct from 'No formulário de solicitação de alteração do PRI foi solicitado a excluir o indicador em razão da descontinuidade do SISAB e da impossibilidade de realizar sua apuração e monitoramento pelo SIAPS, comprometendo o acompanhamento dos resultados e das metas pactuadas no PRI/MG.' and observacao is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: %', '3107-I2-A2'; end if;
  update acao_ciclo set observacao = 'O relato informa pedido de exclusão deste indicador.' where acao_id = '3107-I3-A1' and ano = 2026 and situacao::text = 'realizada' and relato is not distinct from 'Foi solicitado a exclusão desse indicador informalmente, em época anterior, pois ele não é mais monitorado. A exclusão do indicador no formulário de solicitação de alteração do PRI não foi solicitado , devido férias da Coordenadora Cases GRS/UBÁ , sendo que o assunto não foi discutido entre as Cases das outras Regionais.' and observacao is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: %', '3107-I3-A1'; end if;
  update acao_ciclo set observacao = 'O relato informa que esta ação não foi realizada.' where acao_id = '3107-I5-A1' and ano = 2026 and situacao::text = 'realizada' and relato is not distinct from 'No ano de 2026 não foram realizadas capacitações para os profissionais da APS pela equipe do NEP-SAMU-CISDESTE' and observacao is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: %', '3107-I5-A1'; end if;
  update acao_ciclo set observacao = 'O relato informa que esta ação não foi realizada.' where acao_id = '3107-I8-A1' and ano = 2026 and situacao::text = 'realizada' and relato is not distinct from 'URS/UBÁ - Nenhuma ação foi realizada neste sentido pela CASES Ubá sendo que a mesma se coloca a disposição para integrar o grupo de estuado tão logo o mesmo seja formalizado ou instituído.URS/LEOPOLDINA - Não conseguimos compor referido grupo, que pela complexidade e pactuação do procedimento também entendemos ter que se dá em âmbito macrorregional. Há que se verificar a possibilidade e mesmo a pertinência/necessidade de criação de um grupo para este específico fim. SRS/JUIZ DE FORA - Nenhuma ação foi realizada neste sentido pela CASES Juiz de Fora por não identificarmos gargalos na realização dos procedimentos' and observacao is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: %', '3107-I8-A1'; end if;
  update acao_ciclo set observacao = 'O relato informa que esta ação não foi realizada.' where acao_id = '3107-I10-A1' and ano = 2026 and situacao::text = 'realizada' and relato is not distinct from 'Essa ação não foi realizada. Algumas qualificações ocorreram em 2025.' and observacao is null;
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: %', '3107-I10-A1'; end if;
  update indicador_ciclo set nota = 'Este indicador não se aplica mais, pela desmobilização da Central de Regulação na Macro Norte. Não foi excluído do plano.' where indicador_id = '3108-I11' and ano = 2026 and situacao = 'sem_regra' and nota = 'O relato informa que o indicador não se aplica mais, pela desmobilização da Central de Regulação. Definição pendente na CEAR.';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: %', '3108-I11'; end if;
  update indicador_ciclo set nota = 'Há pedido de exclusão deste indicador. O relato informa que não há política estadual que contemple a implantação.' where indicador_id = '3104-I3' and ano = 2026 and situacao = 'excluida' and nota = 'Excluído a pedido da área: não há política estadual que contemple a implantação.';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'Registro diferente do esperado, nada foi gravado: %', '3104-I3'; end if;
  if exists (select 1 from antes_obs where h_acao <> (select md5(string_agg((to_jsonb(c) - 'observacao')::text, '|' order by acao_id, ano)) from acao_ciclo c)
     or h_ind <> (select md5(string_agg((to_jsonb(i) - 'nota')::text, '|' order by indicador_id, ano)) from indicador_ciclo i)) then
    raise exception 'Outro dado foi alterado, nada foi gravado.'; end if;
end $obs$;
insert into painel_atualizacao(descricao) values ('Observações da CEAR de 29/12/2026');
commit;
select acao_id as registro, situacao::text, observacao from acao_ciclo where observacao is not null union all select indicador_id, situacao, nota from indicador_ciclo order by 1;
