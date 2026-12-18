// API do Painel do PRI. Rotas em /api/*. As regras de acesso ficam no banco (RLS e funções);
// o servidor só identifica a pessoa (sessão) e repassa o pedido com o papel certo.
import { Hono } from 'hono'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { createHash, randomBytes } from 'node:crypto'
import { comoServidor, comoUsuario } from './banco.js'
import { enviarLink } from './email.js'

const COOKIE = 'pri_sessao'
const SESSAO_HORAS = Number(process.env.SESSAO_HORAS || 10)
const LINK_MIN = Number(process.env.LINK_VALIDADE_MIN || 15)
const resumo = t => createHash('sha256').update(t).digest('hex')
const novoCodigo = () => randomBytes(32).toString('base64url')

export const app = new Hono().basePath('/api')

// ------------------------------------------------------------------ proteções gerais
// Escrita só com o cabeçalho próprio do site: um formulário de outro site não consegue enviá-lo.
app.use('*', async (c, next) => {
  if (c.req.method !== 'GET' && c.req.header('x-painel-pri') !== '1') return c.json({ erro: 'Pedido recusado.' }, 403)
  await next()
  c.header('Cache-Control', 'no-store')
  c.header('X-Content-Type-Options', 'nosniff')
})

app.onError((e, c) => {
  // Mensagens do banco escritas em pt-BR (raise exception) seguem para a tela; o resto fica genérico.
  const msg = String(e?.message || '')
  const doBanco = e?.code && (e.code === 'P0001' || e.code === '42501' || e.code === '23503' || e.code === '23505' || e.code === '23514')
  if (!doBanco) console.error(e)
  const texto = e?.code === '42501' ? 'Sem permissão para esta operação.'
    : e?.code === '23505' ? 'Registro já existe.'
    : doBanco ? msg : 'Erro no servidor. Tente de novo ou fale com a CEAR (near@saude.mg.gov.br).'
  return c.json({ erro: texto }, doBanco ? 400 : 500)
})

// Limite simples de pedidos de link (por endereço de rede e por e-mail).
const tentativas = new Map()
function excedeu(chave, max = 5, janelaMs = 15 * 60_000) {
  const agora = Date.now()
  const lista = (tentativas.get(chave) || []).filter(t => agora - t < janelaMs)
  lista.push(agora); tentativas.set(chave, lista)
  return lista.length > max
}

// ------------------------------------------------------------------ sessão
async function usuarioDaSessao(c) {
  const t = getCookie(c, COOKIE)
  if (!t) return null
  const r = await comoServidor('select user_id from auth.sessao where token_hash = $1 and expira_em > now()', [resumo(t)])
  return r.rows[0]?.user_id || null
}
async function perfilDe(uid) {
  if (!uid) return null
  return comoUsuario(uid, async db => {
    const r = await db.query(`select p.user_id as id, p.nome, p.email, p.perfil, p.ativo, u.nome as urs, p.urs_id
                                from perfil_usuario p left join urs u on u.id = p.urs_id where p.user_id = auth.uid()`)
    const p = r.rows[0]
    return p && p.ativo ? p : null
  })
}
async function exigirUsuario(c) {
  const uid = await usuarioDaSessao(c)
  const p = await perfilDe(uid)
  if (!p) { const e = new Error('Entre novamente na área da equipe.'); e.status = 401; throw e }
  return p
}
const protegido = h => async c => {
  try { return await h(c, await exigirUsuario(c)) } catch (e) { if (e.status === 401) return c.json({ erro: e.message }, 401); throw e }
}

app.post('/entrar', async c => {
  const { email } = await c.req.json().catch(() => ({}))
  const e = String(email || '').trim().toLowerCase()
  const resposta = { mensagem: 'Se o e-mail estiver cadastrado, enviamos um link de acesso. Abra a mensagem e clique no link para entrar.' }
  const ip = c.req.header('x-forwarded-for')?.split(',')[0].trim() || 'local'
  if (!e || excedeu('ip:' + ip, 20) || excedeu('email:' + e)) return c.json(resposta)
  const r = await comoServidor('select auth.conta_ativa($1) as id', [e])
  const uid = r.rows[0]?.id
  if (uid) {
    const codigo = novoCodigo()
    await comoServidor(`insert into auth.link_acesso(token_hash, user_id, expira_em) values ($1, $2, now() + make_interval(mins => $3))`, [resumo(codigo), uid, LINK_MIN])
    const site = (process.env.SITE_URL || new URL(c.req.url).origin).replace(/\/$/, '')
    await enviarLink(e, `${site}/#/entrar?acesso=${codigo}`)
  }
  return c.json(resposta) // mesma resposta com ou sem cadastro
})

