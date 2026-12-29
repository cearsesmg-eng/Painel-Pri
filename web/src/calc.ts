// Cálculos do painel. Regras: memória única, Parte 5. Nada aqui é digitado: tudo deriva da base.
import type { Base, Indicador, Medicao, SituacaoAcao, SituacaoIndicador, Periodo, AcaoCiclo, Ciclo } from './tipos'

export const NOME_PERIODO: Record<string, string> = { Q1: '1ºQ', Q2: '2ºQ', Q3: '3ºQ', S1: '1ºS', S2: '2ºS', ANO: 'Ano' }
export const NOME_PERIODO_LONGO: Record<string, string> = {
  Q1: '1º quadrimestre', Q2: '2º quadrimestre', Q3: '3º quadrimestre', S1: '1º semestre', S2: '2º semestre', ANO: 'ano',
}
// mês final de cada período, para ordenar no eixo (eixo sempre em quadrimestres; semestres entre eles)
const FIM: Record<string, number> = { Q1: 4, S1: 6, Q2: 8, Q3: 12, S2: 12, ANO: 12.5 }
export const ordemPeriodo = (ano: number, p: string) => ano * 100 + FIM[p]

export const ROTULO_ACAO: Record<SituacaoAcao, string> = {
  realizada: 'Executada', em_andamento: 'Em andamento', nao_realizada: 'Não iniciada', em_apuracao: 'Em apuração',
  excluida: 'Excluída a pedido da área', nao_apurado: 'Não apurado',
}
/** Ordem de exibição das situações em legendas, filtros e formulários. */
export const ORDEM_ACAO: SituacaoAcao[] = ['realizada', 'em_andamento', 'nao_realizada', 'em_apuracao', 'nao_apurado', 'excluida']
/** Aviso exibido junto da situação, conforme a origem da classificação. */
export const avisoAcao = (origem: string | null | undefined) => (origem === 'checklist_sem_relato' ? 'Checklist marcado, sem relato' : null)
export const ROTULO_IND: Record<SituacaoIndicador, string> = {
  alcancada: 'Meta alcançada', em_progresso: 'Em progresso', abaixo: 'Abaixo do previsto',
  em_apuracao: 'Em apuração', nao_apurado: 'Não apurado', sem_regra: 'Resultado informado', excluida: 'Excluída a pedido da área',
}

export const CORES_LINHA: Record<string, [string, string]> = {
  'Hipertensão e diabetes': ['#12A15A', '#0B7D45'],
  'Cardiovascular': ['#0A6B3B', '#054A28'],
  'Materno-infantil': ['#D6336C', '#A81F50'],
  'Oncologia': ['#6F3BB0', '#4E2785'],
  'Neurologia (AVE)': ['#1C7FD0', '#125FA0'],
  'Traumato-ortopedia': ['#E8740C', '#B85808'],
  'Saúde mental (RAPS)': ['#00969A', '#006E71'],
}
/** Cor do texto da linha de cuidado no modo escuro (as cores do mapa e das legendas são as mesmas nos dois modos). */
const TEXTO_LINHA_ESCURO: Record<string, string> = {
  'Hipertensão e diabetes': '#5FD39A', 'Cardiovascular': '#8CCBA8', 'Materno-infantil': '#F58FB3', 'Oncologia': '#C4A3EE',
  'Neurologia (AVE)': '#84BDF2', 'Traumato-ortopedia': '#F79A4B', 'Saúde mental (RAPS)': '#3CC3C7',
}
export const textoLinhaEscuro = (l: string | null | undefined) => (l && TEXTO_LINHA_ESCURO[l]) || '#B0BDC9'
export const corLinha = (l: string | null | undefined) => (l && CORES_LINHA[l]) || ['#7A8794', '#46525E']

