import { useMemo, useState } from 'react'
import { useApp, SitInd } from '../componentes'
import { contar, corLinha, formatarNumero, formatarPct, NOME_PERIODO_LONGO, situacaoIndicador, situacoesMacro } from '../calc'
import type { SituacaoIndicador } from '../tipos'

// Visão geral de Minas: cartões e quadro por macro, todos calculados da base e sensíveis aos filtros.
// Ordem alfabética, sem ranking (memória única, Parte 5).
export default function Minas() {
  const { base, ix } = useApp()
  const [ano, setAno] = useState(ix.anoRecente)
  const [ate, setAte] = useState('')
  const [macro, setMacro] = useState(0)
  const [linha, setLinha] = useState('')
  const macros = base.macros.filter(m => (!macro || m.codigo === macro) && (!linha || m.linha_cuidado === linha)).sort((a, b) => a.nome.localeCompare(b.nome))
  const linhas = [...new Set(base.macros.map(m => m.linha_cuidado).filter(Boolean))] as string[]
  const ciclo = ix.ciclo.get(ano)!
  const dados = useMemo(() => macros.map(m => {
    const c = contar(situacoesMacro(ix, m.codigo, ano))
    const sit: Record<string, number> = {}
    for (const i of ix.indicadores(m.codigo, ano)) { const s = situacaoIndicador(ix, i, ano, ate || undefined).situacao; sit[s] = (sit[s] || 0) + 1 }
    return { m, c, sit, obj: ix.objetivos(m.codigo).length, ind: ix.indicadores(m.codigo, ano).length }
  }), [macros, ix, ano, ate])
  const tot = contar(macros.flatMap(m => situacoesMacro(ix, m.codigo, ano)))
  const sitTot: Record<string, number> = {}
  for (const d of dados) for (const [k, v] of Object.entries(d.sit)) sitTot[k] = (sitTot[k] || 0) + v
  return (
    <main className="pagina"><div className="miolo">
      <div className="trilha"><span><a href="#/">Início</a> › Números de Minas</span><a href="#/comparar">⇄ Comparar ciclos</a></div>
      <h1 style={{ fontSize: 40 }}>O PRI em Minas Gerais</h1>
      <p className="suave">Soma das ações e dos indicadores das macrorregiões selecionadas. {ciclo.situacao === 'aberto' ? `Ciclo ${ano} em coleta.` : `Ciclo ${ano} encerrado.`}</p>
      <div className="secao filtros" style={{ gap: 14 }}>
        <label className="campo" style={{ margin: 0 }}><span>Ano</span><select value={ano} onChange={e => { setAno(+e.target.value); setAte('') }}>{ix.anos.map(a => <option key={a}>{a}</option>)}</select></label>
        <label className="campo" style={{ margin: 0 }}><span>Indicadores até o</span><select value={ate} onChange={e => setAte(e.target.value)}><option value="">período mais recente</option>{['Q1', 'Q2', 'Q3'].map(p => <option key={p} value={p}>{NOME_PERIODO_LONGO[p]}</option>)}</select></label>
        <label className="campo" style={{ margin: 0 }}><span>Macrorregião</span><select value={macro} onChange={e => setMacro(+e.target.value)}><option value={0}>Todas</option>{[...base.macros].sort((a, b) => a.nome.localeCompare(b.nome)).map(m => <option key={m.codigo} value={m.codigo}>{m.nome}</option>)}</select></label>
        <label className="campo" style={{ margin: 0 }}><span>Linha de cuidado (prioridade)</span><select value={linha} onChange={e => setLinha(e.target.value)}><option value="">Todas</option>{linhas.map(l => <option key={l}>{l}</option>)}</select></label>
      </div>
      <div className="cartoes" style={{ marginBottom: 18 }}>
        <div className="c"><small>Execução das ações</small><b>{formatarPct(tot.pct)}</b></div>
        <div className="c"><small>Total de ações</small><b>{formatarNumero(tot.total)}</b></div>
        <div className="c"><small>Executadas</small><b style={{ color: 'var(--verde-esc)' }}>{tot.realizada}</b></div>
        <div className="c"><small>Em andamento</small><b>{tot.em_andamento}</b></div>
        <div className="c"><small>Não iniciadas</small><b>{tot.nao_realizada}</b></div>
        {tot.em_apuracao > 0 && <div className="c"><small>Em apuração</small><b>{tot.em_apuracao}</b></div>}
        {tot.excluida > 0 && <div className="c"><small>Excluídas a pedido da área</small><b>{tot.excluida}</b></div>}
        {tot.nao_apurado > 0 && <div className="c"><small>Não apuradas (ciclo encerrado)</small><b>{tot.nao_apurado}</b></div>}
        <div className="c"><small>Objetivos</small><b>{dados.reduce((s, d) => s + d.obj, 0)}</b></div>
        <div className="c"><small>Indicadores</small><b>{dados.reduce((s, d) => s + d.ind, 0)}</b></div>
        <div className="c"><small>Macrorregiões</small><b>{macros.length}</b></div>
      </div>
      <div className="secao">
        <h2>Situação dos indicadores · {ano}{ate ? ` · até o ${NOME_PERIODO_LONGO[ate]}` : ''}</h2>
        <div className="filtros" style={{ gap: 22, marginTop: 10 }}>
          {(['alcancada', 'em_progresso', 'abaixo', 'em_apuracao', 'nao_apurado', 'sem_regra', 'excluida'] as SituacaoIndicador[]).filter(s => sitTot[s]).map(s => <span key={s}><SitInd s={s} /> <b className="num" style={{ fontSize: 22, marginLeft: 6 }}>{sitTot[s]}</b></span>)}
        </div>
        <p className="peq suave">"Resultado informado": há valor, mas a regra de alcance ainda não foi validada (meta relativa, de implantação, qualitativa ou sem polaridade).</p>
      </div>
      <div className="secao rolar-x">
        <h2>Por macrorregião</h2>
        <p className="peq suave">Ordem alfabética. Percentual = executadas ÷ (executadas + em andamento + não iniciadas).</p>
        <table className="tab"><thead><tr><th>Macrorregião</th><th>Linha de cuidado</th><th className="n">Obj.</th><th className="n">Ind.</th><th className="n">Ações</th><th className="n">Executadas</th><th className="n">Em andamento</th><th className="n">Não iniciadas</th><th className="n">Em apuração</th><th className="n">Excluídas</th><th style={{ width: 170 }}>Execução</th></tr></thead>
          <tbody>{dados.map(({ m, c, obj, ind }) => <tr key={m.codigo}>
            <td><a href={`#/macro/${m.codigo}?ciclo=${ano}`}><b>{m.nome}</b></a></td>
            <td><span className="cor-linha" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: corLinha(m.linha_cuidado)[0], marginRight: 6 }} />{m.linha_cuidado}</td>
            <td className="n">{obj}</td><td className="n">{ind}</td><td className="n">{c.total}</td><td className="n">{c.realizada}</td><td className="n">{c.em_andamento}</td><td className="n">{c.nao_realizada}</td><td className="n">{c.em_apuracao + c.nao_apurado}</td><td className="n">{c.excluida}</td>
            <td>{c.pct === null ? <span className="suave peq">{ciclo.situacao === 'aberto' ? 'em apuração' : 'não apurado'}</span> : <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><div className="barra clara" style={{ flex: 1 }}><i style={{ width: c.pct + '%' }} /></div><b className="num" style={{ fontSize: 14 }}>{formatarPct(c.pct)}</b></div>}</td>
          </tr>)}</tbody></table>
        <p className="peq suave" style={{ marginTop: 10 }}>Fonte: Planos de Ação - PRI apuração {ix.anos.join(' e ')} (abas PA-), com as alterações aprovadas pela CEAR no painel.</p>
      </div>
    </div></main>
  )
}
