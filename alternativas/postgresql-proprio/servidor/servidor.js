// Servidor único (API + site), para rodar em qualquer máquina com Node 20+:
//   DATABASE_URL=... SITE_URL=... SMTP_URL=... EMAIL_REMETENTE=... node servidor/servidor.js
// Na Vercel, o mesmo app roda como função em api/index.js e o site sai de web/dist.
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { app as api } from './app.js'

const raiz = new Hono()
raiz.route('/', api)
raiz.use('/*', serveStatic({ root: process.env.PASTA_SITE || './web/dist' }))
const porta = Number(process.env.PORT || 8080)
serve({ fetch: raiz.fetch, port: porta }, () => console.log(`Painel do PRI em http://localhost:${porta}`))
