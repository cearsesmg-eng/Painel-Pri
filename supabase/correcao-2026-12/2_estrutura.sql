-- Painel do PRI · feedback da CEAR (28/12/2026): situação "Em andamento", situação do indicador definida pela CEAR
-- e origem da situação na vista pública. Não altera dados.

-- "Em andamento" só entra por registro da CEAR ou da URS.
alter type situacao_acao add value if not exists 'em_andamento' after 'realizada';

-- Situação do indicador definida pela CEAR para um ciclo. Prevalece sobre o cálculo do painel.
create table if not exists indicador_ciclo (
  indicador_id text not null references indicador(id) on delete restrict,
  ano          int  not null references ciclo(ano) on delete restrict,
  situacao     text not null check (situacao in ('alcancada','em_progresso','abaixo','em_apuracao','nao_apurado','sem_regra','excluida')),
  nota         text,
  primary key (indicador_id, ano)
);
alter table indicador_ciclo enable row level security;
drop policy if exists leitura_publica on indicador_ciclo;
drop policy if exists escrita_cear on indicador_ciclo;
create policy leitura_publica on indicador_ciclo for select using (true);
create policy escrita_cear on indicador_ciclo for all using (eh_cear()) with check (eh_cear());
revoke all on indicador_ciclo from anon, authenticated;
grant select on indicador_ciclo to anon, authenticated;
drop trigger if exists hist on indicador_ciclo;
create trigger hist after insert or update or delete on indicador_ciclo for each row execute function registrar_historico('indicador_id','ano');

-- A origem da situação permite exibir o aviso "Checklist marcado, sem relato" no painel público.
create or replace view vw_acao_ciclo_publico as
  select acao_id, ano, situacao, case when publicar_relato then relato end as relato, situacao_origem
    from acao_ciclo;

-- % de execução = executadas ÷ (executadas + em andamento + não iniciadas).
-- A comparação por texto permite usar o valor novo na mesma transação em que ele é criado.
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
   where a.ativo
   group by i.codigo_macro, ac.ano;
revoke insert, update, delete, truncate on vw_acao_ciclo_publico, vw_execucao_macro from anon, authenticated;
grant select on vw_acao_ciclo_publico, vw_execucao_macro to anon, authenticated;
