import { useMemo, useState } from 'react'
import { useApp, ChipLinha, MapaMacro, MapaMinas, Modal, SitInd, SitAcao, GraficoSerie, TabelaPeriodos, ir } from '../componentes'
import { avisoAcao, contar, formatarMeta, formatarNumero, formatarPct, formatarValor, NOME_PERIODO, nomeIndicador, ORDEM_ACAO, resumoContagem, rotuloDadosAte, situacaoIndicador, situacoesMacro, ROTULO_ACAO } from '../calc'
import type { Indicador, SituacaoAcao } from '../tipos'

export function useCiclo(params: URLSearchParams) {
  const { ix } = useApp()
  const a = Number(params.get('ciclo'))
  return ix.anos.includes(a) ? a : ix.anoRecente
}
export function SeletorCiclo({ ano, aoMudar }: { ano: number; aoMudar: (a: number) => void }) {
  const { base } = useApp()
  return (
    <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 14 }}>
      <span className="suave">Ciclo de monitoramento</span>
      <select value={ano} onChange={e => aoMudar(+e.target.value)} style={{ border: '1.5px solid var(--borda)', borderRadius: 8, padding: '7px 10px', fontWeight: 700 }}>
        {[...base.ciclos].sort((a, b) => b.ano - a.ano).map(c => <option key={c.ano} value={c.ano}>{c.ano} · {c.periodos_cobertos.map(p => NOME_PERIODO[p]).join(' e ') || 'sem períodos'} ({c.situacao === 'aberto' ? 'em coleta' : 'encerrado'})</option>)}
      </select>
    </label>
  )
}

const POL: Record<string, string> = { maior_melhor: '↗ Maior melhor', menor_melhor: '↘ Menor melhor', nao_se_aplica: 'Não se aplica' }
const PER: Record<string, string> = { quadrimestral: 'Quadrimestral', semestral: 'Semestral', anual: 'Anual' }
const UNI: Record<string, string> = { percentual: 'Percentual', absoluto: 'Número absoluto', taxa: 'Taxa', razao: 'Razão', indice: 'Índice' }
const ACAD = 'Informação a cadastrar'

