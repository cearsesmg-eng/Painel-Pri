import { useState } from 'react'
import { useApp } from '../componentes'
import { contar, formatarPct, formatarMeta, formatarValor, NOME_PERIODO, NOME_PERIODO_LONGO, nomeIndicador, ROTULO_IND, resultadoRecente, resumoContagem, situacaoIndicador, situacoesMacro } from '../calc'

// Comparação entre ciclos. Só calcula variação quando os períodos são equivalentes.
export default function Comparar({ params }: { params: URLSearchParams }) {
  const { base, ix } = useApp()
  const anos = ix.anos
  const [a, setA] = useState(anos.length > 1 ? anos[anos.length - 2] : anos[0])
  const [b, setB] = useState(anos[anos.length - 1])
  const [macro, setMacro] = useState(Number(params.get('macro')) || 0)
  const [per, setPer] = useState('')
  const macros = [...base.macros].sort((x, y) => x.nome.localeCompare(y.nome)).filter(m => !macro || m.codigo === macro)
  const pp = (x: number | null, y: number | null) => (x === null || y === null ? '—' : `${y - x >= 0 ? '+' : ''}${(y - x).toFixed(1).replace('.', ',')} p.p.`)
  return (
    <main className="pagina"><div className="miolo">
      <div className="trilha"><span><a href="#/">Início</a> › Comparar ciclos</span></div>
      <h1 style={{ fontSize: 38 }}>Comparar ciclos do PRI</h1>
      <div className="secao filtros" style={{ gap: 14 }}>
        <label className="campo" style={{ margin: 0 }}><span>Ciclo A</span><select value={a} onChange={e => setA(+e.target.value)}>{anos.map(x => <option key={x}>{x}</option>)}</select></label>
        <label className="campo" style={{ margin: 0 }}><span>Ciclo B</span><select value={b} onChange={e => setB(+e.target.value)}>{anos.map(x => <option key={x}>{x}</option>)}</select></label>
        <label className="campo" style={{ margin: 0 }}><span>Macrorregião</span><select value={macro} onChange={e => setMacro(+e.target.value)}><option value={0}>Todas</option>{[...base.macros].sort((x, y) => x.nome.localeCompare(y.nome)).map(m => <option key={m.codigo} value={m.codigo}>{m.nome}</option>)}</select></label>
        <label className="campo" style={{ margin: 0 }}><span>Indicadores: período comparado</span><select value={per} onChange={e => setPer(e.target.value)}><option value="">mais recente de cada ciclo</option>{['Q1', 'Q2', 'Q3'].map(p => <option key={p} value={p}>{NOME_PERIODO_LONGO[p]} dos dois ciclos</option>)}</select></label>
      </div>
      <div className="aviso info" style={{ marginBottom: 16 }}>Ciclo {a}: {ix.ciclo.get(a)?.periodos_cobertos.map(p => NOME_PERIODO[p]).join(', ')} ({ix.ciclo.get(a)?.situacao === 'fechado' ? 'encerrado' : 'em coleta'}). Ciclo {b}: {ix.ciclo.get(b)?.periodos_cobertos.map(p => NOME_PERIODO[p]).join(', ')} ({ix.ciclo.get(b)?.situacao === 'fechado' ? 'encerrado' : 'em coleta'}). A variação só é calculada quando os dois resultados se referem ao mesmo quadrimestre ou semestre.</div>
      <div className="secao rolar-x">
        <h2>Execução dos planos de ação</h2>
        <table className="tab"><thead><tr><th>Macrorregião</th><th>{a}: ações</th><th className="n">{a}: execução</th><th>{b}: ações</th><th className="n">{b}: execução</th><th className="n">Variação</th></tr></thead>
          <tbody>{macros.map(m => { const ca = contar(situacoesMacro(ix, m.codigo, a)), cb = contar(situacoesMacro(ix, m.codigo, b)); return <tr key={m.codigo}>
            <td><a href={`#/macro/${m.codigo}`}>{m.nome}</a></td><td className="peq">{resumoContagem(ca)}</td><td className="n"><b>{formatarPct(ca.pct)}</b></td><td className="peq">{resumoContagem(cb)}</td><td className="n"><b>{formatarPct(cb.pct)}</b></td><td className="n">{pp(ca.pct, cb.pct)}</td></tr> })}</tbody></table>
      </div>
      {macro > 0 && <div className="secao rolar-x">
        <h2>Indicadores · {ix.macro(macro).nome}</h2>
        <table className="tab"><thead><tr><th>Indicador</th><th className="n">Resultado {a}</th><th className="n">Meta {a}</th><th className="n">Resultado {b}</th><th className="n">Meta {b}</th><th className="n">Variação</th></tr></thead>
          <tbody>{ix.indicadores(macro).filter(i => !ix.retirado(i.id, a) || !ix.retirado(i.id, b)).map(i => {
            const ra = resultadoRecente(ix, i, a, per || undefined), rb = resultadoRecente(ix, i, b, per || undefined)
            const ma = ix.meta(i.id, a), mb = ix.meta(i.id, b)
            const equivalente = ra && rb && ra.periodo === rb.periodo && ra.valor !== null && rb.valor !== null
            let v = '—'
            if (equivalente) v = i.unidade === 'percentual' ? pp(ra!.valor! * (ra!.valor! <= 1.5 ? 100 : 1), rb!.valor! * (rb!.valor! <= 1.5 ? 100 : 1)) : ra!.valor ? `${((rb!.valor! - ra!.valor!) / Math.abs(ra!.valor!) * 100).toFixed(1).replace('.', ',')}%` : '—'
            const cel = (r: typeof ra, ano: number) => r ? <>{formatarValor(r.valor, i, r.texto)}<br /><span className="peq suave">{NOME_PERIODO[r.periodo]} {ano}</span></> : ix.retirado(i.id, ano) ? '—' : <span className="suave peq">{ROTULO_IND[situacaoIndicador(ix, i, ano, per || undefined).situacao].toLowerCase()}</span>
            return <tr key={i.id}><td><b>{i.numero}.</b> {nomeIndicador(i)}</td><td className="n">{cel(ra, a)}</td><td className="n">{formatarMeta(ma, i)}</td><td className="n">{cel(rb, b)}</td><td className="n">{formatarMeta(mb, i)}</td>
              <td className="n">{v}{!equivalente && ra && rb && <><br /><span className="peq suave">períodos diferentes</span></>}</td></tr>
          })}</tbody></table>
        <p className="peq suave">Fonte: Planos de Ação - PRI apuração {a} e {b} (abas PA-), com alterações aprovadas pela CEAR.</p>
      </div>}
      {!macro && <p className="suave">Escolha uma macrorregião para comparar os indicadores.</p>}
    </div></main>
  )
}
