// Tipos da base do Painel do PRI. Os nomes seguem as tabelas do banco (supabase/migrations).

export type SituacaoAcao = 'realizada' | 'em_andamento' | 'nao_realizada' | 'em_apuracao' | 'excluida' | 'nao_apurado'
export type SituacaoIndicador = 'alcancada' | 'em_progresso' | 'abaixo' | 'em_apuracao' | 'nao_apurado' | 'sem_regra' | 'excluida'
export type Periodo = 'Q1' | 'Q2' | 'Q3' | 'S1' | 'S2' | 'ANO'

export interface Ciclo { ano: number; rotulo: string; situacao: 'aberto' | 'fechado'; periodos_cobertos: string[]; dados_ate: string | null; nota?: string | null }
export interface Macro {
  codigo: number; nome: string; linha_cuidado: string | null; n_municipios: number; n_microrregioes: number
  populacao_ibge_2025: number; urs: string[]; prioridade_oficial: string | null; diretriz?: string | null; urs_referencia?: string | null
}
export interface Micro { codigo: number; nome: string; codigo_macro: number }
export interface Municipio { codigo_ibge: string; nome: string; populacao_ibge_2025: number; urs: string; codigo_micro: number; codigo_macro: number }
export interface Urs { nome: string; macros: number[] }
export interface Plano { codigo_macro: number; ano: number; prioridade_planilha: string | null; diretriz: string | null }
export interface Objetivo { id: string; codigo_macro: number; numero: number; descricao: string | null; ativo?: boolean }
export interface Indicador {
  id: string; codigo_macro: number; objetivo_id: string; numero: number; ordem: number; nome: string; nome_curto: string | null
  meta_texto: string | null; unidade: string | null; unidade_origem: string | null; polaridade: 'maior_melhor' | 'menor_melhor' | 'nao_se_aplica' | null
  polaridade_origem: string | null; tipo_meta: string; regra_alcance_validada?: boolean; periodicidade: 'quadrimestral' | 'semestral' | 'anual' | null
  periodicidade_texto?: string | null; valor_referencia: number | null; valor_referencia_texto: string | null; ano_referencia: number | null
  fonte: string | null; formula: string | null; serie_externa?: { titulo: string; rotulo: string; valores: Record<string, number | string> } | null
  ativo?: boolean
}
export interface Meta { indicador_id: string; ano: number; valor: number | null; texto: string | null }
export interface Medicao {
  indicador_id: string; ano: number; periodo: Periodo; recorte: string | null; valor: number | null; valor_texto: string | null
  observacao: string | null; estado: string
}
/** Situação do indicador definida pela CEAR para um ciclo. Prevalece sobre o cálculo. */
export interface IndicadorCiclo { indicador_id: string; ano: number; /** retirado: não aparece nas telas do ciclo */ situacao: SituacaoIndicador | 'retirado'; nota: string | null }
export interface Acao { id: string; indicador_id: string; ordem: number; descricao: string; responsavel: string | null; ativo?: boolean }
export interface AcaoCiclo { acao_id: string; ano: number; situacao: SituacaoAcao; situacao_origem?: string | null; relato: string | null; publicar_relato?: boolean; observacao?: string | null }

export interface Base {
  gerado_em: string
  atualizado_em: string
  ciclos: Ciclo[]; macros: Macro[]; micros: Micro[]; municipios: Municipio[]; urs: Urs[]
  planos: Plano[]; objetivos: Objetivo[]; indicadores: Indicador[]; metas: Meta[]; medicoes: Medicao[]
  acoes: Acao[]; acao_ciclo: AcaoCiclo[]
  indicador_ciclo?: IndicadorCiclo[]
}

export interface Mapa {
  largura: number; altura: number; contorno_mg: string
  macros: { codigo: number; path: string; rotulo: [number, number]; bbox: [number, number, number, number] }[]
  micros: { codigo: number; codigo_macro: number; path: string; rotulo: [number, number] }[]
  sedes_urs: { urs: string; codigo_ibge: string; codigo_macro: number; ponto: [number, number] }[]
}

// ---- equipe
export type Perfil = 'cear' | 'urs'
export interface Usuario { id: string; nome: string; email: string; perfil: Perfil; urs: string | null; ativo: boolean }
export type StatusAlteracao = 'rascunho' | 'enviada' | 'aprovada' | 'devolvida' | 'cancelada'
export interface Alteracao {
  id: number; autor: string; autor_nome: string; urs: string | null; codigo_macro: number
  tabela: 'medicao' | 'acao_ciclo'; chave: Record<string, string | number>; campo: string
  valor_atual: unknown; valor_proposto: unknown; justificativa: string | null; status: StatusAlteracao
  criada_em: string; enviada_em: string | null; decidida_por: string | null; decidida_em: string | null; motivo_devolucao: string | null
  descricao: string
}
export interface RegistroHistorico {
  id: number; tabela: string; chave: string; campo: string | null; operacao: string; valor_antigo: unknown; valor_novo: unknown
  autor: string; quando: string; justificativa: string | null; alteracao_id: number | null; aprovado_por: string | null
}
