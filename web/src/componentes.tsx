import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import type { Base, Indicador, Mapa, SituacaoAcao, SituacaoIndicador, Usuario } from './tipos'
import type { Repositorio } from './dados/repo'
import { Indice, ROTULO_ACAO, ROTULO_IND, corLinha, textoLinhaEscuro, formatarMeta, formatarValor, NOME_PERIODO, serie, formatarData } from './calc'

// ------------------------------------------------------------ contexto do app
export interface Ctx { repo: Repositorio; base: Base; ix: Indice; mapa: Mapa; usuario: Usuario | null; recarregar: () => Promise<void>; avisar: (m: string, tipo?: 'ok' | 'erro') => void }
export const AppCtx = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(AppCtx)

// ------------------------------------------------------------ roteamento por hash (#/macro/3101?ciclo=2026)
export function useRota() {
  const ler = () => {
    const h = location.hash.replace(/^#/, '') || '/'
    const [caminho, qs] = h.split('?')
    return { partes: caminho.split('/').filter(Boolean), params: new URLSearchParams(qs || '') }
  }
  const [r, setR] = useState(ler)
  useEffect(() => { const f = () => { setR(ler()); window.scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return r
}
export function ir(caminho: string) { location.hash = caminho }

// ------------------------------------------------------------ símbolos de situação (nada depende só da cor)
export function SimboloInd({ s, tam = 14 }: { s: SituacaoIndicador; tam?: number }) {
  const r = tam / 2 - 1.5, c = tam / 2
  switch (s) {
    case 'alcancada': return <svg width={tam} height={tam} aria-hidden><circle cx={c} cy={c} r={r} fill="var(--verde)" /></svg>
    case 'em_progresso': return <svg width={tam} height={tam} aria-hidden><circle cx={c} cy={c} r={r} fill="var(--papel)" stroke="var(--azul)" strokeWidth="1.6" /><path d={`M${c},${c - r} A${r},${r} 0 0 0 ${c},${c + r} Z`} fill="var(--azul)" /></svg>
    case 'abaixo': return <svg width={tam} height={tam} aria-hidden><circle cx={c} cy={c} r={r - .5} fill="none" stroke="var(--ambar)" strokeWidth="2.4" /></svg>
    case 'em_apuracao': return <svg width={tam} height={tam} aria-hidden><circle cx={c} cy={c} r={r} fill="none" stroke="var(--cinza1)" strokeWidth="1.8" strokeDasharray="3 2.4" /></svg>
    case 'nao_apurado': return <svg width={tam} height={tam} aria-hidden><circle cx={c} cy={c} r={r} fill="var(--cinza2)" /></svg>
    case 'excluida': return <svg width={tam} height={tam} aria-hidden><circle cx={c} cy={c} r={r} fill="var(--cinza3)" /><rect x={c - 3} y={c - 1} width="6" height="2" fill="var(--traco-exc)" /></svg>
    default: return <svg width={tam} height={tam} aria-hidden><rect x="2" y={c - 1.5} width={tam - 4} height="3" fill="var(--tinta2)" /></svg>
  }
}
const COR_IND: Record<SituacaoIndicador, string> = { alcancada: 'var(--verde-esc)', em_progresso: 'var(--azul)', abaixo: 'var(--ambar-t)', em_apuracao: 'var(--tinta2)', nao_apurado: 'var(--tinta2)', sem_regra: 'var(--tinta2)', excluida: 'var(--tinta2)' }
export function SitInd({ s, nota }: { s: SituacaoIndicador; nota?: string }) {
  return <span className="sit" style={{ color: COR_IND[s] }} title={nota}><SimboloInd s={s} />{ROTULO_IND[s]}</span>
}
const PIL_ACAO: Record<SituacaoAcao, string> = { realizada: 'verde', em_andamento: 'ambar', nao_realizada: '', em_apuracao: 'azul', excluida: '', nao_apurado: '' }
const SIMB_ACAO: Record<SituacaoAcao, string> = { realizada: '✓', em_andamento: '◐', nao_realizada: '○', em_apuracao: '◌', excluida: '–', nao_apurado: '·' }
export function SitAcao({ s }: { s: SituacaoAcao }) {
  return <span className={'pilula ' + PIL_ACAO[s]}>{SIMB_ACAO[s]} {ROTULO_ACAO[s]}</span>
}

export function ChipLinha({ linha }: { linha: string | null }) {
  const [c, e] = corLinha(linha)
  return <span className="chip-linha" style={{ '--cl': e, '--cl-escuro': textoLinhaEscuro(linha) } as CSSProperties}><i style={{ background: c }} />{linha || 'Linha de cuidado a definir'}</span>
}

// ------------------------------------------------------------ modal
export function Modal({ titulo, aoFechar, children, rodape, largo }: { titulo: ReactNode; aoFechar: () => void; children: ReactNode; rodape?: ReactNode; largo?: boolean }) {
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar(); addEventListener('keydown', f); return () => removeEventListener('keydown', f) }, [aoFechar])
  return (
    <div className="fundo-modal" onClick={aoFechar}>
      <div className={'modal' + (largo ? ' largo' : '')} role="dialog" aria-modal="true" onClick={e => e.stopPropagation()}>
        <header><h2>{titulo}</h2><button className="fechar" onClick={aoFechar} aria-label="Fechar">×</button></header>
        <div className="corpo">{children}</div>
        {rodape && <footer>{rodape}</footer>}
      </div>
    </div>
  )
}

/** Confirmação antes de qualquer exclusão ou operação sensível. */
export function Confirmar({ titulo, texto, rotulo = 'Confirmar', perigo, pedirJustificativa, aoConfirmar, aoFechar }: {
  titulo: string; texto: ReactNode; rotulo?: string; perigo?: boolean; pedirJustificativa?: boolean
  aoConfirmar: (just: string) => Promise<void> | void; aoFechar: () => void
}) {
  const [j, setJ] = useState(''); const [ocupado, setO] = useState(false)
  return (
    <Modal titulo={titulo} aoFechar={aoFechar} rodape={<>
      <button className="btn" onClick={aoFechar}>Cancelar</button>
      <button className={'btn prim' + (perigo ? ' perigo' : '')} disabled={ocupado || (pedirJustificativa && !j.trim())}
        onClick={async () => { setO(true); try { await aoConfirmar(j) } finally { setO(false) } }}>{rotulo}</button></>}>
      <div>{texto}</div>
      {pedirJustificativa && <label className="campo" style={{ marginTop: 14 }}><span>Justificativa (obrigatória, fica no histórico)</span><textarea value={j} onChange={e => setJ(e.target.value)} /></label>}
    </Modal>
  )
}

// ------------------------------------------------------------ modo claro e escuro
// A escolha fica só neste navegador. O script do index.html aplica o modo antes da primeira pintura.
const CHAVE_TEMA = 'painel-pri-tema'
export function BotaoTema() {
  const [escuro, setEscuro] = useState(() => document.documentElement.dataset.tema === 'escuro')
  const mudar = () => {
    const novo = !escuro
    if (novo) document.documentElement.dataset.tema = 'escuro'; else delete document.documentElement.dataset.tema
    try { localStorage.setItem(CHAVE_TEMA, novo ? 'escuro' : 'claro') } catch { /* sem armazenamento: vale até fechar a página */ }
    setEscuro(novo)
  }
  const rotulo = escuro ? 'Modo claro' : 'Modo escuro'
  return (
    <button type="button" className="botao-tema" onClick={mudar} aria-label={`Mudar para o ${rotulo.toLowerCase()}`} title={`Mudar para o ${rotulo.toLowerCase()}`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {escuro ? <><circle cx="12" cy="12" r="4.5" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></> : <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />}
      </svg>
      <span className="nome">{rotulo}</span>
    </button>
  )
}

// ------------------------------------------------------------ menu e rodapé
export function Simbolo({ tam = 34 }: { tam?: number }) {
  const { mapa, base } = useApp()
  return (
    <svg width={tam} height={tam * mapa.altura / mapa.largura} viewBox={`0 0 ${mapa.largura} ${mapa.altura}`} aria-hidden>
      {mapa.macros.map(m => <path key={m.codigo} d={m.path} fill={corLinha(base.macros.find(x => x.codigo === m.codigo)?.linha_cuidado)[0]} stroke="#fff" strokeWidth="6" />)}
    </svg>
  )
}
export function Menu({ ativo }: { ativo: string }) {
  const { usuario, repo } = useApp()
  return (
    <>
      {repo.modo === 'demo' && <div className="faixa-demo">Versão de demonstração: dados reais das planilhas 2025 e 2026; edições ficam só neste navegador.</div>}
      <header className="menu">
        <div className="assinatura">
          <div><b>Secretaria de Estado de Saúde de Minas Gerais</b><br />Subsecretaria de Regionalização · <span className="cear">CEAR</span><br />Coordenação de Estudos Assistenciais Regionalizados</div>
        </div>
        <a className="marca" href="#/"><Simbolo /><div><strong>Painel do PRI</strong><span>Planejamento Regional Integrado · Minas Gerais</span></div></a>
        <nav aria-label="Menu principal">
          <a href="#/" className={ativo === 'inicio' ? 'ativo' : ''}>Início</a>
          <a href="#/o-que-e" className={ativo === 'sobre' ? 'ativo' : ''}>O que é o PRI</a>
          <a href={usuario ? '#/equipe' : '#/entrar'} className={'entrar' + (ativo === 'equipe' ? ' ativo' : '')}>{usuario ? 'Área da equipe' : 'Entrar'}</a>
          <BotaoTema />
        </nav>
      </header>
    </>
  )
}
export function Rodape() {
  const { base } = useApp()
  return (
    <footer className="rodape">
      <div><b>Secretaria de Estado de Saúde de Minas Gerais</b> · Subsecretaria de Regionalização · Coordenação de Estudos Assistenciais Regionalizados (CEAR) · <a href="mailto:near@saude.mg.gov.br">near@saude.mg.gov.br</a></div>
      <div className="suave">Atualizado em {formatarData(base.atualizado_em)}</div>
    </footer>
  )
}

// ------------------------------------------------------------ mapa de Minas (macros)
export function MapaMinas({ destaque, selecionada, aoPassar, aoClicar }: {
  destaque: string | null; selecionada: number | null; aoPassar?: (c: number | null, e?: React.MouseEvent) => void; aoClicar: (c: number) => void
}) {
  const { mapa, base } = useApp()
  return (
    <svg className="mapa-svg" viewBox={`-10 -10 ${mapa.largura + 20} ${mapa.altura + 20}`} role="img" aria-label="Mapa das 16 macrorregiões de saúde de Minas Gerais">
      <defs><filter id="sombra" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy="6" stdDeviation="8" floodColor="#083B6B" floodOpacity=".18" /></filter></defs>
      <path d={mapa.contorno_mg} fill="var(--mapa-base)" filter="url(#sombra)" />
      {mapa.macros.map(m => {
        const mac = base.macros.find(x => x.codigo === m.codigo)!
        const [cor, forte] = corLinha(mac.linha_cuidado)
        const apagada = destaque && mac.linha_cuidado !== destaque
        return <path key={m.codigo} className="macro" d={m.path} fill={cor} opacity={apagada ? .25 : 1}
          tabIndex={0} role="button" aria-label={`Macrorregião ${mac.nome}`}
          onMouseEnter={e => aoPassar?.(m.codigo, e)} onMouseMove={e => aoPassar?.(m.codigo, e)} onFocus={() => aoPassar?.(m.codigo)}
          onClick={() => aoClicar(m.codigo)} onKeyDown={e => e.key === 'Enter' && aoClicar(m.codigo)} />
      })}
      {selecionada && (() => { const m = mapa.macros.find(x => x.codigo === selecionada)!; const mac = base.macros.find(x => x.codigo === selecionada)!; return <path d={m.path} fill="none" className="selecionada" stroke={corLinha(mac.linha_cuidado)[1]} strokeWidth="5" pointerEvents="none" /> })()}
      {mapa.macros.map(m => {
        const mac = base.macros.find(x => x.codigo === m.codigo)!
        const tam = Math.max(13, Math.min(21, Math.sqrt(m.bbox[2] * m.bbox[3]) / 9))
        return <text key={m.codigo} x={m.rotulo[0]} y={m.rotulo[1]} textAnchor="middle" fontSize={tam} opacity={destaque && mac.linha_cuidado !== destaque ? .5 : 1}>{mac.nome}</text>
      })}
    </svg>
  )
}

// ------------------------------------------------------------ mapa da macro (micros + sede da URS)
export function MapaMacro({ codigo, largura = 260, pb = false }: { codigo: number; largura?: number; pb?: boolean }) {
  const { mapa, base } = useApp()
  const m = mapa.macros.find(x => x.codigo === codigo)!
  const micros = mapa.micros.filter(x => x.codigo_macro === codigo)
  const sedes = mapa.sedes_urs.filter(s => s.codigo_macro === codigo)
  const [x, y, w, h] = m.bbox, pad = Math.max(w, h) * .06
  const cor = corLinha(base.macros.find(z => z.codigo === codigo)?.linha_cuidado)[0]
  const tons = pb ? ['#e8e8e8', '#cfcfcf', '#b5b5b5', '#9b9b9b', '#818181'] : ['#cfe9da', '#9fd6b6', '#5fbd88', '#2e9d62', '#0B7D45']
  const nomeMicro = (c: number) => base.micros.find(z => z.codigo === c)?.nome || ''
  const fonte = Math.max(w, h) / 22
  return (
    <svg width="100%" style={{ maxWidth: largura }} viewBox={`${x - pad} ${y - pad} ${w + 2 * pad} ${h + 2 * pad}`} role="img" aria-label="Mapa das microrregiões">
      {micros.map((mi, i) => <path key={mi.codigo} d={mi.path} fill={micros.length === 1 ? cor : tons[i % tons.length]} stroke="#fff" strokeWidth={Math.max(w, h) / 220}><title>{nomeMicro(mi.codigo)}</title></path>)}
      {micros.map(mi => <text key={'t' + mi.codigo} x={mi.rotulo[0]} y={mi.rotulo[1]} textAnchor="middle" fontSize={fonte} fontFamily="Lexend" fontWeight={600} fill="#14212E" stroke="#fff" strokeWidth={fonte / 5} paintOrder="stroke">{tituloMicro(nomeMicro(mi.codigo))}</text>)}
      {sedes.map(s => <g key={s.urs}><circle cx={s.ponto[0]} cy={s.ponto[1]} r={fonte * .45} fill="#fff" stroke="#14212E" strokeWidth={fonte / 6} /><circle cx={s.ponto[0]} cy={s.ponto[1]} r={fonte * .18} fill="#14212E" /></g>)}
    </svg>
  )
}
const tituloMicro = (s: string) => s.split('/')[0].toLowerCase().replace(/(^|\s|-)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(De|Do|Da|Dos|Das|E)\b/g, w => w.toLowerCase())

// ------------------------------------------------------------ série histórica
export function GraficoSerie({ ind, largura = 640, altura = 240, pb = false }: { ind: Indicador; largura?: number; altura?: number; pb?: boolean }) {
  const { ix } = useApp()
  const pts = serie(ix, ind).filter(p => p.valor !== null)
  // eixo: todos os quadrimestres dos ciclos cadastrados; semestrais e anuais só pulam pontos
  const eixo: { ano: number; p: string; ordem: number }[] = []
  for (const a of ix.anos) for (const p of ['Q1', 'Q2', 'Q3']) eixo.push({ ano: a, p, ordem: a * 100 + ({ Q1: 4, Q2: 8, Q3: 12 } as Record<string, number>)[p] })
  for (const p of pts) if (!eixo.some(e => e.ordem === p.ordem)) eixo.push({ ano: p.ano, p: p.periodo, ordem: p.ordem })
  eixo.sort((a, b) => a.ordem - b.ordem)
  const metas = ix.anos.map(a => ({ ano: a, m: ix.meta(ind.id, a)?.valor ?? null, t: formatarMeta(ix.meta(ind.id, a), ind) })).filter(m => m.m !== null) as { ano: number; m: number; t: string }[]
  const pct = ind.unidade === 'percentual'
  const norm = (v: number) => (pct && v > 1.5 ? v / 100 : v)
  const vals = [...pts.map(p => norm(p.valor!)), ...metas.map(m => norm(m.m))]
  if (!pts.length) return <div className="aviso info">Ainda sem valores apurados para este indicador.{ind.periodicidade === 'anual' ? ' Indicador anual, apurado ao fim do ano.' : ''}</div>
  let min = Math.min(...vals), max = Math.max(...vals)
  if (pct) { min = Math.max(0, Math.floor(min * 10) / 10 - .1); max = Math.min(Math.max(1, max), Math.ceil(max * 10) / 10 + .05) } else { const d = (max - min) || Math.abs(max) || 1; min = Math.max(0, min - d * .2); max = max + d * .2 }
  const L = 52, R = 16, T = 18, B = 34, W = largura - L - R, H = altura - T - B
  const xi = (o: number) => L + (eixo.length === 1 ? W / 2 : (eixo.findIndex(e => e.ordem === o) / (eixo.length - 1)) * W)
  const yv = (v: number) => T + H - ((norm(v) - min) / (max - min || 1)) * H
  const cor = pb ? '#111' : 'var(--noite)'
  const ticks = [min, (min + max) / 2, max]
  const linha = pts.map((p, i) => `${i ? 'L' : 'M'}${xi(p.ordem).toFixed(1)},${yv(p.valor!).toFixed(1)}`).join('')
  return (
    <svg className="grafico" width="100%" viewBox={`0 0 ${largura} ${altura}`} role="img" aria-label={`Série histórica de ${ind.nome}`}>
      {ticks.map((t, i) => <g key={i}><line x1={L} x2={L + W} y1={yv(pct ? t : t)} y2={yv(t)} stroke="var(--linha)" /><text x={L - 8} y={yv(t) + 4} textAnchor="end">{formatarValor(t, ind)}</text></g>)}
      {eixo.map(e => <text key={e.ordem} x={xi(e.ordem)} y={altura - 10} textAnchor="middle" style={{ fontWeight: pts.some(p => p.ordem === e.ordem) ? 700 : 400, opacity: pts.some(p => p.ordem === e.ordem) ? 1 : .55 }}>{NOME_PERIODO[e.p]} {e.ano}</text>)}
      {metas.map(m => {
        const xs = eixo.filter(e => e.ano === m.ano).map(e => xi(e.ordem))
        const x1 = Math.min(...xs) - 14, x2 = Math.max(...xs) + 14
        return <g key={m.ano}><line x1={x1} x2={x2} y1={yv(m.m)} y2={yv(m.m)} stroke={pb ? '#555' : 'var(--ambar)'} strokeWidth="1.6" strokeDasharray="6 4" />
          <text x={x2} y={yv(m.m) - 5} textAnchor="end" style={{ fontWeight: 700, fill: pb ? '#333' : 'var(--pil-ambar-t)' }}>Meta {m.ano}: {m.t}</text></g>
      })}
      <path d={linha} fill="none" stroke={cor} strokeWidth="2.4" />
      {pts.map(p => <g key={p.ordem}><circle cx={xi(p.ordem)} cy={yv(p.valor!)} r="5" fill="var(--papel)" stroke={cor} strokeWidth="2.4" />
        <text className="rot-val" x={xi(p.ordem)} y={yv(p.valor!) + 19} textAnchor="middle">{formatarValor(p.valor, ind)}</text></g>)}
    </svg>
  )
}

/** Tabela de quadrimestres (relatório e ficha). */
export function TabelaPeriodos({ ind }: { ind: Indicador }) {
  const { ix } = useApp()
  const linhas = ix.anos.filter(a => !ix.retirado(ind.id, a)).map(a => {
    const ms = ix.medicoes(ind.id, a)
    const cel = (p: string) => { const m = ms.find(x => x.periodo === p); return m ? (m.valor !== null ? formatarValor(m.valor, ind) : m.valor_texto || '—') + (m.observacao && m.periodo !== 'ANO' ? ` (${m.observacao})` : '') : null }
    return { a, cels: ['Q1', 'Q2', 'Q3', 'S1', 'S2'].map(p => [p, cel(p)] as const), ciclo: ix.ciclo.get(a)! }
  })
  const usadas = ['Q1', 'Q2', 'Q3', 'S1', 'S2'].filter(p => ['Q1', 'Q2', 'Q3'].includes(p) || linhas.some(l => l.cels.find(c => c[0] === p)?.[1]))
  return (
    <table className="tab"><thead><tr><th>Ciclo</th>{usadas.map(p => <th key={p} className="n">{NOME_PERIODO[p]}</th>)}<th className="n">Meta do ano</th></tr></thead>
      <tbody>{linhas.map(l => <tr key={l.a}><td>{l.a}</td>{usadas.map(p => {
        const v = l.cels.find(c => c[0] === p)![1]
        const excluido = ix.indicadorCiclo(ind.id, l.a)?.situacao === 'excluida'
        const coberto = l.ciclo.situacao === 'fechado' || l.ciclo.periodos_cobertos.includes(p)
        return <td key={p} className="n">{v ?? <span className="suave">{excluido ? '—' : coberto ? (l.ciclo.situacao === 'fechado' ? 'não apurado' : 'em apuração') : 'a apurar'}</span>}</td>
      })}<td className="n">{formatarMeta(ix.meta(ind.id, l.a), ind)}</td></tr>)}</tbody>
    </table>
  )
}
