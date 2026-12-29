import { useEffect } from 'react'
import { useApp, BotaoTema, MapaMacro, GraficoSerie, TabelaPeriodos, SitInd } from '../componentes'
import { avisoAcao, contar, formatarMeta, formatarData, formatarNumero, formatarPct, formatarValor, NOME_PERIODO, NOME_PERIODO_LONGO, nomeIndicador, ROTULO_ACAO, situacaoIndicador, situacoesMacro } from '../calc'
import { useCiclo, SeletorCiclo } from './Macro'
import { ir } from '../componentes'

// Relatório da macro: A4 vertical, preto e branco, paginação automática (memória única, Parte 3.6).
// "Salvar como PDF" pelo diálogo de impressão do navegador. Rodapé com "Página X de N" via @page.
export default function Relatorio({ codigo, params }: { codigo: number; params: URLSearchParams }) {
  const { ix, base } = useApp()
  const ano = useCiclo(params)
  const m = ix.macro(codigo)
  const ciclo = ix.ciclo.get(ano)!
  const c = contar(situacoesMacro(ix, codigo, ano))
  const inds = ix.indicadores(codigo, ano)
  useEffect(() => {
    const st = document.createElement('style')
    st.textContent = `@page { size: A4 portrait; margin: 14mm 13mm 18mm;
      @bottom-left { content: "SES/MG · SUBR · CEAR · Dados atualizados em ${formatarData(base.atualizado_em)}"; font: 8pt 'Atkinson Hyperlegible', sans-serif; color: #444; }
      @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 700 8pt 'Atkinson Hyperlegible', sans-serif; } }`
    document.head.appendChild(st); document.title = `Relatório PRI · Macrorregião ${m.nome} · Ciclo ${ano}`
    return () => { st.remove(); document.title = 'Painel do PRI — SES/MG' }
  }, [m.nome, ano, base.atualizado_em])
  return (
    <div className="relatorio">
      <div className="barra-impressao nao-imprimir">
        <a className="btn" href={`#/macro/${codigo}?ciclo=${ano}`}>‹ Voltar à macro</a>
        <SeletorCiclo ano={ano} aoMudar={a => ir(`/macro/${codigo}/relatorio?ciclo=${a}`)} />
        <button className="btn prim" onClick={() => print()}>⤓ Salvar em PDF / imprimir</button>
        <span className="peq suave">No diálogo, escolha "Salvar como PDF", papel A4, retrato.{window.self !== window.top ? ' Se o diálogo não abrir, abra o painel em uma aba própria.' : ''}</span>
        <BotaoTema />
      </div>
      <article className="folha">
        <header className="capa">
          <div>
            <div className="peq">Secretaria de Estado de Saúde de Minas Gerais<br />Subsecretaria de Regionalização · CEAR</div>
            <div className="rotulo" style={{ marginTop: 18 }}>Relatório do Planejamento Regional Integrado</div>
            <h1 style={{ fontSize: 42 }}>Macrorregião {m.nome}</h1>
            <div style={{ fontFamily: 'var(--titulo)', fontSize: 17 }}>Ciclo {ano} · {ciclo.dados_ate ? `dados até o ${NOME_PERIODO_LONGO[ciclo.dados_ate]}` : 'sem períodos apurados'}{ciclo.situacao === 'aberto' ? ' (em coleta)' : ''}</div>
            <div style={{ marginTop: 10 }}><span className="chip-linha" style={{ color: '#111' }}><i style={{ background: '#111' }} />{m.linha_cuidado}</span></div>
          </div>
          <div style={{ width: 210 }}><MapaMacro codigo={codigo} largura={210} pb /></div>
        </header>
        <section>
          <span className="caixa-titulo">Prioridade sanitária da macrorregião</span>
          <p style={{ fontFamily: 'var(--titulo)', fontWeight: 600, fontSize: 15, margin: '8px 0' }}>{m.prioridade_oficial}</p>
          <p className="peq"><b>Diretriz:</b> {ix.diretriz(codigo) || 'não informada'}</p>
          <div className="quatro"><div><b>{m.n_municipios}</b><small>municípios</small></div><div><b>{m.n_microrregioes}</b><small>microrregiões</small></div><div><b>{formatarNumero(m.populacao_ibge_2025)}</b><small>habitantes · IBGE 2025</small></div><div><b style={{ fontSize: 18 }}>{m.urs.join(' / ')}</b><small>URS</small></div></div>
        </section>
        <section>
          <span className="caixa-titulo">Resumo do ciclo</span>
          <div style={{ marginTop: 10 }}>
            <div className="bloco-nao-quebrar" style={{ border: '2px solid #111', borderTopWidth: 6, padding: 12, borderRadius: 4, display: 'grid', gridTemplateColumns: 'auto 1fr 2fr', gap: 18, alignItems: 'center', marginBottom: 12 }}>
              <b className="num" style={{ fontSize: 44 }}>{formatarPct(c.pct)}</b><div className="peq">de execução das ações<br />Total: <b>{c.total}</b> ações</div>
              <div className="peq" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(74px, 1fr))', gap: 6 }}><span>Executadas<br /><b>{c.realizada}</b></span><span>Em andamento<br /><b>{c.em_andamento}</b></span><span>Não iniciadas<br /><b>{c.nao_realizada}</b></span>{c.em_apuracao > 0 && <span>Em apuração<br /><b>{c.em_apuracao}</b></span>}{c.nao_apurado > 0 && <span>Não apuradas<br /><b>{c.nao_apurado}</b></span>}{c.excluida > 0 && <span>Excluídas a pedido da área<br /><b>{c.excluida}</b></span>}</div>
            </div>
            <table className="tab"><thead><tr><th>Indicador</th><th className="n">Resultado</th><th className="n">Meta {ano}</th><th>Situação</th></tr></thead>
              <tbody>{inds.map(i => { const av = situacaoIndicador(ix, i, ano); return <tr key={i.id} className="bloco-nao-quebrar"><td><b>{i.numero}.</b> {nomeIndicador(i)}<br /><span className="peq suave">Objetivo {ix.b.objetivos.find(o => o.id === i.objetivo_id)?.numero}</span></td><td className="n">{av.valor !== null ? formatarValor(av.valor, i) : av.texto || '—'}</td><td className="n">{formatarMeta(ix.meta(i.id, ano), i)}</td><td><SitInd s={av.situacao} /></td></tr> })}</tbody></table>
          </div>
          <p className="peq suave">Como ler: percentual de execução = executadas ÷ (executadas + em andamento + não iniciadas). Ações em apuração ou excluídas a pedido da área aparecem no relatório, mas não entram na conta. "Resultado" é o valor mais recente apurado no ciclo.</p>
        </section>
        {ix.objetivos(codigo).map(o => {
          const is = inds.filter(i => i.objetivo_id === o.id)
          return <section key={o.id} className="objetivo-rel">
            <div className="faixa-obj"><div><b className="num" style={{ fontSize: 26 }}>Objetivo {o.numero}</b><br /><small>{is.length} indicador{is.length === 1 ? '' : 'es'}</small></div><div>{o.descricao || 'Descrição não informada na planilha.'}</div></div>
            {is.map(i => <QuadroIndicador key={i.id} indId={i.id} ano={ano} />)}
          </section>
        })}
        <section className="bloco-nao-quebrar" style={{ marginTop: 20, borderTop: '2px solid #111', paddingTop: 10 }}>
          <b>Sobre este relatório.</b> <span className="peq">Gerado a partir do Painel do PRI, com as informações enviadas pela URS de referência da macrorregião. Dúvidas ou atualizações: CEAR · near@saude.mg.gov.br. Fontes: Planos de Ação - PRI apuração {ano}; Planilha de Regionalização Versão 2026 (população Censo IBGE 2025); Prioridades Sanitárias do PRI (01/02/2024).</span>
        </section>
      </article>
    </div>
  )
}