// ------------------------------------------------------------ formatação
const nf = (d: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: d, minimumFractionDigits: 0 })
export function ehPercentual(ind: Pick<Indicador, 'unidade'>) { return ind.unidade === 'percentual' }
export function formatarValor(v: number | null | undefined, ind: Pick<Indicador, 'unidade'>, texto?: string | null): string {
  if (v === null || v === undefined || Number.isNaN(v)) return texto || '—'
  if (ehPercentual(ind)) return Math.abs(v) <= 1.5 ? nf(1).format(v * 100) + '%' : nf(1).format(v) + '%'
  if (ind.unidade === 'absoluto') return nf(0).format(v)
  return nf(2).format(v)
}
/** Meta: o texto, quando informado, prevalece na exibição. A comparação usa o valor numérico. */
export const formatarMeta = (m: { valor: number | null; texto?: string | null } | null | undefined, ind: Pick<Indicador, 'unidade'>) => (m ? m.texto || formatarValor(m.valor, ind) : '—')
export const formatarNumero = (n: number) => nf(0).format(n)
export const formatarPct = (n: number | null) => (n === null ? '—' : nf(0).format(n) + '%')
export function formatarData(iso: string | null | undefined) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}
export function formatarDataHora(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
}

// ------------------------------------------------------------ índices
export class Indice {
  indPorMacro = new Map<number, Indicador[]>()
  medPorInd = new Map<string, Medicao[]>()
  acoesPorInd = new Map<string, Base['acoes']>()
  acPorAcao = new Map<string, AcaoCiclo[]>()
  ciclo = new Map<number, Ciclo>()
  retirados = new Set<string>()
  b: Base
  constructor(b: Base) {
    this.b = b
    for (const r of b.indicador_ciclo || []) if (r.situacao === 'retirado') this.retirados.add(`${r.indicador_id}|${r.ano}`)
    const indDaAcao = new Map(b.acoes.map(a => [a.id, a.indicador_id]))
    for (const i of b.indicadores.filter(i => i.ativo !== false)) push(this.indPorMacro, i.codigo_macro, i)
    for (const l of this.indPorMacro.values()) l.sort((a, c) => a.numero - c.numero)
    for (const m of b.medicoes) push(this.medPorInd, m.indicador_id, m)
    for (const a of b.acoes.filter(a => a.ativo !== false)) push(this.acoesPorInd, a.indicador_id, a)
    for (const l of this.acoesPorInd.values()) l.sort((a, c) => a.ordem - c.ordem)
    for (const ac of b.acao_ciclo) if (!this.retirado(indDaAcao.get(ac.acao_id) || '', ac.ano)) push(this.acPorAcao, ac.acao_id, ac)
    for (const c of b.ciclos) this.ciclo.set(c.ano, c)
  }
  get anos() { return this.b.ciclos.map(c => c.ano).sort() }
  get anoRecente() { return Math.max(...this.anos) }
  macro(c: number) { return this.b.macros.find(m => m.codigo === c)! }
  objetivos(c: number) { return this.b.objetivos.filter(o => o.codigo_macro === c && o.ativo !== false).sort((a, b) => a.numero - b.numero) }
  /** Indicador retirado do ciclo pela CEAR: não aparece nem conta naquele ano. */
  retirado(indId: string, ano: number) { return this.retirados.has(`${indId}|${ano}`) }
  /** Com o ano, omite os indicadores retirados daquele ciclo. */
  indicadores(c: number, ano?: number) { const l = this.indPorMacro.get(c) || []; return ano ? l.filter(i => !this.retirado(i.id, ano)) : l }
  acoes(indId: string) { return this.acoesPorInd.get(indId) || [] }
  meta(indId: string, ano: number) { return this.retirado(indId, ano) ? null : this.b.metas.find(m => m.indicador_id === indId && m.ano === ano) || null }
  plano(c: number, ano: number) { return this.b.planos.find(p => p.codigo_macro === c && p.ano === ano) || null }
  diretriz(c: number) {
    const m = this.macro(c)
    if (m.diretriz) return m.diretriz
    const ps = this.b.planos.filter(p => p.codigo_macro === c && p.diretriz).sort((a, b) => b.ano - a.ano)
    return ps[0]?.diretriz || null
  }
  indicadorCiclo(indId: string, ano: number) { return (this.b.indicador_ciclo || []).find(x => x.indicador_id === indId && x.ano === ano) || null }
  acaoCiclo(acaoId: string, ano: number) { return (this.acPorAcao.get(acaoId) || []).find(x => x.ano === ano) || null }
  medicoes(indId: string, ano?: number) {
    return (this.medPorInd.get(indId) || []).filter(m => (ano === undefined || m.ano === ano) && !m.recorte)
  }
}
function push<K, V>(m: Map<K, V[]>, k: K, v: V) { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]) }

