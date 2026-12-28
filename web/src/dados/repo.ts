// Camada de acesso a dados. Dois modos com a mesma interface:
//  - "supabase": produção (banco PostgreSQL, login por link no e-mail, regras de acesso no banco);
//  - "demo": demonstração sem servidor; dados reais do arquivo e edições guardadas só neste navegador.
import type { Alteracao, Base, RegistroHistorico, Usuario } from '../tipos'
import { CHAVES, excluir, gravar, localizar, type Tabela, vinculos } from './aplicar'

export interface Repositorio {
  modo: 'demo' | 'supabase'
  carregar(): Promise<Base>
  usuario(): Usuario | null
  entrar(email: string): Promise<string>                // mensagem para a tela
  entrarDemo?(id: string): Promise<void>
  usuariosDemo?(): Usuario[]
  sair(): Promise<void>
  alteracoes(): Promise<Alteracao[]>
  salvarRascunho(a: Omit<Alteracao, 'id' | 'autor' | 'autor_nome' | 'urs' | 'status' | 'criada_em' | 'enviada_em' | 'decidida_por' | 'decidida_em' | 'motivo_devolucao'>): Promise<Alteracao>
  enviar(id: number): Promise<void>
  cancelar(id: number): Promise<void>
  aprovar(id: number): Promise<void>
  devolver(id: number, motivo: string): Promise<void>
  salvar(t: Tabela, dados: Record<string, unknown>, justificativa: string): Promise<void>
  excluir(t: Tabela, chave: Record<string, unknown>, justificativa: string): Promise<void>
  novoCiclo(ano: number, rotulo: string): Promise<void>
  historico(): Promise<RegistroHistorico[]>
  usuarios(): Promise<Usuario[]>
  salvarUsuario(u: Usuario): Promise<void>
  restaurarDemo?(): void
  inconsistencias(): Promise<Inconsistencia[]>      // só equipe CEAR
}
export type Inconsistencia = { ano: number | null; codigo_macro: number | null; macro: string; aba: string; celula: string; tipo: string; gravidade: string; mensagem: string }

// ------------------------------------------------------------------ modo demonstração
const CHAVE_LS = 'painel-pri-demo-v2'   // v2: correções do feedback da CEAR (28/12/2026)
interface EstadoDemo { base: Base | null; alteracoes: Alteracao[]; historico: RegistroHistorico[]; usuarios: Usuario[]; sessao: string | null }

function baseInicial(baseArquivo: unknown): Base {
  const b = structuredClone(baseArquivo) as unknown as Base & { gerado_em: string }
  b.atualizado_em = b.gerado_em
  for (const m of b.macros) {
    const ps = b.planos.filter(p => p.codigo_macro === m.codigo && p.diretriz).sort((x, y) => y.ano - x.ano)
    m.diretriz = ps[0]?.diretriz || null
  }
  return b
}

function usuariosIniciais(b: Base): Usuario[] {
  // Usuários de teste. Os reais serão cadastrados pela CEAR (lista a ser enviada pela Juliana).
  return [
    { id: 'cear', nome: 'CEAR (teste)', email: 'cear@teste.local', perfil: 'cear', urs: null, ativo: true },
    ...b.urs.map(u => ({ id: 'urs-' + u.nome, nome: 'URS ' + u.nome + ' (teste)', email: `urs.${u.nome.toLowerCase().replace(/[^a-z]/g, '')}@teste.local`, perfil: 'urs' as const, urs: u.nome, ativo: true })),
  ]
}

