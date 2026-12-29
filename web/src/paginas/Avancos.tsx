import { useState } from 'react'
import { useApp, ChipLinha } from '../componentes'
import { contar, formatarPct, formatarMeta, formatarValor, nomeIndicador, NOME_PERIODO, ORDEM_ACAO, resumoContagem, ROTULO_ACAO, ROTULO_IND, serie, situacaoConsolidada, situacaoIndicador } from '../calc'
import type { Indicador, SituacaoAcao } from '../tipos'

// Avanços do plano de ação. Abre no ciclo mais recente, com a mesma situação e contagem das demais telas.
// Opção "todos os ciclos" (memória única, Parte 3.4): cada ação conta uma vez, "Executada" se foi realizada em algum ciclo; senão, a situação do ciclo mais recente.
export default function Avancos({ codigo }: { codigo: number }) {
  const { ix } = useApp()
  const [ano, setAno] = useState(ix.anoRecente)   // 0 = todos os ciclos
  const m = ix.macro(codigo)
  const inds = ix.indicadores(codigo, ano)
  const sitDe = (id: string) => (ano ? ix.acaoCiclo(id, ano)?.situacao ?? null : situacaoConsolidada(ix, id))
  const todas = inds.flatMap(i => ix.acoes(i.id).map(a => sitDe(a.id))).filter(Boolean) as SituacaoAcao[]
  const c = contar(todas)
  const ordem = ORDEM_ACAO
  return (
    <main className="pagina"><div className="miolo">
      <div className="trilha">
        <span><a href="#/">Início</a> › <a href={`#/macro/${codigo}`}>Macrorregião {m.nome}</a> › <b>Avanços do plano de ação</b></span>
        <label className="peq" style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span className="suave">Ações consideradas</span><select value={ano} onChange={e => setAno(+e.target.value)} style={{ border: '1.5px solid var(--borda)', borderRadius: 8, padding: '7px 10px', fontWeight: 700 }}>{[...ix.anos].reverse().map(a => <option key={a} value={a}>Ciclo {a}</option>)}<option value={0}>Todos os ciclos ({ix.anos.join(', ')})</option></select></label>
      </div>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', marginBottom: 16 }}>
        <h1 style={{ fontSize: 36 }}>Avanços do plano de ação</h1><ChipLinha linha={m.linha_cuidado} />
        <span style={{ marginLeft: 'auto', display: 'flex', gap: 10 }}>
          <a className="btn" href={`#/macro/${codigo}`}>‹ Voltar para a macro {m.nome}</a>
          <a className="btn prim" href={`#/macro/${codigo}/relatorio`}>⤓ Baixar resumo (PDF)</a>
        </span>
      </div>
      <div className="avancos-grade">
        <section className="cartao" style={{ padding: 18 }}>
          <span className="caixa-titulo verde">Ações por objetivo e indicador</span>
          {ix.objetivos(codigo).map(o => {
            const is = inds.filter(i => i.objetivo_id === o.id)
            const co = contar(is.flatMap(i => ix.acoes(i.id).map(a => sitDe(a.id))).filter(Boolean) as SituacaoAcao[])
            return <div key={o.id} style={{ marginTop: 16, borderLeft: '4px solid var(--verde-esc)', background: 'var(--realce-verde)', borderRadius: 6 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr 170px', gap: 12, alignItems: 'center', padding: '10px 12px' }}>
                <span className="caixa-titulo verde">Objetivo {o.numero}</span>
                <span className="peq">{o.descricao || <i className="suave">descrição não informada</i>}</span>
                <div><div style={{ display: 'flex', justifyContent: 'space-between' }}><b className="num">{formatarPct(co.pct)}</b><span className="peq suave">{co.total} ações</span></div><div className="barra clara"><i style={{ width: (co.pct || 0) + '%' }} /></div><span className="peq suave">{resumoContagem(co)}</span></div>
              </div>
              <div style={{ background: 'var(--papel)' }}>{is.map(i => {
                const sts = ix.acoes(i.id).map(a => ({ a, s: sitDe(a.id) })).filter(x => x.s)
                const ci = contar(sts.map(x => x.s).filter(Boolean) as SituacaoAcao[])
                return <div key={i.id} style={{ display: 'grid', gridTemplateColumns: '30px minmax(0, 1fr) auto minmax(80px, max-content)', gap: 10, alignItems: 'center', padding: '8px 12px', borderTop: '1px solid var(--linha)' }}>
                  <span className="bola">{i.numero > 900 ? '?' : i.numero}</span><b className="peq">{nomeIndicador(i)}</b>
                  <span style={{ maxWidth: 260, textAlign: 'right' }}>{sts.map(x => <i key={x.a.id} className={'quad ' + (x.s || 'em_apuracao')} title={`${x.a.descricao} — ${x.s ? ROTULO_ACAO[x.s] : 'sem registro'}`} />)}</span>
                  <span className="peq" style={{ textAlign: 'right', maxWidth: 200 }}>{resumoContagem(ci) || 'Sem ações no ciclo'}</span>
                </div>
              })}</div>
            </div>
          })}
        </section>
        <aside style={{ display: 'grid', gap: 16 }}>
          <div className="bloco-verde">
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}><span className="num" style={{ fontSize: 64, lineHeight: 1 }}>{formatarPct(c.pct)}</span><span>de execução das ações · {c.total} no total</span></div>
            <div style={{ margin: '14px 0 10px', lineHeight: '22px' }}>{ordem.flatMap(s => Array.from({ length: c[s] }, (_, k) => <i key={s + k} className={'quad ' + s} />))}</div>
            <div className="peq" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
              {ordem.filter(s => c[s] || s === 'realizada' || s === 'em_andamento' || s === 'nao_realizada').map(s => <span key={s}><i className={'quad ' + s} /> {ROTULO_ACAO[s]} ({c[s]})</span>)}
            </div>
          </div>
          <div className="cartao" style={{ padding: 18 }}>
            <span className="caixa-titulo verde">⚑ E as metas?</span>
            <p className="peq suave">As ações levam tempo para mudar os indicadores. Veja a situação mais recente de cada indicador.</p>
            {ix.indicadores(codigo, ano || ix.anoRecente).map(i => <TrilhoMeta key={i.id} ind={i} ano={ano || ix.anoRecente} />)}
            <p className="peq suave" style={{ marginTop: 10 }}>○ resultado anterior · ● resultado mais recente · ⚑ meta do ano</p>
            <a href={`#/macro/${codigo}`}>Ver na aba Indicadores</a>
          </div>
        </aside>
      </div>
    </div></main>
  )
}

function TrilhoMeta({ ind, ano }: { ind: Indicador; ano: number }) {
  const { ix } = useApp()
  // resultado do próprio ciclo: sem valor no ciclo, não repete o do ano anterior
  const pts = serie(ix, ind).filter(p => p.valor !== null && p.ano <= ano)
  const temNoCiclo = pts.length > 0 && pts[pts.length - 1].ano === ano
  const ult = temNoCiclo ? pts[pts.length - 1] : undefined, ant = temNoCiclo ? pts[pts.length - 2] : undefined
  const meta = ix.meta(ind.id, ano)?.valor ?? null
  const av = situacaoIndicador(ix, ind, ano)
  const pct = ind.unidade === 'percentual'
  const n = (v: number) => (pct && v > 1.5 ? v / 100 : v)
  const escala = Math.max(meta !== null ? n(meta) : 0, ult ? n(ult.valor!) : 0, ant ? n(ant.valor!) : 0, pct ? 1 : 0) * 1.05 || 1
  const x = (v: number) => Math.min(100, (n(v) / escala) * 100)
  const reducao = ind.polaridade === 'menor_melhor'
  return (
    <div style={{ padding: '8px 0', borderTop: '1px solid var(--linha)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
        <span className="peq"><span className="bola" style={{ width: 22, height: 22, fontSize: 11, marginRight: 6 }}>{ind.numero > 900 ? '?' : ind.numero}</span>{nomeIndicador(ind)}</span>
        <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{ult ? <><b className="num">{formatarValor(ult.valor, ind)}</b><br /><span className="peq suave">{NOME_PERIODO[ult.periodo]} {ult.ano}{meta !== null ? ` · meta ${formatarMeta(ix.meta(ind.id, ano), ind)}` : ''}</span></> : <span className="peq suave">{av.texto || ROTULO_IND[av.situacao]}{meta !== null ? ` · meta ${formatarMeta(ix.meta(ind.id, ano), ind)}` : ''}</span>}</span>
      </div>
      {ult && <div className="trilho" title={reducao ? 'Menor melhor' : 'Maior melhor'}>
        <i style={{ width: x(ult.valor!) + '%', background: reducao ? 'var(--azul)' : undefined }} />
        {ant && <span style={{ position: 'absolute', left: `calc(${x(ant.valor!)}% - 5px)`, top: -1, width: 12, height: 12, borderRadius: '50%', background: 'var(--papel)', border: '2px solid var(--cinza2)' }} />}
        <span style={{ position: 'absolute', left: `calc(${x(ult.valor!)}% - 6px)`, top: -2, width: 14, height: 14, borderRadius: '50%', background: 'var(--papel)', border: '3px solid var(--verde-esc)' }} />
        {meta !== null && <span style={{ position: 'absolute', left: `calc(${x(meta)}% - 2px)`, top: -14, fontSize: 16, color: 'var(--verde-esc)' }} aria-label="meta">⚑</span>}
      </div>}
    </div>
  )
}