app.post('/sessao', async c => {
  const { codigo } = await c.req.json().catch(() => ({}))
  if (!codigo || typeof codigo !== 'string') return c.json({ erro: 'Link inválido.' }, 400)
  const r = await comoServidor(`update auth.link_acesso set usado_em = now()
                                 where token_hash = $1 and usado_em is null and expira_em > now() returning user_id`, [resumo(codigo)])
  const uid = r.rows[0]?.user_id
  const perfil = await perfilDe(uid)
  if (!perfil) return c.json({ erro: 'Link inválido ou vencido. Peça um novo link.' }, 400)
  const sessao = novoCodigo()
  await comoServidor(`insert into auth.sessao(token_hash, user_id, expira_em) values ($1, $2, now() + make_interval(hours => $3))`, [resumo(sessao), uid, SESSAO_HORAS])
  await comoServidor('delete from auth.sessao where expira_em < now()')
  await comoServidor("delete from auth.link_acesso where expira_em < now() - interval '1 day'")
  setCookie(c, COOKIE, sessao, { httpOnly: true, secure: new URL(c.req.url).protocol === 'https:' || process.env.NODE_ENV === 'production', sameSite: 'Lax', path: '/', maxAge: SESSAO_HORAS * 3600 })
  return c.json({ usuario: semId(perfil) })
})

app.get('/eu', async c => c.json({ usuario: semId(await perfilDe(await usuarioDaSessao(c))) }))

app.post('/sair', async c => {
  const t = getCookie(c, COOKIE)
  if (t) await comoServidor('delete from auth.sessao where token_hash = $1', [resumo(t)])
  deleteCookie(c, COOKIE, { path: '/' })
  return c.json({ ok: true })
})
const semId = p => (p ? { id: p.id, nome: p.nome, email: p.email, perfil: p.perfil, urs: p.urs, ativo: p.ativo } : null)

// ------------------------------------------------------------------ painel (leitura pública)
app.get('/base', async c => {
  const uid = await usuarioDaSessao(c)
  const logado = !!(await perfilDe(uid))
  const b = await comoUsuario(logado ? uid : null, async db => {
    const q = async sql => (await db.query(sql)).rows
    const [macros, micros, municipios, urs, um, ciclos, planos, objetivos, indicadores, metas, medicoes, acoes, ac, atu] = [
      await q('select * from macrorregiao order by codigo'),
      await q('select * from microrregiao order by codigo'),
      await q('select m.codigo_ibge, m.nome, m.populacao_ibge_2025, m.codigo_micro, m.codigo_macro, coalesce(u.nome, \'\') as urs from municipio m left join urs u on u.id = m.urs_id order by m.codigo_ibge'),
      await q('select * from urs order by nome'),
      await q('select * from urs_macro'),
      await q('select * from ciclo order by ano'),
      await q('select * from plano'),
      await q('select * from objetivo'),
      await q('select * from indicador'),
      await q('select * from meta'),
      await q('select * from medicao'),
      await q('select * from acao'),
      // equipe vê o relato inteiro; o público, só pela vista que retém relatos com possível dado pessoal
      await q(logado ? 'select * from acao_ciclo' : 'select * from vw_acao_ciclo_publico'),
      await q('select atualizado_em from vw_atualizado_em'),
    ]
    const nomeUrs = new Map(urs.map(u => [u.id, u.nome]))
    return {
      gerado_em: '', atualizado_em: atu[0]?.atualizado_em || '',
      macros: macros.map(m => ({ ...m, urs: um.filter(x => x.codigo_macro === m.codigo).map(x => nomeUrs.get(x.urs_id)) })),
      micros, municipios,
      urs: urs.map(u => ({ nome: u.nome, macros: um.filter(x => x.urs_id === u.id).map(x => x.codigo_macro) })),
      ciclos, planos, objetivos, indicadores, metas, medicoes, acoes, acao_ciclo: ac,
    }
  })
  return c.json(b)
})

// ------------------------------------------------------------------ alterações (URS e CEAR)
const ALT_SQL = `select a.*, u.nome as urs from alteracao a left join urs u on u.id = a.urs_id`
app.get('/alteracoes', protegido(async (c, p) => c.json(await comoUsuario(p.id, async db =>
  (await db.query(ALT_SQL + ' order by a.id desc')).rows))))