function QuadroIndicador({ indId, ano }: { indId: string; ano: number }) {
  const { ix } = useApp()
  const i = ix.b.indicadores.find(x => x.id === indId)!
  const av = situacaoIndicador(ix, i, ano)
  const POL: Record<string, string> = { maior_melhor: '↗ Maior melhor', menor_melhor: '↘ Menor melhor', nao_se_aplica: 'Não se aplica' }
  const f = (r: string, v: React.ReactNode) => <div className="f"><div className="rotulo">{r}</div><div>{v || <i>Informação a cadastrar</i>}</div></div>
  const acoes = ix.acoes(i.id)
  return (
    <div className="quadro-ind">
      <div className="faixa-ind"><span className="bola cheia">{i.numero > 900 ? '?' : i.numero}</span><div><div className="rotulo">Indicador {i.numero}</div><b>{i.nome}</b></div><span style={{ marginLeft: 'auto' }}><SitInd s={av.situacao} /></span></div>
      {ix.indicadorCiclo(i.id, ano)?.nota && <div className="obs-cear" style={{ margin: '8px 12px 0' }}><b>Observação:</b> {av.nota}</div>}
      <div className="corpo-ind">
        <div className="ficha">
          {f('Meta, na íntegra', i.meta_texto)}
          <div className="dois">{f('Polaridade', i.polaridade && POL[i.polaridade])}{f('Unidade', i.unidade)}</div>
          <div className="dois">{f('Periodicidade', i.periodicidade)}{f('Valor de referência', i.valor_referencia_texto)}</div>
          <div className="dois">{f(`Meta ${ano}`, ix.meta(i.id, ano) && formatarMeta(ix.meta(i.id, ano), i))}{f('Resultado mais recente', av.valor !== null ? `${formatarValor(av.valor, i)} (${NOME_PERIODO[av.periodo!]} ${ano})` : av.texto || (av.situacao === 'em_apuracao' ? 'Ainda sem valores neste ciclo' : null))}</div>
          <div className="dois">{f('Fonte', i.fonte)}{f('Fórmula de cálculo', i.formula)}</div>
        </div>
        <div><span className="rotulo">Série histórica</span><GraficoSerie ind={i} largura={420} altura={190} pb /><TabelaPeriodos ind={i} /></div>
      </div>
      <div style={{ padding: '0 12px 10px' }}>
        <span className="rotulo">Ações desenvolvidas</span>
        <table className="tab"><thead><tr><th style={{ width: '38%' }}>Ação</th><th>Relato da macrorregião</th><th style={{ width: 120 }}>Situação</th></tr></thead>
          <tbody>{acoes.map(a => { const ac = ix.acaoCiclo(a.id, ano); return <tr key={a.id}><td><b>{a.descricao}</b></td><td className="peq">{ac?.relato || '—'}{ac?.observacao && <div className="obs-cear"><b>Observação:</b> {ac.observacao}</div>}</td><td className="peq">{ac ? ROTULO_ACAO[ac.situacao] : '—'}{avisoAcao(ac?.situacao_origem) && <><br /><i>{avisoAcao(ac?.situacao_origem)}</i></>}</td></tr> })}
            {!acoes.length && <tr><td colSpan={3} className="suave">Nenhuma ação cadastrada.</td></tr>}</tbody></table>
      </div>
    </div>
  )
}