export async function criarRepoDemo(): Promise<Repositorio> {
  // Os arquivos de dados só entram na demonstração: no site publicado, tudo vem do banco, sob RLS.
  const baseArquivo = (await import('./base.json')).default
  let est: EstadoDemo
  try { est = JSON.parse(localStorage.getItem(CHAVE_LS) || 'null') } catch { est = null as unknown as EstadoDemo }
  let base = est?.base || baseInicial(baseArquivo)
  if (!est) est = { base: null, alteracoes: [], historico: [], usuarios: usuariosIniciais(base), sessao: null }
  const salvarLS = (comBase = false) => {
    if (comBase) est.base = base
    try { localStorage.setItem(CHAVE_LS, JSON.stringify(est)) } catch { /* armazenamento cheio: segue em memória */ }
  }
  const eu = () => est.usuarios.find(u => u.id === est.sessao) || null
  const exigirCear = () => { if (eu()?.perfil !== 'cear') throw new Error('Somente a CEAR pode fazer esta operação.') }
  const podeMacro = (cod: number) => { const u = eu(); return !!u && (u.perfil === 'cear' || base.urs.find(x => x.nome === u.urs)?.macros.includes(cod)) }
  const agora = () => new Date().toISOString()
  const hist = (t: string, chave: Record<string, unknown>, op: string, mud: { campo: string; antigo: unknown; novo: unknown }[], just: string | null, altId: number | null = null, autorNome: string | null = null) => {
    for (const m of mud) est.historico.unshift({
      id: est.historico.length + 1, tabela: t, chave: CHAVES[t as Tabela].map(k => chave[k]).join(' · '), campo: m.campo || null, operacao: op,
      valor_antigo: m.antigo, valor_novo: m.novo, autor: autorNome || eu()?.nome || '—', quando: agora(), justificativa: just, alteracao_id: altId,
      aprovado_por: altId ? eu()?.nome || null : null,
    })
    base.atualizado_em = agora()
  }
  return {
    modo: 'demo',
    async carregar() { return base },
    usuario: eu,
    async entrar() { return 'No modo de demonstração, escolha um usuário de teste abaixo.' },
    async entrarDemo(id) { est.sessao = id; salvarLS() },
    usuariosDemo: () => est.usuarios.filter(u => u.ativo),
    async sair() { est.sessao = null; salvarLS() },
    async alteracoes() {
      const u = eu(); if (!u) return []
      return est.alteracoes.filter(a => u.perfil === 'cear' || podeMacro(a.codigo_macro)).slice().sort((a, b) => b.id - a.id)
    },
    async salvarRascunho(a) {
      const u = eu(); if (!u) throw new Error('Entre para editar.')
      if (!podeMacro(a.codigo_macro)) throw new Error('Esta macrorregião não está na abrangência da sua URS.')
      const existente = est.alteracoes.find(x => x.autor === u.id && ['rascunho', 'devolvida'].includes(x.status) && x.tabela === a.tabela && x.campo === a.campo && JSON.stringify(x.chave) === JSON.stringify(a.chave))
      if (existente) { Object.assign(existente, a, { status: 'rascunho' }); salvarLS(); return existente }
      const nova: Alteracao = { ...a, id: Math.max(0, ...est.alteracoes.map(x => x.id)) + 1, autor: u.id, autor_nome: u.nome, urs: u.urs, status: 'rascunho', criada_em: agora(), enviada_em: null, decidida_por: null, decidida_em: null, motivo_devolucao: null }
      est.alteracoes.push(nova); salvarLS(); return nova
    },
    async enviar(id) { const a = est.alteracoes.find(x => x.id === id && x.autor === est.sessao); if (!a) throw new Error('Alteração não encontrada.'); a.status = 'enviada'; a.enviada_em = agora(); salvarLS() },
    async cancelar(id) { const a = est.alteracoes.find(x => x.id === id && x.autor === est.sessao && ['rascunho', 'devolvida'].includes(x.status)); if (a) { a.status = 'cancelada'; salvarLS() } },
    async aprovar(id) {
      exigirCear()
      const a = est.alteracoes.find(x => x.id === id && x.status === 'enviada'); if (!a) throw new Error('Alteração não está aguardando aprovação.')
      const dados: Record<string, unknown> = { ...a.chave, [a.campo]: a.valor_proposto }
      if (a.tabela === 'medicao') { dados.recorte = dados.recorte ?? ''; dados.estado = 'informado' }
      if (a.tabela === 'acao_ciclo' && !localizar(base, 'acao_ciclo', dados)) dados.situacao = dados.situacao ?? 'em_apuracao'
      const r = gravar(base, a.tabela, dados)
      hist(a.tabela, a.chave, r.operacao, r.mud, a.justificativa, a.id, a.autor_nome)
      a.status = 'aprovada'; a.decidida_por = eu()!.nome; a.decidida_em = agora(); salvarLS(true)
    },
    async devolver(id, motivo) {
      exigirCear(); if (!motivo.trim()) throw new Error('Informe o motivo da devolução.')
      const a = est.alteracoes.find(x => x.id === id && x.status === 'enviada'); if (!a) throw new Error('Alteração não está aguardando aprovação.')
      a.status = 'devolvida'; a.motivo_devolucao = motivo; a.decidida_por = eu()!.nome; a.decidida_em = agora(); salvarLS()
    },
    async salvar(t, dados, just) { exigirCear(); const r = gravar(base, t, dados); hist(t, dados, r.operacao, r.mud, just); salvarLS(true) },
    async excluir(t, chave, just) {
      exigirCear(); if (!just.trim()) throw new Error('Informe a justificativa da exclusão.')
      const v = vinculos(base, t, chave); if (v) throw new Error(v)
      const r = excluir(base, t, chave); if (r) { hist(t, chave, 'DELETE', [{ campo: '', antigo: r, novo: null }], just); salvarLS(true) }
    },
    async novoCiclo(ano, rotulo) {
      exigirCear(); if (base.ciclos.some(c => c.ano === ano)) throw new Error('Esse ciclo já existe.')
      gravar(base, 'ciclo', { ano, rotulo, situacao: 'aberto', periodos_cobertos: [], dados_ate: null, nota: null })
      for (const m of base.macros) gravar(base, 'plano', { codigo_macro: m.codigo, ano, prioridade_planilha: m.prioridade_oficial, diretriz: m.diretriz })
      for (const a of base.acoes.filter(x => x.ativo !== false)) gravar(base, 'acao_ciclo', { acao_id: a.id, ano, situacao: 'em_apuracao', situacao_origem: 'novo_ciclo', relato: null, publicar_relato: true })
      hist('ciclo', { ano }, 'INSERT', [{ campo: '', antigo: null, novo: { ano, rotulo } }], 'Novo ciclo'); salvarLS(true)
    },
    async historico() { const u = eu(); return u?.perfil === 'cear' ? est.historico : est.historico.filter(h => h.autor === u?.nome) },
    async usuarios() { exigirCear(); return est.usuarios },
    async salvarUsuario(u) { exigirCear(); const i = est.usuarios.findIndex(x => x.id === u.id); if (i >= 0) est.usuarios[i] = u; else est.usuarios.push(u); salvarLS() },
    restaurarDemo() { localStorage.removeItem(CHAVE_LS); location.reload() },
    async inconsistencias() { return (await import('./inconsistencias.json')).default as Inconsistencia[] },
  }
}

