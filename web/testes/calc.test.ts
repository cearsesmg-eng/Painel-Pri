// Uso: npm test (Node 22 ou superior)
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { contar, formatarMeta, formatarPct, formatarValor, Indice, resumoContagem, situacaoIndicador, situacoesMacro } from '../src/calc.ts'
import type { Base, SituacaoAcao } from '../src/tipos.ts'

const base = JSON.parse(readFileSync(new URL('../src/dados/base.json', import.meta.url), 'utf8')) as Base
const ix = new Indice(base)
const ind = (id: string) => base.indicadores.find(i => i.id === id)!
const sit = (id: string, ano = 2026) => situacaoIndicador(ix, ind(id), ano)

test('contagem por macrorregião no ciclo 2026', () => {
  // [total, executadas, em andamento, não iniciadas, em apuração, excluídas, execução]
  const esperado: Record<number, unknown[]> = {
    3108: [24, 13, 0, 11, 0, 0, '54%'], 3113: [71, 0, 0, 0, 71, 0, '—'], 3104: [17, 3, 0, 0, 10, 4, '100%'],
    3116: [14, 0, 0, 0, 14, 0, '—'], 3109: [20, 20, 0, 0, 0, 0, '100%'], 3112: [17, 0, 0, 0, 17, 0, '—'],
  }
  const linha = (s: SituacaoAcao[]) => { const c = contar(s); return [c.total, c.realizada, c.em_andamento, c.nao_realizada, c.em_apuracao, c.excluida, formatarPct(c.pct)] }
  for (const [cod, e] of Object.entries(esperado)) assert.deepEqual(linha(situacoesMacro(ix, +cod, 2026)), e, cod)
  assert.deepEqual(linha(base.macros.flatMap(m => situacoesMacro(ix, m.codigo, 2026))), [383, 102, 0, 51, 195, 35, '67%'])
})

test('meta alcançada: 9 indicadores em Minas e só o Indicador 3 na Norte', () => {
  const alc = base.indicadores.filter(i => situacaoIndicador(ix, i, 2026).situacao === 'alcancada').map(i => i.id)
  assert.equal(alc.length, 9)
  assert.deepEqual(alc.filter(i => i.startsWith('3108-')), ['3108-I3'])
})

test('nenhuma meta alcançada sem valor informado em algum período', () => {
  for (const i of base.indicadores) if (situacaoIndicador(ix, i, 2026).situacao === 'alcancada')
    assert.ok(ix.medicoes(i.id, 2026).some(m => m.periodo !== 'ANO' && (m.valor !== null || m.valor_texto)), i.id)
})

test('quadrimestres vazios: sem resultado e em apuração', () => {
  for (const id of ['3116-I1', '3116-I2', '3116-I3', '3116-I4', '3116-I5', '3116-I6', '3103-I7', '3111-I6', '3111-I10'])
    assert.deepEqual([sit(id).situacao, sit(id).valor], ['em_apuracao', null], id)
})

test('zero digitado continua sendo resultado', () => assert.equal(sit('3108-I2').valor, 0))

test('percentuais da Norte e da Sudoeste', () => {
  const v = (id: string) => ['Q1', 'Q2', 'Q3'].map(p => formatarValor(ix.medicoes(id, 2026).find(m => m.periodo === p)!.valor, ind(id)))
  const meta = (id: string) => formatarValor(ix.meta(id, 2026)!.valor, ind(id))
  assert.deepEqual([v('3108-I3'), meta('3108-I3')], [['100%', '87%', '98%'], '70%'])
  assert.deepEqual([v('3108-I11'), meta('3108-I11'), sit('3108-I11').situacao], [['0%', '100%', '100%'], '5%', 'sem_regra'])
  assert.deepEqual(['3108-I2', '3108-I4', '3116-I4', '3116-I6'].map(meta), ['70%', '70%', '2%', '2%'])
})

test('indicador excluído da Jequitinhonha', () => assert.deepEqual([sit('3104-I3').situacao, sit('3104-I3').valor], ['excluida', null]))

test('em andamento entra no denominador', () => {
  const c = contar(['realizada', 'em_andamento', 'nao_realizada', 'em_apuracao', 'excluida'])
  assert.equal(formatarPct(c.pct), '33%')
  assert.equal(resumoContagem(c), '1 executada · 1 em andamento · 1 não iniciada · 1 em apuração · 1 excluída')
})

test('observações da CEAR não mudam situação nem contagem', () => {
  const obs = base.acao_ciclo.filter(a => a.observacao)
  assert.equal(obs.length, 9)
  assert.ok(obs.every(a => a.ano === 2026 && a.situacao === 'realizada'))
  assert.match(ix.indicadorCiclo('3108-I11', 2026)!.nota!, /não se aplica mais/)
  assert.match(ix.indicadorCiclo('3104-I3', 2026)!.nota!, /pedido de exclusão/)
})

test('45 metas de 2026 exibidas como na planilha, sem mudar o valor comparado', () => {
  const m = base.metas.filter(x => x.texto && x.valor !== null)
  assert.equal(m.length, 45)
  assert.ok(m.every(x => x.ano === 2026))
  const v = (id: string) => formatarMeta(ix.meta(id, 2026), ind(id))
  assert.deepEqual(['3102-I1', '3108-I1', '3108-I7', '3112-I1', '3114-I2', '3108-I3'].map(v), ['100%', '1%', '2%', '4,45%', '200%', '70%'])
})

test('indicador retirado não aparece nem conta no ciclo, e continua no anterior', () => {
  const ids = (ano?: number) => ix.indicadores(3102, ano).map(i => i.id)
  assert.equal(ids(2026).includes('3102-I3'), false)
  assert.equal(ids(2025).includes('3102-I3'), true)
  assert.equal(situacoesMacro(ix, 3102, 2026).length, 4)
  assert.equal(situacoesMacro(ix, 3102, 2025).length, 7)
  assert.equal(ix.meta('3102-I3', 2026), null)
})