export default function Macro({ codigo, params }: { codigo: number; params: URLSearchParams }) {
  const { ix, usuario, base } = useApp()
  const m = ix.macro(codigo)
  const ano = useCiclo(params)
  const ciclo = ix.ciclo.get(ano)!
  const [aba, setAba] = useState<'ind' | 'acoes'>(params.get('aba') === 'acoes' ? 'acoes' : 'ind')
  const [modal, setModal] = useState<'trocar' | 'ler' | null>(null)
  const inds = ix.indicadores(codigo, ano)
  const objs = ix.objetivos(codigo)
  const c = contar(situacoesMacro(ix, codigo, ano))
  const semDados = c.realizada + c.em_andamento + c.nao_realizada + c.excluida === 0 && !inds.some(i => ix.acoes(i.id).some(a => avisoAcao(ix.acaoCiclo(a.id, ano)?.situacao_origem)))
    && !inds.some(i => ix.medicoes(i.id, ano).some(x => x.valor !== null || x.valor_texto))
  const podeEditar = usuario && (usuario.perfil === 'cear' || base.urs.find(u => u.nome === usuario.urs)?.macros.includes(codigo))
  const mudarCiclo = (a: number) => ir(`/macro/${codigo}?ciclo=${a}`)
  return (
    <main className="pagina"><div className="miolo">
      <div className="trilha">
        <span><a href="#/">Início</a> › <b>Macrorregião {m.nome}</b></span>
        <span style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}><SeletorCiclo ano={ano} aoMudar={mudarCiclo} /><a href="#/">‹ Voltar ao mapa de Minas</a></span>
      </div>
      <div className="macro-grade">
        <aside className="lateral">
          <div><ChipLinha linha={m.linha_cuidado} /><h1 style={{ marginTop: 10 }}>{m.nome}</h1><div className="suave">Macrorregião de Saúde</div></div>
          <div className="cartao" style={{ padding: 14 }}>
            <div style={{ display: 'grid', placeItems: 'center' }}><MapaMacro codigo={codigo} /></div>
            <p className="peq suave" style={{ margin: '6px 0 10px' }}>◉ Sede da Unidade Regional de Saúde (URS): {m.urs.join(', ')}</p>
            <button className="btn" style={{ width: '100%' }} onClick={() => setModal('trocar')}>Trocar macrorregião ›</button>
          </div>
          <div className="bloco-escuro">
            <div className="rotulo" style={{ color: '#8FD3F4' }}>A macro em números</div>
            <div className="numeros-macro">
              <div><b>{m.n_municipios}</b><small>municípios</small></div>
              <div><b>{m.n_microrregioes}</b><small>microrregiões</small></div>
              <div><b>{formatarNumero(m.populacao_ibge_2025)}</b><small>habitantes · IBGE 2025</small></div>
              <div className="urs"><b>{m.urs_referencia || (m.urs.length === 1 ? m.urs[0] : m.urs.join(' / '))}</b><small>{m.urs.length > 1 && !m.urs_referencia ? 'URS da macro (referência a pactuar)' : 'URS de referência'}</small></div>
            </div>
          </div>
          <a className="btn prim" href={`#/macro/${codigo}/relatorio?ciclo=${ano}`} style={{ justifyContent: 'center' }}>⤓ Baixar relatório da macro (PDF)</a>
          <MunicipiosMacro codigo={codigo} />
          {podeEditar && <a className="btn verde" href={`#/equipe/editar/${codigo}?ciclo=${ano}`} style={{ justifyContent: 'center' }}>✎ Editar esta macro</a>}
        </aside>

        <div style={{ display: 'grid', gap: 18 }}>
          {semDados && <div className="aviso">Os dados do ciclo {ano} desta macro {ciclo.situacao === 'aberto' ? 'ainda não foram enviados' : 'não foram enviados'}. A URS quer atualizar esta página? Fale com a CEAR: <a href="mailto:near@saude.mg.gov.br">near@saude.mg.gov.br</a>.</div>}
          <section className="cartao prioridade">
            <div>
              <span className="caixa-titulo">Prioridade sanitária da macrorregião</span>
              <p className="texto">{m.prioridade_oficial || ix.plano(codigo, ano)?.prioridade_planilha}</p>
              <details className="expansivel">
                <summary>Ver diretriz e objetivos <span className="seta">⌄</span></summary>
                <div className="dentro">
                  <div><b>Diretriz:</b> {ix.diretriz(codigo) || <i className="suave">não informada</i>}</div>
                  {objs.map(o => <div key={o.id}><b>Objetivo {o.numero}:</b> {o.descricao || <i className="suave">descrição não informada na planilha</i>}</div>)}
                </div>
              </details>
            </div>
            <div className="acoes-lado">
              <a className="btn prim" href={`#/macro/${codigo}/avancos`}>▥ Ver avanços do plano de ação</a>
              <button className="btn" onClick={() => setModal('ler')}>? Como ler este painel</button>
              <a className="btn" href={`#/comparar?macro=${codigo}`}>⇄ Comparar ciclos</a>
            </div>
          </section>

          <section className="cartoes" aria-label="Resumo da macro">
            <div className="c"><small>Execução {ano}</small><b>{formatarPct(c.pct)}</b></div>
            <div className="c"><small>Objetivos</small><b>{objs.length}</b></div>
            <div className="c"><small>Indicadores</small><b>{inds.length}</b></div>
            <div className="c"><small>Total de ações</small><b>{c.total}</b></div>
            <div className="c"><small>Executadas</small><b style={{ color: 'var(--verde-esc)' }}>{c.realizada}</b></div>
            <div className="c"><small>Em andamento</small><b>{c.em_andamento}</b></div>
            <div className="c"><small>Não iniciadas</small><b>{c.nao_realizada}</b></div>
            {c.em_apuracao > 0 && <div className="c"><small>Em apuração</small><b>{c.em_apuracao}</b></div>}
            {c.nao_apurado > 0 && <div className="c"><small>Não apuradas (ciclo encerrado)</small><b>{c.nao_apurado}</b></div>}
            {c.excluida > 0 && <div className="c"><small>Excluídas a pedido da área</small><b>{c.excluida}</b></div>}
          </section>

          <section className="cartao">
            <div className="abas" role="tablist">
              <button role="tab" className={aba === 'ind' ? 'ativo' : ''} onClick={() => setAba('ind')}>Indicadores ({inds.length})</button>
              <button role="tab" className={aba === 'acoes' ? 'ativo' : ''} onClick={() => setAba('acoes')}>Plano de ação ({c.total} ações)</button>
            </div>
            {aba === 'ind' ? <AbaIndicadores codigo={codigo} ano={ano} /> : <AbaPlano codigo={codigo} ano={ano} />}
          </section>
        </div>
      </div>
      {modal === 'trocar' && <Modal titulo="Trocar macrorregião" aoFechar={() => setModal(null)} largo>
        <MapaMinas destaque={null} selecionada={codigo} aoClicar={c2 => { setModal(null); ir(`/macro/${c2}?ciclo=${ano}`) }} />
      </Modal>}
      {modal === 'ler' && <ComoLer aoFechar={() => setModal(null)} />}
      </div>
    </main>
  )
}

