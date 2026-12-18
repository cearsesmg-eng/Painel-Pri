// Conexão com o PostgreSQL. O servidor entra como painel_api e, a cada pedido,
// assume o papel "anon" (público) ou "authenticated" (equipe), com o usuário em request.jwt.uid.
// Assim as regras de acesso (RLS) do banco valem para todo pedido, como no desenho original.
import pg from 'pg'

// numeric e bigint chegam como número (os valores do PRI cabem com folga); date fica como texto.
pg.types.setTypeParser(1700, v => (v === null ? null : Number(v)))
pg.types.setTypeParser(20, v => (v === null ? null : Number(v)))
pg.types.setTypeParser(1082, v => v)

let pool = null
export function conexao() {
  if (!pool) {
    const url = process.env.DATABASE_URL
    if (!url) throw new Error('DATABASE_URL não definida.')
    pool = new pg.Pool({
      connectionString: url,
      max: Number(process.env.DB_MAX_CONEXOES || 5),
      idleTimeoutMillis: 10_000,
      ssl: /sslmode=disable|localhost|127\.0\.0\.1|host=\//.test(url) ? false : { rejectUnauthorized: true },
    })
  }
  return pool
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Executa fn dentro de uma transação, com o papel e o usuário do pedido. */
export async function comoUsuario(uid, fn) {
  if (uid && !UUID.test(uid)) throw new Error('Usuário inválido.')
  const c = await conexao().connect()
  try {
    await c.query('begin')
    await c.query(uid ? 'set local role authenticated' : 'set local role anon')
    await c.query("select set_config('request.jwt.uid', $1, true)", [uid || ''])
    const r = await fn(c)
    await c.query('commit')
    return r
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally {
    c.release()
  }
}

/** Consultas do próprio servidor (tabelas de acesso), sem papel de usuário. */
export async function comoServidor(sql, params = []) {
  return conexao().query(sql, params)
}
