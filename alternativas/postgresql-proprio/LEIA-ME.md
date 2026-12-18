# Alternativa: PostgreSQL próprio (não adotada)

Versão do servidor sem Supabase, construída em 17/12/2026 e testada localmente. A CEAR decidiu manter o Supabase.
Fica guardada para uso futuro (ex.: hospedagem em servidor da SES).

- `banco/0000_autenticacao.sql`: papéis anon, authenticated e painel_api; tabelas de contas, links e sessões.
- `banco/0004_contas_proprias.sql`: cadastro de usuários pela CEAR, sem convite externo.
- Aplicar com as migrações 0001 a 0003 de `supabase/migrations`, entre 0000 e 0004.
- `servidor/`: API (Node + Hono), login por link no e-mail, sessão em cookie.
- `api/` e `vercel.json`: execução na Vercel.

Para usar, o site precisa do modo "servidor" em `web/src/dados/repo.ts` (não incluído na versão atual).