function MunicipiosMacro({ codigo }: { codigo: number }) {
  const { base } = useApp()
  const micros = base.micros.filter(x => x.codigo_macro === codigo)
  return (
    <details className="cartao expansivel" style={{ padding: 14 }}>
      <summary style={{ border: 0, padding: 0, color: 'var(--azul)' }}>Municípios e microrregiões <span className="seta">⌄</span></summary>
      <div className="dentro peq">{micros.map(mi => {
        const ms = base.municipios.filter(x => x.codigo_micro === mi.codigo).sort((a, b) => a.nome.localeCompare(b.nome))
        return <div key={mi.codigo}><b>{mi.nome}</b> <span className="suave">({ms.length})</span><br />{ms.map(x => x.nome).join(', ')}</div>
      })}<div className="suave">Fonte: Planilha de Regionalização Versão 2026 · população Censo IBGE 2025.</div></div>
    </details>
  )
}

function AbaIndicadores({ codigo, ano }: { codigo: number; ano: number }) {
  const { ix } = useApp()
  const inds = ix.indicadores(codigo, ano)
  const [sel, setSel] = useState<string | null>(null)
  const [ficha, setFicha] = useState(false)
  const ind = inds.find(i => i.id === sel) || inds[0]
  if (!ind) return <div className="ind-detalhe">Nenhum indicador cadastrado.</div>
  return (
    <div className={'ind-grade' + (sel ? ' com-detalhe' : '')}>
      <div className="ind-lista">
        {ix.objetivos(codigo).map(o => <div key={o.id}>
          <div className="obj"><b>OBJETIVO {o.numero}</b>{o.descricao || <i className="suave">descrição não informada</i>}</div>
          {inds.filter(i => i.objetivo_id === o.id).map(i => {
            const s = situacaoIndicador(ix, i, ano)
            return <button key={i.id} className={'ind' + (i.id === ind.id ? ' ativo' : '')} onClick={() => setSel(i.id)}>
              <span className="bola">{i.numero > 900 ? '?' : i.numero}</span><span>{nomeIndicador(i)}<br /><span style={{ fontWeight: 400 }}><SitInd s={s.situacao} /></span></span>
            </button>
          })}
        </div>)}
      </div>
      <DetalheIndicador ind={ind} ano={ano} aoFicha={() => setFicha(true)} aoVoltar={() => setSel(null)} />
      {ficha && <Modal titulo={`Ficha do indicador ${ind.numero}`} aoFechar={() => setFicha(false)} largo><FichaIndicador ind={ind} ano={ano} /></Modal>}
    </div>
  )
}

