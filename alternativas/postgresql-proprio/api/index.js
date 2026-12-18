// Função da Vercel: todas as rotas /api/* (ver vercel.json) chegam aqui.
import { handle } from '@hono/node-server/vercel'
import { app } from '../servidor/app.js'
export default handle(app)