app.post('/alteracoes', protegido(async (c, p) => {
  const a = await c.req.json()
  const r = await comoUsuario(p.id, async db => {
    const ins = await db.query(`insert into alteracao(autor_nome, urs_id, codigo_macro, tabela, chave, campo, valor_atual, valor_proposto, justificativa, descricao)
      values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning id`,
      [p.nome, p.urs_id, a.codigo_macro, a.tabela, JSON.stringify(a.chave), a.campo,
       JSON.stringify(a.valor_atual ?? null), JSON.stringify(a.valor_proposto ?? null), a.justificativa ?? null, a.descricao ?? null])
    return (await db.query(ALT_SQL + ' where a.id = $1', [ins.rows[0].id])).rows[0]
  })
  return c.json(r)
}))

app.post('/alteracoes/:id/:acao', protegido(async (c, p) => {
  const id = Number(c.req.param('id')); const acao = c.req.param('acao')
  if (!Number.isInteger(id)) return c.json({ erro: 'Alteração inválida.' }, 400)
  const corpo = await c.req.json().catch(() => ({}))
  await comoUsuario(p.id, async db => {
    if (acao === 'enviar') await db.query('select enviar_alteracao($1)', [id])
    else if (acao === 'aprovar') await db.query('select aprovar_alteracao($1)', [id])
    else if (acao === 'devolver') await db.query('select devolver_alteracao($1, $2)', [id, String(corpo.motivo || '')])
    else if (acao === 'cancelar') {
      const r = await db.query("update alteracao set status = 'cancelada' where id = $1 and status in ('rascunho','devolvida')", [id])
      if (!r.rowCount) throw Object.assign(new Error('Só é possível cancelar o próprio rascunho.'), { code: 'P0001' })
    } else throw Object.assign(new Error('Operação desconhecida.'), { code: 'P0001' })
  })
  return c.json({ ok: true })
}))

// ------------------------------------------------------------------ CEAR (as funções do banco conferem o perfil)
app.post('/cear/salvar', protegido(async (c, p) => {
  const { tabela, dados, justificativa } = await c.req.json()
  await comoUsuario(p.id, db => db.query('select cear_salvar($1, $2, $3)', [tabela, JSON.stringify(dados), justificativa]))
  return c.json({ ok: true })
}))
app.post('/cear/excluir', protegido(async (c, p) => {
  const { tabela, chave, justificativa } = await c.req.json()
  await comoUsuario(p.id, db => db.query('select cear_excluir($1, $2, $3)', [tabela, JSON.stringify(chave), justificativa]))
  return c.json({ ok: true })
}))
app.post('/cear/novo-ciclo', protegido(async (c, p) => {
  const { ano, rotulo } = await c.req.json()
  await comoUsuario(p.id, db => db.query('select cear_novo_ciclo($1, $2)', [ano, rotulo]))
  return c.json({ ok: true })
}))

// Mesma ordem de campos da demonstração: identificação primeiro, depois ano e período.
const ORDEM_CHAVE = ['codigo', 'codigo_macro', 'user_id', 'id', 'indicador_id', 'acao_id', 'urs_id', 'ano', 'periodo', 'recorte']
const chaveLegivel = k => Object.entries(k || {}).sort(([a], [b]) => (ORDEM_CHAVE.indexOf(a) + 1 || 99) - (ORDEM_CHAVE.indexOf(b) + 1 || 99))
  .map(([, v]) => v).filter(v => v !== '' && v !== null).join(' · ')

app.get('/historico', protegido(async (c, p) => c.json(await comoUsuario(p.id, async db => (await db.query(
  `select h.id, h.tabela, h.chave, h.campo, h.operacao, h.valor_antigo, h.valor_novo, h.quando, h.justificativa, h.alteracao_id,
          coalesce(pa.nome, '—') as autor, pb.nome as aprovado_por
     from historico h left join perfil_usuario pa on pa.user_id = h.autor left join perfil_usuario pb on pb.user_id = h.aprovado_por
    order by h.id desc limit 500`)).rows.map(h => ({ ...h, chave: chaveLegivel(h.chave) }))))))

app.get('/usuarios', protegido(async (c, p) => c.json(await comoUsuario(p.id, async db => (await db.query(
  `select p.user_id as id, p.nome, p.email, p.perfil, p.ativo, u.nome as urs
     from perfil_usuario p left join urs u on u.id = p.urs_id order by p.perfil, p.nome`)).rows))))

app.post('/usuarios', protegido(async (c, p) => {
  const u = await c.req.json()
  await comoUsuario(p.id, db => db.query('select cear_salvar_perfil($1, $2, $3, $4, $5)', [u.email, u.nome, u.perfil, u.urs || null, u.ativo !== false]))
  return c.json({ ok: true })
}))

app.notFound(c => c.json({ erro: 'Rota não encontrada.' }, 404))