function DetalheIndicador({ ind, ano, aoFicha, aoVoltar }: { ind: Indicador; ano: number; aoFicha: () => void; aoVoltar: () => void }) {
  const { ix } = useApp()
  const av = situacaoIndicador(ix, ind, ano)
  const acoes = ix.acoes(ind.id)
  return (
    <div className="ind-detalhe">
      <button className="btn peq so-celular" onClick={aoVoltar} style={{ marginBottom: 10 }}>‹ Voltar à lista</button>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'start' }}>
        <div><div className="rotulo">Objetivo {ix.b.objetivos.find(o => o.id === ind.objetivo_id)?.numero} · Indicador {ind.numero}</div>
          <h2 style={{ fontSize: 24, margin: '6px 0 8px' }}>{ind.nome}</h2><SitInd s={av.situacao} nota={av.nota} />
          {av.nota && (ix.indicadorCiclo(ind.id, ano) ? <div className="obs-cear"><b>Observação:</b> {av.nota}</div> : <div className="peq suave">{av.nota}</div>)}</div>
        <button className="btn" onClick={aoFicha} style={{ flex: 'none' }}>▤ Ficha do indicador</button>
      </div>
      <div className="quatro">
        <div><small>Valor de referência</small><b>{ind.valor_referencia !== null ? formatarValor(ind.valor_referencia, ind) : ind.valor_referencia_texto || '—'}</b></div>
        <div><small>Resultado mais recente</small><b>{av.valor !== null ? formatarValor(av.valor, ind) : av.texto || '—'}</b>{av.periodo && <small>{NOME_PERIODO[av.periodo]} de {ano}</small>}</div>
        <div><small>Meta para {ano}</small><b>{formatarMeta(ix.meta(ind.id, ano), ind)}</b></div>
        <div><small>Periodicidade</small><b style={{ fontSize: 20 }}>{ind.periodicidade ? PER[ind.periodicidade] : '—'}</b></div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span className="caixa-titulo">Série histórica</span>
        {ind.polaridade && <span className="pilula" style={{ background: 'var(--tinta-f)', color: '#fff' }}>{POL[ind.polaridade].toUpperCase()}</span>}
      </div>
      <GraficoSerie ind={ind} />
      <div className="rolar-x" style={{ margin: '8px 0 18px' }}><TabelaPeriodos ind={ind} /></div>
      <span className="caixa-titulo">Ações ligadas a este indicador</span>
      <ListaAcoes acoes={acoes.map(a => ({ a, ac: ix.acaoCiclo(a.id, ano) }))} />
    </div>
  )
}

export function FichaIndicador({ ind, ano }: { ind: Indicador; ano: number }) {
  const { ix } = useApp()
  const av = situacaoIndicador(ix, ind, ano)
  const metas = ix.b.metas.filter(m => m.indicador_id === ind.id && !ix.retirado(ind.id, m.ano)).sort((a, b) => a.ano - b.ano)
  const campo = (r: string, v: React.ReactNode, origem?: string | null) => <div style={{ borderBottom: '1px solid var(--linha)', padding: '8px 0' }}><div className="rotulo">{r}</div><div>{v || <i className="suave">{ACAD}</i>}{origem === 'inferida' && <span className="pilula ambar" style={{ marginLeft: 6 }}>inferida, a validar</span>}</div></div>
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0 26px' }}>
      <div>
        {campo('Indicador', ind.nome)}
        {campo('Meta, na íntegra', ind.meta_texto)}
        {campo('Polaridade', ind.polaridade && POL[ind.polaridade], ind.polaridade_origem)}
        {campo('Unidade', ind.unidade && (UNI[ind.unidade] || ind.unidade), ind.unidade_origem)}
        {campo('Periodicidade', ind.periodicidade && PER[ind.periodicidade])}
      </div>
      <div>
        {campo('Valor de referência', (ind.valor_referencia_texto || '') + (ind.ano_referencia ? ` (${ind.ano_referencia})` : ''))}
        {campo('Metas por ano', metas.length ? metas.map(m => `${m.ano}: ${formatarMeta(m, ind)}`).join(' · ') : null)}
        {campo(`Resultado mais recente (${ano})`, av.valor !== null ? `${formatarValor(av.valor, ind)} · ${NOME_PERIODO[av.periodo!]} ${ano}` : av.texto)}
        {campo('Fonte', ind.fonte)}
        {campo('Fórmula de cálculo', ind.formula)}
        {ind.serie_externa && campo(ind.serie_externa.titulo + ' · ' + ind.serie_externa.rotulo, Object.entries(ind.serie_externa.valores).map(([k, v]) => `${k}: ${typeof v === 'number' ? formatarValor(v, { unidade: 'percentual' }) : v}`).join(' · '))}
      </div>
    </div>
  )
}