// ------------------------------------------------------------ indicador
/** Pontos da série histórica (só valores numéricos de período; a coluna consolidada só entra se não houver outro ponto no ano). */
export function serie(ix: Indice, ind: Indicador) {
  const pts: { ano: number; periodo: Periodo; valor: number | null; texto: string | null; obs: string | null; ordem: number }[] = []
  for (const ano of ix.anos) {
    const ms = ix.medicoes(ind.id, ano)
    const per = ms.filter(m => m.periodo !== 'ANO' && (m.valor !== null || m.valor_texto))
    const usar = per.length ? per : ms.filter(m => m.periodo === 'ANO' && (m.valor !== null || m.valor_texto) && m.estado !== 'calculado_planilha')
    for (const m of usar) pts.push({ ano, periodo: m.periodo, valor: m.valor, texto: m.valor_texto, obs: m.observacao, ordem: ordemPeriodo(ano, m.periodo) })
  }
  return pts.sort((a, b) => a.ordem - b.ordem)
}

/** ate: último período considerado (ex.: 'Q1' mostra a situação ao fim do 1º quadrimestre). */
export function resultadoRecente(ix: Indice, ind: Indicador, ano: number, ate?: string) {
  const lim = ate ? ordemPeriodo(ano, ate) : Infinity
  const pts = serie(ix, ind).filter(p => p.ano === ano && p.ordem <= lim)
  return pts.length ? pts[pts.length - 1] : null
}

const ESCALA_QUALI = ['ruim', 'regular', 'suficiente', 'bom', 'otimo']
const sem = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

export interface AvaliacaoIndicador { situacao: SituacaoIndicador; nota?: string; valor: number | null; texto: string | null; periodo: Periodo | null; meta: number | null; metaTexto: string | null }

export function situacaoIndicador(ix: Indice, ind: Indicador, ano: number, ate?: string): AvaliacaoIndicador {
  const c = ix.ciclo.get(ano)
  const aberto = c?.situacao !== 'fechado'
  const r = resultadoRecente(ix, ind, ano, ate)
  const m = ix.meta(ind.id, ano)
  const base = { valor: r?.valor ?? null, texto: r?.texto ?? null, periodo: r?.periodo ?? null, meta: m?.valor ?? null, metaTexto: m?.texto ?? null }
  // decisão da CEAR para o indicador no ciclo
  const dec = ix.indicadorCiclo(ind.id, ano)
  if (dec && dec.situacao !== 'retirado') return { ...base, situacao: dec.situacao, nota: dec.nota || undefined }
  if (!r) return { ...base, situacao: aberto ? 'em_apuracao' : 'nao_apurado' }
  // escala qualitativa (ex.: Regular < Bom < Ótimo)
  if (r.valor === null && r.texto) {
    const iv = ESCALA_QUALI.indexOf(sem(r.texto)), im = m?.texto ? ESCALA_QUALI.indexOf(sem(m.texto)) : -1
    if (iv >= 0 && im >= 0) return { ...base, situacao: iv >= im ? 'alcancada' : aberto ? 'em_progresso' : 'abaixo' }
    return { ...base, situacao: 'sem_regra', nota: 'Resultado qualitativo sem regra de comparação validada.' }
  }
  if (m?.valor === null || m?.valor === undefined) return { ...base, situacao: 'sem_regra', nota: 'Meta do ano não numérica ou não informada.' }
  if (ind.tipo_meta !== 'valor_alvo' && !ind.regra_alcance_validada)
    return { ...base, situacao: 'sem_regra', nota: ind.tipo_meta === 'binaria' ? 'Meta de implantação: regra de alcance a validar pela CEAR.' : 'Meta de variação relativa: regra de alcance a validar pela CEAR.' }
  if (!ind.polaridade || ind.polaridade === 'nao_se_aplica') return { ...base, situacao: 'sem_regra', nota: 'Polaridade não definida.' }
  let v = r.valor!, meta = m.valor
  if (ehPercentual(ind)) { if (v > 1.5 && meta <= 1.5) v = v / 100; if (meta > 1.5 && v <= 1.5) meta = meta / 100 }
  const ok = ind.polaridade === 'maior_melhor' ? v >= meta : v <= meta
  if (ok) return { ...base, situacao: 'alcancada' }
  // fechado o ano (ciclo fechado ou último período coberto é o 3ºQ) e meta não atingida
  return { ...base, situacao: aberto ? 'em_progresso' : 'abaixo' }
}