// ------------------------------------------------------------------ modo Supabase (produção)
export async function criarRepoSupabase(url: string, chavePublicavel: string): Promise<Repositorio> {
  const { createClient } = await import('@supabase/supabase-js')
  // PKCE: o link de acesso volta com ?code=..., compatível com as rotas por # do site.
  const sb = createClient(url, chavePublicavel, { auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true } })
  let perfil: Usuario | null = null
  const carregarPerfil = async () => {
    const { data: s } = await sb.auth.getSession()
    if (!s.session) { perfil = null; return }
    const { data } = await sb.from('perfil_usuario').select('user_id,nome,email,perfil,ativo,urs(nome)').eq('user_id', s.session.user.id).maybeSingle()
    perfil = data && data.ativo ? { id: data.user_id, nome: data.nome, email: data.email, perfil: data.perfil, urs: (data.urs as unknown as { nome: string } | null)?.nome || null, ativo: data.ativo } : null
  }
  await carregarPerfil()
  sb.auth.onAuthStateChange((ev) => { carregarPerfil(); if (ev === 'SIGNED_IN' && (!location.hash || location.hash === '#/')) location.hash = '#/equipe' })
  const ok = <T,>(r: { data: T; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data }
  const tudo = async (t: string, cols = '*') => {
    const out: Record<string, unknown>[] = []
    for (let i = 0; ; i += 1000) {
      const d = ok(await sb.from(t).select(cols).range(i, i + 999)) as unknown as Record<string, unknown>[]
      out.push(...d); if (d.length < 1000) return out
    }
  }
  const mapAlt = (a: Record<string, any>): Alteracao => ({ ...a, autor_nome: a.autor_nome || '', urs: a.urs?.nome || null, descricao: a.descricao || '' } as Alteracao)
  return {
    modo: 'supabase',
    async carregar() {
      // a equipe lê o relato inteiro; o público, só pela vista que retém relatos com possível dado pessoal
      const [macros, micros, municipios, urs, um, ciclos, planos, objetivos, indicadores, metas, medicoes, acoes, ac, atu, ic] = await Promise.all([
        tudo('macrorregiao'), tudo('microrregiao'), tudo('municipio', 'codigo_ibge,nome,populacao_ibge_2025,codigo_micro,codigo_macro,urs(nome)'),
        tudo('urs'), tudo('urs_macro'), tudo('ciclo'), tudo('plano'), tudo('objetivo'), tudo('indicador'), tudo('meta'), tudo('medicao'),
        tudo('acao'), perfil ? tudo('acao_ciclo') : tudo('vw_acao_ciclo_publico'), tudo('vw_atualizado_em'), tudo('indicador_ciclo')])
      const nomeUrs = new Map(urs.map(u => [u.id, u.nome as string]))
      const b = {
        gerado_em: '', atualizado_em: (atu[0]?.atualizado_em as string) || '',
        macros: macros.map(m => ({ ...m, urs: um.filter(x => x.codigo_macro === m.codigo).map(x => nomeUrs.get(x.urs_id)!) })),
        micros, municipios: municipios.map(m => ({ ...m, urs: (m.urs as { nome: string } | null)?.nome || '' })),
        urs: urs.map(u => ({ nome: u.nome, macros: um.filter(x => x.urs_id === u.id).map(x => x.codigo_macro) })),
        ciclos, planos, objetivos, indicadores, metas, medicoes, acoes, acao_ciclo: ac, indicador_ciclo: ic,
      }
      return b as unknown as Base
    },
    usuario: () => perfil,
    async entrar(email) {
      // Sem cadastro aberto: shouldCreateUser = false. Só entra quem a CEAR cadastrou.
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } })
      if (error) return 'Não foi possível enviar o link. Confira o e-mail ou fale com a CEAR (near@saude.mg.gov.br).'
      return 'Enviamos um link para o seu e-mail. Abra a mensagem e clique no link para entrar.'
    },
    async sair() { await sb.auth.signOut(); perfil = null },
    async alteracoes() { return (ok(await sb.from('alteracao').select('*, urs(nome)').order('id', { ascending: false })) as Record<string, unknown>[]).map(mapAlt) },
    async salvarRascunho(a) {
      const uid = (await sb.auth.getUser()).data.user?.id
      const { data: urs } = await sb.from('urs').select('id').eq('nome', perfil?.urs || '').maybeSingle()
      return mapAlt(ok(await sb.from('alteracao').insert({ ...a, autor: uid, autor_nome: perfil?.nome, urs_id: urs?.id || null }).select().single()) as Record<string, unknown>)
    },
    async enviar(id) { ok(await sb.rpc('enviar_alteracao', { p_id: id })) },
    async cancelar(id) { ok(await sb.from('alteracao').update({ status: 'cancelada' }).eq('id', id)) },
    async aprovar(id) { ok(await sb.rpc('aprovar_alteracao', { p_id: id })) },
    async devolver(id, motivo) { ok(await sb.rpc('devolver_alteracao', { p_id: id, p_motivo: motivo })) },
    async salvar(t, dados, just) { ok(await sb.rpc('cear_salvar', { p_tabela: t, p_dados: dados, p_justificativa: just })) },
    async excluir(t, chave, just) { ok(await sb.rpc('cear_excluir', { p_tabela: t, p_chave: chave, p_justificativa: just })) },
    async novoCiclo(ano, rotulo) { ok(await sb.rpc('cear_novo_ciclo', { p_ano: ano, p_rotulo: rotulo })) },
    async historico() {
      return (ok(await sb.from('historico').select('*').order('id', { ascending: false }).limit(500)) as Record<string, unknown>[])
        .map(h => ({ ...h, chave: Object.values((h.chave as object) || {}).join(' · ') })) as unknown as RegistroHistorico[]
    },
    async usuarios() {
      return (ok(await sb.from('perfil_usuario').select('user_id,nome,email,perfil,ativo,urs(nome)')) as Record<string, any>[])
        .map(u => ({ id: u.user_id, nome: u.nome, email: u.email, perfil: u.perfil, urs: u.urs?.nome || null, ativo: u.ativo }))
    },
    async inconsistencias() {
      const nome = new Map((ok(await sb.from('macrorregiao').select('codigo,nome')) as { codigo: number; nome: string }[]).map(m => [m.codigo, m.nome.trim()]))
      return (await tudo('inconsistencia', 'ano,codigo_macro,aba,celula,tipo,gravidade,mensagem')).map(x => ({ ...x, macro: nome.get(x.codigo_macro as number) || '', aba: x.aba || '', celula: x.celula || '' })) as unknown as Inconsistencia[]
    },
    async salvarUsuario(u) {
      // O convite (criação da conta de login) é feito no painel do Supabase: Authentication → Users → Invite user.
      ok(await sb.rpc('cear_salvar_perfil', { p_email: u.email, p_nome: u.nome, p_perfil: u.perfil, p_urs: u.urs, p_ativo: u.ativo }))
    },
  }
}

export async function criarRepositorio(): Promise<Repositorio> {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const chave = import.meta.env.VITE_SUPABASE_CHAVE_PUBLICAVEL as string | undefined
  if (import.meta.env.VITE_MODO !== 'demo') {
    if (!url || !chave) throw new Error('Configuração ausente: VITE_SUPABASE_URL e VITE_SUPABASE_CHAVE_PUBLICAVEL.')
    return criarRepoSupabase(url, chave)
  }
  return criarRepoDemo()
}