export function ListaAcoes({ acoes, mostrarIndicador }: { acoes: { a: { id: string; descricao: string; indicador_id: string }; ac: { situacao: SituacaoAcao; situacao_origem?: string | null; relato: string | null; observacao?: string | null } | null }[]; mostrarIndicador?: boolean }) {
  const { ix } = useApp()
  const [aberto, setAberto] = useState<string | null>(null)
  if (!acoes.length) return <p className="suave">Nenhuma ação.</p>
  return (
    <div className="lista-acoes">{acoes.map(({ a, ac }) => {
      const ind = ix.b.indicadores.find(i => i.id === a.indicador_id)
      return (
        <div key={a.id} className="item-acao">
          <button onClick={() => setAberto(x => (x === a.id ? null : a.id))} aria-expanded={aberto === a.id} title={ind ? `Indicador ${ind.numero}: ${ind.nome}` : ''}>
            <span className="desc">{a.descricao}{mostrarIndicador && ind && <span className="suave peq" style={{ fontWeight: 400, display: 'block' }}>Indicador {ind.numero} · {nomeIndicador(ind)}</span>}
              {ac?.observacao && <span className="obs-cear"><b>Observação:</b> {ac.observacao}</span>}</span>
            <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>{avisoAcao(ac?.situacao_origem) && <span className="pilula ambar">{avisoAcao(ac?.situacao_origem)}</span>}{ac ? <SitAcao s={ac.situacao} /> : <span className="pilula">Sem registro no ciclo</span>}<span aria-hidden>{aberto === a.id ? '▴' : '▾'}</span></span>
          </button>
          {aberto === a.id && <div className="relato"><span className="rotulo">Relato da macrorregião</span>{ac?.relato ? <span>{ac.relato}</span> : <i className="suave">Sem relato neste ciclo.</i>}</div>}
        </div>)
    })}</div>
  )
}

function AbaPlano({ codigo, ano }: { codigo: number; ano: number }) {
  const { ix } = useApp()
  const objs = ix.objetivos(codigo)
  const [selObj, setSelObj] = useState<string[]>([])
  const [selSit, setSelSit] = useState<SituacaoAcao | ''>('')
  const [selInd, setSelInd] = useState('')
  const lista = useMemo(() => ix.indicadores(codigo, ano).flatMap(i => ix.acoes(i.id).map(a => ({ a, ac: ix.acaoCiclo(a.id, ano), i }))), [ix, codigo, ano])
  const filtrada = lista.filter(x => (!selObj.length || selObj.includes(x.i.objetivo_id)) && (!selSit || x.ac?.situacao === selSit) && (!selInd || x.i.id === selInd))
  const alterna = (id: string) => setSelObj(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]))
  const sits = ORDEM_ACAO.filter(s => ['realizada', 'em_andamento', 'nao_realizada'].includes(s) || lista.some(x => x.ac?.situacao === s))
  return (
    <div style={{ padding: '16px 22px' }}>
      <div className="filtros"><span className="rotulo">Objetivos</span>
        <button className={'tag' + (!selObj.length ? ' ativo' : '')} onClick={() => setSelObj([])}>Todos</button>
        {objs.map(o => <button key={o.id} className={'tag' + (selObj.includes(o.id) ? ' ativo' : '')} onClick={() => alterna(o.id)}>Objetivo {o.numero}</button>)}
      </div>
      <div className="filtros"><span className="rotulo">Situação</span>
        <button className={'tag' + (!selSit ? ' ativo' : '')} onClick={() => setSelSit('')}>Todas</button>
        {sits.map(s => <button key={s} className={'tag' + (selSit === s ? ' ativo' : '')} onClick={() => setSelSit(s)}>{ROTULO_ACAO[s]} ({lista.filter(x => x.ac?.situacao === s).length})</button>)}
        <select value={selInd} onChange={e => setSelInd(e.target.value)} style={{ border: '1.5px solid var(--borda)', borderRadius: 999, padding: '5px 12px', marginLeft: 'auto' }}>
          <option value="">Todos os indicadores</option>{ix.indicadores(codigo, ano).map(i => <option key={i.id} value={i.id}>Indicador {i.numero} · {nomeIndicador(i).slice(0, 60)}</option>)}
        </select>
      </div>
      <p className="peq suave">Ciclo {ano} · dados até o {rotuloDadosAte(ix.ciclo.get(ano))}. As planilhas registram a situação das ações por ciclo anual, não por quadrimestre. Clique numa ação para ler o relato.</p>
      {objs.filter(o => !selObj.length || selObj.includes(o.id)).map(o => {
        const itens = filtrada.filter(x => x.i.objetivo_id === o.id)
        if (!itens.length) return null
        const c = contar(itens.map(x => x.ac?.situacao).filter(Boolean) as SituacaoAcao[])
        return <div key={o.id} className="grupo-obj">
          <header><span className="caixa-titulo">Objetivo {o.numero}</span><span className="peq">{o.descricao}</span><span className="peq suave" style={{ marginLeft: 'auto', textAlign: 'right' }}>{resumoContagem(c)}</span></header>
          <ListaAcoes acoes={itens} mostrarIndicador />
        </div>
      })}
      {!filtrada.length && <p className="aviso info">Nenhuma ação com esses filtros.</p>}
    </div>
  )
}