// ------------------------------------------------------------ ações
/** Única contagem de ações do painel. pct = executadas ÷ (executadas + em andamento + não iniciadas). */
export interface Contagem extends Record<SituacaoAcao, number> { total: number; pct: number | null }
export function contar(situacoes: SituacaoAcao[]): Contagem {
  const c: Contagem = { realizada: 0, em_andamento: 0, nao_realizada: 0, em_apuracao: 0, excluida: 0, nao_apurado: 0, total: situacoes.length, pct: null }
  for (const s of situacoes) c[s]++
  const base = c.realizada + c.em_andamento + c.nao_realizada
  c.pct = base ? (100 * c.realizada) / base : null
  return c
}
const PLURAL: Record<SituacaoAcao, [string, string]> = {
  realizada: ['executada', 'executadas'], em_andamento: ['em andamento', 'em andamento'], nao_realizada: ['não iniciada', 'não iniciadas'],
  em_apuracao: ['em apuração', 'em apuração'], nao_apurado: ['não apurada', 'não apuradas'], excluida: ['excluída', 'excluídas'],
}
/** Ex.: "13 executadas · 0 em andamento · 11 não iniciadas". As demais situações só aparecem quando maiores que zero. */
export function resumoContagem(c: Contagem): string {
  return ORDEM_ACAO.filter(s => c[s] > 0 || (['realizada', 'em_andamento', 'nao_realizada'].includes(s) && c.pct !== null))
    .map(s => `${c[s]} ${PLURAL[s][c[s] === 1 ? 0 : 1]}`).join(' · ')
}
export function situacoesMacro(ix: Indice, cod: number, ano: number, filtro?: (indId: string) => boolean): SituacaoAcao[] {
  const out: SituacaoAcao[] = []
  for (const i of ix.indicadores(cod, ano)) {
    if (filtro && !filtro(i.id)) continue
    for (const a of ix.acoes(i.id)) { const ac = ix.acaoCiclo(a.id, ano); if (ac) out.push(ac.situacao) }
  }
  return out
}
/** Avanços, opção "todos os ciclos": cada ação conta uma vez, pela situação do ciclo mais recente em que aparece. */
export function situacaoConsolidada(ix: Indice, acaoId: string): SituacaoAcao | null {
  const l = (ix.acPorAcao.get(acaoId) || []).slice().sort((a, b) => b.ano - a.ano)
  if (!l.length) return null
  if (l.some(x => x.situacao === 'realizada')) return 'realizada'
  return l[0].situacao
}

export function rotuloDadosAte(c: Ciclo | undefined) {
  if (!c) return ''
  return c.dados_ate ? `${NOME_PERIODO[c.dados_ate]} ${c.ano}` : `${c.ano}`
}
export const nomeIndicador = (i: Indicador) => i.nome_curto || i.nome
