// Aplica uma gravação a uma base em memória (modo demonstração). Mesmas chaves do banco.
import type { Base } from '../tipos'

export type Tabela = 'macrorregiao' | 'plano' | 'objetivo' | 'indicador' | 'meta' | 'medicao' | 'acao' | 'acao_ciclo' | 'indicador_ciclo' | 'ciclo'

export const CHAVES: Record<Tabela, string[]> = {
  macrorregiao: ['codigo'], plano: ['codigo_macro', 'ano'], objetivo: ['id'], indicador: ['id'], meta: ['indicador_id', 'ano'],
  medicao: ['indicador_id', 'ano', 'periodo', 'recorte'], acao: ['id'], acao_ciclo: ['acao_id', 'ano'], indicador_ciclo: ['indicador_id', 'ano'], ciclo: ['ano'],
}
const LISTA: Record<Tabela, keyof Base> = {
  macrorregiao: 'macros', plano: 'planos', objetivo: 'objetivos', indicador: 'indicadores', meta: 'metas',
  medicao: 'medicoes', acao: 'acoes', acao_ciclo: 'acao_ciclo', indicador_ciclo: 'indicador_ciclo', ciclo: 'ciclos',
}
const norm = (v: unknown) => (v === null || v === undefined ? '' : String(v))

export function lista(b: Base, t: Tabela) { return b[LISTA[t]] as unknown as Record<string, unknown>[] }

export function localizar(b: Base, t: Tabela, chave: Record<string, unknown>) {
  return lista(b, t).find(r => CHAVES[t].every(k => norm(r[k]) === norm(chave[k])))
}

/** Grava (cria ou atualiza). Retorna a lista de campos alterados com valor antigo e novo. */
export function gravar(b: Base, t: Tabela, dados: Record<string, unknown>) {
  const l = lista(b, t)
  const atual = localizar(b, t, dados)
  const mud: { campo: string; antigo: unknown; novo: unknown }[] = []
  if (atual) {
    for (const [k, v] of Object.entries(dados)) {
      if (CHAVES[t].includes(k)) continue
      if (JSON.stringify(atual[k] ?? null) !== JSON.stringify(v ?? null)) { mud.push({ campo: k, antigo: atual[k] ?? null, novo: v }); atual[k] = v }
    }
    return { operacao: 'UPDATE' as const, mud }
  }
  l.push({ ...dados })
  return { operacao: 'INSERT' as const, mud: [{ campo: '', antigo: null, novo: dados }] }
}

/** Verifica vínculos antes de excluir (mesma regra das chaves estrangeiras "restrict" do banco). */
export function vinculos(b: Base, t: Tabela, chave: Record<string, unknown>): string | null {
  const c = (k: string) => norm(chave[k])
  if (t === 'objetivo' && b.indicadores.some(i => i.objetivo_id === c('id'))) return 'O objetivo tem indicadores vinculados. Exclua ou mova os indicadores antes.'
  if (t === 'indicador') {
    if (b.acoes.some(a => a.indicador_id === c('id'))) return 'O indicador tem ações vinculadas. Exclua ou mova as ações antes.'
    if (b.metas.some(m => m.indicador_id === c('id')) || b.medicoes.some(m => m.indicador_id === c('id')) || (b.indicador_ciclo || []).some(m => m.indicador_id === c('id'))) return 'O indicador tem metas ou apurações registradas. Exclua-as antes, ou desative o indicador.'
  }
  if (t === 'acao' && b.acao_ciclo.some(a => a.acao_id === c('id'))) return 'A ação tem situação e relato registrados em ciclos. Para retirá-la do plano, use "Excluída a pedido da área" no ciclo, ou exclua os registros do ciclo antes.'
  if (t === 'ciclo' && (b.metas.some(m => norm(m.ano) === c('ano')) || b.acao_ciclo.some(m => norm(m.ano) === c('ano')))) return 'O ciclo tem metas ou apurações registradas.'
  return null
}

export function excluir(b: Base, t: Tabela, chave: Record<string, unknown>) {
  const l = lista(b, t)
  const i = l.findIndex(r => CHAVES[t].every(k => norm(r[k]) === norm(chave[k])))
  if (i < 0) return null
  return l.splice(i, 1)[0]
}