function ComoLer({ aoFechar }: { aoFechar: () => void }) {
  return (
    <Modal titulo="Como ler este painel" aoFechar={aoFechar}>
      <div style={{ display: 'grid', gap: 12 }}>
        <p style={{ margin: 0 }}>Cada macrorregião tem uma prioridade sanitária, com diretriz, objetivos, indicadores, metas e ações.</p>
        <div><span className="caixa-titulo">Situação do indicador</span>
          <ul>
            <li><SitInd s="alcancada" />: o valor atingiu a meta do ano, conforme a polaridade.</li>
            <li><SitInd s="em_progresso" />: há valor, a meta ainda não foi atingida e o ano não fechou.</li>
            <li><SitInd s="abaixo" />: o ano fechou e a meta não foi atingida.</li>
            <li><SitInd s="em_apuracao" />: ciclo em andamento, ainda sem valor informado.</li>
            <li><SitInd s="nao_apurado" />: ciclo encerrado sem valor enviado.</li>
            <li><SitInd s="sem_regra" />: há valor, mas a regra de alcance ainda será validada pela CEAR.</li>
            <li><SitInd s="excluida" />: indicador retirado do acompanhamento do ciclo. O registro e o relato continuam visíveis.</li>
          </ul></div>
        <div><span className="caixa-titulo">Execução das ações</span>
          <ul>
            <li><SitAcao s="realizada" />: ação executada, conforme o relato e o Checklist.</li>
            <li><SitAcao s="em_andamento" />: situação registrada pela CEAR ou pela URS.</li>
            <li><SitAcao s="nao_realizada" />: ação ainda não realizada no ciclo.</li>
            <li><SitAcao s="em_apuracao" />: ainda sem informação suficiente. "Checklist marcado, sem relato" indica que falta o relato.</li>
            <li><SitAcao s="excluida" />: ação retirada do acompanhamento.</li>
          </ul>
          <p>Percentual de execução = executadas ÷ (executadas + em andamento + não iniciadas). Ações em apuração e excluídas a pedido da área aparecem, mas não entram na conta.</p></div>
        <p className="peq suave" style={{ margin: 0 }}>Ausência de informação nunca é tratada como zero. Os gráficos usam quadrimestres; indicadores semestrais e anuais aparecem só nos períodos em que são apurados. A meta aparece como linha tracejada.</p>
      </div>
    </Modal>
  )
}
