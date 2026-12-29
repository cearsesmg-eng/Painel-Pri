-- 4. Restauração. Usar SOMENTE para desfazer a correção.
-- Devolve indicadores, metas, resultados, ações e situações ao estado da cópia (copia_2026_feedback).
-- Atenção: edições feitas pela equipe nessas tabelas depois da cópia também são desfeitas.
begin;
select set_config('pri.importando', 'sim', true);
select set_config('pri.justificativa', 'Restauração da cópia de segurança', true);
delete from indicador_ciclo;
delete from acao_ciclo x where not exists (select 1 from copia_2026_feedback.acao_ciclo c where to_jsonb(c) = to_jsonb(x) - 'observacao');
delete from medicao x where not exists (select 1 from copia_2026_feedback.medicao c where to_jsonb(c) = to_jsonb(x));
delete from meta x where not exists (select 1 from copia_2026_feedback.meta c where to_jsonb(c) = to_jsonb(x));
update indicador x set codigo_macro = c.codigo_macro, objetivo_id = c.objetivo_id, numero = c.numero, ordem = c.ordem, nome = c.nome, nome_curto = c.nome_curto, meta_texto = c.meta_texto, unidade = c.unidade, unidade_origem = c.unidade_origem, polaridade = c.polaridade, polaridade_origem = c.polaridade_origem, tipo_meta = c.tipo_meta, regra_alcance_validada = c.regra_alcance_validada, periodicidade = c.periodicidade, valor_referencia = c.valor_referencia, valor_referencia_texto = c.valor_referencia_texto, ano_referencia = c.ano_referencia, fonte = c.fonte, formula = c.formula, serie_externa = c.serie_externa, ativo = c.ativo from copia_2026_feedback.indicador c where c.id = x.id and to_jsonb(c) <> to_jsonb(x);
insert into indicador select * from copia_2026_feedback.indicador on conflict do nothing;
update acao x set indicador_id = c.indicador_id, ordem = c.ordem, descricao = c.descricao, responsavel = c.responsavel, ativo = c.ativo from copia_2026_feedback.acao c where c.id = x.id and to_jsonb(c) <> to_jsonb(x);
insert into acao select * from copia_2026_feedback.acao on conflict do nothing;
insert into meta select * from copia_2026_feedback.meta on conflict do nothing;
insert into medicao select * from copia_2026_feedback.medicao on conflict do nothing;
insert into acao_ciclo select * from copia_2026_feedback.acao_ciclo on conflict do nothing;
delete from acao x where not exists (select 1 from copia_2026_feedback.acao c where c.id = x.id);
do $conf$ begin
  if exists (select to_jsonb(x) from indicador x except select to_jsonb(c) from copia_2026_feedback.indicador c) or exists (select to_jsonb(c) from copia_2026_feedback.indicador c except select to_jsonb(x) from indicador x) then raise exception 'Restauração incompleta em indicador, nada foi gravado.'; end if;
  if exists (select to_jsonb(x) from meta x except select to_jsonb(c) from copia_2026_feedback.meta c) or exists (select to_jsonb(c) from copia_2026_feedback.meta c except select to_jsonb(x) from meta x) then raise exception 'Restauração incompleta em meta, nada foi gravado.'; end if;
  if exists (select to_jsonb(x) from medicao x except select to_jsonb(c) from copia_2026_feedback.medicao c) or exists (select to_jsonb(c) from copia_2026_feedback.medicao c except select to_jsonb(x) from medicao x) then raise exception 'Restauração incompleta em medicao, nada foi gravado.'; end if;
  if exists (select to_jsonb(x) from acao x except select to_jsonb(c) from copia_2026_feedback.acao c) or exists (select to_jsonb(c) from copia_2026_feedback.acao c except select to_jsonb(x) from acao x) then raise exception 'Restauração incompleta em acao, nada foi gravado.'; end if;
  if exists (select to_jsonb(x) - 'observacao' from acao_ciclo x except select to_jsonb(c) from copia_2026_feedback.acao_ciclo c) or exists (select to_jsonb(c) from copia_2026_feedback.acao_ciclo c except select to_jsonb(x) - 'observacao' from acao_ciclo x) then raise exception 'Restauração incompleta em acao_ciclo, nada foi gravado.'; end if;
end $conf$;
insert into painel_atualizacao(descricao) values ('Restauração da cópia de segurança');
commit;
