import { useApp, ChipLinha } from '../componentes'
import { contar, formatarPct, formatarValor, nomeIndicador, NOME_PERIODO, ROTULO_ACAO, serie, situacaoConsolidada } from '../calc'
import type { Indicador, SituacaoAcao } from '../tipos'

// Avanços do plano de ação: soma todos os ciclos (memória única, Parte 3.4).
// Cada ação conta uma vez: "Realizada" se foi realizada em algum ciclo; senão, a situação do ciclo mais recente.
export default function Avancos({ codigo }: { codigo: number }) {
  const { ix } = useApp()
  const m = ix.macro(codigo)
  const inds = ix.indicadores(codigo)
  const sitDe = (id: string) => situacaoConsolidada(ix, id)
  const todas = inds.flatMap(i => ix.acoes(i.id).map(a => sitDe(a.id))).filter(Boolean) as SituacaoAcao[]
  const c = contar(todas)
  const ordem: SituacaoAcao[] = ['realizada', 'nao_realizada', 'em_apuracao', 'nao_apurado', 'excluida']
  return (
    <main className="pagina"><div className="miolo">
      <div className="trilha">
        <span><a href="#/">Início</a> › <a href={`#/macro/${codigo}`}>Macrorregião {m.nome}</a> › <b>Avanços do plano de ação</b></span>
        <span className="peq suave">ⓘ Soma todos os ciclos ({ix.anos.join(', ')}): não depende do período escolhido</span>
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
            return <div key={o.id} style={{ marginTop: 16, borderLeft: '4px solid var(--verde-esc)', background: '#F3FAF6', borderRadius: 6 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr 170px', gap: 12, alignItems: 'center', padding: '10px 12px' }}>
                <span className="caixa-titulo verde">Objetivo {o.numero}</span>
                <span className="peq">{o.descricao || <i className="suave">descrição não informada</i>}</span>
                <div><div style={{ display: 'flex', justifyContent: 'space-between' }}><b className="num">{formatarPct(co.pct)}</b><span className="peq suave">{co.realizada} de {co.acompanhadas}</span></div><div className="barra clara"><i style={{ width: (co.pct || 0) + '%' }} /></div></div>
              </div>
              <div style={{ background: '#fff' }}>{is.map(i => {
                const sts = ix.acoes(i.id).map(a => ({ a, s: sitDe(a.id) }))
                const ci = contar(sts.map(x => x.s).filter(Boolean) as SituacaoAcao[])
                return <div key={i.id} style={{ display: 'grid', gridTemplateColumns: '30px 1fr auto 90px', gap: 10, alignItems: 'center', padding: '8px 12px', borderTop: '1px solid var(--linha)' }}>
                  <span className="bola">{i.numero > 900 ? '?' : i.numero}</span><b className="peq">{nomeIndicador(i)}</b>
                  <span style={{ maxWidth: 260, textAlign: 'right' }}>{sts.map(x => <i key={x.a.id} className={'quad ' + (x.s || 'em_apuracao')} title={`${x.a.descricao} — ${x.s ? ROTULO_ACAO[x.s] : 'sem registro'}`} />)}</span>
                  <span className="peq" style={{ textAlign: 'right' }}>{ci.acompanhadas ? `${ci.realizada} de ${ci.acompanhadas}` : 'Em apuração'}</span>
                </div>
              })}</div>
            </div>
          })}
        </section>
        <aside style={{ display: 'grid', gap: 16 }}>
          <div className="bloco-verde">
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}><span className="num" style={{ fontSize: 64, lineHeight: 1 }}>{formatarPct(c.pct)}</span><span>das ações acompanhadas já foram realizadas ({c.realizada} de {c.acompanhadas})</span></div>
            <div style={{ margin: '14px 0 10px', lineHeight: '22px' }}>{ordem.flatMap(s => Array.from({ length: c[s] }, (_, k) => <i key={s + k} className={'quad ' + s} />))}</div>
            <div className="peq" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
              {ordem.filter(s => c[s]).map(s => <span key={s}><i className={'quad ' + s} /> {ROTULO_ACAO[s]} ({c[s]})</span>)}
            </div>
          </div>
          <div className="cartao" style={{ padding: 18 }}>
            <span className="caixa-titulo verde">⚑ E as metas?</span>
            <p className="peq suave">As ações levam tempo para mudar os indicadores. Veja a situação mais recente de cada indicador.</p>
            {inds.map(i => <TrilhoMeta key={i.id} ind={i} />)}
            <p className="peq suave" style={{ marginTop: 10 }}>○ resultado anterior · ● resultado mais recente · ⚑ meta do ano</p>
            <a href={`#/macro/${codigo}`}>Ver na aba Indicadores</a>
          </div>
        </aside>
      </div>
    </div></main>
  )
}

function TrilhoMeta({ ind }: { ind: Indicador }) {
  const { ix } = useApp()
  const pts = serie(ix, ind).filter(p => p.valor !== null)
  const ult = pts[pts.length - 1], ant = pts[pts.length - 2]
  const meta = ult ? ix.meta(ind.id, ult.ano)?.valor ?? null : ix.meta(ind.id, ix.anoRecente)?.valor ?? null
  const pct = ind.unidade === 'percentual'
  const n = (v: number) => (pct && v > 1.5 ? v / 100 : v)
  const escala = Math.max(meta !== null ? n(meta) : 0, ult ? n(ult.valor!) : 0, ant ? n(ant.valor!) : 0, pct ? 1 : 0) * 1.05 || 1
  const x = (v: number) => Math.min(100, (n(v) / escala) * 100)
  const reducao = ind.polaridade === 'menor_melhor'
  return (
    <div style={{ padding: '8px 0', borderTop: '1px solid var(--linha)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
        <span className="peq"><span className="bola" style={{ width: 22, height: 22, fontSize: 11, marginRight: 6 }}>{ind.numero > 900 ? '?' : ind.numero}</span>{nomeIndicador(ind)}</span>
        <span style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{ult ? <><b className="num">{formatarValor(ult.valor, ind)}</b><br /><span className="peq suave">{NOME_PERIODO[ult.periodo]} {ult.ano}{meta !== null ? ` · meta ${formatarValor(meta, ind)}` : ''}</span></> : <span className="peq suave">Em apuração</span>}</span>
      </div>
      {ult && <div className="trilho" title={reducao ? 'Menor melhor' : 'Maior melhor'}>
        <i style={{ width: x(ult.valor!) + '%', background: reducao ? '#0B5FA5' : undefined }} />
        {ant && <span style={{ position: 'absolute', left: `calc(${x(ant.valor!)}% - 5px)`, top: -1, width: 12, height: 12, borderRadius: '50%', background: '#fff', border: '2px solid #9AA5B1' }} />}
        <span style={{ position: 'absolute', left: `calc(${x(ult.valor!)}% - 6px)`, top: -2, width: 14, height: 14, borderRadius: '50%', background: '#fff', border: '3px solid var(--verde-esc)' }} />
        {meta !== null && <span style={{ position: 'absolute', left: `calc(${x(meta)}% - 2px)`, top: -14, fontSize: 16, color: 'var(--verde-esc)' }} aria-label="meta">⚑</span>}
      </div>}
    </div>
  )
}
