-- Centro Sul (3102), Indicador 3: excluído no ciclo 2026 (CEAR, 29/12/2026). Tudo ou nada. O ciclo 2025 não muda.
begin;
select set_config('pri.importando', 'sim', true);
select set_config('pri.justificativa', 'Exclusão do Indicador 3 da Centro Sul no ciclo 2026 (CEAR, 29/12/2026)', true);
do $exc$
declare n int; antes text; depois text;
begin
  select md5(string_agg(to_jsonb(c)::text, '|' order by acao_id, ano)) into antes from acao_ciclo c
   where not (ano = 2026 and acao_id in ('3102-I3-A1', '3102-I3-A2'));
  update acao_ciclo set situacao = 'excluida', situacao_origem = 'decisao_cear'
   where ano = 2026 and acao_id in ('3102-I3-A1', '3102-I3-A2') and situacao::text = 'em_apuracao' and relato is null;
  get diagnostics n = row_count;
  if n <> 2 then raise exception 'Ações diferentes do esperado, nada foi gravado.'; end if;
  insert into indicador_ciclo (indicador_id, ano, situacao, nota) values
    ('3102-I3', 2026, 'excluida', 'Indicador excluído do plano. A planilha de 2026 registra a exclusão de todo o indicador.');
  select md5(string_agg(to_jsonb(c)::text, '|' order by acao_id, ano)) into depois from acao_ciclo c
   where not (ano = 2026 and acao_id in ('3102-I3-A1', '3102-I3-A2'));
  if antes is distinct from depois then raise exception 'Outro dado foi alterado, nada foi gravado.'; end if;
end $exc$;
insert into painel_atualizacao(descricao) values ('Exclusão do Indicador 3 da Centro Sul no ciclo 2026 (29/12/2026)');
commit;
select count(*) as acoes_2026, count(*) filter (where situacao::text = 'realizada') as executadas,
       count(*) filter (where situacao::text = 'nao_realizada') as nao_iniciadas, count(*) filter (where situacao::text = 'em_apuracao') as em_apuracao,
       count(*) filter (where situacao::text = 'excluida') as excluidas, (select count(*) from indicador_ciclo) as indicadores_com_decisao,
       (select md5(string_agg(to_jsonb(c)::text, '|' order by acao_id, ano)) from acao_ciclo c) as conferencia
  from acao_ciclo where ano = 2026;
